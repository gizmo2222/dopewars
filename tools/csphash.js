'use strict';
// Keeps each game's CSP script-src hash equal to the sha256 of its one inline <script>.
//   node tools/csphash.js [--root <dir>] [--check] [--dry-run] [--quiet]
// Default: rewrite the hash in the CSP <meta> of both files when it is stale. --check: write
// nothing, exit 1 if any hash is stale. --dry-run: print what would change, write nothing.
// --quiet: say nothing about a file whose hash is current.
// The HTML parser turns CRLF (and a lone CR) into LF before the browser hashes the script, and the
// game files are CRLF, so the text is hashed with line endings normalised to LF.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILES = ['dopewars.html', 'candywars.html'];
const META = /(<meta http-equiv="Content-Security-Policy" content="[^"]*script-src )([^;"]*)/;

function scriptText(html) {
  const m = /<script>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('no inline <script>');
  if (/<script>/.test(html.slice(m.index + m[0].length))) throw new Error('more than one inline <script>');
  return m[1];
}

function scriptHash(html) {
  const text = scriptText(html).replace(/\r\n?/g, '\n');
  return `'sha256-${crypto.createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

// Returns { html, before, after } with the script-src value set to the script's hash.
function rewrite(html) {
  const m = META.exec(html);
  if (!m) throw new Error('no CSP <meta> with script-src');
  const after = scriptHash(html);
  return { html: html.replace(META, (_, head) => head + after), before: m[2], after };
}

function main(argv) {
  const arg = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
  const root = arg('root') || path.join(__dirname, '..');
  const check = argv.includes('--check');
  const dry = argv.includes('--dry-run');
  const quiet = argv.includes('--quiet');
  let stale = 0;
  for (const f of FILES) {
    const p = path.join(root, f);
    let r;
    try { r = rewrite(fs.readFileSync(p, 'utf8')); } catch (e) { console.error(`${f}: ${e.message}`); return 1; }
    if (r.before === r.after) { if (!quiet) console.log(`${f}: CSP hash current`); continue; }
    stale++;
    if (check) console.error(`${f}: CSP hash stale (have ${r.before}, script is ${r.after})`);
    else if (dry) console.log(`${f}: would set script-src ${r.after} (dry run, nothing written)`);
    else { fs.writeFileSync(p, r.html); console.log(`${f}: script-src set to ${r.after}`); }
  }
  return check && stale ? 1 : 0;
}

module.exports = { scriptText, scriptHash, rewrite, main };
if (require.main === module) process.exit(main(process.argv.slice(2)));
