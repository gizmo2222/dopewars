'use strict';
// B6: the safehouse (Dope Wars "Safe House", Candy Wars "Secret Treehouse") as a shop upgrade in both games.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, newGame, GAMES } = require('./harness');

const XSS = '<img src=x onerror=alert(1)>';

// Random events off and every roll queued by hand (fallback 0.99: no theft, no offers).
function calm(name, settings = {}) {
  const g = newGame(name, { events: 0, ...settings });
  g.run('var __q = []; rand = () => (__q.length ? __q.shift() : 0.99)');
  return g;
}
const rigq = (g, vals) => g.run(`__q.push(...${JSON.stringify(vals)})`);
const items = g => g.run('DRUGS.map(d => d.name)');
const owned = (name, setup = '') => { const g = calm(name); g.run('G.hasSafehouse = true; G.coat = 100; ' + setup); return g; };

for (const name of GAMES) {
  test(`${name}: buying the safehouse sets hasSafehouse and shows the button`, () => {
    const g = calm(name);
    assert.equal(g.el('safehouseBtn').style.display, 'none');
    g.run('G.cash = 5000');
    g.call('buyUpgrade', 'safehouse');
    assert.equal(g.G.hasSafehouse, true);
    assert.equal(g.G.cash, 1000);
    assert.equal(g.el('safehouseBtn').style.display, '');
    g.run('openSafehouse()');
    assert.equal(g.hidden('safehouseOverlay'), false);
  });

  test(`${name}: stash and retrieve move units and respect coat space`, () => {
    const g = owned(name);
    const [a, b] = items(g);
    g.run(`G.stash = { '${a}': 50 }; G.avgCost = { '${a}': 10 }`);
    g.call('shStash', a);
    assert.equal(g.G.stash[a], undefined);
    assert.equal(g.G.safehouse[a], 50);
    g.run(`G.stash['${b}'] = 80`);
    g.call('shRetrieve', a);
    assert.equal(g.G.stash[a], 20, 'only the free space is taken');
    assert.equal(g.G.safehouse[a], 30);
    g.call('shRetrieve', a);
    assert.equal(g.G.safehouse[a], 30, 'a full coat takes nothing');
    assert.match(g.logLines()[0], /No (carry space|room in your bag)/);
  });

  test(`${name}: rent is charged on a normal trip but not on a free car trip`, () => {
    const g = owned(name, 'G.cash = 1000');
    const cities = g.run('CITIES.map(c => c.name)').filter(c => c !== g.G.city);
    g.call('travel', cities[0]);
    assert.equal(g.G.cash, 800);
    g.run('G.hasCar = true; G.carTripsToday = 0');
    g.call('travel', cities[1]);
    assert.equal(g.G.cash, 800);
  });

  test(`${name}: theft fires on a rigged roll, not otherwise, and never draws with an empty safehouse`, () => {
    const g = owned(name);
    const [a] = items(g);
    g.run('G.safehouse = {}');
    rigq(g, [0.01]);
    g.call('safehouseTheft');
    assert.equal(g.run('__q.length'), 1, 'no roll is drawn when nothing is stored');
    g.run(`__q.length = 0; G.safehouse = { '${a}': 10 }; G.safeCost = { '${a}': 5 }`);
    g.call('safehouseTheft');
    assert.equal(g.G.safehouse[a], 10, 'a high roll steals nothing');
    rigq(g, [0.01, 0, 0.5]);           // theft roll, item index 0, rnd(25,50) = 38%
    g.call('travel', g.run('CITIES.map(c => c.name)').find(c => c !== g.G.city));
    assert.equal(g.G.safehouse[a], 7);
    assert.ok(g.logLines().some(l => l.includes(`3x ${a}`)));
    g.run(`G.safehouse = { '${a}': 1 }`);
    rigq(g, [0.01, 0, 0]);
    g.call('safehouseTheft');
    assert.equal(g.G.safehouse[a], undefined, 'at least one unit goes, and an emptied item is removed');
    assert.equal(g.G.safeCost[a], undefined);
  });

  test(`${name}: busts and muggings leave stored goods alone`, () => {
    const [a] = items(calm(name));
    const g = owned(name, `G.stash = { '${a}': 20 }; G.safehouse = { '${a}': 30 }; G.cash = 5000`);
    g.call(name === 'dopewars' ? 'bustLoss' : 'applyEvent', name === 'dopewars' ? 0 : 'bust'); // Dope Wars: the loss path (B18)
    assert.ok(g.G.stash[a] < 20);
    assert.equal(g.G.safehouse[a], 30);
    rigq(g, [0.5]);
    g.call('applyEvent', 'mug');
    assert.ok(g.G.cash < 5000);
    assert.equal(g.G.safehouse[a], 30);
  });

  test(`${name}: profit after stash and retrieve uses the original cost`, () => {
    const g = owned(name);
    const [a] = items(g);
    g.run(`G.stash = { '${a}': 2 }; G.avgCost = { '${a}': 100 }`);
    g.call('shStash', a);
    g.run(`G.stash = { '${a}': 2 }; G.avgCost = { '${a}': 300 }`);
    g.call('shRetrieve', a);
    assert.equal(g.G.avgCost[a], 200);
    g.call('recordSale', a, 4, 250);
    assert.equal(g.G.stats.profit[a], 200);
  });

  test(`${name}: save and reload keep safehouse and safeCost`, () => {
    const g = owned(name);
    const [a] = items(g);
    g.run(`G.safehouse = { '${a}': 12 }; G.safeCost = { '${a}': 77 }; saveGame()`);
    const keys = [name + '_game', name + '_settings'];
    const storage = Object.fromEntries(keys.filter(k => g.localStorage.getItem(k) !== null).map(k => [k, g.localStorage.getItem(k)]));
    const g2 = loadGame(name, { storage });
    assert.equal(g2.G.hasSafehouse, true);
    assert.equal(g2.G.safehouse[a], 12);
    assert.equal(g2.G.safeCost[a], 77);
  });

  test(`${name}: cleanSave rejects a bad safeCost or safehouse and fills an old save`, () => {
    const g = calm(name);
    const [a] = items(g);
    g.run('saveGame()');
    const base = JSON.parse(g.localStorage.getItem(name + '_game'));
    const tryLoad = s => { g.localStorage.setItem(name + '_game', JSON.stringify(s)); return g.run('loadSavedGame()'); };
    const bad = [
      s => { s.safeCost = { [a]: -1 }; },
      s => { s.safeCost = { [a]: 'NaN' }; },
      s => { s.safeCost = { [XSS]: 1 }; },
      s => { s.safeCost = 5; },
      s => { s.safehouse = { [a]: -2 }; },
      s => { s.safehouse = { [a]: Infinity }; },
    ];
    bad.forEach((spoil, i) => { const s = structuredClone(base); spoil(s); assert.equal(tryLoad(s), false, `case ${i}`); });
    const old = structuredClone(base);
    delete old.safeCost; delete old.safehouse; delete old.hasSafehouse;
    assert.equal(tryLoad(old), true);
    assert.equal(g.run('JSON.stringify([G.safeCost, G.safehouse])'), '[{},{}]');
  });

  test(`${name}: the safehouse modal escapes item names`, () => {
    const g = owned(name, `G.safehouse = { ${JSON.stringify(XSS)}: 1 }`);
    g.run('openSafehouse()');
    const list = g.el('safehouseList');
    assert.ok(list.textContent.includes(XSS), 'the name shows as text');
    assert.ok(!list.descendants().some(e => e.tagName && e.tagName.toLowerCase() === 'img'));
  });

  test(`${name}: the stash row STORE/HIDE and TAKE buttons move one item's units`, () => {
    const g = owned(name);
    const [a] = items(g);
    g.run(`G.stash = { '${a}': 4 }; G.avgCost = { '${a}': 9 }; renderAll()`);
    const btn = re => g.el('stashList').descendants().find(e => e.tagName && /button/i.test(e.tagName) && re.test(e.textContent.trim()));
    btn(/^(STORE|HIDE)$/).click();
    assert.equal(g.G.safehouse[a], 4);
    btn(/^TAKE/).click();
    assert.equal(g.G.stash[a], 4);
    assert.equal(g.G.avgCost[a], 9);
  });
}
