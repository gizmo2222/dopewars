'use strict';
// Random events, late-game events and headlines: applyEvent branches, showEvent/dismissEvent queue,
// maybeLateEvent eligibility, fire sale accept/decline, applyHeadline price moves. Both games.
const test = require('node:test');
const assert = require('node:assert/strict');
const { newGame, GAMES } = require('./harness');

// Theme-specific log / modal text, one entry per game.
const TXT = {
  dopewars: {
    bust: /^BUST! Lost (\d+) units to the cops/, gunNote: ' (gun reduced losses)',
    surge: 'Prices surged across the board!', cheap: 'Prices crashed — buy now!',
    drought: 'Drought hit — half the supply vanished.',
    mug: n => `Mugged for ${n}!`, mugBlocked: 'Mugger tried you — you flashed the piece and they ran.',
    find: (q, d) => `Found ${q}x ${d} in an alley!`, noRoom: 'You spot a stash but have no room to carry any of it.',
    sharkNone: "Loan shark's boys came by — nothing to collect.",
    shark: (t, p, cash) => `Loan shark took ${t} (${p}% of ${cash ? 'the cash you carry' : 'your debt'}) as a reminder.`,
    bribeFail: `Couldn't afford the bribe — cop busted you instead.`, bribeOk: 'Paid a cop $200 to look away.',
    tip: (d, p) => `Snitch tip: ${d} is going for ${p} here — that's a steal.`, tipNone: 'Snitch had nothing useful to say.',
    burnedTitle: 'CONTACT BURNED', burnedLog: 'Contact burned — supplier unavailable for 3 days.',
    cornerTitle: 'MARKET CORNERED', cornerLog: (d, n) => `Rival cornered the ${d} market for ${n} days.`,
    tipTitle: 'TIP-OFF', tipLog: c => `Tip: avoid ${c} for the next 2 days.`,
    fireOk: (q, d, p) => `Fire sale: bought ${q}x ${d} at ${p} ea.`, fireNo: 'Not enough cash or space to take the deal.',
    fireNoThanks: 'Passed on the fire sale.',
    dryHeadline: 'is off the market today', heatHeadline: 'Cops are out in force. Bust losses worse today.',
  },
  candywars: {
    bust: /^INSPECTION! Lost (\d+) items to the principal/, gunNote: ' (hall pass reduced losses)',
    surge: 'Buying frenzy! Prices jumped everywhere!', cheap: 'Price crash — stock up now!',
    drought: 'Shortage! Half the supply ran out.',
    mug: n => `Bully took ${n} from you!`, mugBlocked: 'A bully tried to steal from you — you stood your ground and they backed off!',
    find: (q, d) => `Found ${q}x ${d} hidden behind the bleachers!`, noRoom: 'You spot a stash but have no room to carry any of it.',
    sharkNone: 'Parents checked in — you owe them nothing. Nice!',
    shark: (t, p, cash) => `Parents collected ${t} (${p}% of ${cash ? 'the cash you carry' : 'what you owe'}) as a reminder to pay them back.`,
    bribeFail: `No candy bar to share — the hall monitor checked your bag!`, bribeOk: 'Gave the hall monitor a candy bar ($200) to look away.',
    tip: (d, p) => `Playground tip: ${d} is going for ${p} here — that's a steal!`, tipNone: 'Your friend had nothing useful to share.',
    burnedTitle: 'CLUB CARD DECLINED', burnedLog: 'Club card declined — no bulk deals for 3 days.',
    cornerTitle: 'BOUGHT OUT!', cornerLog: (d, n) => `Popular kid bought out all ${d} for ${n} days.`,
    tipTitle: 'INSPECTION WARNING', tipLog: c => `Warning: avoid ${c} for the next 2 days.`,
    fireOk: (q, d, p) => `Going-home sale: bought ${q}x ${d} at ${p} each.`, fireNo: 'Not enough coins or bag space to take the deal.',
    fireNoThanks: 'Passed on the going-home sale.',
    dryHeadline: 'is unavailable today', heatHeadline: 'Inspections are worse today.',
  },
};

// Random value that makes rnd(a, b) return x (rnd = floor(r * (b - a + 1)) + a).
const rv = (a, b, x) => (x - a + 0.5) / (b - a + 1);
// Random value that picks index i out of n.
const ix = (i, n) => (i + 0.5) / n;

function fresh(name, fields = {}) {
  const g = newGame(name, { events: 0 });
  g.ctx.__f = fields;
  g.run('Object.assign(G, __f)');
  g.json = expr => JSON.parse(g.run(`JSON.stringify(${expr})`));
  g.top = () => g.logLines()[0];
  g.topClass = () => g.el('log').children[0].className;
  // the loss a bust deals: Dope Wars asks pay or run first (B18), so its tests call the loss path
  g.bustLoss = () => g.run(name === 'dopewars' ? 'bustLoss(0)' : "applyEvent('bust')");
  return g;
}

for (const name of GAMES) {
  const T = TXT[name];
  const drugName = (g, i) => g.run(`DRUGS[${i}].name`);
  const drugBase = (g, i) => g.run(`DRUGS[${i}].base`);

  /* ───────── maybeEvent ───────── */
  test(`${name}: maybeEvent does nothing when the roll is above the event chance`, () => {
    const g = fresh(name, { cash: 1000 });
    g.run('SETTINGS.events = 0.5');
    g.rig([0.51, 0]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
    assert.equal(g.run('G.cash'), 1000);
  });

  test(`${name}: maybeEvent fires on a roll just below the event chance and shows the log text`, () => {
    const g = fresh(name, { cash: 1000 });
    g.run('SETTINGS.events = 0.5');
    const bribe = g.run("EVENTS.findIndex(e => e.type === 'bribe')");
    const n = g.run('EVENTS.length');
    g.rig([0.4999, ix(bribe, n)]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.run('G.cash'), 800);
    assert.equal(g.el('eventTitle').textContent, g.run(`EVENTS[${bribe}].title`));
    assert.equal(g.el('eventMsg').textContent, T.bribeOk);
  });

  test(`${name}: maybeEvent does nothing when the roll equals the event chance`, () => {
    const g = fresh(name, { cash: 1000 });
    g.run('SETTINGS.events = 0.5');
    g.rig([0.5, 0]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
  });

  test(`${name}: maybeEvent blocks the shark event before day 6 and when debt is cleared`, () => {
    const g = fresh(name);
    g.run('SETTINGS.events = 1');
    const shark = g.run("EVENTS.findIndex(e => e.type === 'shark')");
    const n = g.run('EVENTS.length');
    g.run('G.day = 3; G.debt = 1000');
    g.rig([0, ix(shark, n)]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
    g.run('G.day = 8; G.debt = 0');
    g.rig([0, ix(shark, n)]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
  });

  test(`${name}: maybeEvent falls back to the event's own message when the effect has no log text`, () => {
    const g = fresh(name);
    const cheap = g.run("EVENTS.findIndex(e => e.type === 'cheap')");
    g.run('SETTINGS.events = 1');
    g.rig([0, ix(cheap, g.run('EVENTS.length'))]);
    g.run('maybeEvent()');
    assert.equal(g.el('eventTitle').textContent, g.run(`EVENTS[${cheap}].title`));
    assert.equal(g.el('eventMsg').textContent, g.run(`EVENTS[${cheap}].msg`));
  });

  test(`${name}: maybeEvent picks the first and last events at the ends of the roll`, () => {
    const g = fresh(name);
    g.run('SETTINGS.events = 1');
    g.rig([0, 0]);
    g.run('maybeEvent()');
    assert.equal(g.el('eventTitle').textContent, g.run('EVENTS[0].title'));
    g.run('dismissEvent()');
    g.rig([0, 0.9999]);
    g.run('maybeEvent()');
    assert.equal(g.el('eventTitle').textContent, g.run('EVENTS[EVENTS.length - 1].title'));
  });

  /* ───────── applyEvent: bust ───────── */
  const bustCases = [
    { label: 'no gun', gun: false, heat: false, lost: 7, left: { A: 5, B: 2 } },
    { label: 'gun', gun: true, heat: false, lost: 3, left: { A: 8, B: 3 } },
    { label: 'heat day', gun: false, heat: true, lost: 9, left: { A: 3, B: 2 } },
    { label: 'gun and heat day', gun: true, heat: true, lost: 5, left: { A: 6, B: 3 } },
  ];
  for (const c of bustCases) {
    test(`${name}: bust takes the right share of the stash (${c.label})`, () => {
      const g = fresh(name, { stash: { A: 10, B: 4 }, hasGun: c.gun, heatDay: c.heat });
      g.bustLoss();
      assert.deepEqual(g.json('G.stash'), c.left);
      const line = g.top();
      assert.equal(Number(T.bust.exec(line)[1]), c.lost);
      assert.equal(line.includes(T.gunNote), c.gun);
      assert.equal(line.includes(' (heat day)'), c.heat);
      assert.equal(g.topClass(), 'log-entry bad');
    });
  }

  test(`${name}: bust removes a stash entry that is empty and leaves an empty stash alone`, () => {
    const g = fresh(name, { stash: { A: 0, B: 1 } });
    g.bustLoss();
    assert.deepEqual(g.json('G.stash'), { B: 1 });
    g.run("G.stash = {}; applyEvent('bust')");
    assert.equal(Number(T.bust.exec(g.top())[1]), 0);
  });

  /* ───────── B12: gun draws busts, a bust can impound the car ───────── */
  test(`${name}: carrying the gun makes the bust 1.5x as likely in the event pick`, () => {
    const pick = (gun, r) => {
      const g = fresh(name, { hasGun: gun });
      g.run('SETTINGS.events = 1');
      g.rig([0, r]);
      g.run('maybeEvent()');
      return g.el('eventTitle').textContent;
    };
    const g = fresh(name);
    const bust = g.run("EVENTS[EVENTS.findIndex(e => e.type === 'bust')].title");
    assert.equal(g.run("EVENTS.findIndex(e => e.type === 'bust')"), 0);
    const n = g.run('EVENTS.length');
    const edge = 1.5 / (n + 0.5); // armed bust share of the weighted pick
    assert.equal(pick(false, 0.15), g.run('EVENTS[1].title'), 'unarmed: 0.15 is past the bust slot (1/9)');
    assert.equal(pick(true, 0.15), bust, 'armed: 0.15 is inside the bust slot (1.5/9.5)');
    assert.equal(pick(true, edge - 0.001), bust);
    assert.equal(pick(true, edge + 0.001), g.run('EVENTS[1].title'));
    assert.equal(pick(true, 0.999), g.run('EVENTS[EVENTS.length - 1].title'));
  });

  test(`${name}: a bust impounds the car on a roll below 25% and says so`, () => {
    const label = fresh(name).run("UPGRADES.find(u => u.id === 'car').label");
    const g = fresh(name, { stash: { A: 10 }, hasCar: true });
    g.rig([0.2499]);
    g.bustLoss();
    assert.equal(g.run('G.hasCar'), false);
    assert.ok(T.bust.test(g.top()) && g.top().includes(label) && g.top().endsWith('.'), g.top());
    const h = fresh(name, { stash: { A: 10 }, hasCar: true });
    h.rig([0.25]);
    h.bustLoss();
    assert.equal(h.run('G.hasCar'), true);
    assert.ok(!h.top().includes(label), h.top());
  });

  test(`${name}: a bust without the car rolls nothing for it`, () => {
    const g = fresh(name, { stash: { A: 10 } });
    g.rig([0.01, 0.77]);
    g.bustLoss();
    assert.equal(g.run('rand()'), 0.01, 'the rigged roll is still queued');
  });

  /* ───────── surge / cheap ───────── */
  test(`${name}: surge multiplies every price by 1.5 plus a random 0..1`, () => {
    const g = fresh(name, { prices: { A: 100, B: 200 } });
    g.rig([0.2, 0.4]);
    g.run("applyEvent('surge')");
    assert.deepEqual(g.json('G.prices'), { A: 170, B: 380 });
    assert.equal(g.top(), T.surge);
    assert.equal(g.topClass(), 'log-entry bad');
  });

  test(`${name}: cheap supply cuts every price to 35% and rounds`, () => {
    const g = fresh(name, { prices: { A: 100, B: 33 } });
    g.run("applyEvent('cheap')");
    assert.deepEqual(g.json('G.prices'), { A: 35, B: 12 });
    assert.equal(g.top(), T.cheap);
    assert.equal(g.topClass(), 'log-entry good');
  });

  /* ───────── drought ───────── */
  test(`${name}: drought removes half the non-specialty goods and keeps the city specialty`, () => {
    const g = fresh(name);
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    const all = g.json('DRUGS.map(d => d.name)');
    g.run('G.market = {}; G.prices = {}; DRUGS.forEach(d => { G.market[d.name] = 5; G.prices[d.name] = 100; });');
    g.rig(new Array(20).fill(0));
    g.run("applyEvent('drought')");
    const others = all.filter(n => n !== spec);
    const gone = others.slice(0, Math.floor(others.length / 2));
    const left = all.filter(n => !gone.includes(n));
    assert.equal(gone.length, 3);
    assert.deepEqual(Object.keys(g.json('G.market')).sort(), left.sort());
    assert.deepEqual(Object.keys(g.json('G.prices')).sort(), left.sort());
    assert.ok(left.includes(spec));
    assert.equal(g.top(), T.drought);
    assert.equal(g.topClass(), 'log-entry bad');
  });

  test(`${name}: drought picks which goods vanish at random`, () => {
    const g = fresh(name);
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    g.run('G.market = {}; G.prices = {}; DRUGS.forEach(d => { G.market[d.name] = 5; G.prices[d.name] = 100; });');
    // Always pick the last remaining candidate.
    g.rig(new Array(20).fill(0.9999));
    g.run("applyEvent('drought')");
    const others = g.json('DRUGS.map(d => d.name)').filter(n => n !== spec);
    const gone = others.slice(others.length - 3);
    const market = Object.keys(g.json('G.market'));
    assert.equal(market.length, 5);
    for (const n of gone) assert.ok(!market.includes(n), n);
    assert.ok(market.includes(others[0]));
  });

  test(`${name}: drought removes only half of a short list, rounding down`, () => {
    const g = fresh(name);
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    const names = g.json('DRUGS.map(d => d.name)').filter(n => n !== spec).slice(0, 2);
    g.ctx.__n = names;
    g.run('G.market = {}; G.prices = {}; __n.forEach(n => { G.market[n] = 5; G.prices[n] = 100; });');
    g.rig([0, 0, 0]);
    g.run("applyEvent('drought')");
    assert.equal(Object.keys(g.json('G.market')).length, 1);
    const one = fresh(name);
    one.ctx.__n = names.slice(0, 1);
    one.run('G.market = {}; G.prices = {}; __n.forEach(n => { G.market[n] = 5; G.prices[n] = 100; });');
    one.run("applyEvent('drought')");
    assert.equal(Object.keys(one.json('G.market')).length, 1);
  });

  /* ───────── mug ───────── */
  test(`${name}: mug takes a random 300..1500 from cash`, () => {
    const g = fresh(name, { cash: 2000 });
    g.rig([0]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 1600); // a fifth of 2000 beats the 300 roll
    g.run('G.cash = 1400');
    g.rig([0]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 1100);
    assert.equal(g.top(), T.mug('$300'));
    g.run('G.cash = 5000');
    g.rig([0.9999]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 3500);
    assert.equal(g.top(), T.mug('$1,500'));
    assert.equal(g.topClass(), 'log-entry bad');
  });

  test(`${name}: mug takes a fifth of the cash carried when that beats the flat roll, never the bank`, () => {
    const g = fresh(name, { cash: 50000, bank: 90000 });
    g.rig([0.9999]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 40000);
    assert.equal(g.run('G.bank'), 90000);
    assert.equal(g.top(), T.mug('$10,000'));
    assert.equal(g.run('G.stats.mugged'), 10000);
    // 7,600 cash: a fifth is 1,520, just over the top roll
    g.run('G.cash = 7600');
    g.rig([0.9999]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 6080);
  });

  test(`${name}: mug cannot take more cash than the player has`, () => {
    const g = fresh(name, { cash: 100 });
    g.rig([0.5]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 0);
    assert.equal(g.top(), T.mug('$100'));
  });

  test(`${name}: mug is blocked 60% of the time when the player has a gun`, () => {
    const g = fresh(name, { cash: 2000, hasGun: true });
    g.rig([0.59]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 2000);
    assert.equal(g.top(), T.mugBlocked);
    assert.equal(g.topClass(), 'log-entry good');
    // A roll of 0.6 is not below the threshold, so the mugging goes ahead.
    g.run('G.cash = 1000');
    g.rig([0.6, 0]);
    g.run("applyEvent('mug')");
    assert.equal(g.run('G.cash'), 700);
    // And without a gun the block roll is never made.
    const n = fresh(name, { cash: 1000 });
    n.rig([0]);
    n.run("applyEvent('mug')");
    assert.equal(n.run('G.cash'), 700);
  });

  /* ───────── find ───────── */
  test(`${name}: find adds 5..25 of a random good with zero average cost`, () => {
    const g = fresh(name, { stash: {}, avgCost: { [drugName(fresh(name), 2)]: 77 } });
    g.rig([ix(2, 8), rv(5, 25, 12)]);
    g.run("applyEvent('find')");
    const d = drugName(g, 2);
    assert.deepEqual(g.json('G.stash'), { [d]: 12 });
    assert.equal(g.json('G.avgCost')[d], 0);
    assert.equal(g.top(), T.find(12, d));
    assert.equal(g.topClass(), 'log-entry good');
  });

  test(`${name}: find dilutes the average cost of goods already held`, () => {
    const g = fresh(name);
    const d = drugName(g, 1);
    g.ctx.__d = d;
    g.run('G.stash[__d] = 10; G.avgCost[__d] = 100;');
    g.rig([ix(1, 8), rv(5, 25, 10)]);
    g.run("applyEvent('find')");
    assert.equal(g.json('G.stash')[d], 20);
    assert.equal(g.json('G.avgCost')[d], 50);
  });

  test(`${name}: find is capped by free space`, () => {
    const g = fresh(name, { coat: 13, stash: { Other: 10 } });
    g.rig([0, rv(5, 25, 20)]);
    g.run("applyEvent('find')");
    assert.equal(g.json('G.stash')[drugName(g, 0)], 3);
    assert.equal(g.top(), T.find(3, drugName(g, 0)));
  });

  test(`${name}: find with a full coat says there is no room and adds nothing`, () => {
    const g = fresh(name, { coat: 10, stash: { Other: 10 } });
    g.rig([0, rv(5, 25, 20)]);
    g.run("applyEvent('find')");
    assert.deepEqual(g.json('G.stash'), { Other: 10 });
    assert.equal(g.top(), T.noRoom);
    assert.equal(g.topClass(), 'log-entry warn');
  });

  /* ───────── shark ───────── */
  test(`${name}: shark with no debt collects nothing`, () => {
    const g = fresh(name, { cash: 1000, debt: 0 });
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 1000);
    assert.equal(g.top(), T.sharkNone);
    assert.equal(g.topClass(), 'log-entry warn');
  });

  test(`${name}: shark takes 10..25 percent of the debt, at least $200`, () => {
    let g = fresh(name, { cash: 5000, debt: 10000 });
    g.rig([rv(10, 25, 10)]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 4000);
    assert.equal(g.top(), T.shark('$1,000', 10));
    assert.equal(g.topClass(), 'log-entry bad');

    g = fresh(name, { cash: 5000, debt: 10000 });
    g.rig([rv(10, 25, 25)]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 2500);
    assert.equal(g.top(), T.shark('$2,500', 25));

    g = fresh(name, { cash: 1000, debt: 1000 });
    g.rig([rv(10, 25, 10)]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 800);
    assert.equal(g.top(), T.shark('$200', 10));
  });

  test(`${name}: shark takes its percent of the cash carried when that is more than the debt`, () => {
    const g = fresh(name, { cash: 40000, debt: 1000, bank: 50000 });
    g.rig([rv(10, 25, 20)]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 32000);
    assert.equal(g.run('G.bank'), 50000);
    assert.equal(g.run('G.debt'), 1000);
    assert.equal(g.top(), T.shark('$8,000', 20, true));
    assert.equal(g.run('G.stats.sharked'), 8000);
  });

  test(`${name}: shark cannot take more cash than the player has`, () => {
    const g = fresh(name, { cash: 50, debt: 10000 });
    g.rig([rv(10, 25, 20)]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 0);
    assert.equal(g.top(), T.shark('$50', 20));
  });

  /* ───────── bribe ───────── */
  test(`${name}: bribe costs $200 when the player can pay, exactly $200 included`, () => {
    for (const cash of [200, 5000]) {
      const g = fresh(name, { cash, stash: { A: 10 } });
      g.run("applyEvent('bribe')");
      assert.equal(g.run('G.cash'), cash - 200);
      assert.deepEqual(g.json('G.stash'), { A: 10 });
      assert.equal(g.top(), T.bribeOk);
      assert.equal(g.topClass(), 'log-entry warn');
    }
  });

  test(`${name}: bribe the player cannot afford turns into a bust`, () => {
    const g = fresh(name, { cash: 199, stash: { A: 10 } });
    g.run("applyEvent('bribe')");
    assert.equal(g.run('G.cash'), 199);
    assert.equal(g.top(), T.bribeFail);
    assert.equal(g.topClass(), 'log-entry bad');
    if (name === 'dopewars') { // B18: the bust asks pay or run; $199 cannot pay the $500 fine
      assert.deepEqual(g.json('G.stash'), { A: 10 });
      assert.equal(g.hidden('bustOverlay'), false);
      assert.equal(g.el('bustPay').disabled, true);
      return;
    }
    assert.deepEqual(g.json('G.stash'), { A: 5 });
    assert.match(g.logLines()[1], T.bust);
  });

  /* ───────── tip ───────── */
  test(`${name}: tip names the good with the lowest price relative to its base`, () => {
    const g = fresh(name);
    const a = drugName(g, 0), b = drugName(g, 1), c = drugName(g, 2);
    g.ctx.__p = { [a]: drugBase(g, 0) * 2, [b]: drugBase(g, 1) * 0.5, [c]: drugBase(g, 2) * 0.8 };
    g.run('G.prices = __p');
    g.run("applyEvent('tip')");
    assert.equal(g.top(), T.tip(b, '$' + (drugBase(g, 1) * 0.5).toLocaleString()));
    assert.equal(g.topClass(), 'log-entry good');
    // Same prices in the opposite order of listing still pick the cheapest ratio.
    g.ctx.__p = { [c]: drugBase(g, 2) * 0.3, [b]: drugBase(g, 1) * 0.5 };
    g.run('G.prices = __p');
    g.run("applyEvent('tip')");
    assert.equal(g.top(), T.tip(c, '$' + (drugBase(g, 2) * 0.3).toLocaleString()));
  });

  test(`${name}: tip with nothing on the market has nothing useful`, () => {
    const g = fresh(name, { prices: {} });
    g.run("applyEvent('tip')");
    assert.equal(g.top(), T.tipNone);
    assert.equal(g.topClass(), 'log-entry ');
  });

  test(`${name}: an unknown event type changes nothing`, () => {
    const g = fresh(name, { cash: 500 });
    const before = g.logLines().length;
    g.run("applyEvent('nope')");
    assert.equal(g.run('G.cash'), 500);
    assert.equal(g.logLines().length, before);
  });

  /* ───────── showEvent / dismissEvent ───────── */
  test(`${name}: showEvent fills the modal and shows it; dismissEvent hides it and re-renders`, () => {
    const g = fresh(name);
    assert.equal(g.hidden('eventOverlay'), true);
    g.call('showEvent', 'HELLO', 'World msg');
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, 'HELLO');
    assert.equal(g.el('eventMsg').textContent, 'World msg');
    g.run('G.cash = 4321');
    g.run('dismissEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
    assert.equal(g.el('cashDisplay').textContent, '$4,321');
  });

  test(`${name}: events shown while one is open queue up and appear in order on dismiss`, () => {
    const g = fresh(name);
    g.call('showEvent', 'ONE', 'first');
    g.call('showEvent', 'TWO', 'second');
    g.call('showEvent', 'THREE', 'third');
    assert.equal(g.el('eventTitle').textContent, 'ONE');
    assert.equal(g.el('eventMsg').textContent, 'first');
    g.run('dismissEvent()');
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, 'TWO');
    assert.equal(g.el('eventMsg').textContent, 'second');
    g.run('dismissEvent()');
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, 'THREE');
    g.run('dismissEvent()');
    assert.equal(g.hidden('eventOverlay'), true);
  });

  test(`${name}: showEndGameModal shows the final day notice`, () => {
    const g = fresh(name);
    g.run('showEndGameModal()');
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, name === 'dopewars' ? 'FINAL DAY' : 'LAST DAY!');
    assert.match(g.el('eventMsg').textContent, /^Time's up/);
  });

  /* ───────── maybeLateEvent ───────── */
  const all = { day: 20, hasSupplier: true, supplierBurnedUntil: 0, corneredDrug: null, corneredUntil: 0, tippedCity: null, tippedExpiry: 0 };
  const lateRun = (fields, roll, pick) => {
    const g = fresh(name, { ...all, ...fields });
    const before = g.run('[G.supplierBurnedUntil, !!G.pendingFireSale, G.corneredDrug, G.tippedCity].map(String)');
    g.rig([roll, pick, 0, 0, 0, 0]);
    g.run('maybeLateEvent()');
    const after = g.run('[G.supplierBurnedUntil, !!G.pendingFireSale, G.corneredDrug, G.tippedCity].map(String)');
    const names = ['burned', 'fire', 'cornered', 'tip'];
    const changed = names.filter((n, i) => before[i] !== after[i]);
    assert.ok(changed.length <= 1, changed.join());
    return changed[0] || 'none';
  };

  test(`${name}: maybeLateEvent only fires on a roll of 0.28 or less`, () => {
    assert.equal(lateRun({}, 0.28, 0.99), 'tip');
    assert.equal(lateRun({}, 0.2801, 0.99), 'none');
    assert.equal(lateRun({}, 0.99, 0.99), 'none');
  });

  test(`${name}: maybeLateEvent picks by weight when every event is eligible`, () => {
    // weights: burned 1, fire 3, cornered 2, tip 4 (total 10)
    const picks = [[0, 'burned'], [0.05, 'burned'], [0.1, 'burned'], [0.11, 'fire'], [0.4, 'fire'], [0.41, 'cornered'],
      [0.6, 'cornered'], [0.61, 'tip'], [0.99, 'tip']];
    for (const [p, expect] of picks) assert.equal(lateRun({}, 0, p), expect, `pick ${p}`);
  });

  test(`${name}: late event contact-burned needs a supplier who is not already burned`, () => {
    // Without a supplier only fire(3) cornered(2) tip(4) remain: 0.05 -> r=0.45 -> fire
    assert.equal(lateRun({ hasSupplier: false }, 0, 0.05), 'fire');
    // Already burned (until >= day) is not eligible, burned until the day before is.
    assert.equal(lateRun({ supplierBurnedUntil: 20 }, 0, 0.05), 'fire');
    assert.equal(lateRun({ supplierBurnedUntil: 25 }, 0, 0.05), 'fire');
    assert.equal(lateRun({ supplierBurnedUntil: 19 }, 0, 0.05), 'burned');
  });

  test(`${name}: late event market-cornered is skipped while a corner is still running`, () => {
    // eligible without cornered: burned 1, fire 3, tip 4 (total 8). pick 0.5 -> r=4 -> fire(1+3).. use 0.6 -> r=4.8 -> tip
    const base = { corneredDrug: 'X', corneredUntil: 22 };
    assert.equal(lateRun(base, 0, 0.6), 'tip');
    assert.equal(lateRun({ ...base, corneredUntil: 20 }, 0, 0.6), 'tip'); // day == until: still cornered
    // Corner over (day > until): cornered is back in the mix, pick 0.6 -> r=6 -> cornered
    assert.equal(lateRun({ ...base, corneredUntil: 19 }, 0, 0.6), 'cornered');
  });

  test(`${name}: late event tip-off is skipped while a tip is active`, () => {
    // without tip: burned 1, fire 3, cornered 2 (total 6); 0.99 -> cornered
    assert.equal(lateRun({ tippedCity: 'Somewhere', tippedExpiry: 22 }, 0, 0.99), 'cornered');
  });

  test(`${name}: late event fire sale is always possible`, () => {
    const g = fresh(name, { ...all, hasSupplier: false, corneredDrug: 'X', corneredUntil: 99, tippedCity: 'Y', tippedExpiry: 99 });
    g.rig([0, 0.99, 0, 0, 0, 0]);
    g.run('maybeLateEvent()');
    assert.ok(g.run('G.pendingFireSale'));
    assert.equal(g.hidden('fireSaleOverlay'), false);
  });

  /* ───────── late events ───────── */
  test(`${name}: contact burned lasts through day+2 and says so`, () => {
    const g = fresh(name, { day: 20 });
    g.run('leBurnedContact()');
    assert.equal(g.run('G.supplierBurnedUntil'), 22);
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, T.burnedTitle);
    assert.match(g.el('eventMsg').textContent, /3 days/);
    assert.equal(g.top(), T.burnedLog);
    assert.equal(g.topClass(), 'log-entry bad');
  });

  test(`${name}: fire sale offer picks a good, 80..150 units, 25-30% of base price`, () => {
    const g = fresh(name, { cash: 100000, coat: 1000 });
    g.rig([ix(3, 8), rv(80, 150, 100), 0.5]);
    g.run('leFireSale()');
    const d = drugName(g, 3), base = drugBase(g, 3);
    const price = Math.round(base * 0.275);
    assert.deepEqual(g.json('G.pendingFireSale'), { drug: d, qty: 100, price });
    assert.equal(g.hidden('fireSaleOverlay'), false);
    const msg = g.el('fireSaleMsg').textContent;
    assert.ok(msg.includes('100 units of ' + d), msg);
    assert.ok(msg.includes('$' + price.toLocaleString() + ' each'), msg);
    assert.ok(msg.includes(`(${Math.round(price / base * 100)}% of `), msg);
    assert.ok(msg.includes('up to 100 units'), msg);
    // Extremes of the price roll.
    g.rig([0, 0, 0]);
    g.run('leFireSale()');
    assert.deepEqual(g.json('G.pendingFireSale'), { drug: drugName(g, 0), qty: 80, price: Math.round(drugBase(g, 0) * 0.25) });
  });

  test(`${name}: fire sale offer tells the player how many units they can afford and carry`, () => {
    // Weed/Bubble Gum is index 5: base 300, price 0.25 -> 75.
    let g = fresh(name, { cash: 750, coat: 1000 });
    g.rig([ix(5, 8), rv(80, 150, 100), 0]);
    g.run('leFireSale()');
    assert.ok(g.el('fireSaleMsg').textContent.includes('up to 10 units'), g.el('fireSaleMsg').textContent);
    g = fresh(name, { cash: 100000, coat: 130, stash: { Other: 100 } });
    g.rig([ix(5, 8), rv(80, 150, 100), 0]);
    g.run('leFireSale()');
    assert.ok(g.el('fireSaleMsg').textContent.includes('up to 30 units'), g.el('fireSaleMsg').textContent);
    g = fresh(name, { cash: 100000, coat: 100 });
    g.rig([ix(5, 8), rv(80, 150, 90), 0]);
    g.run('leFireSale()');
    assert.ok(g.el('fireSaleMsg').textContent.includes('up to 90 units'), g.el('fireSaleMsg').textContent);
  });

  test(`${name}: accepting a fire sale buys the full lot, updates stash, average cost and cash`, () => {
    const d = 'Widget';
    const g = fresh(name, { cash: 10000, coat: 300, stash: {}, avgCost: {}, pendingFireSale: { drug: d, qty: 100, price: 50 } });
    g.run('document.getElementById("fireSaleOverlay").classList.remove("hidden")');
    g.run('acceptFireSale()');
    assert.equal(g.hidden('fireSaleOverlay'), true);
    assert.equal(g.run('G.pendingFireSale'), null);
    assert.equal(g.run('G.cash'), 5000);
    assert.deepEqual(g.json('G.stash'), { [d]: 100 });
    assert.equal(g.json('G.avgCost')[d], 50);
    assert.equal(g.top(), T.fireOk(100, d, '$50'));
    assert.equal(g.topClass(), 'log-entry good');
    assert.equal(g.el('cashDisplay').textContent, '$5,000');
  });

  test(`${name}: accepting a fire sale blends the average cost with goods already held`, () => {
    const d = 'Widget';
    const g = fresh(name, { cash: 10000, coat: 300, stash: { [d]: 20 }, avgCost: { [d]: 80 }, pendingFireSale: { drug: d, qty: 60, price: 50 } });
    g.run('acceptFireSale()');
    assert.equal(g.json('G.stash')[d], 80);
    assert.equal(g.json('G.avgCost')[d], 58); // (80*20 + 50*60) / 80 = 57.5, rounds up
  });

  test(`${name}: accepting a fire sale is limited by free space`, () => {
    const d = 'Widget';
    const g = fresh(name, { cash: 100000, coat: 130, stash: { Other: 100 }, pendingFireSale: { drug: d, qty: 100, price: 50 } });
    g.run('acceptFireSale()');
    assert.equal(g.json('G.stash')[d], 30);
    assert.equal(g.run('G.cash'), 100000 - 1500);
    assert.equal(g.top(), T.fireOk(30, d, '$50'));
  });

  test(`${name}: accepting a fire sale is limited by cash`, () => {
    const d = 'Widget';
    const g = fresh(name, { cash: 1234, coat: 1000, pendingFireSale: { drug: d, qty: 100, price: 50 } });
    g.run('acceptFireSale()');
    assert.equal(g.json('G.stash')[d], 24);
    assert.equal(g.run('G.cash'), 34);
  });

  test(`${name}: accepting a fire sale with no cash or no space buys nothing`, () => {
    const d = 'Widget';
    let g = fresh(name, { cash: 49, coat: 1000, pendingFireSale: { drug: d, qty: 100, price: 50 } });
    g.run('acceptFireSale()');
    assert.deepEqual(g.json('G.stash'), {});
    assert.equal(g.run('G.cash'), 49);
    assert.equal(g.top(), T.fireNo);
    assert.equal(g.topClass(), 'log-entry bad');
    assert.equal(g.hidden('fireSaleOverlay'), true);
    assert.equal(g.run('G.pendingFireSale'), null);

    g = fresh(name, { cash: 9999, coat: 10, stash: { Other: 10 }, pendingFireSale: { drug: d, qty: 100, price: 50 } });
    g.run('acceptFireSale()');
    assert.deepEqual(g.json('G.stash'), { Other: 10 });
    assert.equal(g.run('G.cash'), 9999);
    assert.equal(g.top(), T.fireNo);
  });

  test(`${name}: accepting with no pending offer just closes the modal`, () => {
    const g = fresh(name, { cash: 1000, pendingFireSale: null });
    const before = g.logLines().length;
    g.run('document.getElementById("fireSaleOverlay").classList.remove("hidden")');
    g.run('acceptFireSale()');
    assert.equal(g.hidden('fireSaleOverlay'), true);
    assert.equal(g.run('G.cash'), 1000);
    assert.equal(g.logLines().length, before);
  });

  test(`${name}: declining a fire sale closes the modal, clears the offer and logs it`, () => {
    const g = fresh(name, { cash: 1000, pendingFireSale: { drug: 'Widget', qty: 100, price: 50 } });
    g.run('document.getElementById("fireSaleOverlay").classList.remove("hidden")');
    g.run('declineFireSale()');
    assert.equal(g.hidden('fireSaleOverlay'), true);
    assert.equal(g.run('G.pendingFireSale'), null);
    assert.equal(g.run('G.cash'), 1000);
    assert.deepEqual(g.json('G.stash'), {});
    assert.equal(g.top(), T.fireNoThanks);
    assert.equal(g.topClass(), 'log-entry ');
  });

  test(`${name}: market cornered removes one good for 2 or 3 days`, () => {
    for (const [days, r] of [[2, 0], [3, 0.9999]]) {
      const g = fresh(name, { day: 18 });
      const d = drugName(g, 4);
      g.run('G.market = {}; G.prices = {}; DRUGS.forEach(x => { G.market[x.name] = 5; G.prices[x.name] = 100; });');
      g.rig([ix(4, 8), r]);
      g.run('leMarketCornered()');
      assert.equal(g.run('G.corneredDrug'), d);
      assert.equal(g.run('G.corneredUntil'), 18 + days);
      assert.equal(Object.keys(g.json('G.market')).length, 7);
      assert.equal(Object.keys(g.json('G.prices')).length, 7);
      assert.ok(!(d in g.json('G.market')) && !(d in g.json('G.prices')));
      assert.equal(g.hidden('eventOverlay'), false);
      assert.equal(g.el('eventTitle').textContent, T.cornerTitle);
      assert.ok(g.el('eventMsg').textContent.includes(d), g.el('eventMsg').textContent);
      assert.ok(g.el('eventMsg').textContent.includes(`${days} days`), g.el('eventMsg').textContent);
      assert.equal(g.top(), T.cornerLog(d, days));
      assert.equal(g.topClass(), 'log-entry bad');
    }
  });

  test(`${name}: tip-off targets another city and lasts through day+2`, () => {
    const g = fresh(name, { day: 18 });
    const cities = g.json('CITIES.map(c => c.name)');
    const here = g.run('G.city');
    const others = cities.filter(c => c !== here);
    g.rig([0]);
    g.run('leTipOff()');
    assert.equal(g.run('G.tippedCity'), others[0]);
    assert.equal(g.run('G.tippedExpiry'), 20);
    assert.equal(g.hidden('eventOverlay'), false);
    assert.equal(g.el('eventTitle').textContent, T.tipTitle);
    assert.ok(g.el('eventMsg').textContent.includes(others[0]), g.el('eventMsg').textContent);
    assert.ok(g.el('eventMsg').textContent.includes('2 days'));
    assert.equal(g.top(), T.tipLog(others[0]));
    assert.equal(g.topClass(), 'log-entry warn');
    // The last pick is never the current city.
    g.rig([0.9999]);
    g.run('leTipOff()');
    assert.equal(g.run('G.tippedCity'), others[others.length - 1]);
    assert.notEqual(g.run('G.tippedCity'), here);
  });

  /* ───────── headlines ───────── */
  const HL = "HEADLINES = [{text:'H-SURGE',type:'surge'},{text:'H-DRY',type:'drought'},{text:'H-HEAT',type:'heat'},{text:'H-NEUTRAL',type:'neutral'}];";
  const pickHl = i => ix(i, 4);

  test(`${name}: surge headline raises one good's price by 1.3 to 1.7 times`, () => {
    const g = fresh(name, { prices: { A: 100, B: 200, C: 300 } });
    g.run(HL);
    g.rig([pickHl(0), ix(1, 3), 0.5]);
    g.run('applyHeadline()');
    assert.deepEqual(g.json('G.prices'), { A: 100, B: 300, C: 300 });
    assert.equal(g.top(), '📰 H-SURGE — B prices are up.');
    assert.equal(g.topClass(), 'log-entry headline');
    g.rig([pickHl(0), ix(2, 3), 0]);
    g.run('applyHeadline()');
    assert.equal(g.json('G.prices').C, 390);
    g.rig([pickHl(0), ix(0, 3), 0.9999]);
    g.run('applyHeadline()');
    assert.equal(g.json('G.prices').A, 170);
  });

  test(`${name}: surge headline with an empty market is only news`, () => {
    const g = fresh(name, { prices: {} });
    g.run(HL);
    g.rig([pickHl(0)]);
    g.run('applyHeadline()');
    assert.deepEqual(g.json('G.prices'), {});
    assert.equal(g.top(), '📰 H-SURGE');
    assert.equal(g.topClass(), 'log-entry headline');
  });

  test(`${name}: drought headline removes one non-specialty good from market and prices`, () => {
    const g = fresh(name);
    g.run(HL);
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    g.run('G.market = {}; G.prices = {}; DRUGS.forEach(x => { G.market[x.name] = 5; G.prices[x.name] = 100; });');
    const pool = g.json('DRUGS.map(d => d.name)').filter(n => n !== spec);
    g.rig([pickHl(1), ix(2, pool.length)]);
    g.run('applyHeadline()');
    const gone = pool[2];
    assert.ok(!(gone in g.json('G.market')));
    assert.ok(!(gone in g.json('G.prices')));
    assert.equal(Object.keys(g.json('G.market')).length, 7);
    assert.equal(Object.keys(g.json('G.prices')).length, 7);
    assert.ok(spec in g.json('G.prices'));
    assert.equal(g.top(), `📰 H-DRY — ${gone} ${T.dryHeadline}.`);
    assert.equal(g.topClass(), 'log-entry headline');
    // The last roll still lands on a non-specialty good.
    const h = fresh(name);
    h.run(HL);
    h.run('G.market = {}; G.prices = {}; DRUGS.forEach(x => { G.market[x.name] = 5; G.prices[x.name] = 100; });');
    h.rig([pickHl(1), 0.9999]);
    h.run('applyHeadline()');
    assert.ok(spec in h.json('G.prices'));
    assert.ok(!(pool[pool.length - 1] in h.json('G.prices')));
  });

  test(`${name}: drought headline falls back to the specialty when it is the only good left`, () => {
    const g = fresh(name);
    g.run(HL);
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    g.ctx.__s = spec;
    g.run('G.market = {}; G.prices = {}; G.market[__s] = 5; G.prices[__s] = 100;');
    g.rig([pickHl(1), 0]);
    g.run('applyHeadline()');
    assert.deepEqual(g.json('G.prices'), {});
    assert.deepEqual(g.json('G.market'), {});
    assert.equal(g.top(), `📰 H-DRY — ${spec} ${T.dryHeadline}.`);
  });

  test(`${name}: drought headline with an empty market is only news`, () => {
    const g = fresh(name, { prices: {} });
    g.run(HL);
    g.rig([pickHl(1)]);
    g.run('applyHeadline()');
    assert.equal(g.top(), '📰 H-DRY');
  });

  test(`${name}: heat headline makes it a heat day`, () => {
    const g = fresh(name, { heatDay: false });
    g.run(HL);
    g.rig([pickHl(2)]);
    g.run('applyHeadline()');
    assert.equal(g.run('G.heatDay'), true);
    assert.equal(g.top(), `📰 H-HEAT — ${T.heatHeadline}`);
    assert.equal(g.topClass(), 'log-entry headline');
  });

  test(`${name}: neutral headline is only news`, () => {
    const g = fresh(name, { prices: { A: 100 }, heatDay: false });
    g.run(HL);
    g.rig([pickHl(3)]);
    g.run('applyHeadline()');
    assert.equal(g.run('G.heatDay'), false);
    assert.deepEqual(g.json('G.prices'), { A: 100 });
    assert.equal(g.top(), '📰 H-NEUTRAL');
    assert.equal(g.topClass(), 'log-entry headline');
  });

  test(`${name}: real headlines each have a text and a known type`, () => {
    const g = fresh(name);
    const hs = g.json('HEADLINES');
    assert.ok(hs.length > 0);
    for (const h of hs) {
      assert.ok(h.text && h.text.length > 0);
      assert.ok(['surge', 'drought', 'heat', 'neutral'].includes(h.type), h.type);
    }
  });

  test(`${name}: a headline with an item hits that item, or is only news when it is not on sale`, () => {
    const g = fresh(name, { prices: { A: 100, B: 200, C: 300 } });
    g.run("HEADLINES = [{text:'H-NAMED',type:'surge',item:'C'}];");
    g.rig([0, 0.5]);   // headline pick, then the price multiplier (no item roll)
    g.run('applyHeadline()');
    assert.deepEqual(g.json('G.prices'), { A: 100, B: 200, C: 450 });
    assert.equal(g.top(), '📰 H-NAMED — C prices are up.');
    g.run("G.prices = { A: 100 }; HEADLINES = [{text:'H-GONE',type:'surge',item:'C'}];");
    g.rig([0]);
    g.run('applyHeadline()');
    assert.deepEqual(g.json('G.prices'), { A: 100 });
    assert.equal(g.top(), '📰 H-GONE');
    // A named drought removes that item, but never the city's specialty.
    const spec = g.run('CITIES.find(c => c.name === G.city).specialty');
    const other = g.json('DRUGS.map(d => d.name)').find(n => n !== spec);
    g.ctx.__s = spec; g.ctx.__o = other;
    g.run("G.market = {}; G.prices = {}; G.market[__s] = 5; G.prices[__s] = 100; G.market[__o] = 5; G.prices[__o] = 100;");
    g.run("HEADLINES = [{text:'H-DRY',type:'drought',item:__o}];");
    g.rig([0]);
    g.run('applyHeadline()');
    assert.deepEqual(Object.keys(g.json('G.prices')), [spec]);
    assert.equal(g.top(), `📰 H-DRY — ${other} ${T.dryHeadline}.`);
    g.run("HEADLINES = [{text:'H-SPEC',type:'drought',item:__s}];");
    g.rig([0]);
    g.run('applyHeadline()');
    assert.deepEqual(Object.keys(g.json('G.prices')), [spec]);
    assert.equal(g.top(), '📰 H-SPEC');
  });

  test(`${name}: every surge and drought headline names a real item of its theme`, () => {
    const g = fresh(name);
    const themes = g.json('Object.fromEntries(Object.entries(THEMES).map(([k,t]) => [k, {items: t.drugs.map(d => d.name), hl: t.headlines}]))');
    for (const [key, t] of Object.entries(themes)) {
      for (const h of t.hl) {
        if (h.item !== undefined) {
          assert.ok(t.items.includes(h.item), `${key}: ${h.text} -> ${h.item}`);
          assert.ok(h.type === 'surge' || h.type === 'drought', `${key}: ${h.text}`);
        }
        // A surge or drought headline that names an item in its text must target it.
        const named = t.items.filter(i => new RegExp(`(^|[^A-Z])${i.toUpperCase().replace(/[.*+?^${}()|[\]\&]/g, '\$&')}([^A-Z]|$)`).test(h.text));
        if ((h.type === 'surge' || h.type === 'drought') && named.length === 1) assert.equal(h.item, named[0], `${key}: ${h.text}`);
      }
    }
  });

  test(`${name}: find can pick the last good and a full 25 units`, () => {
    const g = fresh(name, { coat: 1000 });
    g.rig([0.9999, 0.9999]);
    g.run("applyEvent('find')");
    assert.deepEqual(g.json('G.stash'), { [drugName(g, 7)]: 25 });
  });

  test(`${name}: find with exactly one free slot still adds one unit`, () => {
    const g = fresh(name, { coat: 11, stash: { Other: 10 } });
    g.rig([0, rv(5, 25, 20)]);
    g.run("applyEvent('find')");
    assert.equal(g.json('G.stash')[drugName(g, 0)], 1);
  });

  test(`${name}: find with no recorded average cost for goods held sets it to zero`, () => {
    const g = fresh(name, { coat: 1000, avgCost: {} });
    g.ctx.__d = drugName(g, 0);
    g.run('G.stash[__d] = 10');
    g.rig([0, rv(5, 25, 10)]);
    g.run("applyEvent('find')");
    assert.equal(g.json('G.avgCost')[drugName(g, 0)], 0);
  });

  test(`${name}: shark collects from a debt of just $1 (minimum $200)`, () => {
    const g = fresh(name, { cash: 1000, debt: 1 });
    g.rig([0]);
    g.run("applyEvent('shark')");
    assert.equal(g.run('G.cash'), 800);
  });

  test(`${name}: tip prefers the first good when two have the same price ratio`, () => {
    const g = fresh(name);
    g.ctx.__p = { [drugName(g, 1)]: drugBase(g, 1), [drugName(g, 0)]: drugBase(g, 0) };
    g.run('G.prices = __p');
    g.run("applyEvent('tip')");
    assert.equal(g.top(), T.tip(drugName(g, 0), '$' + drugBase(g, 0).toLocaleString()));
  });

  test(`${name}: fire sale lot can be a full 150 units`, () => {
    const g = fresh(name, { coat: 1000, cash: 100000 });
    g.rig([0, 0.9999, 0]);
    g.run('leFireSale()');
    assert.equal(g.json('G.pendingFireSale').qty, 150);
  });

  test(`${name}: accepting a fire sale for a single unit works`, () => {
    const g = fresh(name, { cash: 50, coat: 1000, pendingFireSale: { drug: 'Widget', qty: 100, price: 50 } });
    g.run('acceptFireSale()');
    assert.deepEqual(g.json('G.stash'), { Widget: 1 });
    assert.equal(g.run('G.cash'), 0);
  });

  test(`${name}: accepting a fire sale with no recorded average cost for goods held`, () => {
    const g = fresh(name, { cash: 10000, coat: 1000, stash: { Widget: 10 }, avgCost: {}, pendingFireSale: { drug: 'Widget', qty: 10, price: 50 } });
    g.run('acceptFireSale()');
    assert.equal(g.json('G.avgCost').Widget, 25);
  });

  test(`${name}: drought headline works when the current city is unknown`, () => {
    const g = fresh(name, { city: 'Nowhere' });
    g.run(HL);
    g.run('G.market = {}; G.prices = {}; DRUGS.forEach(x => { G.market[x.name] = 5; G.prices[x.name] = 100; });');
    g.rig([pickHl(1), 0]);
    g.run('applyHeadline()');
    assert.equal(Object.keys(g.json('G.prices')).length, 7);
  });
}

// ── Bulk / party orders (B10) ──────────────────────────────────────────────────────────────────
const ORDER_TITLE = { dopewars: 'BULK ORDER', candywars: 'PARTY ORDER' };

for (const name of GAMES) {
  // A game on day 5 of 30 with 100 carry and an order for the cheapest item open in the current city.
  const withOrder = (fields = {}) => {
    const g = fresh(name, { day: 5, maxDays: 30, coat: 100 });
    g.run('var __cheap = DRUGS.slice().sort((a, b) => a.base - b.base)[0].name;');
    g.ctx.__o = { qty: 50, pay: 100, until: 7, ...fields };
    g.run('G.order = { item: __cheap, city: G.city, ...__o }; G.stash = {}; G.avgCost = {}; G.cash = 1000;');
    return g;
  };

  test(`${name}: a bulk order names a cheap item, another city, a qty near carry and a day 3-5 out`, () => {
    const g = fresh(name, { day: 5, maxDays: 30, coat: 100 });
    g.rig([0.01]);
    g.run('maybeOrder()');
    const o = g.json('G.order');
    const cheap = g.json('DRUGS.slice().sort((a, b) => a.base - b.base).slice(0, 3).map(d => d.name)');
    const base = g.run(`DRUGS.find(d => d.name === ${JSON.stringify(o.item)}).base`);
    const top = g.run('Math.max(...DRUGS.map(d => d.base))');
    assert.ok(cheap.includes(o.item), o.item);
    assert.notEqual(o.city, g.run('G.city'));
    assert.ok(g.json('CITIES.map(c => c.name)').includes(o.city));
    assert.ok(o.qty >= 60 && o.qty <= 80, String(o.qty));
    assert.ok(o.pay >= Math.max(3 * base, top / 40) * 0.9 - 1 && o.pay > 2 * base, String(o.pay));
    assert.ok(o.until >= 8 && o.until <= 10, String(o.until));
    for (const k of ['qty', 'pay', 'until']) assert.ok(Number.isInteger(o[k]) && o[k] > 0);
    assert.equal(g.el('eventTitle').textContent, ORDER_TITLE[name]);
    assert.equal(g.hidden('orderLine'), true); // drawn on the next render
    g.run('dismissEvent()');
    assert.equal(g.hidden('orderLine'), false);
    assert.match(g.el('orderLine').innerHTML, new RegExp(`${o.qty}x ${o.item}`));
  });

  test(`${name}: no bulk order before day 3, in the last 3 days, or while one is open`, () => {
    for (const day of [2, 28, 30]) {
      const g = fresh(name, { day, maxDays: 30 });
      g.rig([0.01]);
      g.run('maybeOrder()');
      assert.equal(g.run('G.order'), null, 'day ' + day);
    }
    const g = withOrder();
    const before = g.run('JSON.stringify(G.order)');
    g.rig([0.01]);
    g.run('maybeOrder()');
    assert.equal(g.run('JSON.stringify(G.order)'), before);
    // the order day never runs past the last day
    const late = fresh(name, { day: 27, maxDays: 30 });
    late.rig([0.01, 0, 0, 0, 0, 0.99]);
    late.run('maybeOrder()');
    assert.equal(late.run('G.order.until'), 30);
  });

  test(`${name}: filling an order pays qty x pay, removes the stock and records the sale`, () => {
    const g = withOrder();
    g.run('G.stash[__cheap] = 60; G.avgCost[__cheap] = 10; renderAll();');
    assert.match(g.el('orderLine').innerHTML, /FILL ORDER/);
    g.run('fillOrder()');
    assert.equal(g.run('G.cash'), 1000 + 50 * 100);
    assert.equal(g.run('G.stash[__cheap]'), 10);
    assert.equal(g.run('G.order'), null);
    assert.equal(g.run('G.stats.profit[__cheap]'), 50 * 90);
    assert.deepEqual(g.json('G.stats.best'), { drug: g.run('__cheap'), qty: 50, profit: 4500 });
    assert.equal(g.hidden('orderLine'), true);
    // exactly qty: the item leaves the stash
    const h = withOrder();
    h.run('G.stash[__cheap] = 50; G.avgCost[__cheap] = 10; fillOrder();');
    assert.equal(h.run('__cheap in G.stash'), false);
  });

  test(`${name}: an order cannot be filled short, in the wrong city or after its day`, () => {
    const cases = [
      g => g.run('G.stash[__cheap] = 49'),
      g => g.run('G.stash[__cheap] = 60; G.city = CITIES.find(c => c.name !== G.city).name'),
      g => g.run('G.stash[__cheap] = 60; G.day = 8'),
    ];
    for (const set of cases) {
      const g = withOrder();
      set(g);
      g.run('renderAll()');
      assert.doesNotMatch(g.el('orderLine').innerHTML, /FILL ORDER/);
      const stash = g.run('G.stash[__cheap]');
      g.run('fillOrder()');
      assert.equal(g.run('G.cash'), 1000);
      assert.equal(g.run('G.stash[__cheap]'), stash);
      assert.notEqual(g.run('G.order'), null);
      assert.match(g.topClass(), /\bbad\b/);
    }
  });

  test(`${name}: an order expires with a log line once its day has passed`, () => {
    const g = withOrder({ until: 27 });
    g.run('G.day = 27; G.stash[__cheap] = 60;');
    const other = g.run('CITIES.find(c => c.name !== G.city).name');
    g.run(`travel(${JSON.stringify(other)})`);
    assert.equal(g.run('G.day'), 28);
    assert.equal(g.run('G.order'), null);
    assert.ok(g.logLines().some(l => l.includes('50x ' + g.run('__cheap'))), g.logLines().slice(0, 5).join(' | '));
    // still open on its last day
    const h = withOrder({ until: 6 });
    h.run(`travel(${JSON.stringify(other)})`);
    assert.equal(h.run('G.day'), 6);
    assert.notEqual(h.run('G.order'), null);
  });

  test(`${name}: a save with a bad order resumes with the order dropped and the rest kept`, () => {
    const g = withOrder();
    g.run('G.cash = 4321; saveGame();');
    const save = JSON.parse(g.localStorage.getItem(name + '_game'));
    const good = save.order;
    const XSS = '<img src=x onerror=alert(1)>';
    const bad = [{ ...good, item: XSS }, { ...good, city: XSS }, { ...good, qty: -1 }, { ...good, pay: 'x' },
      { ...good, until: 1.5 }, { ...good, qty: Infinity }, 'order', [1, 2]];
    for (const order of bad) {
      const h = newGame(name, { events: 0 });
      h.localStorage.setItem(name + '_game', JSON.stringify({ ...save, order }));
      assert.ok(h.run('loadSavedGame()'), JSON.stringify(order));
      assert.equal(h.run('G.order'), null, JSON.stringify(order));
      assert.equal(h.run('G.cash'), 4321);
    }
    const h = newGame(name, { events: 0 });
    h.localStorage.setItem(name + '_game', JSON.stringify(save));
    assert.ok(h.run('loadSavedGame()'));
    assert.deepEqual(JSON.parse(h.run('JSON.stringify(G.order)')), good);
  });

  /* ───────── B18: Candy Wars still busts at once ───────── */
  if (name === 'candywars') test(`${name}: a bust with goods still takes them at once, with no choice`, () => {
    const g = fresh(name, { stash: { A: 10 } });
    g.run("applyEvent('bust')");
    assert.deepEqual(g.json('G.stash'), { A: 5 });
    assert.equal(g.run('G.bust'), undefined);
    assert.equal(g.el('bustOverlay'), null);
  });

  test(`${name}: an old save with no order field resumes with no order`, () => {
    const g = fresh(name, { day: 5, maxDays: 30 });
    g.run('G.cash = 1234; saveGame();');
    const save = JSON.parse(g.localStorage.getItem(name + '_game'));
    delete save.order;
    const h = newGame(name, { events: 0 });
    h.localStorage.setItem(name + '_game', JSON.stringify(save));
    assert.ok(h.run('loadSavedGame()'));
    assert.equal(h.run('G.order'), null);
    assert.equal(h.run('G.cash'), 1234);
    h.run('renderAll()');
    assert.equal(h.hidden('orderLine'), true);
  });
}

/* ───────── B18: a Dope Wars bust is a choice, pay or run ───────── */
{
  const name = 'dopewars';
  const T = TXT[name];
  // 40 units of the first drug at a known price: worth $4,000, so the fine is the $800 share
  const caught = (fields = {}) => {
    const g = fresh(name, { cash: 2000, coat: 100, heatDay: false, hasGun: false, ...fields });
    g.ctx.__d = g.run('DRUGS[0].name');
    g.run('G.stash = { [__d]: 40 }; G.prices[__d] = 100');
    g.run("applyEvent('bust')");
    return g;
  };

  test(`${name}: a bust with goods opens the pay-or-run modal and takes nothing yet`, () => {
    const g = caught();
    assert.equal(g.hidden('bustOverlay'), false);
    assert.equal(g.hidden('eventOverlay'), true);
    assert.deepEqual(g.json('G.bust'), { fine: 800, chance: 0.57 });
    assert.equal(g.run('G.stash[__d]'), 40);
    assert.equal(g.el('bustPay').textContent, 'PAY $800');
    assert.equal(g.el('bustRun').textContent, 'RUN (57%)');
    assert.equal(g.run('G.stats.busts'), 0);
  });

  test(`${name}: the fine is at least $500, uses the base price off the market and is 1.5x on a heat day`, () => {
    const g = fresh(name);
    g.run('var __c = DRUGS.slice().sort((a, b) => a.base - b.base)[0]; var __d = __c.name');
    g.run('G.stash = { [__d]: 1 }; G.prices = {}; G.heatDay = false');
    assert.equal(g.run('bustFine()'), 500);
    g.run('G.stash[__d] = 1000');
    assert.equal(g.run('bustFine()'), Math.round(1000 * g.run('__c.base') * 0.2));
    g.run('G.stash[__d] = 1; G.heatDay = true');
    assert.equal(g.run('bustFine()'), 750);
  });

  test(`${name}: the Hard preset's fine is 15% of the goods carried, custom settings pay 20%`, () => {
    const g = newGame(name, { days: 30, cash: 1000, debt: 10000, interest: 1.15, events: 0, coat: 50 });
    g.run('SETTINGS.events = 0.5');
    assert.equal(g.run('currentDiff()'), 'hard');
    g.run('var __c = DRUGS.slice().sort((a, b) => a.base - b.base)[0]; var __d = __c.name');
    g.run('G.stash = { [__d]: 1000 }; G.prices = {}; G.heatDay = false');
    assert.equal(g.run('bustFine()'), Math.round(Math.max(500, 1000 * g.run('__c.base') * 0.15)));
    g.run('SETTINGS.coat = 60');
    assert.equal(g.run('currentDiff()'), 'custom');
    assert.equal(g.run('bustFine()'), Math.round(Math.max(500, 1000 * g.run('__c.base') * 0.2)));
  });

  test(`${name}: the run chance falls as the coat fills, from 75% to the 25% floor`, () => {
    const g = fresh(name, { coat: 100 });
    g.run('G.stash = { A: 0 }');
    assert.equal(g.run('runChance()'), 0.75);
    g.run('G.stash = { A: 100 }');
    assert.equal(g.run('runChance()'), 0.3);
    g.run('G.stash = { A: 300 }');
    assert.equal(g.run('runChance()'), 0.25);
  });

  test(`${name}: PAY takes the fine, keeps every unit and the car, and counts a bust`, () => {
    const g = caught({ hasCar: true });
    g.run('payBust()');
    assert.equal(g.run('G.cash'), 1200);
    assert.equal(g.run('G.stash[__d]'), 40);
    assert.equal(g.run('G.hasCar'), true);
    assert.equal(g.run('G.bust'), null);
    assert.equal(g.hidden('bustOverlay'), true);
    assert.equal(g.run('G.stats.busts'), 1);
    assert.equal(g.run('G.stats.fined'), 800);
    assert.match(g.top(), /^Paid the cops \$800/);
  });

  test(`${name}: PAY is disabled with a reason when cash is short of the fine`, () => {
    const g = caught({ cash: 799 });
    assert.equal(g.el('bustPay').disabled, true);
    assert.match(g.el('bustNote').textContent, /Not enough cash: you have \$799/);
    g.run('payBust()');
    assert.equal(g.run('G.cash'), 799);
    assert.notEqual(g.run('G.bust'), null);
    const h = caught({ cash: 800 });
    assert.equal(h.el('bustPay').disabled, false);
    assert.equal(h.el('bustNote').textContent, '');
  });

  test(`${name}: a run that gets away loses nothing and is not a bust`, () => {
    const g = caught();
    g.rig([0.56]);
    g.run('runBust()');
    assert.equal(g.run('G.stash[__d]'), 40);
    assert.equal(g.run('G.cash'), 2000);
    assert.equal(g.run('G.stats.busts'), 0);
    assert.equal(g.run('G.bust'), null);
    assert.equal(g.hidden('bustOverlay'), true);
    assert.match(g.top(), /lost them/);
  });

  test(`${name}: a failed run loses the bust share plus 10% and can impound the car`, () => {
    const g = caught({ hasCar: true });
    g.rig([0.6, 0.1]);
    g.run('runBust()');
    assert.equal(g.run('G.stash[__d]'), 16); // 60% of 40 taken
    assert.equal(g.run('G.hasCar'), false);
    assert.equal(g.run('G.stats.busts'), 1);
    assert.equal(g.run('G.stats.bustUnits'), 24);
    assert.match(g.top(), T.bust);
    const h = caught({ hasGun: true, heatDay: true });
    h.rig([0.99]);
    h.run('runBust()');
    assert.equal(h.run('G.stash[__d]'), 18); // gun 25% + heat 20% + run 10% = 55%
  });

  /* B18 step 2: FIGHT, only with the gun */
  test(`${name}: FIGHT shows only with the gun, at a flat 65% whatever the coat holds`, () => {
    const g = caught();
    assert.equal(g.el('bustFight').classList.contains('hidden'), true);
    assert.doesNotMatch(g.el('bustMsg').textContent, /fight/);
    g.run('fightBust()'); // no gun: does nothing
    assert.equal(g.run('G.stash[__d]'), 40);
    assert.notEqual(g.run('G.bust'), null);
    const h = caught({ hasGun: true, coat: 40 });
    assert.equal(h.el('bustFight').classList.contains('hidden'), false);
    assert.equal(h.el('bustFight').textContent, 'FIGHT (65%)');
    assert.match(h.el('bustMsg').textContent, /fight \(65%\).*take your gun/);
    assert.equal(h.run('G.bust.chance'), 0.3); // a full coat runs at 30%, the fight stays at 65%
  });

  test(`${name}: a won fight keeps everything, the gun and the car, and is not a bust`, () => {
    const g = caught({ hasGun: true, hasCar: true });
    g.rig([0.64]);
    g.run('fightBust()');
    assert.equal(g.run('G.stash[__d]'), 40);
    assert.equal(g.run('G.hasGun'), true);
    assert.equal(g.run('G.hasCar'), true);
    assert.equal(g.run('G.stats.busts'), 0);
    assert.equal(g.run('G.bust'), null);
    assert.equal(g.hidden('bustOverlay'), true);
    assert.match(g.top(), /fought them off/);
  });

  test(`${name}: a lost fight takes the gun, then half the stash plus 10%, and can impound the car`, () => {
    const g = caught({ hasGun: true, hasCar: true });
    g.rig([0.65, 0.1]);
    g.run('fightBust()');
    assert.equal(g.run('G.hasGun'), false);
    assert.equal(g.run('G.stash[__d]'), 16); // no gun now: 50% + 10% of 40 taken
    assert.equal(g.run('G.hasCar'), false);
    assert.equal(g.run('G.stats.busts'), 1);
    assert.equal(g.run('G.bust'), null);
    assert.match(g.logLines().slice(0, 2).join(" "), /took your 9mm Pistol/);
    const h = caught({ hasGun: true, heatDay: true });
    h.rig([0.99]);
    h.run('fightBust()');
    assert.equal(h.run('G.stash[__d]'), 9); // 50% + heat 20% + 10% = 80% (0.7999.. in floats, so 31 of 40 taken)
  });

  test(`${name}: a failed run costs more than the fine would have`, () => {
    const g = caught();
    const fine = g.run('G.bust.fine');
    g.rig([0.99]);
    g.run('runBust()');
    const lostValue = (40 - g.run('G.stash[__d]')) * 100;
    assert.ok(lostValue > fine, `${lostValue} > ${fine}`);
  });

  test(`${name}: a bust with nothing carried is a 0-unit bust with no modal`, () => {
    const g = fresh(name, { stash: {} });
    g.run("applyEvent('bust')");
    assert.equal(g.hidden('bustOverlay'), true);
    assert.equal(g.run('G.bust'), null);
    assert.equal(Number(T.bust.exec(g.top())[1]), 0);
    assert.equal(g.run('G.stats.busts'), 1);
  });

  test(`${name}: a random bust shows the modal, not the event popup`, () => {
    const g = fresh(name, { stash: { A: 10 } });
    g.run('SETTINGS.events = 1');
    g.rig([0, 0]);
    g.run('maybeEvent()');
    assert.equal(g.hidden('bustOverlay'), false);
    assert.equal(g.hidden('eventOverlay'), true);
  });

  test(`${name}: travel is blocked while a bust waits for an answer, and a second bust adds nothing`, () => {
    const g = caught();
    const day = g.run('G.day'), city = g.run('G.city');
    g.ctx.__to = g.run('CITIES[1].name');
    g.run('travel(__to)');
    assert.equal(g.run('G.day'), day);
    assert.equal(g.run('G.city'), city);
    const b = g.json('G.bust');
    g.run("applyEvent('bust')");
    assert.deepEqual(g.json('G.bust'), b);
    g.run('payBust(); travel(__to)');
    assert.equal(g.run('G.city'), g.ctx.__to);
  });

  test(`${name}: a bust still pending at game end counts as a bust and closes`, () => {
    const g = caught();
    g.run('endGame()');
    assert.equal(g.run('G.stats.busts'), 1);
    assert.equal(g.run('G.bust'), null);
    assert.equal(g.hidden('bustOverlay'), true);
  });

  test(`${name}: the report card shows fines paid`, () => {
    const g = caught();
    g.run('payBust()');
    assert.match(g.run('reportCard()'), /Fines paid<\/span><span[^>]*>\$800/);
  });
}
