'use strict';
// Loads a game HTML file's inline <script> into a node:vm context with the mini DOM from dom.js.
// Top-level let/const of the game (G, SETTINGS, DRUGS, ...) are reachable through game.run('expr').
//
//   const { loadGame } = require('./harness');
//   const game = loadGame('dopewars', { seed: 1 });
//   game.run('G.cash')                       // evaluate any expression in the game's scope
//   game.rig([0.99, 0.01])                   // next rand() rolls return these, then the game's own stream
//   game.el('cashDisplay').textContent       // read the DOM
//   game.flushTimers()                       // run queued setTimeout callbacks

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const { Document, Storage } = require('./dom');

const ROOT = path.join(__dirname, '..');
const cache = {};

function source(name) {
  if (!cache[name]) {
    const html = fs.readFileSync(path.join(ROOT, name + '.html'), 'utf8');
    const m = /<script>([\s\S]*?)<\/script>/.exec(html);
    if (!m) throw new Error(`${name}.html has no inline <script>`);
    // Filename is the file URL and lineOffset matches the HTML, so stack traces and V8 coverage point at real lines.
    const lineOffset = html.slice(0, m.index + '<script>'.length).split('\n').length - 1;
    const filename = pathToFileURL(path.join(ROOT, name + '.html')).href;
    cache[name] = { html, script: new vm.Script(m[1], { filename, lineOffset }) };
  }
  return cache[name];
}

// mulberry32: small deterministic PRNG
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {'dopewars'|'candywars'} name
 * @param {{seed?:number, search?:string, storage?:Object<string,string>}} [opts]
 *   seed: seeds Math.random in the vm, so the game's fresh seeds (and its whole stream) follow it.
 *   search: the page URL's query string, e.g. '?seed=42'.
 *   storage: initial localStorage contents (e.g. a saved game) before the script starts.
 */
function loadGame(name, opts = {}) {
  const { html, script } = source(name);
  const document = new Document(html);
  const localStorage = new Storage(opts.storage);
  const timers = [];
  const logs = [];
  let rand = prng(opts.seed ?? 12345);
  const rigged = [];

  const ctx = {
    document,
    localStorage,
    console: { log: (...a) => logs.push(a.join(' ')), warn: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')) },
    setTimeout: (fn, ms) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    alert: () => {},
    confirm: () => true,
    location: { search: opts.search || '', href: `http://localhost:8080/${name}.html${opts.search || ''}` },
    __rand: () => rand(),
    __rigged: () => (rigged.length ? rigged.shift() : undefined),
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext('Math.random = () => __rand();', ctx);
  script.runInContext(ctx);
  // Every game roll goes through the game's rand() (its seeded stream); rigged values come first.
  vm.runInContext('var __gameRand = rand; rand = function () { const r = __rigged(); return r === undefined ? __gameRand() : r; };', ctx);

  const game = {
    name,
    ctx,
    document,
    localStorage,
    logs,
    /** Evaluate code in the game's global scope; returns the last expression's value. */
    run(code) { return vm.runInContext(code, ctx); },
    /** Call a game function by name with JSON-able or plain args. */
    call(fn, ...args) { ctx.__args = args; return vm.runInContext(`${fn}(...__args)`, ctx); },
    get G() { return vm.runInContext('G', ctx); },
    el(id) { return document.getElementById(id); },
    hidden(id) { return document.getElementById(id).classList.contains('hidden'); },
    rig(values) { rigged.push(...values); },
    reseed(seed) { rand = prng(seed); rigged.length = 0; vm.runInContext(`G.rngState = ${seed >>> 0}`, ctx); },
    flushTimers() { while (timers.length) timers.shift()(); },
    pendingTimers() { return timers.length; },
    key(k) { document.dispatchEvent({ type: 'keydown', key: k }); },
    /** Log lines currently shown in the Street News log, newest first. */
    logLines() { return document.getElementById('log').children.map(c => c.textContent); },
  };
  return game;
}

/** Start a fresh game with SETTINGS overrides (bypasses the settings modal). */
function newGame(name, settings = {}, opts = {}) {
  const game = loadGame(name, opts);
  game.ctx.__s = settings;
  game.run('Object.assign(SETTINGS, __s); newGame(); closeSettings();');
  return game;
}

const GAMES = ['dopewars', 'candywars'];

module.exports = { loadGame, newGame, GAMES, prng };
