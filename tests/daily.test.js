'use strict';
// Daily Deal (B9): the UTC date as the seed, Medium settings, and a copyable result on game over.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, newGame, GAMES } = require('./harness');

// Freeze the game's clock: new Date() with no arguments returns the given instant.
function at(g, iso) {
  g.ctx.__now = iso;
  g.run(`Date = class extends Date { constructor(...a) { super(...(a.length ? a : [__now])); } }`);
}
// A daily started from the settings modal after a non-Medium game, on the second theme.
function daily(name, iso = '2026-11-25T12:00:00Z', opts = {}) {
  const g = newGame(name, { days: 90, cash: 5000, debt: 0, interest: 1.05, events: 0 }, opts);
  at(g, iso);
  g.run(`openSettings(); selectTheme(document.querySelectorAll('#set-theme .sopt')[1].dataset.theme); startDaily()`);
  return g;
}

for (const name of GAMES) {
  test(`${name}: the daily seed is the UTC date as YYYYMMDD`, () => {
    const g = loadGame(name, { seed: 1 });
    assert.equal(g.run(`dailySeed(new Date('2026-11-25T00:00:00Z'))`), 20261125);
    assert.equal(g.run(`dailyDate(new Date('2026-11-25T23:30:00-05:00'))`), '2026-11-26', 'UTC, not local time');
    assert.equal(g.run(`isSeed(dailySeed(new Date('2099-12-31T00:00:00Z')))`), true);
  });

  test(`${name}: DAILY DEAL starts today's seed on the Medium preset and keeps the theme`, () => {
    const g = daily(name);
    assert.equal(g.run('G.seed'), 20261125);
    assert.equal(g.run('G.daily'), '2026-11-25');
    assert.equal(g.run('G.day'), 1);
    const medium = g.run('PRESETS.medium');
    for (const k of Object.keys(medium)) assert.equal(g.run(`SETTINGS.${k}`), medium[k], k);
    assert.equal(g.run('G.maxDays'), 30);
    assert.equal(g.run('SETTINGS.theme'), g.run(`document.querySelectorAll('#set-theme .sopt')[1].dataset.theme`));
    assert.ok(g.hidden('settingsOverlay'));
    assert.equal(JSON.parse(g.localStorage.getItem(`${name}_game`)).daily, '2026-11-25');
  });

  test(`${name}: everyone playing the same day gets the same market`, () => {
    const a = daily(name, '2026-11-25T01:00:00Z', { seed: 1 });
    const b = daily(name, '2026-11-25T22:00:00Z', { seed: 2 });
    const c = daily(name, '2026-11-26T01:00:00Z', { seed: 1 });
    const market = g => g.run('JSON.stringify({ p: G.prices, m: G.market })');
    assert.equal(market(a), market(b));
    assert.notEqual(market(a), market(c));
  });

  test(`${name}: a daily game over shows the result text and COPY RESULT`, () => {
    const g = daily(name);
    g.run('G.cash = 12345; G.debt = 0; G.bank = 0; endGame()');
    assert.ok(!g.hidden('goDaily'));
    const text = g.el('goShare').value;
    const label = name === 'dopewars' ? 'Dope Wars' : 'Candy Wars';
    assert.match(text, new RegExp(`^${label} Daily Deal 2026-11-25\\n.+\\nNet worth \\$12,345\\n.+, 30 days$`));
    assert.doesNotMatch(text, /http|seed=/, 'no links in the share text');
    g.run(g.el('copyShare').getAttribute('onclick'));
    assert.match(g.el('goShareMsg').textContent, /^Result selected/); // no clipboard in the test DOM
  });

  test(`${name}: an ordinary game over hides the daily result`, () => {
    const g = daily(name);
    g.run('endGame()');
    g.run('startSeeded(G.seed)'); // Replay this seed: same seed, ordinary game
    assert.equal(g.run('G.daily'), undefined);
    g.run('endGame()');
    assert.ok(g.hidden('goDaily'));
    assert.equal(g.el('goShare').value, '');
  });

  test(`${name}: a saved daily resumes with its date and a bad date is refused`, () => {
    const g = daily(name);
    const keys = [`${name}_game`, `${name}_settings`];
    const storage = Object.fromEntries(keys.map(k => [k, g.localStorage.getItem(k)]));
    const again = loadGame(name, { seed: 3, storage });
    assert.equal(again.run('G.daily'), '2026-11-25');
    assert.ok(again.hidden('settingsOverlay'), 'the save resumed');
    const save = JSON.parse(storage[keys[0]]);
    for (const bad of [20261125, '<b>x</b>', '2026-11-25x']) {
      assert.equal(g.run(`cleanSave(${JSON.stringify({ ...save, daily: bad })}, SETTINGS.theme)`), null, String(bad));
    }
  });
}
