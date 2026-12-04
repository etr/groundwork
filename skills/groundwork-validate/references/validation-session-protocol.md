# Durable Validation Session Protocol

This protocol makes validation restartable without treating an interrupted fixer as completed work. The helper owns durable semantic state under the repository Git common directory. Reviewer artifacts, coordinator state, repair envelopes, fixer results, gate logs, and the completion receipt live in one `groundwork-validation-<run_id>` directory. It does not inspect, compare, copy, restore, or clean worktree contents.

Do not edit `.validation-session.json` or `active.json` directly. Write only the coordinator-owned artifacts named below, then ask `validation-session.js` to validate and checkpoint them atomically.

## Ownership: capability, epoch, heartbeat

A validation session (schema version 2) is owned by a **bearer capability**, not by whoever names its run id:

- `open` mints the bearer capability per successful create, authorized resume, or reclaim. In manual mode it persists the raw token to the owner-only `capability_file` it returns; the raw token never appears in any status, log, or artifact output. Durable state stores only its SHA-256 digest, an owner `epoch`, and a monotonic `revision`.
- **Capability transport:** a manual `open` persists the owner capability to an owner-only (0600) `manual-capability-<run_id>.json` beside the run directory and returns its non-secret path as `capability_file`; the raw token never appears on stdout. Every mutating command authenticates via `--capability-file <file>` — the file is opened through a single O_NOFOLLOW descriptor and fstat, so symlinks and group/world-readable files are refused without a check/read race. A one-shot stdin pipe (first trimmed line) is the fallback when a token is held only in working notes. The capability must never appear on the command line (readable by every local process via `ps(1)`/procfs) or in the environment; the CLI rejects `--owner-token` in either spelling. The module API keeps accepting the token as an in-process parameter.
- Every mutating command (`checkpoint`, `begin-fixer`, `complete-fixer`, `complete`, `heartbeat-*`) requires the capability (file, or stdin pipe as fallback). Mutations acquire the run's mutation lock, reload state, authenticate the digest, validate the expected stage (and revision, when `--expected-revision` is passed), and write one new revision. Authorized contenders serialize on the lock; the loser rereads state and fails the stage/revision check instead of overwriting the winner.
- Liveness is a **heartbeat worker**, not the brief `open` process. Start it before long gate/reviewer/fixer work and stop it through trap/finalization handling:

```text
validation-session.js heartbeat-loop --run-dir <run_dir> --capability-file <file> [--owner-pid <pid> --owner-process-start <identity>]
validation-session.js heartbeat-stop --run-dir <run_dir> --capability-file <file>
```

The loop registers its PID and process-start identity (plus best-effort harness session ID and ancestry executable name), emits one `{"status":"heartbeat-ready"}` line, refreshes `lastBeat` each interval (default 15 s, `GROUNDWORK_VALIDATION_BEAT_MS`), and exits when the session completes, its stop is recorded, its capability is revoked by a successor, its owner anchor dies (`owner-gone`), or no real orchestrator transition occurs within the idle ceiling (`idle-timeout`). A session is **live** while its registered worker has not been stopped, its `lastBeat` is inside the staleness window (default 2 h, `GROUNDWORK_VALIDATION_STALE_MS`), and its `lastActivityAt` is inside the idle ceiling (default 60 min, `GROUNDWORK_VALIDATION_IDLE_MS`). Real orchestrator operations (`open`, `checkpoint`, `begin-fixer`, `complete-fixer`, worker registration, and explicit `heartbeat-beat`) refresh `lastActivityAt`; autonomous `heartbeat-loop` ticks refresh `lastBeat` only. An explicit `heartbeat-stop` marks the session stale immediately without waiting for the worker's next sleep interval. A just-opened or just-reclaimed session is protected by a startup grace window (default 60 s, `GROUNDWORK_VALIDATION_GRACE_MS`) until its worker registers.

- **Owner anchor (orphan and shared-daemon detection):** the worker also records an *anchor* — the process whose death means the owning session is dead. Resolution order: explicit `--owner-pid`/`--owner-process-start`, then the runner-provided `GROUNDWORK_VALIDATION_ANCHOR_PID` + `GROUNDWORK_VALIDATION_ANCHOR_START` environment pair (the runner passes its own identity to its validate-phase children — public process identity only, never the capability), then a bounded walk to the nearest non-shell ancestor (the harness process for an interactive session; shells and wrappers like `env`/`nohup` are skipped; the ancestor's executable name is recorded alongside its PID/start). A worker that resolves no anchor (fully detached spawn) records none. Three rules follow from the anchor and activity timestamps:
  - A still-beating worker whose recorded anchor is **provably dead** (identity mismatch or process gone — foreign hosts and malformed records are never probed) is an **orphan**: the session is treated as stale immediately, fresh beat notwithstanding, in both the lock's takeover view and the resume gate. The lease follows the owning session, not the loop it spawned. The worker itself self-stops after two consecutive dead-anchor beats (`heartbeat.stopReason: "owner-gone"`, loop exit 0), so a leaked loop converts itself into a stale session within two beat intervals — no waiting out the 2 h window, no killing.
  - A still-beating worker with no orchestrator activity (`lastActivityAt`) for the idle ceiling (`GROUNDWORK_VALIDATION_IDLE_MS`, default 60 min) is treated as stale immediately and self-stops on its next beat (`heartbeat.stopReason: "idle-timeout"`, loop exit 0). This prevents leaked loops from beating indefinitely under persistent multi-session host daemons whose PID outlives individual chat turns.
  - When an `ancestry` anchor belongs to a **shared multi-session host daemon** (known persistent host daemon or an ancestor PID observed serving distinct harness session IDs) or matches the calling chat's own session ID, the resume gate treats it as a **soft standdown** (`heartbeat-shared-daemon` / `heartbeat-same-session`) that `--take-over` resolves by stopping the leaked heartbeat via `task-resume.js stop-heartbeat` (delegating to `heartbeat-stop` with the persisted capability file) before reopening.
  - Re-registering after an orderly stop is how a resumed session restarts its worker: a stop is not terminal, the same epoch and capability authenticate the re-register, and the new registration replaces the worker identity, the anchor, `lastActivityAt`, and the stop fields.


- **Takeover:** a stale owner (no fresh heartbeat, grace expired) is reclaimed by simply opening again — under the slot lock the claimant revalidates staleness, mints epoch+1 with a fresh capability, and revokes the old one. An old worker or orchestrator holding the previous capability can no longer write. A stale `fixer-inflight` session is recovered as `fixer-prepared` for the successor.
- **Redaction:** the token never appears in state JSON, status output, reporter events, error text, or diagnostics. Runner mode persists its continuity capability only in a private `runner-capability.json` (mode 0600) beside the slot — never in reporter artifacts.
- **Runner/manual arbitration:** the runner's project lease does not authorize validation mutation. A live manual session blocks runner continuation (`open --runner-mode` is refused, nothing is stolen); runner continuation resumes through its retained capability; a provably stale manual owner is reclaimed and the runner then starts its own heartbeat worker.
- **No live-owner override:** `abandon --force` cannot remove a live v2 owner (fresh heartbeat or startup grace). Its documented legacy scope is wedged/unreadable slots and version-1 state after user-confirmed quiescence. Abandon revalidates the pointer immediately before unlinking, so a successor session published mid-abandon survives.

## Version boundary

Completed version-1 sessions remain replayable read-only. An incomplete version-1 session is rejected — never silently adopted in place — with recovery through `abandon --force` (documented legacy scope) or the documented quiescent migration. Old unsafe records are preserved on disk for inspection; nothing is rewritten during rollout.

## Identity and opening

Open the session before gates, reviewer dispatch, or artifact creation:

```text
validation-session.js open --repo-root <repo> --project-root <project> --worktree <worktree> --task-id <TASK-NNN|manual-validation> --branch <branch> --base-head <sha> --protocol-version 1 [--runner-mode] [--resume-run <run_id> --capability-file <file>]  # resume: authenticate with the capability_file a prior open returned
```

The JSON result supplies `run_id`, `run_dir`, `findings_dir`, `stage`, `iteration`, `coordinator_file`, `capability_file` (the non-secret path to the persisted capability; runner mode instead keeps its private store), and optional recovery/completion data. A runner invocation uses `--runner-mode`; an interactive invocation does not.

Handle its status exactly:

- `created`: freeze the baseline, start the heartbeat worker, and start the one comprehensive audit.
- `resumed`: your capability was accepted; restart the heartbeat worker (if it is not already running) and continue from the recorded stage.
- `reclaimed`: the previous owner was provably stale; you hold a successor capability and epoch. Restart the heartbeat worker before continuing.
- `recovered`: confirm the old fixer is no longer running, preserve the current worktree, load the recorded envelope, and rerun the interrupted fixer named by `recovery.action`.
- `completed`: replay the stored metrics and action/commit receipt. Do not invoke gates, reviewers, or a fixer again.

Do not restart the initial audit after `created`. A resumed closure session retains the frozen baseline, finding ledger, carried approvals, and closure-review scope from its coordinator file.

## Durable stages

| Stage | Durable meaning | Resume action |
|---|---|---|
| `initial-audit-pending` | No complete comprehensive reviewer batch is recorded | Run the initial gate/reviewer batch |
| `review-batch-complete` | All assigned artifacts for the iteration were validated and the semantic ledger was checkpointed | Aggregate the recorded batch; fix or complete |
| `fixer-prepared` | A prior `fixer-inflight` process ended without a validated result | Preserve current changes and rerun the same repair envelope |
| `fixer-inflight` | The repair envelope is recorded, but no validated result was adopted | Confirm the old fixer ended, then resume the same repair |
| `fixer-result-ready` | The fixer-result schema and artifacts were validated | Run the required gate barrier |
| `gates-complete` | Post-fix required gates passed | Run only impacted closure reviewers |
| `validated` | Metrics and runner action/commit receipt are final | Replay completion |

An interrupted reviewer batch has no completed checkpoint. Rerun only the exact pending batch for that stage and iteration, reusing its assigned artifact names. Existing files are evidence, not completion, until the coordinator validates every assigned artifact and checkpoints the batch.

## Coordinator checkpoint

After every fully validated reviewer batch, write `coordinator-iter<N>.json` directly inside `run_dir`:

```json
{
  "iteration": 3,
  "review_mode": "closure-review",
  "validation_baseline": {"task":"TASK-075","base_sha":"...","scope":["..."]},
  "finding_ledger": [],
  "carried_approvals": [],
  "disturbed_invariants": [],
  "fixed_ids": [],
  "findings_skipped": [],
  "active_reviewers": [],
  "latest_manifest": "fixer-manifest-iter3.json"
}
```

Checkpoint only these transitions:

```text
initial-audit-pending -> review-batch-complete
fixer-result-ready    -> review-batch-complete  # an in-scope gate failed and became a repair batch
fixer-result-ready    -> gates-complete
gates-complete        -> review-batch-complete
```

Use:

```text
validation-session.js checkpoint --run-dir <run_dir> --expected-stage <stage> --next-stage <stage> --iteration <N> --coordinator-file <absolute-direct-child-path> --capability-file <file>
```

The coordinator file is the compact restart contract. It must contain semantic closure records, not only finding IDs.

## Incidental failures and pending decisions

Retain the failed command/assertion, evidence, causal assessment (task-related, setup, unrelated or uncertain), diagnostic checks already performed, remaining independent work and the specific pending user decision in the existing coordinator-owned notes/state artifact and gate receipts. Do not invent reviewer finding IDs for external gate failures. A passing rerun alone does not establish unrelatedness.

On resume or delegation, continue from that record without repeating the bounded diagnostic batch or starting broader investigation merely because the session changed. Use the existing incomplete-result handling when a decision is needed. Keep implementation readiness, validation status and publication status distinct; an unresolved publication constraint does not authorize unrelated repair.

This is a record-keeping instruction, not a new helper-enforced permission system. It adds no session stage, schema requirement, counter or separate tracking file. Do not edit helper-owned session state or checkpoint a failed gate as `gates-complete`.

## Unrelated-failure modes and waiver receipts

The validate skill's `--on-unrelated-failure <mode>` flag (`stop-and-ask` default, `expand-and-fix`, `ignore-and-merge`) selects the disposition for a gate failure that the bounded diagnostic assessed confidently **Unrelated** — attributable to file paths outside the selected project root. Uncertain, task-related, and setup-broken assessments are never eligible and keep their existing rows' behavior.

- `stop-and-ask` keeps the existing flow: pending decision retained, `Validation INCOMPLETE` with the publication constraint.
- `expand-and-fix` records the flag value as standing authorization for one expanded repair envelope per unrelated failure (marked `authorization: on-unrelated-failure=expand-and-fix`, scope limited to the failing external surface). The envelope follows the normal fixer transaction below.
- `ignore-and-merge` records one waiver receipt per waived gate in the coordinator-owned record before the run may continue past the gate.

A waiver receipt is a coordinator-owned record entry (in the coordinator file or gate receipts, not helper-owned session state) shaped:

```json
{"type":"gate-waiver","gate":"<kebab-gate>","failed_command":"<command>","evidence":"<one-line failure evidence>","assessment":"unrelated","outside_project_root":"<project root the failure is outside of>","authorized_by":"--on-unrelated-failure ignore-and-merge"}
```

A **waived** gate — a failed gate with a recorded waiver receipt — may transition the session toward `gates-complete` alongside the passing gates; a failed-but-not-waived gate still may not, and the helper's stage rules are unchanged. Waiver receipts are why the terminal result may be `Validation PASSED-WITH-WAIVERS` instead of `PASSED`; a waived gate is never reported as passed, and the finalizer accepting a waived-pass tree must find these receipts in the session record. This extends the record-keeping rule above with the same constraint: no new session stage, schema field, counter, or separate tracking file.

## Fixer transaction

Write `repair-envelope-iter<N>.json` directly inside `run_dir`, then record the semantic `fixer-inflight` transition before spawning the fixer:

```text
validation-session.js begin-fixer --run-dir <run_dir> --iteration <N> --envelope-file <absolute-direct-child-path> --capability-file <file>
```

After the normal fixer-result validator accepts `fixer-result-iter<N>.json`, record that result:

```text
validation-session.js complete-fixer --run-dir <run_dir> --iteration <N> --result-file <absolute-direct-child-path> --capability-file <file>
```

If execution stops in `fixer-inflight`, partial changes are never treated as a completed result. After confirming the prior fixer process ended, reopening with your capability changes the stage to `fixer-prepared` and reruns the same envelope against the preserved current worktree. The replacement fixer must reconcile any partial implementation idempotently.

Never spawn a replacement fixer while the prior fixer process may still be live. Runner mode relies on the runner's exclusive project lease plus its retained validation capability; manual mode requires explicit confirmation.

## Completion

After approval, required gates, and unworked-finding persistence are complete, record the exact reusable result (this also marks ownership terminal, which stops the heartbeat worker):

```text
validation-session.js complete --run-dir <run_dir> --expected-stage review-batch-complete --iterations <N> --fixed <M> --unworked <K> --action <commit|none> --capability-file <file> [--commit-subject <subject> --commit-body <body>]
```

Retain the session directory. A completed session is intentionally replayable; cleanup is eventual maintenance, not part of validation correctness.
