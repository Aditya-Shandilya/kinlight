import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, botMove, view, light, makeBoard, idleMove, MAPS, RES } from '../engine.js';

const people = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, memory: 'secret-memory-' + i }));
const Z = { timber: 0, reed: 0, honey: 0, copper: 0, salt: 0 };
const total = p => RES.reduce((n, r) => n + p.res[r], 0);
const opened = (n = 3) => { let s = newGame(people(n)); while (s.phase === 'setup') s = act(s, s.turn, botMove(s, s.turn)); return s; };
const main = n => { const s = opened(n); s.phase = 'main'; return s; };

test('islands are connected and fully dressed at every size', () => {
  for (const m of MAPS) for (let n = 2; n <= 6; n++) for (let k = 0; k < 10; k++) {
    const b = makeBoard(m, n), seen = new Set([0]), q = [0];
    while (q.length) for (const u of b.verts[q.pop()].adj) if (!seen.has(u)) { seen.add(u); q.push(u); }
    assert.equal(seen.size, b.verts.length);
    assert.ok(b.tiles.every(t => RES.includes(t.t) && t.n >= 1 && t.n <= 6));
    assert.equal(new Set(b.beacons).size, Math.max(4, n + 1));
  }
});

test('views never leak hands, keepsakes, memories or the deck', () => {
  const s = main(); s.players[1].keeps.push({ id: 99, k: 'photo', round: 0 });
  for (const me of [0, null]) {
    const v = view(s, me);
    assert.ok(!JSON.stringify(v).includes('secret-memory')); assert.equal(typeof v.deck, 'number');
    assert.equal(v.players[1].res, undefined); assert.equal(v.players[1].keeps, undefined);
    assert.equal(v.players[1].light, light(s, 1, false));
  }
});

test('refused moves change nothing', () => {
  const s = main(), p = s.turn, before = JSON.stringify(s);
  for (const a of [null, {}, { t: 'hearth', v: -1 }, { t: 'trail', e: '__proto__' }, { t: 'bank', give: 'constructor', get: 'salt' },
    { t: 'offer', give: { salt: -3 }, want: {} }, { t: 'offer', give: { salt: 1.5 } }, { t: 'roll' }, { t: 'play', id: 1 }, { t: 'fog', tile: 1 }, { t: 'accept', with: '__proto__' }])
    assert.throws(() => act(s, p, a));
  assert.throws(() => act(s, s.order[1], { t: 'end' }), /not your turn/);
  assert.equal(JSON.stringify(s), before);
});

test('trades settle exactly, and a changed counter cannot be accepted by mistake', () => {
  let s = main(); const p = s.turn, q = s.order[1];
  s.players[p].res = { ...Z, timber: 2 }; s.players[q].res = { ...Z, salt: 3 };
  s = act(s, p, { t: 'offer', give: { timber: 1 }, want: { salt: 1 } });
  const id = s.trade.id;
  s = act(s, q, { t: 'respond', id, s: 'ok' }); const rev = s.trade.replies[q].rev;
  s = act(s, q, { t: 'respond', id, s: 'counter', give: { timber: 2 }, want: { salt: 1 } });
  assert.throws(() => act(s, p, { t: 'accept', with: q, rev }), /changed/);
  s = act(s, p, { t: 'accept', with: q, rev: s.trade.replies[q].rev });
  assert.deepEqual(s.players[p].res, { ...Z, salt: 1 }); assert.deepEqual(s.players[q].res, { ...Z, timber: 2, salt: 2 });
});

test('a trail that reaches a friend lights both players once', () => {
  let s = main(2); const p = s.turn, q = s.order[1], { edges, verts, beacons } = s.board;
  Object.assign(s, { v: {}, e: {}, lit: {} }); s.players.forEach(x => { x.reunions = []; });
  const e = edges.findIndex(x => verts[x.b].adj.some(u => u !== x.a && ![x.a, x.b, u].some(v => beacons.includes(v))));
  const { a, b } = edges[e], c = verts[b].adj.find(u => u !== a && !beacons.includes(u)), e2 = verts[c].edges.find(x => verts[b].edges.includes(x));
  s.v[a] = { p, l: 1 }; s.v[c] = { p: q, l: 1 }; s.e[e] = p; s.players[p].res = { ...Z, timber: 1, reed: 1 };
  s = act(s, p, { t: 'trail', e: e2 });
  assert.equal(light(s, p), 2); assert.equal(light(s, q), 2);
  assert.deepEqual([...s.events.find(x => x.k === 'reunion').memories].sort(), ['secret-memory-0', 'secret-memory-1']);
});

test('doubles wake the fog, other rolls offer a choice, new keepsakes wait a turn', () => {
  let doubles = 0, choices = 0;
  for (let k = 0; k < 150; k++) {
    const s = opened(2), t = act(s, s.turn, { t: 'roll' });
    if (t.dice[0] === t.dice[1]) { assert.equal(t.phase, 'fog'); doubles++; } else { assert.equal(t.phase, 'choose'); choices++; }
  }
  assert.ok(doubles && choices);
  let s = main(); s.players[s.turn].res = { ...Z, salt: 2, honey: 1 }; s.deck.push('again');
  s = act(s, s.turn, { t: 'keepsake' });
  assert.throws(() => act(s, s.turn, { t: 'play', id: s.players[s.turn].keeps[0].id, n: 1 }), /next turn/);
});

test('the hand limit is enforced and an idle player always hands over', () => {
  let s = main(); const p = s.turn; s.players[p].res = { ...Z, timber: 13 };
  s = act(s, p, { t: 'end' }); assert.equal(s.phase, 'discard');
  assert.throws(() => act(s, p, { t: 'discard', res: { timber: 1 } }));
  s = act(s, p, idleMove(s, p)); assert.notEqual(s.turn, p); assert.equal(total(s.players[p]), 10);
});
