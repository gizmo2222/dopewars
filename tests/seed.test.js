'use strict';
// Seeded random stream: same seed gives the same game, saves continue the stream, ?seed= links,
// Replay this seed and the copyable link on game over, and save checks for seed and rngState.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, newGame, GAMES } = require('./harness');

const SETTINGS = { events: 0.5 };

// A game on a given seed, started the way Replay starts one.
function seeded(name, seed, settings = SETTINGS, opts = {}) {
  const g = newGame(name, settings, opts);
  g.ctx.__seed = seed;
  g.run('startSeeded(__seed)');
  return g;
}

// One fixed move: buy as much as possible of the first item on sale, clear any popup, travel on.
function trip(g) {
  g.run(`(() => {
    const d = DRUGS.find(x => G.prices[x.name] && G.market[x.name] > 0);
    if (d) buyMax(d.name);
    document.querySelectorAll('.overlay').forEach(o => o.classList.add('hidden'));
    eventQueue = [];
    const i = CITIES.findIndex(c => c.name === G.city);
    travel(CITIES[(i + 1) % CITIES.length].name);
  })()`);
  g.flushTimers();
}

const snap = g => g.run('JSON.stringify({ p: G.prices, m: G.market, c: G.cash, d: G.debt, s: G.stash, day: G.day, coat: G.coat, r: G.rngState })');

for (const name of GAMES) {
  test(`${name}: the same seed gives the same markets and events over several trips`, () => {
    const a = seeded(name, 4242, SETTINGS, { seed: 1 });
    const b = seeded(name, 4242, SETTINGS, { seed: 2 }); // harness seed differs; the game seed decides
    assert.equal(snap(a), snap(b));
    for (let i = 0; i < 8; i++) {
      trip(a); trip(b);
      assert.equal(snap(a), snap(b), `trip ${i + 1}`);
      assert.deepEqual(a.logLines(), b.logLines(), `log after trip ${i + 1}`);
    }
    assert.equal(a.G.seed, 4242);
  });

  test(`${name}: different seeds give different games`, () => {
    const a = seeded(name, 1);
    const b = seeded(name, 2);
    const runA = [snap(a)], runB = [snap(b)];
    for (let i = 0; i < 3; i++) { trip(a); trip(b); runA.push(snap(a)); runB.push(snap(b)); }
    assert.notDeepEqual(runA, runB);
    assert.notEqual(a.run('JSON.stringify(G.prices)'), b.run('JSON.stringify(G.prices)'));
  });

  test(`${name}: every roll during play comes from the seeded stream, not Math.random`, () => {
    const g = seeded(name, 77, { events: 1 });
    g.run('Math.random = () => { throw new Error("Math.random used during play"); }');
    for (let i = 0; i < 12 && g.G.day < g.G.maxDays; i++) trip(g);
    assert.ok(g.G.day > 1);
  });

  test(`${name}: save, reload and continue gives the same next market as not reloading`, () => {
    const a = seeded(name, 9001);
    for (let i = 0; i < 4; i++) trip(a);
    a.run('saveGame()');
    const storage = {};
    for (const k of ['_game', '_settings']) storage[name + k] = a.localStorage.getItem(name + k);
    const b = loadGame(name, { storage, seed: 555 });
    assert.equal(b.G.seed, 9001);
    assert.equal(b.G.rngState, a.G.rngState);
    trip(a); trip(b);
    assert.equal(snap(b), snap(a));
    trip(a); trip(b);
    assert.equal(snap(b), snap(a));
  });

  test(`${name}: ?seed= accepts 1..4294967295 digits only`, () => {
    const g = loadGame(name);
    const p = s => { g.ctx.__q = s; return g.run('parseSeed(__q)'); };
    assert.equal(p('?seed=42'), 42);
    assert.equal(p('?theme=x&seed=7'), 7);
    assert.equal(p('?seed=1'), 1);
    assert.equal(p('?seed=4294967295'), 4294967295);
    for (const junk of ['', '?', '?seed=', '?seed=0', '?seed=4294967296', '?seed=99999999999', '?seed=12ab',
      '?seed=-5', '?seed=1.5', '?seed=%31', '?seed= 3', '?seeds=4', '?myseed=4']) {
      assert.equal(p(junk), null, junk);
    }
  });

  test(`${name}: a ?seed= link seeds the game started from the settings modal, once`, () => {
    const g = loadGame(name, { search: '?seed=31337' });
    assert.equal(g.run('pendingSeed'), 31337);
    assert.notEqual(g.G.seed, 31337); // the board behind the settings modal keeps the URL seed waiting
    g.run('startFromSettings()');
    assert.equal(g.G.seed, 31337);
    assert.equal(g.run('pendingSeed'), null);
    g.run('newGame()');
    assert.notEqual(g.G.seed, 31337);

    const junk = loadGame(name, { search: '?seed=0' });
    assert.equal(junk.run('pendingSeed'), null);
    junk.run('startFromSettings()');
    assert.ok(Number.isInteger(junk.G.seed) && junk.G.seed > 0);
  });

  test(`${name}: a saved game still resumes with a ?seed= link, and the seed waits for the next game`, () => {
    const a = seeded(name, 123);
    trip(a);
    a.run('saveGame()');
    const storage = { [name + '_game']: a.localStorage.getItem(name + '_game'), [name + '_settings']: a.localStorage.getItem(name + '_settings') };
    const b = loadGame(name, { storage, search: '?seed=777' });
    assert.equal(b.G.seed, 123);
    assert.equal(b.G.day, 2);
    assert.equal(b.run('pendingSeed'), 777);
    b.run('newGame()');
    assert.equal(b.G.seed, 777);
  });

  test(`${name}: game over shows the seed, and Replay keeps the seed and the settings`, () => {
    const settings = { days: 45, cash: 3000, debt: 1000, events: 0.3 };
    const g = newGame(name, settings);
    const seed = g.G.seed;
    const start = snap(g);
    for (let i = 0; i < 3; i++) trip(g);
    g.run('endGame()');
    assert.equal(g.el('goSeedNum').textContent, String(seed));
    assert.equal(g.el('goSeedLink').value, `http://localhost:8080/${name}.html?seed=${seed}`);
    assert.match(g.el('replaySeed').getAttribute('onclick'), /startSeeded\(G\.seed\)/);
    g.run(g.el('replaySeed').getAttribute('onclick'));
    assert.equal(g.G.seed, seed);
    assert.equal(g.G.day, 1);
    assert.equal(snap(g), start);
    for (const [k, v] of Object.entries(settings)) assert.equal(g.run(`SETTINGS.${k}`), v, k);
    assert.ok(g.hidden('gameOver'));
    assert.ok(g.hidden('settingsOverlay'));
  });

  test(`${name}: the seed link drops any old query and copies, or is selected when the clipboard is missing`, async () => {
    const g = loadGame(name, { search: '?seed=5&x=1' });
    g.run('startFromSettings(); endGame()');
    const link = `http://localhost:8080/${name}.html?seed=5`;
    assert.equal(g.el('goSeedLink').value, link);
    g.run('copySeedLink()');
    assert.match(g.el('goSeedMsg').textContent, /selected/i);
    assert.equal(g.document.activeElement, g.el('goSeedLink'));

    let copied = null;
    g.ctx.navigator = { clipboard: { writeText: async v => { copied = v; } } };
    g.run('copySeedLink()');
    await new Promise(r => setImmediate(r));
    assert.equal(copied, link);
    assert.match(g.el('goSeedMsg').textContent, /copied/i);

    g.ctx.navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
    g.el('goSeedMsg').textContent = '';
    g.run('copySeedLink()');
    await new Promise(r => setImmediate(r));
    assert.match(g.el('goSeedMsg').textContent, /selected/i);
  });

  test(`${name}: cleanSave rejects bad seed values and gives old saves a fresh stream`, () => {
    const g = newGame(name);
    const fresh = () => g.run('JSON.parse(JSON.stringify(G))');
    const check = s => { g.ctx.__s = s; return g.run('cleanSave(__s, SETTINGS.theme)'); };
    assert.ok(check(fresh()));
    for (const bad of [-1, 1.5, 4294967296, '5', null, true, {}, []]) {
      const s1 = fresh(); s1.seed = bad;
      assert.equal(check(s1), null, `seed ${JSON.stringify(bad)}`);
      const s2 = fresh(); s2.rngState = bad;
      assert.equal(check(s2), null, `rngState ${JSON.stringify(bad)}`);
    }
    const edge = fresh(); edge.seed = 0; edge.rngState = 4294967295;
    assert.ok(check(edge));

    const old = fresh(); delete old.seed; delete old.rngState;
    const out = check(old);
    assert.ok(out);
    assert.ok(Number.isInteger(out.seed) && out.seed > 0);
    assert.equal(out.rngState, out.seed);

    // An old save without them resumes and plays on.
    const storage = { [name + '_game']: JSON.stringify((() => { const s = fresh(); delete s.seed; delete s.rngState; return s; })()) };
    const r = loadGame(name, { storage });
    assert.ok(Number.isInteger(r.G.seed));
    trip(r);
    assert.equal(r.G.day, 2);
  });
}
