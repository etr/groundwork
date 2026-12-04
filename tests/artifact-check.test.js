#!/usr/bin/env node
/**
 * Tests for artifact-check.js
 *
 * Run with: node tests/artifact-check.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const {
  checkArtifact,
  parseCssColor,
  resolveVars,
  collectVars,
  parseDeclarations,
  isAllowedHost,
} = require('../lib/artifact-check');

const PLUGIN_ROOT = path.resolve(__dirname, '..');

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

const errors = (result) => result.findings.filter((f) => f.severity === 'error');
const warnings = (result) => result.findings.filter((f) => f.severity === 'warning');

function page(style, body = '', head = '') {
  return `<!doctype html><html><head>${head}<style>${style}</style></head><body>${body}</body></html>`;
}

// --- color parsing and var resolution ---

test('parseCssColor: hex, rgb; skips gradients, oklch, alpha, named-except-bw', () => {
  assert.ok(parseCssColor('#777777'));
  assert.ok(parseCssColor('#fff'));
  assert.ok(parseCssColor('rgb(255, 0, 0)'));
  assert.ok(parseCssColor('white'));
  assert.strictEqual(parseCssColor('oklch(0.7 0.1 200)'), null, 'oklch skipped');
  assert.strictEqual(parseCssColor('rgba(0,0,0,0.5)'), null, 'alpha skipped');
  assert.strictEqual(parseCssColor('linear-gradient(red, blue)'), null, 'gradient skipped');
  assert.strictEqual(parseCssColor('currentColor'), null, 'currentColor skipped');
});

test('resolveVars resolves chained custom properties with fallbacks', () => {
  const vars = collectVars(':root { --a: #111111; --b: var(--a); }');
  assert.strictEqual(resolveVars('var(--b)', vars), '#111111');
  assert.strictEqual(resolveVars('var(--missing, #222222)', vars), '#222222');
});

test('parseDeclarations drops custom properties, keeps real ones', () => {
  const decls = parseDeclarations('--x: 1; color: red; background: white;');
  assert.deepStrictEqual(decls, [['color', 'red'], ['background', 'white']]);
});

// --- external references ---

test('Google Fonts links and preconnects are allowed; other externals are not', () => {
  assert.ok(isAllowedHost('https://fonts.googleapis.com/css2?family=Inter'));
  assert.ok(isAllowedHost('//fonts.gstatic.com/s/inter.woff2'));
  assert.ok(!isAllowedHost('https://cdn.example.com/lib.js'));
});

test('external script/img and css url() are flagged; data URIs and fonts pass', () => {
  const html = page('body { color: #000000; background: #ffffff; }',
    '<img src="data:image/png;base64,iVBOR" alt="ok">',
    '<link rel="preconnect" href="https://fonts.googleapis.com">'
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter&display=swap">'
    + '<script src="https://cdn.example.com/a.js"></script>');
  html.replace('</style>', '</style><img src="https://cdn.example.com/p.jpg">');
  const result = checkArtifact(html + '<img src="https://cdn.example.com/p.jpg" alt="x">', { name: 't' });
  const messages = errors(result).map((f) => f.message);
  assert.strictEqual(messages.length, 2, `expected 2 errors, got: ${messages.join(' | ')}`);
  assert.ok(messages[0].includes('<script src="https://cdn.example.com/a.js">'));
  assert.ok(messages[1].includes('img src="https://cdn.example.com/p.jpg"'));
});

test('relative and protocol-relative subresources are flagged', () => {
  const result = checkArtifact(page('body{}', '<img src="./photo.jpg" alt="x"><iframe src="//evil.example.com"></iframe>'), { name: 't' });
  assert.strictEqual(errors(result).length, 2);
});

test('css url() and @import to non-font hosts are flagged', () => {
  const css = '@import url("https://cdn.example.com/x.css"); .a { background: url(https://cdn.example.com/bg.png); } .b { background: url(https://fonts.gstatic.com/f.woff2); }';
  const result = checkArtifact(page(css), { name: 't' });
  assert.strictEqual(errors(result).length, 2, 'font-host url() passes');
});

// --- contrast ---

test('same-block pair below 4.5:1 fails; the #777-on-white classic computes 4.48', () => {
  const result = checkArtifact(page('.stat { color: #777777; background: #ffffff; font-size: 16px; }'), { name: 't' });
  const errs = errors(result);
  assert.strictEqual(errs.length, 1);
  assert.match(errs[0].message, /4\.48:1 < 4\.5:1/);
});

test('large text uses the 3:1 bar; small text does not', () => {
  const pass = checkArtifact(page('.hero { color: #999999; background: #000000; font-size: 30px; }'), { name: 't' });
  assert.strictEqual(errors(pass).length, 0, '30px at >=3:1 passes');
  const bold = checkArtifact(page('.h { color: #777777; background: #ffffff; font-size: 19px; font-weight: 700; }'), { name: 't' });
  assert.strictEqual(errors(bold).length, 0, '19px bold at >=3:1 passes as large');
  const small = checkArtifact(page('.h { color: #777777; background: #ffffff; font-size: 19px; }'), { name: 't' });
  assert.strictEqual(errors(small).length, 1, '19px non-bold needs 4.5:1');
});

test('var() tokens are resolved before computing contrast', () => {
  const result = checkArtifact(page(':root { --fg: #1a1a2e; --bg: #f5f5f7; } .card { color: var(--fg); background: var(--bg); }'), { name: 't' });
  assert.strictEqual(errors(result).length, 0);
});

test('unparseable pairs are skipped, not failed', () => {
  const result = checkArtifact(page('.g { color: white; background: linear-gradient(blue, purple); }'), { name: 't' });
  assert.strictEqual(errors(result).length, 0);
});

test('inline style pairs are checked', () => {
  const result = checkArtifact(page('body{}', '<div style="color: #777777; background: #ffffff">x</div>'), { name: 't' });
  assert.strictEqual(errors(result).length, 1);
});

// --- css hygiene and reduced motion ---

test('transition: all and bare shorthands are flagged; enumerated properties pass', () => {
  const bad = checkArtifact(page('.a { transition: all 200ms; } .b { transition: 200ms ease; }'), { name: 't' });
  assert.strictEqual(errors(bad).length, 2);
  const good = checkArtifact(page('.a { transition: opacity 200ms ease, transform 300ms; }'), { name: 't' });
  assert.strictEqual(errors(good).length, 0);
});

test('animation without prefers-reduced-motion warns; with it, clean', () => {
  const without = checkArtifact(page('.a { transition: opacity 200ms ease; }'), { name: 't' });
  assert.strictEqual(warnings(without).length, 1);
  const withPrm = checkArtifact(page('@media (prefers-reduced-motion: reduce) { .a { transition: none; } } .a { transition: opacity 200ms ease; }'), { name: 't' });
  assert.strictEqual(warnings(withPrm).length, 0);
  assert.strictEqual(errors(withPrm).length, 0);
});

// --- CLI ---

test('CLI: exit 0 clean, 1 on errors, 2 on usage; --json; --strict fails warnings', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-check-cli-'));
  try {
    const good = path.join(dir, 'good.html');
    fs.writeFileSync(good, page('@media (prefers-reduced-motion: reduce) { .a { transition: none; } } .a { color: #1a1a2e; background: #f5f5f7; transition: opacity 200ms ease; }'));
    const bad = path.join(dir, 'bad.html');
    fs.writeFileSync(bad, page('.a { color: #777777; background: #ffffff; }'));

    const goodRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js'), good], { encoding: 'utf8' });
    assert.strictEqual(goodRun.status, 0, `clean exits 0: ${goodRun.stdout}`);

    const badRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js'), bad], { encoding: 'utf8' });
    assert.strictEqual(badRun.status, 1, 'errors exit 1');
    assert.match(badRun.stdout, /bad\.html:1: error: contrast/);

    const jsonRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js'), '--json', bad], { encoding: 'utf8' });
    const parsed = JSON.parse(jsonRun.stdout);
    assert.strictEqual(parsed.errors, 1);
    assert.strictEqual(parsed.results[0].findings[0].severity, 'error');

    const warnFile = path.join(dir, 'warn.html');
    fs.writeFileSync(warnFile, page('.a { transition: opacity 200ms ease; color: #1a1a2e; background: #f5f5f7; }'));
    const warnRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js'), warnFile], { encoding: 'utf8' });
    assert.strictEqual(warnRun.status, 0, 'warnings alone exit 0');
    const strictRun = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js'), '--strict', warnFile], { encoding: 'utf8' });
    assert.strictEqual(strictRun.status, 1, '--strict fails on warnings');

    const usage = spawnSync('node', [path.join(PLUGIN_ROOT, 'lib', 'artifact-check.js')], { encoding: 'utf8' });
    assert.strictEqual(usage.status, 2, 'no args exits 2');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
