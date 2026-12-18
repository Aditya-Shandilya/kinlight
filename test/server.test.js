// Starts the real server and talks to it over real sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = mkdtempSync(path.join(tmpdir(), 'kinlight-'));
const boot = (env = {}) => new Promise((ok, no) => {
  const p = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: '0', BOT_MS: '1', OFFER_MS: '30', AWAY_MS: '150', KINLIGHT_DATA: data, ...env } });
  let out = ''; p.stderr.on('data', d => { out += d; });
  p.stdout.on('data', d => { out += d; const m = out.match(/localhost:(\d+)/); if (m) ok({ p, port: m[1], log: () => out }); });
  p.on('exit', c => no(new Error(`server exited ${c}: ${out}`)));
});
const stop = s => new Promise(r => { s.p.removeAllListeners('exit'); s.p.on('exit', r); s.p.kill(); });
async function client(s) {
  const w = new WebSocket(`ws://localhost:${s.port}/ws`), c = { w, state: null, you: null, errs: [], raw: '' }, waits = [];
  w.on('message', d => {
    const m = JSON.parse(d); c.raw += d;
    if (m.t === 'state') c.state = m; if (m.t === 'you') c.you = m; if (m.t === 'err') c.errs.push(m.m);
    for (const x of [...waits]) if (x.f(c)) { waits.splice(waits.indexOf(x), 1); clearTimeout(x.k); x.ok(); }
  });
  c.send = m => w.send(JSON.stringify(m));
  c.until = (f, what) => f(c) ? Promise.resolve() : new Promise((ok, no) => waits.push({ f, ok, k: setTimeout(() => no(new Error('timed out: ' + what)), 15000) }));
  await new Promise(r => w.on('open', r)); return c;
}

test('friends can create, join, play, drop out, come back and survive a restart', async t => {
  let s = await boot(); t.after(async () => { await stop(s); rmSync(data, { recursive: true, force: true }); });
  const a = await client(s), b = await client(s);
  a.send({ t: 'create', name: 'Asha', memory: 'secret-of-asha' }); await a.until(c => c.state, 'create');
  const code = a.you.code;
  b.send({ t: 'join', code: code.toLowerCase(), name: '<b>Ben</b>', memory: 'secret-of-ben' }); await b.until(c => c.state?.seat === 1, 'join');
  b.send({ t: 'start' }); await b.until(c => c.errs.length, 'refusal'); assert.match(b.errs[0], /host/);
  for (const junk of ['{', '[]', 'null', '5', '{"t":"__proto__"}', '{"t":"act","a":null}']) b.w.send(junk);
  a.send({ t: 'start' }); await a.until(c => c.state.game, 'start'); await b.until(c => c.state.game, 'start');
  assert.ok(!b.raw.includes('secret-of-asha')); assert.ok(!b.raw.includes(a.you.token));
  const notMine = [a, b].find(c => c.state.game.turn !== c.state.seat);
  const n = notMine.errs.length; notMine.send({ t: 'act', a: { t: 'hearth', v: 0 } }); await notMine.until(c => c.errs.length > n, 'turn check');

  // A dropped player is covered by a bot, then gets the same seat back.
  b.w.close(); await a.until(c => c.state.seats[1].cover, 'bot cover');
  const b2 = await client(s); b2.send({ t: 'join', code, token: b.you.token, quiet: true });
  await b2.until(c => c.state?.seat === 1 && !c.state.seats[1].cover, 'return');

  // Restart the server: the game is still there.
  await new Promise(r => setTimeout(r, 3300));
  const round = b2.state.game.round, hearths = JSON.stringify(b2.state.game.board.tiles);
  await stop(s); s = await boot();
  const a2 = await client(s); a2.send({ t: 'join', code, token: a.you.token, quiet: true }); await a2.until(c => c.state?.game, 'restored game');
  assert.equal(a2.state.seat, 0); assert.ok(a2.state.game.round >= round); assert.equal(JSON.stringify(a2.state.game.board.tiles), hearths);
});

test('a table of bots plays to the end with a spectator, who can take over a seat', async t => {
  const s = await boot({ KINLIGHT_DATA: path.join(data, 'two') }); t.after(() => stop(s));
  const host = await client(s); host.send({ t: 'create', name: 'Host' }); await host.until(c => c.state, 'create');
  for (let i = 0; i < 3; i++) host.send({ t: 'bot' });
  await host.until(c => c.state.seats.length === 4, 'bots'); host.send({ t: 'start' }); await host.until(c => c.state.game, 'start');
  const late = await client(s); late.send({ t: 'join', code: host.you.code, name: 'Late' }); await late.until(c => c.state, 'watch');
  assert.equal(late.state.seat, null); late.send({ t: 'claim', seat: 2 }); await late.until(c => c.state.seat === 2, 'claim');
  assert.equal(late.state.game.players[2].name, 'Late');
  late.send({ t: 'leave' }); host.w.close();
  const eye = await client(s); eye.send({ t: 'join', code: host.you.code, name: 'Eye' });
  await eye.until(c => c.state?.game?.phase === 'over', 'bots finishing');
  assert.ok(eye.state.game.players.every(p => 'memory' in p)); assert.ok(!/refused|TypeError/.test(s.log()), s.log());
});

test('only the page files are served', async t => {
  const s = await boot({ KINLIGHT_DATA: path.join(data, 'three') }); t.after(() => stop(s));
  const get = p => fetch(`http://localhost:${s.port}${p}`);
  for (const p of ['/', '/app.js', '/art.js', '/sound.js', '/net.js', '/peerjs.min.js', '/board3d.js', '/three.module.min.js', '/OrbitControls.js', '/style.css', '/icon.svg', '/healthz']) assert.equal((await get(p)).status, 200, p);
  for (const p of ['/server.js', '/data/rooms.json', '/..%2fserver.js', '/__proto__', '/constructor']) assert.equal((await get(p)).status, 404, p);
});
