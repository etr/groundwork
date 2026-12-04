#!/usr/bin/env node
/**
 * Group C copy-tell linter.
 *
 * Greps prose and copy-bearing code for the tells cataloged in
 * references/checklists/design-slop.md (Group C): the banned vocabulary,
 * chatbot artifacts, signposting, weasel attribution, and significance
 * inflation. The rule lists are parsed live from the checklist so this
 * linter cannot drift from it; a built-in list is the fallback if parsing
 * fails (warned on stderr).
 *
 * Usage:
 *   node lib/copy-lint.js <file...>       lint files (prose, markup, or code)
 *   node lib/copy-lint.js --stdin         lint piped text as prose
 *   ... --json                            emit findings as JSON
 *
 * File handling: prose (.md/.mdx/.txt) is linted as text with fenced code
 * blocks and inline code spans stripped; markup (.html/.htm) with <script>
 * and <style> blocks removed and tags stripped; everything else is treated
 * as code and only string literals are linted (so CSS `transform:` and
 * identifier names do not false-positive).
 *
 * Hits are signal, not verdict: the checklist's *What NOT to flag* rules
 * (quoted material, titles, proper names under discussion) still apply, and
 * rhythm formulas (rule-of-three, "not just X, it's Y") require judgment and
 * are not linted. Exit code: 0 clean, 1 findings, 2 usage/IO error.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const SLOP_CHECKLIST = path.join(__dirname, '..', 'references', 'checklists', 'design-slop.md');

const PROSE_EXTENSIONS = new Set(['.md', '.mdx', '.txt']);
const MARKUP_EXTENSIONS = new Set(['.html', '.htm']);

// Used only when the checklist cannot be parsed; the checklist is the source.
const FALLBACK_RULES = [
  {
    rule: 'vocabulary',
    patterns: ['unlock', 'elevate', 'empower', 'delve', 'seamless', 'cutting-edge', 'revolutionary', 'game-changer', 'transform', 'at scale', 'end-to-end'],
  },
  { rule: 'chatbot-artifact', patterns: ['I hope this helps', 'Let me know if you have questions'] },
  { rule: 'significance-inflation', patterns: ['the future of'] },
  { rule: 'weasel-attribution', patterns: ['experts say', 'industry observers'] },
  { rule: 'signposting', patterns: ["Let's dive in", "Here's what you need to know"] },
];

/** Escape a string for literal use inside a RegExp. */
function escapeRe(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Turn a rule item into a case-insensitive RegExp. Single words tolerate
 * common suffixes (seamless -> seamlessly, unlock -> unlocked); hyphenated
 * words ending in -er also allow the -ing swap (game-changer ->
 * game-changing); multi-word phrases match literally, with straight/curly
 * apostrophes interchangeable.
 */
function buildPattern(item) {
  // Escape once, THEN widen the apostrophe into a class — escapeRe must
  // never see the brackets, and the result must not be escaped again.
  const core = escapeRe(item).replace(/'/g, "['\u2019]");
  if (item.includes(' ')) {
    return new RegExp(`\\b${core}\\b`, 'i');
  }
  if (item.includes('-')) {
    const erSwap = item.match(/^(\w+-)(\w+)er$/);
    if (erSwap) {
      return new RegExp(`\\b(?:${core}(?:s|es|ed|ing|ly)?|${escapeRe(erSwap[1] + erSwap[2] + 'ing')})\\b`, 'i');
    }
  }
  // Single words tolerate common suffixes, including the silent-e drop
  // (delve -> delving, elevate -> elevating, seamless -> seamlessly):
  // strip the trailing 'e' from the stem and make it optional again.
  const stemCore = escapeRe(item.replace(/e$/, '')).replace(/'/g, "['\u2019]");
  return new RegExp(`\\b${stemCore}(?:e)?(?:s|es|ed|ing|ly)?\\b`, 'i');
}

/** Parse the Group C rules from design-slop.md. Returns [] on failure. */
function parseRulesFromChecklist(markdown) {
  const groupC = markdown.match(/^## Group C[\s\S]*?(?=\n## )/m);
  if (!groupC) return [];
  const rules = [];
  for (const line of groupC[0].split('\n')) {
    const header = line.match(/^- \*\*([^:*]+):\*\*\s*(.*)$/);
    if (!header) continue;
    const name = header[1].trim();
    const body = header[2];
    let patterns = [];
    let ruleName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (name.startsWith('Empty vocabulary')) {
      ruleName = 'vocabulary';
      const list = body.match(/^([^.]+?)\.\s+This list is the single source/);
      if (!list) continue;
      patterns = list[1].split(',').map((w) => w.trim()).filter(Boolean);
    } else {
      patterns = [...body.matchAll(/"([^"]+)"/g)]
        .map((m) => m[1].trim())
        // A trailing ellipsis or placeholder token is a wildcard tail:
        // "the future of X" -> "the future of", "made to..." -> "made to".
        .map((phrase) => phrase.replace(/(\.{3}|\s+\b[X/Y]\b)$/, '').trim())
        .filter(Boolean)
        // Drop formula templates whose remaining placeholders (X, Y) mark
        // them as judgment-only: "not just X, it's Y", "from X to Y".
        .filter((phrase) => !/\b[X/Y]\b/.test(phrase));
    }
    if (patterns.length) {
      rules.push({ rule: ruleName, patterns });
    }
  }
  return rules;
}

/** Load rules: parsed from the checklist, with a warned-on fallback. */
function loadRules() {
  try {
    const rules = parseRulesFromChecklist(fs.readFileSync(SLOP_CHECKLIST, 'utf8'));
    if (rules.length) return { rules, fallback: false };
  } catch {
    // fall through to the built-in list
  }
  return { rules: FALLBACK_RULES, fallback: true };
}

/** Remove fenced code blocks and inline code spans; line count preserved. */
function stripProseCode(text) {
  const lines = text.split('\n');
  let inFence = false;
  return lines
    .map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return '';
      }
      if (inFence) return '';
      return line.replace(/`[^`]*`/g, (span) => ' '.repeat(span.length));
    })
    .join('\n');
}

/** Remove <script>/<style> blocks (state kept across lines) and tags. */
function stripMarkupCode(text) {
  const lines = text.split('\n');
  let inBlock = null;
  return lines
    .map((line) => {
      let out = line;
      if (inBlock) {
        const end = out.toLowerCase().indexOf(`</${inBlock}>`);
        if (end === -1) return '';
        out = ' '.repeat(end) + out.slice(end + inBlock.length + 3);
        inBlock = null;
      }
      const open = out.toLowerCase().match(/<(script|style)\b/);
      if (open) {
        inBlock = open[1];
        const close = out.toLowerCase().indexOf(`</${inBlock}>`);
        if (close === -1) return '';
        out = out.slice(0, open.index) + out.slice(close);
        inBlock = null;
      }
      return out.replace(/<[^>]*>/g, (tag) => ' '.repeat(tag.length));
    })
    .join('\n');
}

/** Extract string literals from a code line, with their column offsets. */
function extractStringLiterals(line) {
  const literals = [];
  const re = /"([^"\n]{3,})"|'([^'\n]{3,})'|`([^`\n]{3,})`/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    literals.push({ text: m[1] ?? m[2] ?? m[3], index: m.index + 1 });
  }
  return literals;
}

/**
 * Lint one text blob.
 * @param {string} text prepared text (code already stripped per mode)
 * @param {Array<{rule: string, patterns: string[]}>} rules
 * @param {number} lineOffset line number of the first line in `text`
 * @returns {Array<{line: number, rule: string, match: string, note: string}>}
 */
function lintText(text, rules, lineOffset = 1) {
  const findings = [];
  const compiled = rules.flatMap((r) => r.patterns.map((p) => ({ rule: r.rule, pattern: buildPattern(p), item: p })));
  text.split('\n').forEach((line, i) => {
    for (const { rule, pattern, item } of compiled) {
      const m = line.match(pattern);
      if (m) {
        findings.push({
          line: lineOffset + i,
          rule,
          match: m[0],
          note: `design-slop Group C: ${rule} ("${item}")`,
        });
      }
    }
  });
  return findings;
}

/** Lint a file, dispatching on extension. */
function lintFile(filePath, rules) {
  const content = fs.readFileSync(filePath, 'utf8');
  const ext = path.extname(filePath).toLowerCase();
  if (PROSE_EXTENSIONS.has(ext)) {
    return lintText(stripProseCode(content), rules);
  }
  if (MARKUP_EXTENSIONS.has(ext)) {
    return lintText(stripMarkupCode(content), rules);
  }
  const findings = [];
  content.split('\n').forEach((line, i) => {
    for (const { text, index } of extractStringLiterals(line)) {
      for (const f of lintText(text, rules, 0)) {
        findings.push({ ...f, line: i + 1, col: index });
      }
    }
  });
  return findings;
}

function printHelp() {
  console.error('usage: node lib/copy-lint.js [--json] [--stdin] <file...>');
}

module.exports = { parseRulesFromChecklist, buildPattern, stripProseCode, stripMarkupCode, extractStringLiterals, lintText, lintFile, loadRules, FALLBACK_RULES };

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const stdin = args.includes('--stdin');
  const files = args.filter((a) => a !== '--json' && a !== '--stdin');
  if (!stdin && files.length === 0) {
    printHelp();
    process.exit(2);
  }
  const { rules, fallback } = loadRules();
  if (fallback && !json) console.error('copy-lint: could not parse design-slop.md; using built-in fallback list');

  const results = [];
  if (stdin) {
    results.push({ file: '<stdin>', findings: lintText(stripProseCode(fs.readFileSync(0, 'utf8')), rules) });
  } else {
    for (const file of files) {
      try {
        results.push({ file, findings: lintFile(file, rules) });
      } catch (err) {
        console.error(`copy-lint: ${file}: ${err.message}`);
        process.exit(2);
      }
    }
  }
  const total = results.reduce((n, r) => n + r.findings.length, 0);
  if (json) {
    console.log(JSON.stringify({ files: results.length, findings: total, results }, null, 2));
  } else {
    for (const { file, findings } of results) {
      for (const f of findings) {
        const col = f.col ? `:${f.col}` : '';
        console.log(`${file}:${f.line}${col}: ${f.rule}: "${f.match}"`);
      }
    }
    if (total === 0) console.log('copy-lint: clean');
    else console.log(`copy-lint: ${total} finding${total === 1 ? '' : 's'} (signal, not verdict — apply design-slop.md "What NOT to flag" before reporting)`);
  }
  process.exit(total > 0 ? 1 : 0);
}
