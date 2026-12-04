#!/usr/bin/env node
/**
 * Static gate for the ux-design HTML artifacts (the six comparison/preview/
 * wireframe files). Verifies what the build spec in
 * skills/ux-design/HTML-GENERATORS.md demands but nothing enforced:
 *
 *   - Self-containment: no external subresources except Google Fonts
 *     <link> tags (CSS/JS/images inline or data: URIs)
 *   - Contrast: text/background pairs declared in the same CSS block (or
 *     inline style) computed with lib/contrast-check.js — the same
 *     verify-don't-eyeball rule reviewers follow, applied at generation
 *     time
 *   - CSS hygiene: `transition: all` and shorthands that imply it
 *   - Reduced-motion coverage: animation/transition without a
 *     `prefers-reduced-motion` rule
 *
 * Scope limits (documented, deliberate): contrast pairs are only checked
 * where color and background share a block — cross-block inheritance needs
 * a browser; unparseable colors (oklch, gradients, alpha blending) are
 * skipped, not failed. A headless-browser render check is a possible
 * future extension.
 *
 * Usage:
 *   node lib/artifact-check.js <file.html...>
 *   ... --json            findings as JSON
 *   ... --strict          warnings also fail (exit 1)
 *
 * Exit code: 0 clean (warnings allowed), 1 errors (or warnings with
 * --strict), 2 usage/IO error.
 */

'use strict';

const fs = require('fs');
const { parseColor, contrastRatio } = require('./contrast-check');

// HTML-GENERATORS.md: the only external dependency allowed is Google Fonts
// through <link> tags.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const LARGE_TEXT_PX = 24; // WCAG large text (18pt)
const LARGE_BOLD_PX = 18.66; // WCAG large text when bold (14pt bold)

/** 1-based line number of a character offset. */
function lineOf(content, index) {
  return content.slice(0, index).split('\n').length;
}

function isExternal(url) {
  return /^https?:\/\//i.test(url) || url.startsWith('//');
}

function isAllowedHost(url) {
  try {
    const host = new URL(url.startsWith('//') ? `https:${url}` : url).hostname;
    return FONT_HOSTS.includes(host);
  } catch {
    return false;
  }
}

function isFontStylesheet(url) {
  return isExternal(url) && isAllowedHost(url);
}

/** Parse a CSS color value; null when it cannot be computed statically. */
function parseCssColor(value) {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  if (v === 'transparent' || v === 'currentcolor' || v === 'inherit') return null;
  if (/^(oklch|oklab|lab|lch|hsl|hsla|color-mix|color)\(/.test(v)) return null;
  if (/gradient|url\(/.test(v)) return null;
  const rgbFunc = v.match(/^rgba?\(([^)]+)\)$/);
  if (rgbFunc) {
    const parts = rgbFunc[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length === 4) {
      const alpha = parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
      if (alpha < 1) return null; // blended over an unknown backdrop
    }
    const channels = parts.slice(0, 3).map((p) => (p.endsWith('%') ? (parseFloat(p) / 100) * 255 : parseFloat(p)));
    if (channels.some((c) => Number.isNaN(c))) return null;
    return channels;
  }
  try {
    return parseColor(v);
  } catch {
    return null;
  }
}

/** Build a custom-property map from all style content (last definition wins). */
function collectVars(css) {
  const vars = new Map();
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
    vars.set(m[1], m[2].trim());
  }
  return vars;
}

/** Resolve var() references (one custom-property map, depth-capped). */
function resolveVars(value, vars, depth = 0) {
  if (depth > 8 || !value.includes('var(')) return value;
  const resolved = value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_, name, fallback) => {
    if (vars.has(name)) return vars.get(name);
    return fallback !== undefined ? fallback : ' ';
  });
  return resolveVars(resolved, vars, depth + 1);
}

function parsePx(size) {
  const m = size.trim().match(/^([\d.]+)px$/);
  return m ? parseFloat(m[1]) : null;
}

/** Declarations of one CSS block as [property, value] pairs. */
function parseDeclarations(body) {
  return [...body.matchAll(/(?:^|;)\s*([-\w]+)\s*:\s*([^;]+)/g)]
    .map((m) => [m[1].toLowerCase(), m[2].trim()])
    .filter(([prop]) => !prop.startsWith('--')); // custom properties are data, not declarations
}

function isLargeText(decls) {
  const size = decls.find(([p]) => p === 'font-size');
  const weight = decls.find(([p]) => p === 'font-weight');
  const px = size ? parsePx(size[1]) : null;
  if (px === null) return false;
  if (px >= LARGE_TEXT_PX) return true;
  const w = weight ? parseFloat(weight[1]) : NaN;
  return px >= LARGE_BOLD_PX && w >= 700;
}

/**
 * Check contrast for every same-block color/background pair.
 * @returns {Array<{severity: string, line: number, message: string}>}
 */
function checkContrast(css, vars, lineStart) {
  const findings = [];
  // One pass over declaration blocks, tracking each block's offset in `css`.
  const blockRe = /([^{}]*)\{([^{}]*)\}/g;
  let m;
  while ((m = blockRe.exec(css)) !== null) {
    const decls = parseDeclarations(m[2]);
    const colorDecl = [...decls].reverse().find(([p]) => p === 'color');
    const bgDecl = decls.find(([p]) => p === 'background-color' || p === 'background');
    if (!colorDecl || !bgDecl) continue;
    const fg = parseCssColor(resolveVars(colorDecl[1], vars));
    const bg = parseCssColor(resolveVars(bgDecl[1], vars));
    if (!fg || !bg) continue; // unparseable (gradient, oklch, alpha) — skipped, not failed
    const ratio = contrastRatio(fg, bg);
    const large = isLargeText(decls);
    const pass = large ? ratio >= 3 : ratio >= 4.5;
    if (!pass) {
      const line = lineStart + lineOf(css, m.index) - 1;
      findings.push({
        severity: 'error',
        line,
        message: `contrast ${ratio.toFixed(2)}:1 < ${large ? '3' : '4.5'}:1 (${large ? 'large' : 'normal'} text): color ${colorDecl[1].trim()} on ${bgDecl[1].trim()}`,
      });
    }
  }
  return findings;
}

/** Inline style="" attributes carrying both a text and a background color. */
function checkInlineStyles(content, vars) {
  const findings = [];
  for (const m of content.matchAll(/style\s*=\s*"([^"]*)"/gi)) {
    const decls = parseDeclarations(m[1].replace(/&quot;/g, '"'));
    const colorDecl = [...decls].reverse().find(([p]) => p === 'color');
    const bgDecl = decls.find(([p]) => p === 'background-color' || p === 'background');
    if (!colorDecl || !bgDecl) continue;
    const fg = parseCssColor(resolveVars(colorDecl[1], vars));
    const bg = parseCssColor(resolveVars(bgDecl[1], vars));
    if (!fg || !bg) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio < 4.5) {
      findings.push({
        severity: 'error',
        line: lineOf(content, m.index),
        message: `contrast ${ratio.toFixed(2)}:1 < 4.5:1 in inline style: color ${colorDecl[1].trim()} on ${bgDecl[1].trim()}`,
      });
    }
  }
  return findings;
}

/**
 * External subresources. Everything must be inline or a data: URI; the only
 * allowed external references are Google Fonts stylesheet/preconnect links.
 */
function checkExternalRefs(content) {
  const findings = [];
  const flag = (index, message) => findings.push({ severity: 'error', line: lineOf(content, index), message });

  for (const m of content.matchAll(/<script\b[^>]*>/gi)) {
    const src = m[0].match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (src && !src[1].startsWith('data:')) {
      flag(m.index, `<script src="${src[1]}"> is not self-contained — inline the script`);
    }
  }
  for (const m of content.matchAll(/<link\b[^>]*>/gi)) {
    const href = m[0].match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (!href) continue;
    const rel = (m[0].match(/\brel\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    if (!isExternal(href[1])) continue;
    if (!isFontStylesheet(href[1])) {
      flag(m.index, `<link rel="${rel}" href="${href[1]}"> is not allowed — only Google Fonts links are external`);
    }
  }
  for (const m of content.matchAll(/<(img|iframe|source|video|audio|track)\b[^>]*>/gi)) {
    const src = m[0].match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    const srcset = m[0].match(/\bsrcset\s*=\s*["']([^"']+)["']/i);
    if (src && !src[1].startsWith('data:')) {
      flag(m.index, `<${m[1]} src="${src[1]}"> is not self-contained — inline it or use a data: URI`);
    }
    if (srcset && /https?:\/\//i.test(srcset[1])) {
      flag(m.index, `srcset references a remote URL — inline the media`);
    }
  }
  for (const m of content.matchAll(/url\(\s*(['"]?)(https?:\/\/[^)'"]+|\/\/[^)'"]+)\1\s*\)/gi)) {
    // @import url(...) is handled by the dedicated @import check below.
    if (/@import\s*$/i.test(content.slice(Math.max(0, m.index - 10), m.index))) continue;
    if (!isAllowedHost(m[2])) {
      flag(m.index, `css url(${m[2]}) is not allowed — inline the asset or use a data: URI`);
    }
  }
  for (const m of content.matchAll(/@import\s+(?:url\(\s*)?['"]?(https?:\/\/[^'")\s]+)/gi)) {
    if (!isAllowedHost(m[1])) {
      flag(m.index, `@import ${m[1]} is not allowed — only Google Fonts`);
    }
  }
  for (const m of content.matchAll(/\b(?:fetch|import)\(\s*['"`](https?:\/\/[^'"`]+)/g)) {
    flag(m.index, `runtime ${m[0].split('(')[0].trim()}(${m[1]}) — artifacts must not fetch at runtime`);
  }
  return findings;
}

/** `transition: all` and shorthands that imply it (no property listed). */
function checkTransitionShorthand(content) {
  const findings = [];
  for (const m of content.matchAll(/transition(?:-property)?\s*:\s*([^;}{]+)/g)) {
    const value = m[1].trim();
    if (m[0].startsWith('transition-property')) {
      if (/\ball\b/.test(value)) {
        findings.push({ severity: 'error', line: lineOf(content, m.index), message: 'transition-property: all — enumerate the transitioned properties' });
      }
      continue;
    }
    for (const group of value.split(',').map((g) => g.trim()).filter(Boolean)) {
      const first = group.split(/\s+/)[0].toLowerCase();
      if (first === 'all') {
        findings.push({ severity: 'error', line: lineOf(content, m.index), message: 'transition: all — enumerate the transitioned properties' });
      } else if (/^[\d.]+m?s$/.test(first) || /^(ease|linear|steps|cubic-bezier|spring)\b/.test(first)) {
        findings.push({ severity: 'error', line: lineOf(content, m.index), message: `transition "${group}" names no property — the shorthand implies all` });
      }
    }
  }
  return findings;
}

/**
 * Check one artifact's HTML content.
 * @param {string} content
 * @param {{name?: string}} [opts]
 * @returns {{findings: Array<{severity: string, line: number, message: string}>}}
 */
function checkArtifact(content, opts = {}) {
  const name = opts.name || 'artifact';
  const findings = [];
  findings.push(...checkExternalRefs(content));

  let css = '';
  for (const m of content.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    css += `${m[1]}\n`;
  }
  if (css.trim()) {
    const vars = collectVars(css);
    findings.push(...checkContrast(css, vars, 1));
    findings.push(...checkInlineStyles(content, vars));
    findings.push(...checkTransitionShorthand(css));
    const hasMotion = /@keyframes|animation\s*:|transition\s*:/.test(css);
    const hasReducedMotion = /prefers-reduced-motion/.test(content);
    if (hasMotion && !hasReducedMotion) {
      findings.push({
        severity: 'warning',
        line: 1,
        message: 'animates (keyframes/transition) with no prefers-reduced-motion rule — required by the build spec',
      });
    }
  } else {
    findings.push({ severity: 'warning', line: 1, message: 'no <style> block found — is this an artifact file?' });
  }

  return { name, findings };
}

function printHelp() {
  console.error('usage: node lib/artifact-check.js [--json] [--strict] <file.html...>');
}

module.exports = {
  checkArtifact,
  parseCssColor,
  resolveVars,
  collectVars,
  parseDeclarations,
  checkContrast,
  checkExternalRefs,
  checkTransitionShorthand,
  isAllowedHost,
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const strict = args.includes('--strict');
  const files = args.filter((a) => a !== '--json' && a !== '--strict');
  if (files.length === 0) {
    printHelp();
    process.exit(2);
  }
  const results = [];
  for (const file of files) {
    let content;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch (err) {
      console.error(`artifact-check: ${file}: ${err.message}`);
      process.exit(2);
    }
    results.push({ file, ...checkArtifact(content, { name: file }) });
  }
  const errors = results.reduce((n, r) => n + r.findings.filter((f) => f.severity === 'error').length, 0);
  const warnings = results.reduce((n, r) => n + r.findings.filter((f) => f.severity === 'warning').length, 0);
  if (json) {
    console.log(JSON.stringify({ files: results.length, errors, warnings, results }, null, 2));
  } else {
    for (const { file, findings } of results) {
      for (const f of findings) {
        console.log(`${file}:${f.line}: ${f.severity}: ${f.message}`);
      }
    }
    if (errors === 0 && warnings === 0) console.log('artifact-check: clean');
    else console.log(`artifact-check: ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`);
  }
  const failed = errors > 0 || (strict && warnings > 0);
  process.exit(failed ? 1 : 0);
}
