'use strict';
// Phase 4 (security): saved data from localStorage is checked before it reaches innerHTML.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { loadGame, newGame, GAMES } = require('./harness');

const noEvents = { events: 0 };
const XSS = '<img src=x onerror=alert(1)>';

// A fresh game's save, as a parsed object, plus the game it came from.
function goodSave(name) {
  const g = newGame(name, noEvents);
  g.run('saveGame()');
  return { g, save: JSON.parse(g.localStorage.getItem(name + '_game')) };
}
// Store `save` in g's localStorage and try to resume it.
function tryLoad(g, save, settings) {
  g.localStorage.setItem(g.name + '_game', JSON.stringify(save));
  if (settings !== undefined) g.localStorage.setItem(g.name + '_settings', JSON.stringify(settings));
  return g.run('loadSavedGame()');
}

for (const name of GAMES) {
  test(`${name}: a save with an HTML item name in the stash is not resumed`, () => {
    const { g, save } = goodSave(name);
    save.stash[XSS] = 5;
    assert.equal(tryLoad(g, save), false);
    // Booting with it starts a new game, and nothing from it reaches the page.
    const g2 = loadGame(name, { storage: { [name + '_game']: JSON.stringify(save) } });
    assert.equal(g2.run('Object.keys(G.stash).length'), 0);
    assert.doesNotMatch(g2.el('stashList').innerHTML, /<img/);
  });

  test(`${name}: a save with unknown names or non-numbers anywhere is not resumed`, () => {
    const bad = [
      s => { s.city = XSS; },
      s => { s.coat = '100<b>'; },
      s => { s.market = { [XSS]: 1 }; },
      s => { s.avgCost = { [Object.keys(s.prices)[0] || 'x']: 'NaN' }; },
      s => { s.safehouse = { [XSS]: 1 }; },
      s => { s.lastVisit = { [XSS]: 1 }; },
      s => { s.stash = null; },
      s => { s.corneredDrug = XSS; },
      s => { s.tippedCity = XSS; },
      s => { s.pendingFireSale = { drug: XSS, qty: 1, price: 1 }; },
      s => { s.coatsBought = '1'; },
    ];
    bad.forEach((spoil, i) => {
      const { g, save } = goodSave(name);
      spoil(save);
      assert.equal(tryLoad(g, save), false, `case ${i}`);
    });
  });

  test(`${name}: a JSON __proto__ key in the stash is not resumed`, () => {
    const { g } = goodSave(name);
    const raw = g.localStorage.getItem(name + '_game').replace('"stash":{', '"stash":{"__proto__":1,');
    g.localStorage.setItem(name + '_game', raw);
    assert.equal(g.run('loadSavedGame()'), false);
  });

  test(`${name}: a legitimate save with stock, a fire sale and older missing fields resumes`, () => {
    const { g, save } = goodSave(name);
    const item = g.run('DRUGS[0].name');
    save.stash[item] = 3;
    save.pendingFireSale = { drug: item, qty: 2, price: 10 };
    save.corneredDrug = item;
    delete save.avgCost; delete save.lastVisit; delete save.safehouse; delete save.prevPrices;
    assert.equal(tryLoad(g, save), true);
    assert.equal(g.run('G.stash[DRUGS[0].name]'), 3);
    assert.equal(g.run('[typeof G.avgCost, typeof G.lastVisit, typeof G.safehouse].join()'), 'object,object,object');
  });

  test(`${name}: bad report-card stats are not resumed, and an old save without them gets fresh ones`, () => {
    const bad = [
      s => { s.stats = 5; },
      s => { s.stats.profit = { [XSS]: 1 }; },
      s => { s.stats.profit = { [Object.keys(s.prices)[0] || 'x']: '9' }; },
      s => { s.stats.busts = '<b>'; },
      s => { s.stats.best = { drug: XSS, qty: 1, profit: 1 }; },
      s => { s.stats.best = 'x'; },
    ];
    bad.forEach((spoil, i) => {
      const { g, save } = goodSave(name);
      spoil(save);
      assert.equal(tryLoad(g, save), false, `case ${i}`);
    });
    const { g, save } = goodSave(name);
    delete save.stats;
    assert.equal(tryLoad(g, save), true);
    assert.equal(g.run('G.stats.busts + G.stats.interest + Object.keys(G.stats.profit).length'), 0);
    assert.equal(g.run('G.stats.best'), null);
  });

  test(`${name}: saved settings keep only known keys with finite numbers`, () => {
    const { g, save } = goodSave(name);
    const days = g.run('SETTINGS.days');
    assert.equal(tryLoad(g, save, { days: '<b>9</b>', cash: 777, extra: XSS, theme: 'bogus' }), true);
    assert.equal(g.run('SETTINGS.days'), days);
    assert.equal(g.run('SETTINGS.cash'), 777);
    assert.equal(g.run('"extra" in SETTINGS'), false);
  });

  test(`${name}: a rejected save leaves the current settings untouched`, () => {
    const { g, save } = goodSave(name);
    save.city = XSS;
    assert.equal(tryLoad(g, save, { cash: 777 }), false);
    assert.notEqual(g.run('SETTINGS.cash'), 777);
  });

  test(`${name}: a non-array high-score list does not stop the game ending`, () => {
    for (const stored of ['{}', '5', 'null', '"x"']) {
      const g = newGame(name, noEvents);
      g.localStorage.setItem(name + '_scores', stored);
      assert.equal(g.run('JSON.stringify(loadScores())'), '[]');
      g.run('endGame()');
      assert.equal(g.hidden('gameOver'), false, stored);
    }
  });

  test(`${name}: malformed high-score entries are dropped and the date is escaped`, () => {
    const g = newGame(name, noEvents);
    const ok = { net: 5, days: 30, cash: 100, debt: 0, interest: 1.1, date: XSS };
    g.localStorage.setItem(name + '_scores', JSON.stringify([ok, { net: 1 }, { ...ok, days: '<b>' }, null, 3]));
    assert.equal(g.run('loadScores().length'), 1);
    g.run('renderHighScores(loadScores())');
    const html = g.el('highScoreTable').innerHTML;
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&#60;img/);
  });

  test(`${name}: high-score entries with an unknown theme, difficulty or title are dropped`, () => {
    const g = newGame(name, noEvents);
    const ok = { net: 5, days: 30, cash: 100, debt: 0, interest: 1.1, date: 'd' };
    const theme = g.run('Object.keys(THEMES)[0]');
    g.localStorage.setItem(name + '_scores', JSON.stringify([
      ok, { ...ok, theme, diff: 'hard' }, { ...ok, theme: '__proto__' }, { ...ok, theme: XSS },
      { ...ok, diff: 'insane' }, { ...ok, title: XSS }, { ...ok, theme: 5 },
    ]));
    assert.equal(g.run('loadScores().length'), 2);
  });

  test(`${name}: the page declares a Content-Security-Policy that blocks remote scripts`, () => {
    const html = fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
    const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html);
    assert.ok(m, 'CSP meta tag');
    assert.match(m[1], /default-src 'none'/);
    assert.ok(m.index < html.indexOf('<style>'), 'CSP comes before the stylesheet');
  });

  // B15: fonts are embedded, so the page loads nothing from another host
  test(`${name}: fonts are embedded as data: woff2 and the page names no external host`, () => {
    const html = fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1];
    assert.match(csp, /font-src data:;/);
    assert.match(csp, /style-src 'unsafe-inline';/);
    assert.doesNotMatch(html, /googleapis|gstatic|<link /);
    const faces = [...html.matchAll(/@font-face \{ font-family: '([^']+)';[^}]*src: url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
    const want = name === 'dopewars' ? ['Bebas Neue', 'Share Tech Mono'] : ['Fredoka One', 'Nunito'];
    assert.deepEqual(faces.map(f => f[1]), want);
    for (const [, fam, data] of faces) {
      assert.equal(Buffer.from(data, 'base64').subarray(0, 4).toString('latin1'), 'wOF2', fam + ' is woff2');
      assert.match(html, new RegExp(`font-family: ?'${fam}'`), fam + ' is used');
    }
  });

  // B17: no inline handlers, so script-src allows only the one inline script, by its hash
  test(`${name}: the CSP allows scripts only by the hash of the inline script`, () => {
    const html = fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1];
    const src = /script-src ([^;]+);/.exec(csp)[1];
    assert.doesNotMatch(src, /unsafe-inline|unsafe-eval|https?:/);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1, 'one inline script');
    const lf = scripts[0][1].replace(/\r\n?/g, '\n'); // the browser hashes the parsed (LF) text
    assert.equal(src, `'sha256-${crypto.createHash('sha256').update(lf, 'utf8').digest('base64')}'`);
  });

  test(`${name}: no inline event handler attribute anywhere, static or in a template string`, () => {
    const html = fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
    const hits = html.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /[\s'"`]on[a-z]+\s*=\s*["'\\]/.test(l));
    assert.deepEqual(hits.map(([n]) => n), []);
    assert.doesNotMatch(html, /javascript:/i);
  });

  test(`${name}: every data-act names an entry in ACTIONS, and every ACTIONS entry is used`, () => {
    const g = loadGame(name);
    const html = fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
    const used = new Set([...html.matchAll(/data-act="([^"]*)"/g)].map(m => m[1]));
    const keys = g.run('Object.keys(ACTIONS)');
    assert.ok(used.size > 40);
    for (const a of used) assert.ok(keys.includes(a), `data-act="${a}" has no action`);
    for (const k of keys) {
      assert.ok(used.has(k), `ACTIONS.${k} is unused`);
      assert.equal(g.run(`typeof ACTIONS.${k}`), 'function', k);
    }
  });

  test(`${name}: the click delegate ignores unknown and disabled actions`, () => {
    const g = newGame(name, noEvents);
    const b = g.document.createElement('button');
    g.document.body.appendChild(b);
    b.setAttribute('data-act', 'constructor');
    assert.doesNotThrow(() => b.click(), 'inherited names are not actions');
    b.setAttribute('data-act', 'openHelp');
    b.disabled = true;
    b.click();
    assert.ok(g.hidden('helpOverlay'), 'a disabled button does nothing');
    b.disabled = false;
    b.click();
    assert.ok(!g.hidden('helpOverlay'), 'the delegate runs the named action');
  });
}

// B18: a bust (Candy Wars: hall monitor) waiting for pay or run is saved and asks again on load.
for (const name of GAMES) {
test(`${name}: a saved pending bust reopens its modal on load`, () => {
  const { g, save } = goodSave(name);
  const item = Object.keys(save.prices)[0];
  save.stash = { [item]: 10 };
  save.bust = { fine: 900, chance: 0.5 };
  const g2 = loadGame(name, { storage: { [name + '_game']: JSON.stringify(save) } });
  assert.deepEqual(JSON.parse(g2.run('JSON.stringify(G.bust)')), { fine: 900, chance: 0.5 });
  assert.equal(g2.hidden('bustOverlay'), false);
  assert.equal(g2.el('bustPay').textContent, 'PAY $900');
  assert.equal(g2.el('bustRun').textContent, 'RUN (50%)');
  assert.ok(g);
});

test(`${name}: a bad saved bust is dropped and the save still resumes`, () => {
  const bad = [XSS, { fine: '900', chance: 0.5 }, { fine: 900, chance: 2 }, { fine: -1, chance: 0.5 }, { fine: 900 }, [], 7];
  bad.forEach((b, i) => {
    const { g, save } = goodSave(name);
    save.bust = b;
    assert.equal(tryLoad(g, save), true, `case ${i}`);
    assert.equal(g.run('G.bust'), null, `case ${i}`);
    assert.equal(g.hidden('bustOverlay'), true, `case ${i}`);
  });
  const { g, save } = goodSave(name);
  delete save.bust; // saves from before B18
  assert.equal(tryLoad(g, save), true);
  assert.equal(g.run('G.bust'), null);
  assert.equal(g.run('G.stats.fined'), 0);
});

test(`${name}: a bad fines stat does not resume`, () => {
  const { g, save } = goodSave(name);
  save.stats.fined = '<b>';
  assert.equal(tryLoad(g, save), false);
});
}

// tools/csphash.js on scratch copies: --check fails on a stale hash, --dry-run writes nothing,
// the default mode (run here through docmap.js) fixes it and changes nothing else.
test('csphash: check, dry run and rewrite on scratch copies', () => {
  const ROOT = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csphash-'));
  try {
    for (const f of ['CLAUDE.md', 'dopewars.html', 'candywars.html']) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    const tool = (script, ...a) => execFileSync('node', [path.join(ROOT, 'tools', script), '--root', dir, ...a], { encoding: 'utf8', stdio: 'pipe' });
    tool('csphash.js', '--check');
    const p = path.join(dir, 'dopewars.html');
    const edited = fs.readFileSync(p, 'utf8').replace('<script>\r\n', '<script>\r\n  // edited\r\n');
    fs.writeFileSync(p, edited);
    assert.throws(() => tool('csphash.js', '--check'), 'stale hash fails --check');
    assert.match(tool('csphash.js', '--dry-run'), /dopewars\.html: would set/);
    assert.equal(fs.readFileSync(p, 'utf8'), edited, 'dry run writes nothing');
    tool('docmap.js');
    tool('csphash.js', '--check');
    const noHash = s => s.replace(/'sha256-[^']+'/, '');
    assert.equal(noHash(fs.readFileSync(p, 'utf8')), noHash(edited), 'only the hash changed');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
