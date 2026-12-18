// Plays whole bot-only games and checks every state along the way.
import assert from 'node:assert/strict';
import { newGame, act, botMove, light, MAPS, RES, goal } from '../engine.js';

export function play(n, map, target) {
  let s = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), { map, target }), steps = 0;
  while (s.phase !== 'over') {
    assert.ok(++steps < 6000, 'game never finishes');
    let moved = false;
    for (const p of [s.turn, ...s.players.keys()]) {
      const a = botMove(s, p);
      if (!a) continue;
      s = act(s, p, a); moved = true; break;
    }
    assert.ok(moved, 'stuck in ' + s.phase);
    for (const p of s.players) {
      assert.ok(RES.every(r => Number.isInteger(p.res[r]) && p.res[r] >= 0));
      assert.ok(p.embers >= 0 && p.embers <= 6);
    }
    for (const v in s.v) assert.ok(s.board.verts[v].adj.every(u => !s.v[u]), 'hearths too close');
    s.players.forEach((p, i) => p.reunions.forEach(q => assert.ok(s.players[q].reunions.includes(i))));
  }
  assert.ok(light(s, s.winner) >= s.target);
  return s;
}
export function simulate(n, games = 3) {
  const out = [];
  for (const length of ['short', 'normal', 'long']) {
    const r = [];
    for (const m of MAPS) for (let k = 0; k < games; k++) r.push(play(n, m, goal(n, length)).round / n);
    r.sort((a, b) => a - b);
    out.push(`${length} (${goal(n, length)} light): ${r[r.length >> 1].toFixed(1)} turns each, longest ${r.at(-1).toFixed(1)}`);
  }
  console.log(`BALANCE ${n} players | ${out.join(' | ')}`);
}
if (process.argv[2]) simulate(+process.argv[2], +process.argv[3] || 3);
