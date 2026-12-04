#!/usr/bin/env node
/**
 * Tests for copy-lint.js
 *
 * Run with: node tests/copy-lint.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const {
  parseRulesFromChecklist,
  buildPattern,
  stripProseCode,
  stripMarkupCode,
  extractStringLiterals,
  lintText,
  lintFile,
  loadRules,
  FALLBACK_RULES,
} = require('../lib/copy-lint');

const PLUGIN_ROOT = path.resolve(__dirname, '..');
const CHECKLIST = path.join(PLUGIN_ROOT, 'references', 'checklists', 'design-slop.md');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  \u2713 ${name}`);
    passed++;
  } catch (error) {
    console.log(`  \u2717 ${name}`);
    console.log(`    ${error.message}`);
    failed++;
  }
}

function hits(text, rules) {
  return lintText(text, rules);
}

const rules = parseRulesFromChecklist(fs.readFileSync(CHECKLIST, 'utf8'));
const all = rules.flatMap((r) => r.patterns.map((p) => ({ rule: r.rule, re: buildPattern(p) })));

// --- rule parsing (guards drift from the checklist) ---

test('parses the vocabulary list from the real checklist', () => {
  const vocab = rules.find((r) => r.rule === 'vocabulary');
  assert.ok(vocab, 'vocabulary rule parsed');
  for (const word of ['unlock', 'elevate', 'empower', 'delve', 'seamless', 'cutting-edge', 'revolutionary', 'game-changer', 'transform', 'at scale', 'end-to-end']) {
    assert.ok(vocab.patterns.includes(word), `vocabulary contains "${word}"`);
  }
});

test('parses quoted phrases into named rules', () => {
  for (const rule of ['significance-inflation', 'weasel-attribution', 'chatbot-artifacts', 'signposting']) {
    assert.ok(rules.find((r) => r.rule === rule), `${rule} parsed`);
  }
  const signpost = rules.find((r) => r.rule === 'signposting');
  assert.ok(signpost.patterns.includes("Let's dive in"));
});

test('drops judgment-only formula templates but keeps wildcard tails', () => {
  const sig = rules.find((r) => r.rule === 'significance-inflation');
  assert.ok(sig.patterns.includes('the future of'), 'trailing X stripped: "the future of"');
  assert.ok(!rules.some((r) => r.patterns.some((p) => p === "not just X, it's Y")), 'X/Y template dropped');
  const actorless = rules.find((r) => r.rule === 'actorless-passive-by-default');
  assert.ok(actorless && actorless.patterns.includes('the decision was made to'), 'trailing ellipsis stripped');
});

test('returns empty (and fallback exists) when the checklist cannot be parsed', () => {
  assert.deepStrictEqual(parseRulesFromChecklist('no group c here'), []);
  assert.ok(FALLBACK_RULES.length > 0, 'fallback rules present');
  const { rules: loaded, fallback } = loadRules();
  assert.ok(loaded.length > 0, 'loadRules always yields rules');
  assert.strictEqual(typeof fallback, 'boolean');
});

// --- pattern building ---

test('single words tolerate suffixes and the silent-e drop', () => {
  const re = buildPattern('delve');
  for (const form of ['delve', 'delves', 'delved', 'delving', 'Delve deeper']) {
    assert.ok(re.test(form), `matches "${form}"`);
  }
  assert.ok(!buildPattern('seamless').test('seam'), 'no partial-word match');
});

test('hyphenated -er words allow the -ing swap', () => {
  const re = buildPattern('game-changer');
  for (const form of ['game-changer', 'game-changers', 'game-changing']) {
    assert.ok(re.test(form), `matches "${form}"`);
  }
});

test('phrases match across straight and curly apostrophes', () => {
  const re = buildPattern("Let's dive in");
  assert.ok(re.test("Let's dive in."), 'straight apostrophe');
  assert.ok(re.test('Let\u2019s dive in.'), 'curly apostrophe');
});

// --- text preparation ---

test('prose mode strips fenced blocks and inline code, preserving line count', () => {
  const src = ['before', '```css', 'transform: translateY(4px);', '```', 'mid `unlock_all()` end', 'after'].join('\n');
  const out = stripProseCode(src);
  assert.strictEqual(out.split('\n').length, src.split('\n').length, 'line count preserved');
  assert.ok(!out.includes('translateY'), 'fence removed');
  assert.ok(!out.includes('unlock_all'), 'inline code removed');
  assert.ok(out.includes('before') && out.includes('after'), 'prose kept');
});

test('markup mode strips script/style blocks and tags', () => {
  const src = '<p>Seamless everything</p>\n<style>.a { transform: none; }</style>\n<script>var elevate = 1;</script>\n<p>end</p>';
  const out = stripMarkupCode(src);
  assert.ok(!out.includes('transform'), 'style content removed');
  assert.ok(!out.includes('elevate = 1'), 'script content removed');
  assert.ok(out.includes('Seamless everything'), 'visible text kept');
});

test('code mode extracts string literals only', () => {
  const literals = extractStringLiterals('const a = "unlock"; // delving').map((l) => l.text);
  assert.deepStrictEqual(literals, ['unlock'], 'only the literal');
});

// --- linting ---

test('flags vocabulary, phrases, and reports line numbers', () => {
  const findings = hits('line one\nSeamlessly unlock your potential\nline three\nI hope this helps', rules);
  assert.strictEqual(findings.length, 3);
  assert.strictEqual(findings[0].line, 2);
  assert.strictEqual(findings[0].rule, 'vocabulary');
  assert.strictEqual(findings[2].rule, 'chatbot-artifacts');
  assert.strictEqual(findings[2].line, 4);
});

test('clean prose produces no findings', () => {
  assert.deepStrictEqual(hits('The module exports three helpers. See the table below.', rules), []);
});

// --- file modes end to end ---

test('file dispatch: prose fences ignored, code strings linted, css clean', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-lint-test-'));
  try {
    const md = path.join(dir, 'doc.md');
    fs.writeFileSync(md, 'Real prose: delve deeper into the seam.\n\n```css\ntransform: translateY(4px);\n```\n');
    const mdFindings = lintFile(md, rules);
    assert.strictEqual(mdFindings.length, 1, 'prose hit, fence ignored');
    assert.strictEqual(mdFindings[0].line, 1);

    const js = path.join(dir, 'copy.js');
    fs.writeFileSync(js, 'const title = "Unlock your potential";\nconst t = `transform`;\n');
    const jsFindings = lintFile(js, rules);
    assert.strictEqual(jsFindings.length, 2, 'string literals linted');

    const css = path.join(dir, 'style.css');
    fs.writeFileSync(css, '.card { transform: translateY(4px); transition: 200ms; }\n');
    assert.deepStrictEqual(lintFile(css, rules), [], 'css properties outside strings are clean');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- CLI ---

test('CLI: exit 0 clean, 1 on findings, 2 on usage; --json structure', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-lint-cli-'));
  try {
    const clean = path.join(dir, 'clean.md');
    fs.writeFileSync(clean, 'Plain, specific prose about the migration steps.\n');
    const sloppy = path.join(dir, 'sloppy.md');
    fs.writeFileSync(sloppy, 'This seamless experience will empower you.\n');

    const cleanRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'copy-lint.js'), clean], { encoding: 'utf8' });
    assert.strictEqual(cleanRun.status, 0, `clean exits 0: ${cleanRun.stderr}`);

    const sloppyRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'copy-lint.js'), sloppy], { encoding: 'utf8' });
    assert.strictEqual(sloppyRun.status, 1, 'findings exit 1');
    assert.match(sloppyRun.stdout, /sloppy\.md:1: vocabulary/);

    const jsonRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'copy-lint.js'), '--json', sloppy], { encoding: 'utf8' });
    assert.strictEqual(jsonRun.status, 1);
    const parsed = JSON.parse(jsonRun.stdout);
    assert.strictEqual(parsed.findings, 2); // "seamless" + "empower"
    assert.strictEqual(parsed.results[0].file, sloppy);
    assert.ok(parsed.results[0].findings.every((f) => f.rule === 'vocabulary'));

    const usage = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'copy-lint.js')], { encoding: 'utf8' });
    assert.strictEqual(usage.status, 2, 'no args exits 2');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
