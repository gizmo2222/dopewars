'use strict';
// tools/docmap.js: doc map line ranges follow the code, on scratch copies of the repo files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'tools', 'docmap.js');
const FILES = ['CLAUDE.md', 'dopewars.html', 'candywars.html'];

function scratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docmap-'));
  FILES.forEach(f => fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)));
  return dir;
}
const run = (dir, ...extra) => execFileSync('node', [SCRIPT, '--root', dir, ...extra], { encoding: 'utf8' });
const row = (md, area) => md.split('\n').find(l => l.startsWith(`| ${area} |`)).split('|').map(c => c.trim());

test('docmap: ranges shift when lines are added above a section, and a dry run writes nothing', () => {
  const dir = scratch();
  // a row with no section in one file keeps its — (no real row has one since B6, so make one)
  const md = path.join(dir, 'CLAUDE.md');
  fs.writeFileSync(md, fs.readFileSync(md, 'utf8').replace(/^(\| Safehouse \|[^|]*\|)[^|]*\|/m, '$1 — |'));
  try {
    run(dir);
    const before = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    const [, , dw0, cw0] = row(before, 'Market generation');
    const html = path.join(dir, 'dopewars.html');
    const src = fs.readFileSync(html, 'utf8').replace('  /* ─── GAME INIT ─── */', '  // a\n  // b\n  /* ─── GAME INIT ─── */');
    fs.writeFileSync(html, src);
    assert.match(run(dir, '--dry-run'), /would change/);
    assert.equal(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), before);
    run(dir);
    const after = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    const [, , dw1, cw1] = row(after, 'Market generation');
    const shift = r => r.split('-').map(Number);
    assert.deepEqual(shift(dw1), shift(dw0).map(n => n + 2));
    assert.equal(cw1, cw0);
    assert.equal(row(after, 'Safehouse')[3], '—', 'a — cell is left alone');
    assert.match(run(dir), /^0 doc map/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('docmap: a missing symbol exits 1 and leaves CLAUDE.md alone', () => {
  const dir = scratch();
  try {
    const before = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    const html = path.join(dir, 'candywars.html');
    fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace(/^  function generateMarket/m, '  function genMarket'));
    assert.throws(() => run(dir), e => e.status === 1);
    assert.equal(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), before);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('docmap: the committed doc map is current', () => {
  assert.match(run(ROOT, '--dry-run'), /^0 doc map/);
});
