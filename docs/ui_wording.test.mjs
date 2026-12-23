// Wording guard: every visible UI string follows docs/ui_glossary.md.
// 1. none of the glossary's rejected variants may appear in UI source text;
// 2. no ASCII-only code word (indoor, lift, debug, undefined ...) may appear in a visible label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = fileURLToPath(new URL('.', import.meta.url));
const glossary = readFileSync(join(DOCS, 'ui_glossary.md'), 'utf8');
const config = JSON.parse(glossary.match(/```json\n([\s\S]*?)\n```/)[1]);
const CJK = /[一-鿿]/;

// owner-v*: standalone owner comparison pages with multi-MB inlined bundles, not app UI.
const SKIP_DIRS = new Set(['references', 'assets', 'icons', 'node_modules']);
const SKIP_DIR_RE = /^owner-v\d+$/;
function collect(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { if (!SKIP_DIRS.has(name) && !SKIP_DIR_RE.test(name)) collect(path, out); continue; }
    if (/\.test\.mjs$/.test(name) || /^Home3D-/.test(name)) continue;
    if (/\.(js|html)$/.test(name)) out.push(path);
  }
  return out;
}
const files = collect(DOCS);
assert.ok(files.length > 50, 'UI source files found');

// Source lines without comments. Trailing // comments need a leading space and are cut off.
function codeLines(text) {
  return text.split('\n').map((line, i) => {
    if (line.length > 4000) return null; // minified or inlined bundle line, not a UI label
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('<!--')) return null;
    return { n: i + 1, text: line.replace(/\s\/\/\s.*$/, '').replace(/<!--.*?-->/g, '') };
  }).filter(Boolean);
}
// Known legacy-data migration (rewrites an old dog name in saved layouts); not a visible label.
// 「全景|」 「俯瞰|」 sit in patterns of what he may say; the buttons still read 鳥瞰.
const EXEMPT = line => /(?:全景|俯瞰)\||replaceAll\('麻吉'|includes\('麻吉'\)/.test(line);

test('glossary-rejected variants do not appear in UI strings', () => {
  const patterns = config.rejectedPatterns.map(p => new RegExp(p));
  const hits = [];
  for (const file of files) {
    for (const { n, text } of codeLines(readFileSync(file, 'utf8'))) {
      if (!CJK.test(text) && !/Roadmap|Wish list|Tech info|Tutorial|km/.test(text)) continue;
      if (EXEMPT(text)) continue;
      for (const word of config.rejected) if (text.includes(word)) hits.push(`${relative(DOCS, file)}:${n} 「${word}」`);
      for (const re of patterns) if (re.test(text)) hits.push(`${relative(DOCS, file)}:${n} /${re.source}/`);
    }
  }
  assert.deepEqual(hits, []);
});

test('the dog is always spelled 瑪吉, never 麻吉, in UI text', () => {
  const hits = [];
  for (const file of files) for (const { n, text } of codeLines(readFileSync(file, 'utf8'))) {
    if (text.includes('麻吉') && !EXEMPT(text)) hits.push(`${relative(DOCS, file)}:${n}`);
  }
  assert.deepEqual(hits, []);
});

// Visible-label extraction. HTML markup (outside scripts): text nodes and title/aria-label/placeholder/alt.
// Script code: only string literals count, and only when they are label-like (sent to textContent/title/
// aria-label/toast/hints, containing markup, or mixing Chinese with other words).
function stripTemplates(s) { return s.replace(/\$\{[^}]*\}/g, ''); }
function markupLabels(markup, labels) {
  for (const m of markup.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) labels.push(m[1]);
  for (const m of markup.matchAll(/>([^<>]*[A-Za-z\u4e00-\u9fff][^<>]*)</g)) labels.push(m[1]);
}
const LITERAL = /'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g;
const SINK = /(?:\.(?:textContent|innerText|title|placeholder)\s*=\s*|setAttribute\(\s*['"](?:aria-label|title|placeholder)['"]\s*,\s*|\b(?:toast|showHint|setTarget\??\.?)\(\s*)$/;
function scriptLabels(code, labels) {
  for (const m of code.matchAll(LITERAL)) {
    const lit = m[1] ?? m[2] ?? m[3] ?? '';
    const before = code.slice(Math.max(0, m.index - 60), m.index);
    if (lit.includes('<')) markupLabels(lit, labels);
    if (SINK.test(before) || CJK.test(lit)) labels.push(lit.replace(/<[^>]*>/g, ' '));
  }
}
function labelsOf(text, isHtml = false) {
  const labels = [];
  if (isHtml) {
    const scripts = [...text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    markupLabels(text.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style[^>]*>[\s\S]*?<\/style>/g, ''), labels);
    for (const code of scripts) scriptLabels(code, labels);
  } else scriptLabels(text, labels);
  return labels.map(stripTemplates);
}
function blacklistRegex() { return new RegExp(`(?<![A-Za-z0-9_-])(?:${config.asciiBlacklist.join('|')})(?![A-Za-z0-9_-])`, 'i'); }

test('visible labels contain none of the code-like ASCII words', () => {
  const bad = blacklistRegex();
  const hits = [];
  for (const file of files) {
    const text = codeLines(readFileSync(file, 'utf8')).map(l => l.text).join('\n');
    for (const label of labelsOf(text, file.endsWith('.html'))) if (bad.test(label)) hits.push(`${relative(DOCS, file)}: ${label.slice(0, 80)}`);
  }
  assert.deepEqual([...new Set(hits)], []);
});

test('the guard itself catches a bad label and a rejected variant', () => {
  const bad = blacklistRegex();
  assert.ok(bad.test('搭 lift 上樓'));
  assert.ok(bad.test('undefined'));
  assert.ok(bad.test('NaN 公里'));
  assert.ok(bad.test('indoor walk'));
  assert.ok(!bad.test('走出家門'));
  assert.ok(config.rejected.includes('健行路徑'));
  assert.ok(labelsOf('<button title="返回室內模型">室內</button>', true).includes('室內'));
  assert.ok(labelsOf("btn.textContent='lift 上樓'").includes('lift 上樓'));
  assert.ok(labelsOf("el.innerHTML='<button>stairs</button>'").includes('stairs'));
  assert.ok(!labelsOf("if(a>null&&b<c){}").some(x => /null/.test(x)));
});

test('glossary lists the chosen terms for the core concepts', () => {
  for (const term of ['散步', '路線', '俯視', '鳥瞰', '遠景', '跟隨', '大環境', '核心筒', '電梯', '樓梯', '出發', '結束', '回家', '早上', '傍晚']) {
    assert.ok(glossary.includes(term), term);
  }
});
