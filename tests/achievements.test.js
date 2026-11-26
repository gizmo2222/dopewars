'use strict';
// Local achievements (B13): checks at game end, the last-day rule, storage, validation, backup, old saves.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, newGame, GAMES } = require('./harness');

const noEvents = { events: 0 };
const key = name => `${name}_achievements`;
const stored = (g, name) => JSON.parse(g.localStorage.getItem(key(name)) || '{}');
const ids = (g, name) => Object.keys(stored(g, name)).sort();
// End the game on the last day (a full run) or on the current day (an END GAME quit).
const finish = g => g.run('G.day = G.maxDays; endGame()');

for (const name of GAMES) {
  test(`${name}: a day-1 END GAME quit earns nothing`, () => {
    const g = newGame(name, noEvents);
    g.run('confirmEndGame()');
    assert.ok(g.run('G.ended'));
    assert.deepEqual(stored(g, name), {});
    assert.doesNotMatch(g.el('goReport').textContent, /ACHIEVEMENTS/);
  });

  test(`${name}: playing to the last day with no busts or muggings earns both`, () => {
    const g = newGame(name, noEvents);
    finish(g);
    assert.deepEqual(ids(g, name), ['clean', 'unmugged']);
    assert.match(stored(g, name).clean, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(g.el('goReport').textContent, /ACHIEVEMENTS/);
    assert.match(g.el('goReport').textContent, /NEW!/);
  });

  test(`${name}: a bust or a mugging on a full run blocks that achievement`, () => {
    const g = newGame(name, noEvents);
    g.run('G.stats.busts = 1; G.stats.muggings = 1');
    finish(g);
    assert.deepEqual(ids(g, name), []);
  });

  test(`${name}: clearing the debt by day 10 counts even on an early quit; day 11 does not`, () => {
    const g = newGame(name, noEvents);
    g.run('G.day = 10; G.cash = G.debt + 50; payAllLoan()');
    assert.equal(g.run('G.stats.debtFreeDay'), 10);
    g.run('endGame()');
    assert.deepEqual(ids(g, name), ['debtfree']);

    const late = newGame(name, noEvents);
    late.run('G.day = 11; G.cash = G.debt; payDebt(G.debt)');
    assert.equal(late.run('G.stats.debtFreeDay'), 11);
    late.run('G.debt = 500; G.cash = 500; payAllLoan()'); // clearing it again keeps the first day
    assert.equal(late.run('G.stats.debtFreeDay'), 11);
    late.run('endGame()');
    assert.deepEqual(ids(late, name), []);
  });

  test(`${name}: $10,000 profit on a cheap item counts, on a dear item it does not`, () => {
    const g = newGame(name, noEvents);
    g.run('G.stats.profit[DRUGS.reduce((a, b) => b.base > a.base ? b : a).name] = 50000');
    g.run('endGame()');
    assert.deepEqual(ids(g, name), []);
    const c = newGame(name, noEvents);
    c.run('G.stats.profit[DRUGS.reduce((a, b) => b.base < a.base ? b : a).name] = 10000; endGame()');
    assert.deepEqual(ids(c, name), ['cheap']);
  });

  test(`${name}: filling an order and a $1M net worth count on an early quit`, () => {
    const g = newGame(name, noEvents);
    g.run(`const d = cheapNames()[0];
           G.stash[d] = 5; G.order = { item: d, city: G.city, qty: 5, pay: 100, until: G.day + 2 }; fillOrder();`);
    assert.equal(g.run('G.stats.orders'), 1);
    g.run('G.debt = 0; G.cash = 1000000; endGame()');
    assert.deepEqual(ids(g, name), ['million', 'order']);
  });

  test(`${name}: a Daily Deal and a Hard game count only played to the last day`, () => {
    const quit = loadGame(name);
    quit.run('startDaily(); G.day = 5; endGame()');
    assert.deepEqual(ids(quit, name), []);
    const daily = loadGame(name);
    daily.run('startDaily()');
    finish(daily);
    assert.ok(ids(daily, name).includes('daily'));

    const hard = loadGame(name);
    hard.run('Object.assign(SETTINGS, PRESETS.hard, { events: 0 }); newGame(); closeSettings()');
    hard.run('G.debt = 0; G.cash = 5000');
    finish(hard);
    assert.ok(!ids(hard, name).includes('hard'), 'events changed: custom, not Hard');
    const real = loadGame(name);
    real.run('Object.assign(SETTINGS, PRESETS.hard); newGame(); closeSettings(); G.debt = 0; G.cash = 5000');
    finish(real);
    assert.ok(ids(real, name).includes('hard'));
    const broke = loadGame(name);
    broke.run('Object.assign(SETTINGS, PRESETS.hard); newGame(); closeSettings()');
    finish(broke);
    assert.ok(!ids(broke, name).includes('hard'), 'net worth below zero');
  });

  test(`${name}: unlocks persist across games and keep their first date`, () => {
    const g = loadGame(name, { storage: { [key(name)]: JSON.stringify({ clean: '2020-01-02' }) } });
    g.run('Object.assign(SETTINGS, { events: 0 }); newGame(); closeSettings()');
    finish(g);
    assert.equal(stored(g, name).clean, '2020-01-02');
    assert.ok(stored(g, name).unmugged);
    assert.match(g.el('goReport').textContent, /EARNED/);
    g.run('openHighScores()');
    const list = g.el('achievementList').textContent;
    assert.match(list, /2 OF 8/);
    assert.match(list, /2020-01-02/);
    assert.equal(g.el('achievementList').innerHTML.split('ach locked').length - 1, 6);
  });

  test(`${name}: stored unlocks with unknown ids or bad dates are dropped`, () => {
    const bad = { debtfree: '2026-01-01', bogus: '2026-01-01', clean: '<img src=x>', million: 5, order: '2026-1-1', hard: null };
    const g = loadGame(name, { storage: { [key(name)]: JSON.stringify(bad) } });
    assert.deepEqual(JSON.parse(JSON.stringify(g.run('loadAchievements()'))), { debtfree: '2026-01-01' });
    g.run('openHighScores()');
    assert.doesNotMatch(g.el('achievementList').innerHTML, /<img/);
    assert.match(g.el('achievementList').textContent, /1 OF 8/);
    for (const raw of ['not json', '[1,2]', '"2026-01-01"', 'null']) {
      const h = loadGame(name, { storage: { [key(name)]: raw } });
      assert.deepEqual(JSON.parse(JSON.stringify(h.run('loadAchievements()'))), {}, raw);
      h.run('openHighScores()'); // renders without throwing
      assert.match(h.el('achievementList').textContent, /0 OF 8/);
    }
  });

  test(`${name}: backup carries achievements; import merges them keeping the earlier date`, () => {
    const src = loadGame(name, { storage: { [key(name)]: JSON.stringify({ clean: '2026-03-01', order: '2026-05-05' }) } });
    src.run('openHighScores(); exportBackup()');
    const text = src.el('backupText').value;
    assert.deepEqual(JSON.parse(text).achievements, { clean: '2026-03-01', order: '2026-05-05' });

    const dst = loadGame(name, { storage: { [key(name)]: JSON.stringify({ clean: '2026-01-01', order: '2026-09-09', hard: '2026-02-02' }) } });
    dst.run('openHighScores()');
    dst.el('backupText').value = text;
    dst.run('importBackup()');
    assert.deepEqual(stored(dst, name), { clean: '2026-01-01', order: '2026-05-05', hard: '2026-02-02' });

    const fresh = loadGame(name);
    fresh.run('openHighScores()');
    fresh.el('backupText').value = text;
    fresh.run('importBackup()');
    assert.match(fresh.el('backupMsg').textContent, /2 new achievements/);
    assert.match(fresh.el('achievementList').textContent, /2 OF 8/);
  });

  test(`${name}: old backups without achievements import; damaged ones are refused`, () => {
    const g = loadGame(name, { storage: { [key(name)]: JSON.stringify({ clean: '2026-01-01' }) } });
    g.run('openHighScores()');
    g.el('backupText').value = JSON.stringify({ backup: name, v: 1, scores: [] });
    g.run('importBackup()');
    assert.match(g.el('backupMsg').textContent, /Imported 0 new scores/);
    assert.deepEqual(stored(g, name), { clean: '2026-01-01' });

    g.el('backupText').value = JSON.stringify({ backup: name, v: 1, scores: [], achievements: ['clean'] });
    g.run('importBackup()');
    assert.match(g.el('backupMsg').textContent, /achievements in that backup are damaged/);

    g.el('backupText').value = JSON.stringify({ backup: name, v: 1, achievements: { bogus: '2026-01-01', hard: 'soon', order: '2025-12-31' } });
    g.run('importBackup()');
    assert.deepEqual(stored(g, name), { clean: '2026-01-01', order: '2025-12-31' });
  });

  test(`${name}: saves from before achievements load; a bad debtFreeDay or orders is refused`, () => {
    const g = newGame(name, noEvents);
    g.run('G.day = 4; saveGame()');
    const save = JSON.parse(g.localStorage.getItem(`${name}_game`));
    const settings = g.localStorage.getItem(`${name}_settings`);
    delete save.stats.debtFreeDay; delete save.stats.orders;
    const old = loadGame(name, { storage: { [`${name}_game`]: JSON.stringify(save), [`${name}_settings`]: settings } });
    assert.equal(old.run('G.day'), 4);
    assert.equal(old.run('G.stats.debtFreeDay'), 0);
    assert.equal(old.run('G.stats.orders'), 0);

    for (const bad of [{ debtFreeDay: 'x' }, { orders: null }]) {
      const s = JSON.parse(JSON.stringify(save));
      Object.assign(s.stats, bad);
      const h = loadGame(name, { storage: { [`${name}_game`]: JSON.stringify(s), [`${name}_settings`]: settings } });
      assert.notEqual(h.run('G.day'), 4, JSON.stringify(bad));
    }
  });
}
