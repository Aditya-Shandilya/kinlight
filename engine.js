// Kinlight rules engine. No I/O: the server feeds it actions, it returns new state.
import { randomInt } from 'node:crypto';

export const RES = ['timber', 'reed', 'honey', 'copper', 'salt'];
export const COST = {
  trail: { timber: 1, reed: 1 },
  hearth: { timber: 1, reed: 1, honey: 2 },
  hall: { copper: 3, salt: 1 },
  keepsake: { salt: 2, honey: 1 },
};
export const LIMIT = { trail: 16, hearth: 6, hall: 4, hand: 10, embers: 6 };
export const DAWN = { 2: 18, 3: 14, 4: 12, 5: 10, 6: 10 }; // full rounds before daybreak
export const MAPS = ['lake', 'crescent', 'twins', 'wild'];
const DECK = { shortcut: 5, keeper: 5, again: 6, potluck: 5, photo: 5 };

const rnd = n => randomInt(n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fail = m => { throw new Error(m); };
const sum = o => RES.reduce((n, r) => n + (o[r] || 0), 0);
const has = (p, c) => RES.every(r => p.res[r] >= (c[r] || 0));
const add = (p, c, k = 1) => RES.forEach(r => { p.res[r] += k * (c[r] || 0); });
const warm = (p, n = 1) => { p.embers = Math.min(LIMIT.embers, p.embers + n); };
const bundle = o => Object.fromEntries(RES.map(r => {
  const n = o?.[r] ?? 0;
  if (!Number.isInteger(n) || n < 0 || n > 50) fail('That is not a valid amount.');
  return [r, n];
}));

// ---------- island generation ----------
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const SQ = Math.sqrt(3);

export function makeBoard(map, players) {
  const N = { 2: 16, 3: 19, 4: 24, 5: 32, 6: 38 }[players];
  const noise = new Map();
  const score = (q, r) => {
    const k = q + ',' + r;
    if (!noise.has(k)) noise.set(k, rnd(1000) / 1000);
    const z = noise.get(k), x = SQ * (q + r / 2), y = 1.5 * r, d = Math.hypot(x, y);
    if (map === 'lake') return d < (N > 22 ? 1.8 : 1) ? 99 : d + z * .3;
    if (map === 'crescent') return Math.abs(d - 3.4) + Math.max(0, x - 1) * 2 + z * .3;
    if (map === 'twins') return r === 0 && Math.abs(q) < 3 ? -1 : Math.min(Math.hypot(x - 4.5, y), Math.hypot(x + 4.5, y)) + z * .3;
    return d * .5 + z * 2.4;
  };
  // Grow outward from the best hex, so an island is always in one piece.
  let first = [0, 0];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) if (score(q, r) < score(...first)) first = [q, r];
  const land = new Map([[first + '', first]]), edge = new Map();
  const open = ([q, r]) => DIRS.forEach(([a, b]) => { const h = [q + a, r + b]; if (!land.has(h + '')) edge.set(h + '', h); });
  open(first);
  while (land.size < N) {
    const h = [...edge.values()].reduce((a, b) => score(...b) < score(...a) ? b : a);
    edge.delete(h + ''); land.set(h + '', h); open(h);
  }
  const tiles = [], verts = [], edges = [], vk = new Map(), ek = new Map();
  for (const [q, r] of land.values()) {
    const x = SQ * (q + r / 2), y = 1.5 * r, id = tiles.length, vs = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i - 30), vx = x + Math.cos(a), vy = y + Math.sin(a);
      const k = Math.round(vx * 100) + ',' + Math.round(vy * 100);
      if (!vk.has(k)) { vk.set(k, verts.length); verts.push({ x: vx, y: vy, adj: [], edges: [], tiles: [] }); }
      const v = vk.get(k); verts[v].tiles.push(id); vs.push(v);
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.min(vs[i], vs[(i + 1) % 6]), b = Math.max(vs[i], vs[(i + 1) % 6]), k = a + '-' + b;
      if (ek.has(k)) continue;
      ek.set(k, edges.length);
      verts[a].adj.push(b); verts[b].adj.push(a);
      verts[a].edges.push(edges.length); verts[b].edges.push(edges.length);
      edges.push({ a, b });
    }
    tiles.push({ q, r, x, y, vs, t: '', n: 0 });
  }
  const pairs = [];
  tiles.forEach((t, i) => tiles.forEach((u, j) => { if (j > i && DIRS.some(([a, b]) => t.q + a === u.q && t.r + b === u.r)) pairs.push([i, j]); }));
  let best = null;
  const ro = shuffle([...RES]), no = shuffle([1, 2, 3, 4, 5, 6]);
  for (let k = 0; k < 400; k++) {
    const ts = shuffle(tiles.map((_, i) => ro[i % 5])), ns = shuffle(tiles.map((_, i) => no[i % 6]));
    const bad = pairs.reduce((s, [i, j]) => s + (ns[i] === ns[j] ? 2 : 0) + (ts[i] === ts[j] ? 1 : 0), 0);
    if (!best || bad < best.bad) best = { bad, ts, ns };
  }
  tiles.forEach((t, i) => { t.t = best.ts[i]; t.n = best.ns[i]; });
  // Beacons: spread along the coast, each as far as possible from the others.
  const coast = verts.map((_, i) => i).filter(i => verts[i].tiles.length < 3);
  const dist = (a, b) => Math.hypot(verts[a].x - verts[b].x, verts[a].y - verts[b].y);
  const beacons = [coast[rnd(coast.length)]];
  while (beacons.length < Math.max(4, players + 1))
    beacons.push(coast.reduce((a, b) => Math.min(...beacons.map(z => dist(b, z))) > Math.min(...beacons.map(z => dist(a, z))) ? b : a));
  return { map, tiles, verts, edges, beacons };
}

// ---------- state ----------
export function newGame(people, { map = 'lake', target = 10 } = {}) {
  if (people.length < 2 || people.length > 6) fail('Kinlight needs 2 to 6 players.');
  const n = people.length, start = rnd(n), order = people.map((_, i) => (start + i) % n), board = makeBoard(map, n);
  return {
    phase: 'setup', target, board,
    players: people.map(p => ({
      name: p.name, memory: p.memory || '', res: Object.fromEntries(RES.map(r => [r, 0])), embers: 0, keeps: [],
      reunions: [], stats: { gathered: 0, trades: 0, fogged: 0 },
    })),
    v: {}, e: {}, lit: {}, fog: rnd(board.tiles.length), order, setup: [...order, ...[...order].reverse()], last: null,
    turn: order[0], round: 0, dice: null, deck: shuffle(Object.entries(DECK).flatMap(([k, c]) => Array(c).fill(k))),
    played: false, offered: 0, trade: null, tradeNo: 0, ids: 0, events: [], eventNo: 0, winner: null,
  };
}
const log = (s, k, p, x = {}) => { s.events.push({ i: ++s.eventNo, k, p, ...x }); if (s.events.length > 120) s.events.shift(); };
const owned = (s, p, l) => Object.values(s.v).filter(b => b.p === p && b.l === l).length;
const trailsOf = (s, p) => Object.values(s.e).filter(o => o === p).length;
const touches = (s, p, v) => s.board.verts[v].edges.some(e => s.e[e] === p);
export const rate = (s, p) => 4 - Math.min(2, s.board.beacons.filter(v => touches(s, p, v)).length);
export function light(s, p, secret = true) {
  const P = s.players[p];
  return owned(s, p, 1) + 2 * owned(s, p, 2) + P.reunions.length + Object.values(s.lit).filter(o => o === p).length
    + (secret ? P.keeps.filter(k => k.k === 'photo').length : 0);
}
const roomy = (s, v) => !s.v[v] && !s.board.beacons.includes(v) && s.board.verts[v].adj.every(u => !s.v[u]);

export function spots(s, p) {
  const { verts, edges, tiles, beacons } = s.board, all = verts.map((_, i) => i);
  if (s.phase === 'setup') return {
    v: s.last === null ? all.filter(v => roomy(s, v)) : [],
    e: s.last === null ? [] : verts[s.last].edges.filter(e => s.e[e] === undefined && !beacons.includes(edges[e].a) && !beacons.includes(edges[e].b)),
    hall: [], tiles: [],
  };
  return {
    v: owned(s, p, 1) < LIMIT.hearth ? all.filter(v => roomy(s, v) && touches(s, p, v)) : [],
    e: trailsOf(s, p) < LIMIT.trail ? edges.map((_, i) => i).filter(i => s.e[i] === undefined
      && [edges[i].a, edges[i].b].some(v => s.v[v]?.p === p || touches(s, p, v))) : [],
    hall: owned(s, p, 2) < LIMIT.hall ? all.filter(v => s.v[v]?.p === p && s.v[v].l === 1) : [],
    tiles: tiles.map((_, i) => i).filter(i => i !== s.fog),
  };
}

function yields(s, n, only = null) {
  const got = s.players.map(() => ({}));
  s.board.tiles.forEach((t, i) => {
    if (t.n !== n || i === s.fog) return;
    for (const v of t.vs) { const b = s.v[v]; if (b && (only === null || b.p === only)) got[b.p][t.t] = (got[b.p][t.t] || 0) + b.l; }
  });
  return got;
}
function reunite(s, a, b) {
  const A = s.players[a], B = s.players[b];
  if (a === b || A.reunions.includes(b)) return;
  A.reunions.push(b); B.reunions.push(a); warm(A); warm(B);
  log(s, 'reunion', a, { q: b, memories: [A.memory, B.memory] });
}
function layTrail(s, p, e) {
  s.e[e] = p; log(s, 'trail', p, { e });
  for (const v of [s.board.edges[e].a, s.board.edges[e].b]) {
    if (s.board.beacons.includes(v) && s.lit[v] === undefined) { s.lit[v] = p; log(s, 'beacon', p, { v }); }
    if (s.v[v]) reunite(s, p, s.v[v].p);
  }
}
function layHearth(s, p, v) {
  s.v[v] = { p, l: 1 }; log(s, 'hearth', p, { v });
  for (const e of s.board.verts[v].edges) if (s.e[e] !== undefined) reunite(s, p, s.e[e]);
}
function wake(s, n) {
  const got = yields(s, n);
  got.forEach((g, i) => {
    const P = s.players[i], c = sum(g);
    add(P, g); P.stats.gathered += c;
    if (!c) warm(P);
  });
  log(s, 'wake', s.turn, { n, got });
}
function moveFog(s, p, tile, n) {
  if (!spots(s, p).tiles.includes(tile)) fail('The fog has to move to a different tile.');
  s.fog = tile;
  const r = s.board.tiles[tile].t;
  s.players[p].res[r] += n; s.players[p].stats.fogged++;
  log(s, 'fog', p, { tile, r, n });
}
function nextTurn(s) {
  Object.assign(s, { trade: null, played: false, offered: 0, dice: null, phase: 'roll', round: s.round + 1 });
  s.turn = s.order[(s.order.indexOf(s.turn) + 1) % s.order.length];
  // Daybreak: late in a game the goal drops by one each time round, so every game ends.
  const n = s.order.length;
  if (s.round > DAWN[n] * n && s.round % n === 1 % n && s.target > 5) { s.target--; log(s, 'dawn', s.turn, { target: s.target }); }
  log(s, 'turn', s.turn);
}
const pay = (s, p, what) => { if (!has(s.players[p], COST[what])) fail('You cannot afford that yet.'); add(s.players[p], COST[what], -1); };
const pick = (list, x, m) => { if (!list.includes(x)) fail(m); return x; };
function checkDeal(give, want) {
  if (!sum(give) && !sum(want)) fail('An offer needs some goods in it.');
  if (RES.some(r => give[r] && want[r])) fail('The same good cannot be on both sides.');
}

function step(s, p, a) {
  const P = s.players[p], at = (...f) => { if (!f.includes(s.phase)) fail('You cannot do that right now.'); };
  if (s.phase === 'over') fail('This game is over.');
  if (a.t === 'respond') {
    const t = s.trade;
    if (!t || t.id !== a.id || p === s.turn) fail('That offer is gone.');
    if (a.s === 'no') { t.replies[p] = { s: 'no', rev: ++s.ids }; return; }
    const counter = a.s === 'counter', give = bundle(counter ? a.give : t.give), want = bundle(counter ? a.want : t.want);
    checkDeal(give, want);
    if (!has(P, want)) fail('You do not have those goods.');
    t.replies[p] = { s: counter ? 'counter' : 'ok', give, want, rev: ++s.ids };
    return;
  }
  if (p !== s.turn) fail('It is not your turn.');
  switch (a.t) {
    case 'hearth':
      at('setup', 'main'); pick(spots(s, p).v, a.v, 'You cannot build a hearth there.');
      if (s.phase === 'main') pay(s, p, 'hearth');
      layHearth(s, p, a.v);
      if (s.phase === 'setup') {
        s.last = a.v;
        if (s.setup.length <= s.order.length) for (const t of s.board.verts[a.v].tiles) P.res[s.board.tiles[t].t]++;
      }
      break;
    case 'trail':
      at('setup', 'main'); pick(spots(s, p).e, a.e, 'You cannot lay a trail there.');
      if (s.phase === 'main') pay(s, p, 'trail');
      layTrail(s, p, a.e);
      if (s.phase === 'setup') {
        s.last = null; s.setup.shift();
        if (s.setup.length) s.turn = s.setup[0];
        else { s.phase = 'roll'; s.round = 1; log(s, 'turn', s.turn); }
      }
      break;
    case 'roll':
      at('roll'); s.dice = [1 + rnd(6), 1 + rnd(6)]; log(s, 'roll', p, { dice: s.dice });
      if (s.dice[0] === s.dice[1]) { wake(s, s.dice[0]); s.phase = 'fog'; } else s.phase = 'choose';
      break;
    case 'choose': at('choose'); wake(s, pick(s.dice, a.n, 'Choose one of the two dice.')); s.phase = 'main'; break;
    case 'fog': at('fog'); moveFog(s, p, a.tile, 1); s.phase = 'main'; break;
    case 'hall':
      at('main'); pick(spots(s, p).hall, a.v, 'A hall has to replace one of your hearths.');
      pay(s, p, 'hall'); s.v[a.v].l = 2; log(s, 'hall', p, { v: a.v }); break;
    case 'keepsake':
      at('main'); if (!s.deck.length) fail('There are no keepsakes left.');
      pay(s, p, 'keepsake'); P.keeps.push({ id: ++s.ids, k: s.deck.pop(), round: s.round }); log(s, 'keepsake', p); break;
    case 'play': {
      at('main');
      const c = P.keeps.find(k => k.id === a.id);
      if (!c || c.k === 'photo') fail('You cannot play that keepsake.');
      if (c.round === s.round) fail('A new keepsake has to wait until your next turn.');
      if (s.played) fail('You can play one keepsake each turn.');
      if (c.k === 'shortcut') pick(spots(s, p).e, a.e, 'You cannot lay a trail there.');
      if (c.k === 'again' && !(Number.isInteger(a.n) && a.n >= 1 && a.n <= 6)) fail('Choose a number from 1 to 6.');
      if (c.k === 'potluck') [a.a, a.b].forEach(r => pick(RES, r, 'Choose two goods.'));
      P.keeps = P.keeps.filter(k => k !== c); s.played = true; log(s, 'play', p, { c: c.k });
      if (c.k === 'shortcut') { warm(P, 2); layTrail(s, p, a.e); }
      if (c.k === 'keeper') moveFog(s, p, a.tile, 2);
      if (c.k === 'again') { const g = yields(s, a.n, p)[p]; add(P, g); P.stats.gathered += sum(g); log(s, 'again', p, { n: a.n, g }); }
      if (c.k === 'potluck') { P.res[a.a]++; P.res[a.b]++; s.players.forEach((q, i) => { if (i !== p) warm(q); }); }
      break;
    }
    case 'bank': {
      at('main'); pick(RES, a.give, 'Choose goods to trade.'); pick(RES, a.get, 'Choose goods to receive.');
      const n = rate(s, p);
      if (a.give === a.get) fail('Choose two different goods.');
      if (P.res[a.give] < n) fail(`The harbor wants ${n} of the same good.`);
      P.res[a.give] -= n; P.res[a.get]++; log(s, 'bank', p, { give: a.give, n, get: a.get }); break;
    }
    case 'ember':
      at('main'); pick(RES, a.get, 'Choose goods to receive.'); if (P.embers < 2) fail('You need 2 embers.');
      P.embers -= 2; P.res[a.get]++; log(s, 'ember', p, { get: a.get }); break;
    case 'offer': {
      at('main'); const give = bundle(a.give), want = bundle(a.want);
      checkDeal(give, want); if (!has(P, give)) fail('You do not have those goods.');
      s.offered++; s.trade = { id: ++s.tradeNo, give, want, replies: {} }; log(s, 'offer', p, { give, want }); break;
    }
    case 'accept': {
      at('main'); if (!Number.isInteger(a.with)) fail('Choose who to trade with.');
      const t = s.trade, r = t?.replies[a.with];
      if (!r || r.s === 'no' || r.rev !== a.rev) fail('That offer just changed. Have another look.');
      const Q = s.players[a.with];
      if (!has(P, r.give)) fail('You do not have those goods any more.');
      if (!has(Q, r.want)) fail('They do not have those goods any more.');
      add(P, r.give, -1); add(Q, r.give); add(Q, r.want, -1); add(P, r.want);
      P.stats.trades++; Q.stats.trades++; s.trade = null; log(s, 'deal', p, { q: a.with, give: r.give, want: r.want }); break;
    }
    case 'cancel': at('main'); s.trade = null; break;
    case 'end': at('main'); s.trade = null; if (sum(P.res) > LIMIT.hand) s.phase = 'discard'; else nextTurn(s); break;
    case 'discard': {
      at('discard'); const d = bundle(a.res);
      if (!has(P, d) || sum(P.res) - sum(d) !== LIMIT.hand) fail(`Keep exactly ${LIMIT.hand} goods.`);
      add(P, d, -1); log(s, 'discard', p, { n: sum(d) }); nextTurn(s); break;
    }
    default: fail('Unknown move.');
  }
}

// Works on a copy, so a refused move can never leave half a change behind.
export function act(state, p, a) {
  const s = structuredClone(state);
  step(s, p, a || {});
  if (s.phase !== 'setup' && s.phase !== 'over' && light(s, s.turn) >= s.target) {
    s.phase = 'over'; s.winner = s.turn; s.trade = null; log(s, 'win', s.turn);
  }
  return s;
}

// What one seat is allowed to know. me = null for spectators.
export function view(s, me) {
  const over = s.phase === 'over', mine = me !== null && me === s.turn;
  const { players, deck, setup, ...pub } = s;
  return {
    ...pub, me, deck: deck.length, cost: COST, limit: LIMIT,
    players: players.map((p, i) => ({
      name: p.name, embers: p.embers, reunions: p.reunions, stats: p.stats, goods: sum(p.res), keepCount: p.keeps.length,
      light: light(s, i, over || i === me), rate: rate(s, i), hearths: owned(s, i, 1), halls: owned(s, i, 2), trails: trailsOf(s, i),
      ...(i === me ? { res: p.res, keeps: p.keeps } : {}),
      ...(over ? { memory: p.memory, photos: p.keeps.filter(k => k.k === 'photo').length } : {}),
    })),
    spots: mine && !over ? spots(s, me) : null,
    can: mine && s.phase === 'main' ? Object.fromEntries(Object.keys(COST).map(k => [k, has(players[me], COST[k])])) : {},
  };
}

// ---------- bot ----------
const top = (list, f) => list.reduce((b, x) => { const y = f(x); return !b || y > b.y ? { x, y } : b; }, null)?.x;
const worth = (s, p, v) => {
  const mine = new Set(Object.entries(s.v).filter(([, b]) => b.p === p).flatMap(([u]) => s.board.verts[u].tiles.map(t => s.board.tiles[t].t)));
  const ts = s.board.verts[v].tiles.map(t => s.board.tiles[t]), kinds = new Set(ts.map(t => t.t));
  return ts.length * 2 + [...kinds].filter(k => !mine.has(k)).length * 1.5 + new Set(ts.map(t => t.n)).size * .4;
};
function route(s, p) { // first step toward the most rewarding reachable place
  const { verts, edges, beacons } = s.board, seen = new Map(), q = [], free = new Set(spots(s, p).e);
  verts.forEach((_, v) => { if (s.v[v]?.p === p || touches(s, p, v)) { seen.set(v, { d: 0, e: null }); q.push(v); } });
  let best = null;
  while (q.length) {
    const v = q.shift(), { d, e } = seen.get(v);
    if (d) {
      const b = s.v[v];
      const val = beacons.includes(v) ? (s.lit[v] === undefined ? 9 : 1)
        : b ? (b.p !== p && !s.players[p].reunions.includes(b.p) ? 10 : 0) : roomy(s, v) ? 3 + worth(s, p, v) : 0;
      if (val && (!best || val / (d + .6) > best.y)) best = { y: val / (d + .6), e };
    }
    if (d < 6) for (const x of verts[v].edges) {
      if (s.e[x] !== undefined || (!d && !free.has(x))) continue;
      const u = edges[x].a === v ? edges[x].b : edges[x].a;
      if (!seen.has(u)) { seen.set(u, { d: d + 1, e: d ? e : x }); q.push(u); }
    }
  }
  return best?.e ?? null;
}
const fogSpot = (s, p) => top(spots(s, p).tiles, i => s.board.tiles[i].vs.reduce((n, v) => {
  const b = s.v[v]; return n + (!b ? 0 : b.p === p ? -4 * b.l : b.l * (1 + light(s, b.p, false) / 5));
}, 0));
function plan(s, p) {
  const at = spots(s, p), out = [], e = route(s, p);
  if (at.hall.length) out.push('hall');
  if (at.v.length) out.push('hearth');
  if (e !== null && (!at.v.length || s.players[p].res.timber > 1)) out.push('trail');
  if (s.deck.length) out.push('keepsake');
  return { at, e, out };
}
const lacking = (P, c) => RES.flatMap(r => Array(Math.max(0, (c[r] || 0) - P.res[r])).fill(r));

/** Next move for a bot seat, or null when it has nothing to do (or is waiting on replies). */
export function botMove(s, p, impatient = false) {
  const P = s.players[p];
  if (s.phase === 'over') return null;
  if (p !== s.turn) {
    const t = s.trade;
    if (!t || t.replies[p]) return null;
    const need = new Set(plan(s, p).out.slice(0, 2).flatMap(k => lacking(P, COST[k])));
    const val = (o, w) => RES.reduce((n, r) => n + (o[r] || 0) * w(r), 0);
    const gain = val(t.give, r => need.has(r) ? 1.6 : .9), loss = val(t.want, r => P.res[r] > 2 ? .8 : 1.3);
    return { t: 'respond', id: t.id, s: has(P, t.want) && gain > loss && light(s, s.turn, false) < s.target - 2 ? 'ok' : 'no' };
  }
  const at = spots(s, p);
  switch (s.phase) {
    case 'setup':
      if (s.last === null) return { t: 'hearth', v: top(at.v, v => worth(s, p, v) + rnd(10) / 20) };
      return { t: 'trail', e: top(at.e, x => {
        const { a, b } = s.board.edges[x], u = a === s.last ? b : a;
        return Math.max(...s.board.verts[u].adj.map(w => roomy(s, w) ? worth(s, p, w) : 0));
      }) };
    case 'roll': return { t: 'roll' };
    case 'choose': return { t: 'choose', n: top(s.dice, n => yields(s, n).reduce((v, g, i) => v + sum(g) * (i === p ? 1 : -.4), 0)) };
    case 'fog': return { t: 'fog', tile: fogSpot(s, p) };
    case 'discard': {
      const left = { ...P.res }, res = {};
      for (let n = sum(left) - LIMIT.hand; n > 0; n--) { const r = top(RES, x => left[x]); left[r]--; res[r] = (res[r] || 0) + 1; }
      return { t: 'discard', res };
    }
  }
  if (s.trade) {
    const r = Object.entries(s.trade.replies), yes = r.find(([, x]) => x.s === 'ok');
    if (yes && has(P, yes[1].give) && has(s.players[yes[0]], yes[1].want)) return { t: 'accept', with: +yes[0], rev: yes[1].rev };
    return impatient || r.length === s.players.length - 1 ? { t: 'cancel' } : null;
  }
  const { e, out } = plan(s, p);
  const card = !s.played && P.keeps.find(k => k.k !== 'photo' && k.round !== s.round && (k.k !== 'shortcut' || e !== null));
  if (card) {
    const a = { t: 'play', id: card.id };
    if (card.k === 'shortcut') return { ...a, e };
    if (card.k === 'keeper') return { ...a, tile: fogSpot(s, p) };
    if (card.k === 'again') return { ...a, n: top([1, 2, 3, 4, 5, 6], n => sum(yields(s, n, p)[p])) };
    const m = [...out.flatMap(k => lacking(P, COST[k])), 'copper', 'honey'];
    return { ...a, a: m[0], b: m[1] };
  }
  for (const k of out) if (has(P, COST[k])) {
    if (k === 'hall') return { t: 'hall', v: top(at.hall, v => s.board.verts[v].tiles.length) };
    if (k === 'hearth') return { t: 'hearth', v: top(at.v, v => worth(s, p, v)) };
    return k === 'trail' ? { t: 'trail', e } : { t: 'keepsake' };
  }
  const n = rate(s, p);
  for (const k of out) {
    const miss = lacking(P, COST[k]), spare = Object.fromEntries(RES.map(r => [r, P.res[r] - (COST[k][r] || 0)]));
    const fuel = Math.floor(P.embers / 2) + RES.reduce((t, r) => t + Math.max(0, Math.floor(spare[r] / n)), 0);
    if (fuel < miss.length) continue;
    const give = RES.find(r => spare[r] >= n);
    return give ? { t: 'bank', give, get: miss[0] } : { t: 'ember', get: miss[0] };
  }
  if (out.length && !s.offered) {
    const c = COST[out[0]], miss = lacking(P, c)[0], give = top(RES.filter(r => r !== miss && P.res[r] > (c[r] || 0)), r => P.res[r]);
    if (miss && give) return { t: 'offer', give: { [give]: 1 }, want: { [miss]: 1 } };
  }
  return { t: 'end' };
}
/** Minimal move used when a person's clock runs out: never spends their goods on builds. */
export const idleMove = (s, p) => s.phase === 'main' ? { t: 'end' } : botMove(s, p);
/** Light needed to win. Bigger groups get more reunions, so the goal grows with the table. */
export const goal = (n, length = 'normal') => ({ 2: 11, 3: 13, 4: 15, 5: 15, 6: 16 }[n] + { short: -2, normal: 0, long: 2 }[length]);
