'use strict';
// Backup and restore (B8): EXPORT / IMPORT in the high scores modal, in both games.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, newGame, GAMES } = require('./harness');

const noEvents = { events: 0 };
const other = name => GAMES.find(g => g !== name);

// A game in progress with a known state and two scores on record.
function played(name) {
  const g = newGame(name, noEvents);
  g.run(`G.day = 5; G.cash = 1234; G.bank = 50; G.city = CITIES[2].name; saveGame();
         saveScore(9000, TITLES[1]); saveScore(-200, TITLES[4]);`);
  return g;
}
function exported(g) {
  g.run('openHighScores(); exportBackup()');
  return g.el('backupText').value;
}
function importInto(g, text) {
  g.el('backupText').value = text;
  g.run('importBackup()');
  return g.el('backupMsg').textContent;
}
const storedScores = (g, name) => JSON.parse(g.localStorage.getItem(`${name}_scores`) || '[]');

for (const name of GAMES) {
  test(`${name}: EXPORT writes scores, the game in progress and its settings as JSON`, () => {
    const g = played(name);
    const data = JSON.parse(exported(g));
    assert.equal(data.backup, name);
    assert.equal(data.v, 1);
    assert.equal(data.scores.length, 2);
    assert.equal(data.game.cash, 1234);
    assert.equal(data.settings.days, 30);
    assert.match(g.el('backupMsg').textContent, /^Backup selected/); // no clipboard in the test DOM
  });

  test(`${name}: EXPORT after the game is over carries the scores only`, () => {
    const g = played(name);
    g.run('G.ended = true');
    const data = JSON.parse(exported(g));
    assert.equal(data.game, undefined);
    assert.equal(data.settings, undefined);
    assert.equal(data.scores.length, 2);
  });

  test(`${name}: IMPORT in a fresh browser restores the game and the scores`, () => {
    const text = exported(played(name));
    const g = loadGame(name, { seed: 4 });
    assert.ok(!g.hidden('settingsOverlay'), 'fresh browser starts at settings');
    g.run('openHighScores()');
    assert.match(importInto(g, text), /Imported 2 new scores and the saved game/);
    assert.equal(g.run('G.day'), 5);
    assert.equal(g.run('G.cash'), 1234);
    assert.equal(g.run('G.city'), g.run('CITIES[2].name'));
    assert.ok(g.hidden('settingsOverlay'));
    assert.equal(storedScores(g, name).length, 2);
    assert.equal(JSON.parse(g.localStorage.getItem(`${name}_game`)).cash, 1234);
  });

  test(`${name}: IMPORT over a game in progress asks for a second press`, () => {
    const text = exported(played(name));
    const g = newGame(name, noEvents);
    g.run('G.day = 3; G.cash = 7; openHighScores()');
    assert.match(importInto(g, text), /replaces the game in progress/);
    assert.equal(g.run('G.cash'), 7, 'first press changes nothing');
    assert.equal(storedScores(g, name).length, 0);
    g.run('importBackup()');
    assert.equal(g.run('G.cash'), 1234);
    g.run('openHighScores()'); // reopening disarms it again
    assert.equal(g.run('importArmed'), false);
  });

  test(`${name}: IMPORT over an untouched day-1 board needs no second press`, () => {
    const text = exported(played(name));
    const g = newGame(name, noEvents);
    g.run('openHighScores()');
    assert.match(importInto(g, text), /and the saved game/);
    assert.equal(g.run('G.cash'), 1234);
  });

  test(`${name}: IMPORT merges scores without duplicates and keeps the top 10 per bucket`, () => {
    const g = played(name);
    g.run('G.ended = true');
    const text = exported(g);
    assert.match(importInto(g, text), /Imported 0 new scores/);
    assert.equal(storedScores(g, name).length, 2);
    const data = JSON.parse(text);
    data.scores = Array.from({ length: 12 }, (_, i) => ({ ...data.scores[0], net: 100 + i }));
    assert.match(importInto(g, JSON.stringify(data)), /Imported 12 new scores/);
    const kept = storedScores(g, name);
    assert.equal(kept.length, 10, 'one bucket keeps its top 10');
    assert.deepEqual(kept.map(s => s.net), [9000, 111, 110, 109, 108, 107, 106, 105, 104, 103]);
  });

  test(`${name}: IMPORT drops malformed scores and refuses damaged backups`, () => {
    const g = played(name);
    g.run('G.ended = true; saveGame()');
    const data = JSON.parse(exported(g));
    const before = g.localStorage.getItem(`${name}_scores`);
    data.scores = [{ net: 'x' }, { net: 1, days: 30, cash: 1, interest: 1.1, title: '<img src=x onerror=alert(1)>' },
      { net: 5, days: 30, cash: 1, interest: 1.1, theme: 'nope' }];
    assert.match(importInto(g, JSON.stringify(data)), /Imported 0 new scores/);
    assert.equal(g.localStorage.getItem(`${name}_scores`), before);
    assert.match(importInto(g, 'not json'), /isn't a .* backup/);
    assert.match(importInto(g, JSON.stringify({ ...data, backup: other(name) })), /isn't a .* backup/);
    assert.match(importInto(g, JSON.stringify({ ...data, v: 2 })), /isn't a .* backup/);
    assert.match(importInto(g, JSON.stringify({ ...data, scores: 'lots' })), /scores .* damaged/);
    const bad = JSON.parse(exported(played(name)));
    bad.game.city = '<b>Nowhere</b>';
    assert.match(importInto(g, JSON.stringify(bad)), /saved game .* damaged/);
    bad.game.city = g.run('CITIES[0].name'); bad.game.day = bad.game.maxDays + 1;
    assert.match(importInto(g, JSON.stringify(bad)), /saved game .* damaged/);
    assert.equal(g.localStorage.getItem(`${name}_scores`), before, 'refused imports write nothing');
  });

  test(`${name}: IMPORT reports storage that will not take the backup`, () => {
    const text = exported(played(name));
    const g = loadGame(name, { seed: 4 });
    g.localStorage.failWrites = true;
    g.run('openHighScores()');
    assert.match(importInto(g, text), /won.t store the backup/);
    assert.ok(!g.hidden('settingsOverlay'));
  });

  test(`${name}: the seed link still copies through the shared copy helper`, () => {
    const g = played(name);
    g.run('copySeedLink()');
    assert.match(g.el('goSeedMsg').textContent, /^Link selected/);
  });
}
