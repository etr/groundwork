---
name: groundwork-validate
description: Use when implementation is complete - runs multi-agent verification with baseline-determined repair and causal closure review. Optional flags - --noninteractive returns Validation INCOMPLETE instead of asking; --on-unrelated-failure stop-and-ask|expand-and-fix|ignore-and-merge - how validation treats gate failures unrelated to the active project (default stop-and-ask).
---
## Portable Project Context

Before interpreting project-context placeholders in this workflow:

1. Resolve the directory containing this `SKILL.md`.
2. Run `node <skill-directory>/scripts/project-context-cli.js resolve --harness zcode` from the repository working directory.
3. Use the returned JSON values as the exact bindings for `{{project_name}}`, `{{project_root}}`, `{{specs_dir}}`, `{{plans_dir}}`, `{{debug_dir}}`, and `{{research_dir}}` everywhere below.
4. If `selection_required` is true, follow the `groundwork-select-project` workflow, then resolve again.


# Validation Loop Skill

Autonomous verification that performs one comprehensive audit, applies every repair determined by the declared requirements, and closes those repairs without silently restarting discovery.

## Explicit Project Input

If arguments include `--project <name>`, resolve that project directly from the repository's `.groundwork.yml` for this invocation. Treat it as authoritative; do not depend on or change persisted project selection. In runner mode, `GROUNDWORK_PROJECT` and `GROUNDWORK_PROJECT_ROOT` provide the same invocation-local selection.

## Noninteractive Invocation

If arguments include `--noninteractive`, skip the model recommendation and never call `Ask the user`. Preserve normal non-runner result and commit behavior. When user input would otherwise be required, persist unexecuted findings, preserve the durable session, and return `Validation INCOMPLETE ({N} iter, reason: <reason>)`. Do not restart validation.

## Unrelated-failure Policy

If arguments include `--on-unrelated-failure <mode>`, that mode governs incidental gate failures assessed confidently **Unrelated** to the task (see "Incidental Check Failures"). `mode` is exactly one of:

- `stop-and-ask` (default, also when the flag is absent): record evidence, finish independent work, return `Validation INCOMPLETE` with the publication constraint — current behavior.
- `expand-and-fix`: standing user authorization to repair the unrelated failure beyond the frozen baseline (see the policy table below).
- `ignore-and-merge`: record a waiver receipt and continue to the waived pass result without repairing (see the policy table below).

An invalid mode value → stop with a usage error before opening the session.

**Scope of eligibility:** only failures confidently assessed `Unrelated` by the existing bounded diagnostic — i.e. the failing surface is attributable to file paths outside the selected project root resolved in the session prologue (`--project-root`, from `.groundwork.yml`). An `Uncertain` assessment is never eligible: regardless of mode it keeps the existing uncertain row's behavior (stop investigating, finish independent work, surface the pending decision), and in `ignore-and-merge`/`expand-and-fix` mode the run then ends with the `stop-and-ask` outcome (`Validation INCOMPLETE`). Task-related failures and setup failures are never eligible in any mode.

The flag does not apply in runner mode: `GROUNDWORK_RUNNER_MODE=true` keeps the unchanged failure path (`RESULT: FAILURE`), because the runner owns publication decisions.

## Runner Mode

If session context contains `GROUNDWORK_RUNNER_MODE=true`:

- Skip the model recommendation pre-flight and do not call `Ask the user`.
- Use the supplied `base_sha` for the complete task diff.
- If validation needs user input or cannot converge, return `RESULT: FAILURE | <reason>` instead of pausing. The runner preserves the worktree.
- After every reviewer approves, leave all validation fixes and persisted validation artifacts in the task worktree for the runner to commit. Do not stage, commit, amend, or rebase.
- End with the versioned JSON `RESULT: VALIDATED` receipt bound to the exact runner token and task identity. Propose an expressive commit subject and body when changes remain.

### Runner Progress Protocol

In runner mode, emit exact single-line semantic markers as the work advances. The runner accepts only this versioned schema; ordinary prose never changes durable status.

```text
GROUNDWORK_RUNNER_EVENT {"v":1,"type":"validation.stage","iteration":1,"stage":"project gates"}
GROUNDWORK_RUNNER_EVENT {"v":1,"type":"gate.finished","gate":"unit-tests","outcome":"pass","summary":"134 passed"}
GROUNDWORK_RUNNER_EVENT {"v":1,"type":"repair.finished","iteration":1,"fixed":3,"files":2,"deferred":0}
GROUNDWORK_RUNNER_EVENT {"v":1,"type":"next","text":"launch closure review"}
```

- Emit `validation.stage` immediately before `project gates`, `review batch`, `repair`, `closure review`, and `persistence` work. Iterations start at 1.
- Emit `gate.finished` immediately after every named project gate. Use a lowercase kebab-case `gate`; `outcome` is exactly `pass`, `task_fail`, `baseline_fail`, or `skipped`; optional `summary` is one bounded evidence sentence without a newline.
- Classify a failure by the *Incidental Check Failures* assessment: `task_fail` when the task's change or its own project could have caused it, or the assessment is uncertain; `baseline_fail` only when it is confidently `Unrelated`.
- Emit `repair.finished` only after the accepted fixer result is durable. Counts are non-negative integers.
- Emit `next` only when the next transition is known. Keep `text` under 200 characters and free of newlines.
- Never claim a marker before its underlying action completes. Do not place paths, prompts, findings, secrets, or credentials in markers.

## Pre-flight: Model Recommendation

**Your current effort level is `{{effort_level}}`.** Skip this step silently if effort is `high`, `xhigh`, or `max` (the scale is `low` < `medium` < `high` < `xhigh` < `max`, so `xhigh` and `max` are already above `high`). Otherwise ask via `Ask the user` (header "Model check"; options "Continue anyway" / "Cancel — I'll switch first"):

> "Do you want to switch? Fix loop management and domain spillover judgment across the reviewer agents benefits from consistent reasoning.
>
> Recommended: GLM with reasoning at max.
>
> To switch: cancel, raise the reasoning effort to max in the model settings (and switch to GLM in the model picker if you are on GLM-Flash), then re-invoke this skill."

If the user selects "Cancel — I'll switch first": output the switching commands and stop. Do not proceed with the skill. Ask once per conversation: a skill invoked by another skill skips this step when the recommendation was already shown. In a non-interactive run (`--noninteractive`, `GROUNDWORK_RUNNER_MODE=true`, or `GROUNDWORK_BATCH_MODE=true`), skip the prompt and continue on the current model.

## Hard Rule

You MUST NOT modify source files yourself during this loop. All fixes go through the `validation-fixer` sub-task. Allowed orchestrator writes: coordinator-owned artifacts inside the durable `findings_dir`, state transitions through `lib/validation-session.js`, and `lib/persist-unworked-findings.js` in step 5.5. Never edit helper-owned `.validation-session.json` or `active.json` directly. Zero `Edit`/`Write`/`NotebookEdit`/`sed -i`/`tee`/redirect calls on anything else. In runner mode, do not stage or commit after step 5.5; the runner records the approved tree. No exceptions — even one-character cosmetic fixes go through the sub-task. **Why:** this skill exists to keep fix work out of the orchestrator's context window; direct edits burn the budget saved by dispatching the reviewers and pollute the next iteration's context with diff details.

## Validation State Model

Read `<skill-directory>/references/validation-review-protocol.md` and `<skill-directory>/references/validation-session-protocol.md`. Preserve one frozen validation baseline through the run and across process restarts. The baseline freezes required behavior and review scope, not implementation shape.

```
INITIAL_AUDIT → BASELINE-COMPATIBLE_FIX → CLOSURE_REVIEW → PASS
```

- `review_mode: initial-audit` grants comprehensive discovery authority once for the frozen baseline.
- `review_mode: closure-review` grants only causal repair-verification authority.
- A repair is baseline-compatible when its required outcome is determined by the frozen task/spec/architecture baseline. Repair size and implementation shape do not change that: validation may authorize a substantial refactor or reimplementation when the baseline requires it.
- A concrete `initial-audit-miss` found incidentally during closure may enter the same finding ledger when it violates the frozen baseline and meets the reviewer's normal blocking threshold. Fix it and re-review only affected invariants; never restart the initial audit.
- An incidental initial-audit miss must name the violated baseline requirement, concrete failure evidence, and blocking consequence under the normal severity rules. It never authorizes searching unchanged code for more findings or replacing a settled design with a preferred alternative.
- Actionable `scope-expansion` observations are persisted as unworked findings and do not enter the fixer loop.
- Apply the shared review protocol's verification-scope boundary before adding blocking checks or building tools. For missing shared verification infrastructure outside the authorized task, record a separately owned blocked dependency or ownership-triage action. The required check remains incomplete; do not silently create a general framework or waive the gate.

## Incidental Check Failures

A failed gate is evidence, not permission to repair its entire owning subsystem. Inspect what the assertion proves and whether the task can affect it. If needed, use one bounded diagnostic batch with a specific causal question and stopping condition; do not start a full baseline suite or repeatedly retry broad suites to resolve an incidental failure without user authorization. A passing rerun establishes intermittency, not independence from the task.

| Assessment | Action |
|---|---|
| Caused by the task, or repair required by its accepted baseline | Carry it into the next repair envelope as a gate entry (step 4.2), run it through the fixer transaction, and re-run the gate as closure evidence (step 4.4) |
| Required execution setup is broken | Correct supported setup through its owner and repeat affected checks; preserve the failed receipt |
| Unrelated | Record evidence and continue independent, already-authorized validation work, then apply the invocation's unrelated-failure mode (see the policy table below) |
| Causality still uncertain after the bounded check | Keep the assessment uncertain, stop that investigation and continue independent, already-authorized validation work; never eligible for the unrelated-failure modes |

**Unrelated-failure mode actions** (from `--on-unrelated-failure`; default `stop-and-ask`):

| Mode | Action after the confident Unrelated assessment |
|---|---|
| `stop-and-ask` | Current behavior: finish independent work, then return `Validation INCOMPLETE` with the publication constraint |
| `expand-and-fix` | Build an expanded repair envelope for the unrelated failure — scope limited to the failing external surface and its minimal supporting changes, marked `authorization: on-unrelated-failure=expand-and-fix` — and run it through the existing `validation-fixer` sub-task (the orchestrator source-write Hard Rule still applies). Re-run the affected gates afterward as closure evidence. Repairs land in the task worktree/branch so merged main is green; note the incidental fix in the final summary so the calling workflow can mention it in the merge message. If the fixer fails or stuck detection trips on the expanded repair, fall back to the `stop-and-ask` outcome (`Validation INCOMPLETE` with the original unrelated-failure evidence). |
| `ignore-and-merge` | Record a waiver receipt in the coordinator-owned session record — failed command, failure evidence, causal assessment, path attribution outside the project root, and the authorizing flag value — and continue. Never mark the waived gate as passed; when all other gates pass and reviewers approve, return the `PASSED-WITH-WAIVERS` result below instead of `Validation INCOMPLETE`. |

Required gate membership alone does not expand repair scope. Do not switch to serial full-suite reruns or make unrelated source/threshold changes to chase incidental failures. Relevant task repairs or corrected setup may invalidate covered evidence and require another affected check; delegation, a new review iteration or a restart alone does not.

Keep the failure evidence, assessment, completed diagnostics and pending decision in the existing coordinator-owned record as described in `<skill-directory>/references/validation-session-protocol.md`. Preserve valid approvals and all failed receipts. Finish independent validation work without adding new checks, then end the run according to the unrelated-failure mode: `stop-and-ask` returns `Validation INCOMPLETE` (or the existing runner failure result), identifying implementation readiness, verification limits and the publication constraint for the calling workflow; `ignore-and-merge` returns the waived pass result only after waiver receipts are recorded; `expand-and-fix` continues through repair and closure. Do not mark failed gates as passed, waive publication rules without recorded authorization, or enter another repair loop. The calling workflow finishes safe, independent task work before asking the user whether/how to address the separate issue in `stop-and-ask` mode. The orchestrator's source-write restriction still applies.

## Findings Storage

Validation agents write their full JSON reviews to per-run, per-iteration files. The orchestrator parses compact response metadata, then reads only critical/major findings from `request-changes` reviews once to create semantic repair envelopes and closure briefs. Do not load approved/minor findings or whole review narratives. The fixer and persistence helper may read the full artifacts in their isolated contexts.

**Per-run directory** (opened in step 1 and retained across restarts):
```
findings_dir = <the findings_dir returned by validation-session.js open>
```

**Per-invocation file** (one file per agent per iteration):
```
{findings_dir}/findings-{agent_name}-iter{N}.json
```

A new file per iteration preserves history across the fix-and-retry loop, so the helper script in step 5.5 can collect unexecuted findings from every iteration.

**Full review file format** (written by each agent to its `findings_file`):
```json
{
  "agent": "code-quality-reviewer",
  "iteration": 1,
  "review_mode": "initial-audit",
  "summary": "One-sentence assessment",
  "score": 85,
  "verdict": "approve",
  "findings": [
    {"id": 1, "severity": "major", "category": "...", "file": "...", "line": 42, "finding": "...", "recommendation": "...", "disposition": "actionable"},
    {"id": 2, "severity": "minor", "category": "...", "file": "...", "line": 10, "finding": "...", "recommendation": "...", "disposition": "actionable"}
  ]
}
```

Every finding carries a `disposition`: `"actionable"` while it demands work, or the closure outcome (`"resolved"`, `"approved"`, `"fixed"`, `"closure-observation"`) once it no longer does. A prior finding you re-checked and found already addressed is `"resolved"` (or `"closure-observation"` when it never demanded work) — never re-listed as actionable. The unworked-findings report persists only actionable items: fixed IDs and every closed disposition are dropped, so a stale "resolved" entry must not survive into the ledger.

Disposition is a reviewer claim, not independent evidence of closure. The coordinator confirms closed claims against prior finding records, repair evidence, and the frozen baseline before accepting them into the semantic ledger or persisting unworked findings. Reconcile any unsupported claim with the reviewer. Counts include all records; only actionable critical/major records may enter fixer scope. Missing disposition is accepted only for legacy artifacts without `review_mode`, and means actionable.

The **stable global ID** of a finding is `{agent_name}-iter{N}-{id}` (e.g. `code-quality-reviewer-iter1-2`). Use these IDs anywhere you need to reference a finding across iterations (fix-agent prompts, stuck detection, unworked_review_issues).

**Compact agent response** (single JSON line returned by each agent):
```json
{"verdict":"approve","score":85,"summary":"One-sentence assessment","findings_file":"<run_dir>/findings-code-quality-reviewer-iter1.json","counts":{"critical":0,"major":1,"minor":1}}
```

This is the only thing the orchestrator parses from conversational responses. Semantic finding data comes from the coordinator-assigned artifact, never from reviewer prose.

After each reviewer batch, prepare the manifest from only the coordinator-assigned basenames:

```bash
node <skill-directory>/scripts/validate-fixer-result.js --findings-dir "<findings_dir>" --manifest "fixer-manifest-iter<N>.json" --prepare-manifest --review-files "<comma-separated coordinator-assigned basenames>"
```

The helper derives metadata and counts, validates the batch, and writes the manifest atomically. Compare its returned metadata with the compact reviewer responses. Do not hand-assemble the manifest or discover additional files by globbing.

## Prerequisites

Before invoking this skill, ensure:
- Implementation is complete
- Tests pass
- Changes are ready for review

## Step 0: Resolve Project Context

1. **Monorepo check:** Does `.groundwork.yml` exist at the repo root?
   - If yes → Is `{{project_name}}` non-empty?
     - If empty → Follow the groundwork-select-project workflow steps to select a project, then restart this skill.
     - If set → Project is `{{project_name}}`, specs at `{{specs_dir}}/`.
   - If no → Continue (single-project repo).
2. **CWD mismatch check (monorepo only):** skip it when the project was just selected or the invocation carried an explicit `--project`.
   - Compare CWD against the project paths in `.groundwork.yml`: the repo root or the selected project's path → fine, proceed; no project's path → proceed without warning (shared directory).
   - A different project's path → with `--noninteractive`, keep the selected project and continue; otherwise warn via `Ask the user`:
     > "You're working from `<cwd>` (inside **[cwd-project]**), but the selected Groundwork project is **[selected-project]** (`[selected-project-path]/`). What would you like to do?"
     > - "Switch to [cwd-project]"
     > - "Stay with [selected-project]"
     If the user switches, Follow the groundwork-select-project workflow steps.
3. Proceed with the resolved project context.

## Workflow

### 1. Gather Context

**Durable session prologue (run FIRST in this step):** Resolve the repository/worktree root, selected project root, task ID, current branch, and frozen base SHA. In runner mode use the supplied `base_sha` and add `--runner-mode`; otherwise use the merge base for the change being validated. Then open the session before running gates or launching agents:

```bash
node <skill-directory>/scripts/validation-session.js open \
  --repo-root "<repo_root>" \
  --project-root "<project_root>" \
  --worktree "<worktree_root>" \
  --task-id "<TASK-NNN|manual-validation>" \
  --branch "<branch>" \
  --base-head "<base_sha>" \
  --protocol-version 1 \
  <optional --runner-mode> \
  <optional --resume-run "<run_id>" --capability-file "<capability_file>" — resume from the capability file a prior open persisted (the non-secret `capability_file` path in its result). Include both on every re-open within this validation. The capability never appears on the command line, in the environment, in the transcript, or in session state. In runner mode, the phase prompt supplies RESUME VALIDATION SESSION=<run_id> (environment GROUNDWORK_VALIDATION_RUN_ID): pass that value here verbatim; the runner's retained capability is applied automatically>
```

Parse only the returned one-line JSON. Save `run_id`, `run_dir`, `findings_dir`, `stage`, `iteration`, `coordinator_file`, and `capability_file` (the non-secret path to the persisted capability, returned by `created`, `resumed`, and `reclaimed`; there is never an `owner_token` to save — the raw token exists only inside its 0600 file).

**Capability handling:** every `open` persists the bearer capability itself to an owner-only (0600) file beside the run directory — `manual-capability-<run_id>.json` for manual runs, the runner's `runner-capability.json` in runner mode — and returns its NON-SECRET path as `capability_file`. The raw token never appears on stdout, argv, the environment, the transcript, or durable session state (which stores only its digest); both file shapes are accepted by `--capability-file`. Save that literal `capability_file` path and pass `--capability-file "<capability_file>"` to every mutating command, including heartbeat-loop/stop and every re-open with `--resume-run` (a resumed or reclaimed open refreshes the same file and returns it again). If the file is lost, the session cannot be mutated until its heartbeat is provably stale; re-open then to reclaim a successor capability.

**Heartbeat worker (start immediately after a successful open):** the session's liveness is this worker, not your process. Run it in the background for the whole validation and stop it in every exit path (completion, failure, or trap) — both commands authenticate through the capability file returned by `open`:

```bash
node <skill-directory>/scripts/validation-session.js heartbeat-loop \
  --run-dir "<run_dir>" --capability-file "<capability_file>" &
# on completion or failure:
node <skill-directory>/scripts/validation-session.js heartbeat-stop \
  --run-dir "<run_dir>" --capability-file "<capability_file>"
```

The worker records its own process identity, an **owner anchor** (the process whose death means this session is dead — your harness process here, or the runner in runner mode injected through the environment), best-effort harness session ID, and an orchestrator-activity timestamp (`lastActivityAt`, refreshed only by real transitions like `open`, `checkpoint`, `begin-fixer`, `complete-fixer`, or explicit `heartbeat-beat`). It anchors automatically; nothing extra to pass. If the anchor dies, the worker self-stops (`owner-gone`) within two beats; if no orchestrator transition happens within the idle ceiling (default 60 min, `GROUNDWORK_VALIDATION_IDLE_MS`), it self-stops (`idle-timeout`) so a leaked loop under a persistent multi-session host daemon cannot wedge the slot forever. The resume gate reports dead-anchor and idle-expired workers as `heartbeat-orphaned` / `heartbeat-idle` (no standdown, reclaim immediately) and shared-daemon or same-session workers as soft standdowns overridable with `--take-over`.

- `created`: initialize iteration 1, freeze the baseline, start the heartbeat worker, and run the initial audit.
- `resumed`: your capability was accepted. Restart the heartbeat worker if it is not running, read the recorded coordinator file, and continue from its recorded stage. Do not restart the initial audit or discard carried approvals.
- `reclaimed`: the prior owner was provably stale and you now hold a successor capability and epoch. Start the heartbeat worker before continuing.
- `recovered`: confirm the prior fixer is no longer running, preserve the current worktree, read the recorded repair envelope, and rerun it. A `fixer-prepared` session resumes the same fixer scope without worktree comparison or restoration.
- `completed`: replay the stored validation metrics and exact action/commit receipt, emit the normal final result, and stop without gates, reviewers, or fixers.

**Ownership refusal:** if `open` fails with "already active", another orchestration holds a live session for this task/branch. Do not work around it: report `RESULT: FAILURE` with the helper's message (it names the holder's heartbeat and the exact `abandon --force` command). Only run `abandon --force` when the user confirms the session is dead — and note that a live owner (fresh heartbeat or startup grace) can never be force-abandoned. If the holder session is dead but its worker leaked, stop the worker directly with `heartbeat-stop --run-dir <run_dir> --capability-file <capability_file>` (the persisted capability file beside the run directory); the session turns stale without waiting out the window and the next `open` reclaims.

An incomplete reviewer batch has no checkpoint. Rerun only the pending batch for the recorded stage and iteration, using the same assigned artifact names. You will pass `{findings_dir}/findings-{agent}-iter{N}.json` to every agent invocation and reference these files in step 4.2 and step 5.5. Retain the directory after completion.

Freeze `validation_baseline` now: task definition, original changed paths/diff, applicable specs/architecture/design paths, and declared security, compatibility, and operational assumptions. Fixer changes never expand its requirements, but may change any implementation surface needed to satisfy them.

**Project gates (before the review batch).** Run each required project gate once on the current worktree — the checks the repository itself requires of a change, as the project's own instructions name them (tests, typecheck, lint, build). Emit the runner's `project gates` stage marker first and a `gate.finished` marker after each, and record every outcome in your working notes. This first run is what makes a failure classifiable: assess each one under *Incidental Check Failures* right away. An `Unrelated` failure follows the invocation's unrelated-failure mode now; a task-caused one is carried into the first repair envelope (step 4.2) once the review batch is checkpointed. Re-run a gate later only when a repair could have affected what it covers.

**Maintain orchestrator working notes** (in your in-context working state, NOT in any spec file) of the form:

```
run_id: <durable session ID>
run_dir: <Git-common-dir>/groundwork/validation/.../groundwork-validation-<run_id>
findings_dir: <same as run_dir>
iteration_number: 1
review_mode: initial-audit
validation_baseline: <frozen baseline summary>
iterations:
  1:
    agent_files:
      code-quality-reviewer: <run_dir>/findings-code-quality-reviewer-iter1.json
      security-reviewer:     <run_dir>/findings-security-reviewer-iter1.json
      ...
    findings_fixed: []     # populated after the fix-agent runs in this iteration
    findings_skipped: []
```

Append a new iteration block each time you re-run agents in step 4.4.

**CRITICAL — Context budget**: Do NOT read file contents, full diffs, specs, or architecture docs into this orchestrating context. Collect only file paths and metadata. Agents have Read/Grep/Glob tools and will read files in their own context windows.

Collect for the agents:
- Changed file paths: in runner mode use `git diff --name-only <base_sha>`; otherwise use `git diff --name-only HEAD~1` → list of paths (keep, small)
- Diff stat: in runner mode use `git diff --stat <base_sha>`; otherwise use `git diff --stat HEAD~1` → brief change summary (lines added/removed per file)
- Test file paths: identify associated test files by convention (do NOT read them)
- Task definition (goal, action items, acceptance criteria) → keep, brief
- Specs path: path to `{{specs_dir}}/product_specs.md` or `{{specs_dir}}/product_specs/` (do NOT read contents)
- Architecture path: path to `{{specs_dir}}/architecture.md` or `{{specs_dir}}/architecture/` (do NOT read contents)
- Design system path: path to `{{specs_dir}}/design_system.md` or `{{specs_dir}}/design_system/` (do NOT read contents)

### 1.5. Determine Active Agents

Based on context gathered, skip agents whose primary review subject does not exist:

| Agent | Skip when |
|---|---|
| `design-consistency-checker` | No `design_system_path` AND no CSS/styling files in `changed_file_paths` |
| `spec-alignment-checker` | No `specs_path` found |
| `architecture-alignment-checker` | No `architecture_path` found |
| `cloud-infrastructure-reviewer` | No IaC/config files in `changed_file_paths` (detected by extension/content sniff: `*.tf`, `*.tfvars`, CloudFormation YAML/JSON, CDK sources, Bicep/ARM, Pulumi, Kubernetes manifests, Dockerfiles, `docker-compose.*`) |
| `conventions-reviewer` | No CLAUDE.md files found in the repo (`**/CLAUDE.md` via Glob) |

**Always run** regardless of context:
- `code-quality-reviewer` — always applicable to code changes
- `security-reviewer` — always applicable to code changes
- `code-simplifier` — always applicable to code changes
- `performance-reviewer` — always applicable to code changes
- `test-quality-reviewer` — always applicable to code changes
- `housekeeper` — handles missing paths gracefully, still checks task status

Record skipped agents in the aggregation table with verdict `skipped` and a note explaining why.

### 2. Launch Verification Agents

**Token discipline:** Launch all agents in a single tool-use turn. Do NOT output text-only turns while waiting for agents to return — each turn re-reads the full context window. Aggregate results silently and output ONE summary after all agents complete. The same applies to re-validation rounds in Step 4.

On the same assistant turn as each launch batch, immediately before the Agent tool calls, emit exactly one compact progress marker. Include only agents active in this iteration, in launch order; omit skipped and carry-forward agents:

```text
GROUNDWORK_VALIDATION_PROGRESS {"iteration":1,"status":"launched","agents":["code-quality-reviewer","security-reviewer"]}
```

Substitute the current iteration and complete active-agent list. Do not add paths, prompts, findings, summaries, or counts to this marker. Emit it for the initial batch and every re-validation batch.

Use Agent tool to launch all agents in parallel:

| Agent (`sub-task_type`) | Context to Provide |
|-------------------------|-------------------|
| `the code-quality-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `test_file_paths` |
| `the test-quality-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `test_file_paths` |
| `the security-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition` |
| `the spec-alignment-checker agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `specs_path` |
| `the architecture-alignment-checker agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `architecture_path` |
| `the code-simplifier agent` | `changed_file_paths`, `diff_stat`, `task_definition` |
| `the housekeeper agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `task_status`, `specs_path`, `architecture_path`, `design_system_path` |
| `the performance-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition` |
| `the design-consistency-checker agent` | `changed_file_paths`, `diff_stat`, `design_system_path` |
| `the cloud-infrastructure-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition`, `architecture_path` |
| `the conventions-reviewer agent` | `changed_file_paths`, `diff_stat`, `task_definition` |

**Each agent prompt MUST include all of the following lines** (in addition to the agent-specific context above):

```
review_mode: initial-audit
findings_file: {findings_dir}/findings-{agent_name}-iter{iteration_number}.json
agent_name: {agent_name}
iteration: {iteration_number}
```

Substitute `{agent_name}` with the agent's short name (`code-quality-reviewer`, `security-reviewer`, etc.), `{iteration_number}` with the current iteration number, and `{findings_dir}` with the path you saved in step 1. Record the resulting `findings_file` path in your iteration tracking notes (see step 1) — you will need it in step 4.2 and step 5.5.

Also include the frozen `validation_baseline` and: "Read and follow the shared validation review protocol. This is the single comprehensive discovery pass: examine every question within your declared domain now. Use the Read tool to examine the supplied paths. Write your full review JSON to `findings_file`, then return ONLY the compact one-line JSON response. Do not print findings inline."

**Each agent's compact response is a single JSON line** in this exact shape:

```json
{"verdict":"approve","score":85,"summary":"One-sentence assessment","findings_file":"<run_dir>/findings-code-quality-reviewer-iter1.json","counts":{"critical":0,"major":1,"minor":2}}
```

The full review (including the `findings[]` array) lives only in the file at `findings_file`. Do not parse or expect the array in the agent's response.

### 3. Aggregate Results

Parse each agent's compact one-line JSON response. Read `verdict`, `score`, `summary`, severity counts, `findings_file`, and `cleared_invariants`; keep each reviewer's list beside its aggregation row, because it decides who re-runs after a repair. For each `request-changes` review, read only its critical/major finding objects once. Normalize each into a closure record containing its global ID, invariant, evidence, affected surface, and required outcome. Do not load minor or approved finding bodies.

Before the human-readable iteration summary, emit exactly one completion marker. Include every active agent from this iteration in launch order with only its parsed verdict:

```text
GROUNDWORK_VALIDATION_PROGRESS {"iteration":1,"status":"completed","agents":[{"name":"code-quality-reviewer","verdict":"approve"},{"name":"security-reviewer","verdict":"request-changes"}]}
```

Allowed verdicts are `approve`, `request-changes`, and `skipped`. Do not add scores, counts, paths, summaries, or findings. Emit this marker for every iteration.

Emit one line summarizing this iteration's active agents (skip carry-forward agents):

```
Iter {N}: {active_count} agents — {approve_count} approve / {changes_count} request-changes
({agent: Xc/Ym} for agents with non-zero critical+major, comma-separated; omit clean agents)
```

Then update your iteration tracking notes with each findings path and the compact closure records. The coordinator owns this semantic ledger; IDs alone are not sufficient for fixing or closure review.

After every assigned findings artifact in the batch is complete and validated, use the Write tool to create `{run_dir}/coordinator-iter{N}.json` with this restart contract:

```json
{
  "iteration": 1,
  "review_mode": "initial-audit",
  "validation_baseline": {"task":"<task>","base_sha":"<sha>","scope":["<path>"]},
  "finding_ledger": [],
  "carried_approvals": [],
  "disturbed_invariants": [],
  "fixed_ids": [],
  "findings_skipped": [],
  "active_reviewers": [],
  "latest_manifest": null
}
```

Populate the arrays with the complete compact semantic state needed to resume; do not store only IDs where closure requires invariant/evidence/outcome. For the initial batch checkpoint `initial-audit-pending -> review-batch-complete`. For a post-fix closure batch checkpoint `gates-complete -> review-batch-complete`. When a post-fix gate fails in scope, checkpoint `fixer-result-ready -> review-batch-complete` instead — the failure becomes the next repair batch — and never record a failed gate as `gates-complete`:

```bash
node <skill-directory>/scripts/validation-session.js checkpoint \
  --run-dir "<run_dir>" \
  --expected-stage "<initial-audit-pending|gates-complete>" \
  --next-stage "review-batch-complete" \
  --iteration "<N>" \
  --coordinator-file "<run_dir>/coordinator-iter<N>.json" \
  --capability-file "<capability_file>"
```

Only this successful checkpoint makes the reviewer batch durable. If execution stops earlier, rerun that exact pending batch on resume.

### 4. Autonomous Fix-and-Retry Loop

Continue until every valid baseline finding is closed and all impacted reviewers approve the same unchanged state. Repairs may be structurally large when the frozen baseline determines their outcome.

**On any `request-changes` verdict:**

1. **Log Iteration** — emit one line: `Iter {N}: fixing {X} issues`

2. **Adjudicate and Spawn Fix Agent** — Build a repair envelope for every blocking closure record before spawning the fixer:

   ```json
   {
     "iteration": 1,
     "repairs": [{
       "finding_id": "<global-id>",
       "invariant": "<exact behavior that must hold>",
       "evidence": "<why the finding is valid>",
       "authorized_change": "<scoped outcome and expected implementation surfaces>",
       "preserve": ["<contracts and cleared behavior that must remain unchanged>"],
       "forbidden": ["<requirements or outcomes outside the frozen baseline>"],
       "verification": ["<specific regression evidence and relevant gates>"],
       "stop": "<condition after which no further improvement is authorized>"
     }]
   }
   ```

   If a finding contradicts or expands the frozen baseline, do not send it to the fixer; reject or persist it according to the review protocol. If the baseline is genuinely missing or contradictory, use the existing user-clarification/failure path. A task-caused gate failure rides in the same envelope as an entry with `"gate": "<kebab-gate>"` in place of `finding_id` and the same fields; it has no reviewer finding, so the fixer records it only in `files_touched` and `contracts_changed`. Otherwise write the envelope as `{run_dir}/repair-envelope-iter{N}.json`. Before spawning the validation-fixer, record the durable semantic transition to `fixer-inflight`:

   ```bash
   node <skill-directory>/scripts/validation-session.js begin-fixer \
     --run-dir "<run_dir>" \
     --iteration "<N>" \
     --envelope-file "<run_dir>/repair-envelope-iter<N>.json" \
     --capability-file "<capability_file>"
   ```

   Then spawn the fixer, even when the repair requires substantial restructuring. Do not ask the fixer to discover its own scope.

> Spawn the `validation-fixer` agent for **Fix validation findings (iteration N)** in a fresh context window with this task:
>
> Working directory: [path]
> Iteration: N
>
> FINDINGS FILES:
> - [path to findings-<agent>-iter<N>.json]
> - [path to findings-<other-agent>-iter<N>.json]
>
> REPAIR ENVELOPE:
> [coordinator-authored envelopes]
>
> RESULT FILE:
> fixer_result_file: <run_dir>/fixer-result-iter<N>.json
>
> Classify scope before mutation. Apply every baseline-compatible repair, regardless of size. Write the result file before your last line — every requested finding either fixed or classified, a repair claim for every fixed ID, the contracts changed — keep the RESULT line consistent with it, and return semantic repair claims for every fixed ID.


3. **Parse Fix Agent Result** — require global IDs plus semantic repair claims (`root_cause`, `change`, `evidence`, `contracts_changed`):
   - `RESULT: FIXED ...` → proceed when every fixed ID has a repair claim
   - `RESULT: PARTIAL ...` → record fixes and classified skips; ask for clarification only when the frozen requirements genuinely do not determine an outcome
   - `RESULT: FAILURE | [reason]` → log the failure reason; in runner mode, return `RESULT: FAILURE` immediately; with `--noninteractive`, return `Validation INCOMPLETE`; otherwise escalate to user via `Ask the user`
   - No parseable result → treat as failure; in runner mode, return `RESULT: FAILURE` immediately; with `--noninteractive`, return `Validation INCOMPLETE`; otherwise escalate to user

   Record both `findings_fixed` and `findings_skipped` (as global ID lists) in your iteration tracking notes under the current `iteration_number`. These are what step 5.5 uses to compute the unexecuted set.

   A conversational result is not durable completion. After the normal fixer-result validator accepts `{run_dir}/fixer-result-iter{N}.json`, record the accepted result:

   ```bash
   node <skill-directory>/scripts/validation-session.js complete-fixer \
     --run-dir "<run_dir>" \
     --iteration "<N>" \
     --result-file "<run_dir>/fixer-result-iter<N>.json" \
     --capability-file "<capability_file>"
   ```

   If the process stops before this succeeds, resume the `fixer-inflight` transaction through the recovery rules; never adopt partial source mutations as an implicit fixer result.

4. **Write Closure Brief and Re-run Impacted Agents** — Run every required post-fix project gate on the current worktree. Distinguish repair checks from final acceptance: use focused checks during repair unless the source workflow explicitly requires broader gates then. Run all mandatory final gates before publication; do not infer a new full-suite requirement merely from the review iteration number. Reuse a passing gate only while its covered source, dependencies, configuration, and environment remain unchanged. Once they pass, update the coordinator file and checkpoint the durable gate boundary:

   ```bash
   node <skill-directory>/scripts/validation-session.js checkpoint \
     --run-dir "<run_dir>" \
     --expected-stage "fixer-result-ready" \
     --next-stage "gates-complete" \
     --iteration "<N>" \
     --coordinator-file "<run_dir>/coordinator-iter<N>.json" \
     --capability-file "<capability_file>"
   ```

   Then bump `iteration_number`, set `review_mode: closure-review`, and write a coordinator-authored closure brief for each impacted reviewer:

   ```yaml
   review_mode: closure-review
   validation_baseline: <frozen baseline>
   prior_findings: [<closure records assigned to this reviewer>]
   repair_claims: [<exact claims and evidence for those findings>]
   repair_delta: <files and hunks changed by this fixer pass>
   disturbed_invariants: [<entries from this reviewer's own `cleared_invariants` that the repair delta touches>]
   verify_only: [<specific closure questions and tests>]
   closed_scope: [<unchanged or unrelated surfaces not open to discovery>]
   blocking_rule: Repair-caused blockers require origin introduced-by-fix, exposed-by-fix, or invalidated-prior-assumption plus a causal reference. A concrete initial-audit-miss inside the frozen baseline may also block. Scope expansion cannot.
   stop: Approve immediately when prior findings are closed and the repair caused no regression.
   ```

   Re-launch only reviewers that requested changes or whose cleared domain/invariants were actually disturbed by `files_touched` and the semantic repair claims. Do not automatically relaunch generic quality or simplification reviewers when their domain was not disturbed.

   **Domain spillover**: Use `files_touched` from the fix agent result to determine if a fix modified code relevant to an agent that previously approved. If so, re-run that agent too:

   | Fix touches... | Also re-run |
   |---|---|
   | Auth, crypto, input validation | security-reviewer |
   | Layer boundaries, component structure | architecture-alignment-checker |
   | CSS, design tokens, accessibility | design-consistency-checker |
   | Spec/requirement behavior | spec-alignment-checker |
   | Test files | code-quality-reviewer, test-quality-reviewer |
   | Task status, docs, spec files | housekeeper |
   | Hot paths, algorithmic changes | performance-reviewer |
   | Code structure, naming | code-simplifier |
   | IaC files, cloud config, IAM policies, Kubernetes manifests, Dockerfiles | cloud-infrastructure-reviewer |
   | CLAUDE.md files, project config | conventions-reviewer |

   Domain spillover grants closure-review authority over the disturbed surface only. It does not reopen the original branch for comprehensive review.

   For agents NOT re-run, carry forward their previous `approve` verdict and score into the aggregation table.

   Give every re-run agent a new findings path and the complete closure brief. Require `origin` and `causal_ref` on every new closure finding.

5. **Classify Closure Results**
   - Prior finding persists or a causally supported repair regression exists → return to step 4.1 with a new baseline-compatible repair envelope
   - Concrete critical/major `initial-audit-miss` inside the frozen baseline → add it to the finding ledger, fix it, and re-run only affected reviewers
   - `scope-expansion` → persist as unworked; it does not block closure
   - Repair-caused blocker without a causal reference, or any blocker based on `scope-expansion` → invalid reviewer artifact; do not fix it
   - Every assigned finding closed and every impacted reviewer approves → **PASS**

### 5. Stuck Detection

Track semantic progress in the existing iteration notes: previously blocking invariants closed, new blockers admitted, and blockers still open. Compare invariants rather than file/line identity; renaming a finding or opening a new session does not reset its history.

After two completed repair/closure cycles with no net reduction in unresolved blocking invariants, including replacement by different findings, reassess the cause and strategy before another fixer pass. Record a concrete changed hypothesis or bounded repair strategy and its decisive check. Continue only when that strategy follows from new evidence; otherwise preserve the session and return `RESULT: FAILURE` in runner mode or `Validation INCOMPLETE` in noninteractive mode, or request the specific missing decision interactively. Never restart the initial audit to escape this condition, and never treat a stalled run as passed.

Track findings by key: `[Agent]-[Category]-[File]-[Line]`. You don't need full finding bodies in context to do this — derive `Agent` from the global ID prefix and rely on the iteration tracking notes (which carry global IDs) to count repeats. When you actually need to escalate to the user, **only then** Read the relevant `findings_file` once to extract `Category`/`File`/`Line`/`finding`/`recommendation` for the message. Stuck detection is rare; this one-shot read is bounded.

If same finding appears **3 times** (in runner mode, return `RESULT: FAILURE`; with `--noninteractive`, return `Validation INCOMPLETE`; otherwise ask):

```markdown
## Stuck - Need User Input

Issue persists after 3 attempts:

**[Agent] Finding description**
- File: path/to/file.ts
- Line: 42
- Attempts:
  1. [what was tried]
  2. [what was tried]
  3. [what was tried]

I need clarification: [specific question]
```

- Outside runner and noninteractive modes, use Ask the user for guidance
- Apply fix based on user input
- Continue loop

Also escalate when:
- Conflicting requirements between agents
- Missing information to implement fix

### 5.5. Persist Unexecuted Findings

After all agents approve—or before returning `Validation INCOMPLETE` in noninteractive mode—persist any unfixed findings via the helper script. You do **not** `Read` any findings file yourself, and you do **not** `Read` the file the script produces. The helper does all of the file I/O outside your context window.

1. Build `fixed_ids_csv` by joining (with commas, no spaces) every global ID in `findings_fixed` across every iteration of your tracking notes. (Free — these IDs are already in your context.) If no findings were fixed, pass an empty string.
2. Resolve `task_id` from the task definition context (e.g. `TASK-042: Title`). If no task context is available, use `"manual-validation"`.
3. Run:
   ```bash
   node <skill-directory>/scripts/persist-unworked-findings.js \
     --findings-dir "<findings_dir>" \
     --specs-dir   "{{specs_dir}}" \
     --task-id     "<task_id>" \
     --fixed-ids   "<fixed_ids_csv>" \
     --run-id      "<run_id>"
   ```
4. **Do NOT print, echo, `cat`, or `Read` the contents of the file the script produces** — that would re-pollute your context with the very findings the script exists to keep out. The single-line JSON the script writes to stdout is the only thing you look at.
5. Parse that one-line JSON:
   - `status: "written"` → in the final report, write `Unexecuted findings: <total> persisted to <written>` where `<total>` is `counts.critical + counts.major + counts.minor` and `<written>` is the path the script returned.
   - `status: "empty"` or `status: "no-findings-files"` → in the final report, write `Unexecuted findings: 0`.
   - **Stop there — do not summarize what's in the file.**

### 6. Return Result

**Runner-mode validation receipt:** Before the PASS line, inspect the full task-worktree status without changing it. Use `action: "commit"` when validation fixes or persisted artifacts remain, and propose an expressive `<task-id>: ...` subject plus a body describing the fixes and verification. Use `action: "none"` only when the worktree is clean, and omit `commit`. The runner stages and commits after verifying the receipt.

Before emitting any PASS result, persist the reusable completion receipt. For `action: "none"`:

```bash
node <skill-directory>/scripts/validation-session.js complete \
  --run-dir "<run_dir>" \
  --expected-stage "review-batch-complete" \
  --iterations "<N>" \
  --fixed "<M>" \
  --unworked "<K>" \
  --action "none" \
  --capability-file "<capability_file>"
```

For `action: "commit"`, use the same command with `--action "commit" --commit-subject "<subject>" --commit-body "<body>"`. Only a successful `complete` transition authorizes PASS. Retain `run_dir`; it is the restart record, not temporary cleanup.

**On PASS outside runner mode:** emit one line:

```
Validation PASSED ({N} iter, {M} fixed, {K} unworked → <written>)
```

Where `<written>` is the path returned by `persist-unworked-findings.js`; omit ` → <written>` if the helper returned status `empty` or `no-findings-files`. Do not echo the per-iteration fix list — findings are accessible via the per-iteration JSON files on disk.

**On a waived pass outside runner mode** (`--on-unrelated-failure ignore-and-merge` with ≥1 recorded waiver receipt; all other gates pass and every reviewer approves; the normal `complete` transition still runs first): emit one line:

```
Validation PASSED-WITH-WAIVERS ({N} iter, {M} fixed, {K} unworked, {W} unrelated gates waived)
```

`{W}` is the number of recorded waiver receipts. Follow it with one short line per waived gate — `Waived <gate>: <one-line failure evidence> (outside <project root>)` — so the calling workflow can report what was waived. Never present a waived gate as passed.

Return control to calling skill.

**On incomplete noninteractive validation:** after step 5.5, preserve the worktree and durable session, then emit:

```text
Validation INCOMPLETE ({N} iter, reason: <reason>)
```

Do not restart validation or merge.

**On PASS in runner mode:** make the final line compact JSON with the exact runner token and task identity:

```text
RESULT: VALIDATED | {"v":1,"token":"<exact-runner-token>","task_id":"TASK-NNN","phase":"validate","action":"commit","iterations":<N>,"fixed":<M>,"unworked":<K>,"commit":{"subject":"TASK-NNN: <expressive validation outcome>","body":"<fix and verification summary>"}}
```

When `action` is `none`, omit `commit`.

## Severity Reference

| Level | Action |
|-------|--------|
| critical | Blocks when owned by a valid `request-changes` review, including a concrete late finding inside the frozen baseline |
| major | Blocks when owned by a valid `request-changes` review; approved findings are persisted |
| minor | Non-blocking; persist if unexecuted |
