'use strict';
// Refreshes the line ranges in the CLAUDE.md doc map from the two game files.
//   node tools/docmap.js [--root <dir>] [--dry-run]
// It also runs tools/csphash.js, so the CSP script hash follows every edit to the inline script.
// Each table row's start is found from its first key symbol (a function, const/let, or #id),
// backed up to a section comment just above it; a row ends where the next row starts. The CSS row
// spans <style>..</style>; the last row ends just before </script>. Exits 1 if a symbol is missing.
const fs = require('fs');
const path = require('path');

const FILES = ['dopewars.html', 'candywars.html'];

function anchorLine(lines, sym) {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pats = sym.startsWith('#')
    ? [new RegExp(`id="${esc(sym.slice(1))}"`)]
    : [new RegExp(`^  (async )?function ${esc(sym)}\\b`),
       new RegExp(`^  (const|let|var) ${esc(sym)}\\b`),
       new RegExp(`^  (const|let|var) [^=]*\\b${esc(sym)}\\b`)];
  for (const re of pats) {
    const i = lines.findIndex(l => re.test(l));
    if (i >= 0) {
      let j = i; // back up to a section comment within five lines above
      for (let k = i - 1; k >= Math.max(0, i - 5); k--) {
        if (/^\s*(\/\*\s*─|<!--)/.test(lines[k])) { j = k; break; }
      }
      return j + 1;
    }
  }
  return 0;
}

function refresh(md, sources) {
  const all = md.split('\n');
  const rows = [];
  for (let i = 0; i < all.length; i++) {
    const cells = all[i].split('|');
    if (cells.length !== 6 || !/^\s*(\d+-\d+|—)\s*$/.test(cells[2])) continue;
    rows.push({ i, cells });
  }
  if (!rows.length) throw new Error('no doc map rows found');
  const errors = [];
  FILES.forEach((file, f) => {
    const lines = sources[file].split('\n');
    const col = f + 2;
    const live = rows.filter(r => r.cells[col].trim() !== '—');
    const styleOpen = lines.findIndex(l => /<style>/.test(l)) + 1;
    const styleClose = lines.findIndex(l => /<\/style>/.test(l)) + 1;
    const scriptClose = lines.findIndex(l => /<\/script>/.test(l)) + 1;
    const starts = live.map((r, n) => {
      if (n === 0) return styleOpen;
      const sym = (r.cells[4].match(/`([^`]+)`/) || [])[1];
      const at = sym ? anchorLine(lines, sym) : 0;
      if (!at) errors.push(`${file}: no line for row "${r.cells[1].trim()}" (symbol ${sym})`);
      return at;
    });
    live.forEach((r, n) => {
      let start = starts[n], end;
      if (n === 0) end = styleClose;
      else end = n + 1 < live.length ? starts[n + 1] - 1 : scriptClose - 1;
      if (n === 1) start = styleClose + 1;
      r.cells[col] = ` ${start}-${end} `;
    });
    const presets = lines.findIndex(l => /^  const PRESETS\b/.test(l)) + 1;
    rows.forEach(r => {
      r.cells[4] = r.cells[4].replace(/`PRESETS` \((\d+)\/(\d+)\)/, (m, a, b) =>
        f === 0 ? `\`PRESETS\` (${presets}/${b})` : `\`PRESETS\` (${a}/${presets})`);
    });
  });
  if (errors.length) throw new Error(errors.join('\n'));
  rows.forEach(r => { all[r.i] = r.cells.join('|'); });
  return all.join('\n');
}

function main(argv) {
  const arg = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
  const root = arg('root') || path.join(__dirname, '..');
  const dry = argv.includes('--dry-run');
  const csp = require('./csphash.js').main(['--root', root, '--quiet'].concat(dry ? ['--dry-run'] : []));
  if (csp) return csp;
  const mdPath = path.join(root, 'CLAUDE.md');
  const md = fs.readFileSync(mdPath, 'utf8');
  const sources = {};
  FILES.forEach(f => { sources[f] = fs.readFileSync(path.join(root, f), 'utf8'); });
  let out;
  try { out = refresh(md, sources); } catch (e) { console.error(e.message); return 1; }
  const changed = md.split('\n').filter((l, i) => l !== out.split('\n')[i]).length;
  if (dry) { console.log(`${changed} doc map row(s) would change (dry run, nothing written)`); return 0; }
  if (changed) fs.writeFileSync(mdPath, out);
  console.log(`${changed} doc map row(s) updated`);
  return 0;
}

module.exports = { refresh, anchorLine };
if (require.main === module) process.exit(main(process.argv.slice(2)));
