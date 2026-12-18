// Kinlight server: rooms, seats, reconnects, bots and clocks. All rules live in engine.js.
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { newGame, act, view, botMove, idleMove, goal, MAPS } from './engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const DATA = process.env.KINLIGHT_DATA ?? path.join(HERE, 'data');
const BOT_MS = Number(process.env.BOT_MS ?? 1000);       // pause between bot moves
const AWAY_MS = Number(process.env.AWAY_MS ?? 60_000);   // offline this long: a bot covers the seat
const OFFER_MS = Number(process.env.OFFER_MS ?? 20_000); // how long a bot waits for trade replies
const LENGTHS = ['short', 'normal', 'long'], TIMERS = [0, 60, 120, 180];
const BOTS = [['Juniper', 'we tried to dig a swimming pool with two spoons'], ['Moss', 'the tent blew away with me inside it'],
  ['Pip', 'we got lost walking to the corner shop'], ['Wren', 'we raced shopping carts down the long hill'],
  ['Otis', 'we made that soup and agreed never to discuss it'], ['Fern', 'we watched the rain from the garage roof']];

const rooms = new Map();
const clean = (x, n) => String(x ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n);
const recall = x => clean(x, 160).replace(/^(do you )?(remember )?when\b[\s.…,:]*/i, '').slice(0, 140); // the page already says 'Remember when'
const oops = m => { throw new Error(m); };

// ---------- web page ----------
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/art.js': ['art.js', 'text/javascript'],
  '/sound.js': ['sound.js', 'text/javascript'], '/net.js': ['net.js', 'text/javascript'], '/peerjs.min.js': ['peerjs.min.js', 'text/javascript'],
  '/board3d.js': ['board3d.js', 'text/javascript'], '/three.module.min.js': ['three.module.min.js', 'text/javascript'], '/OrbitControls.js': ['OrbitControls.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/icon.svg': ['icon.svg', 'image/svg+xml'] };
const packed = new Map(); // compressed copies, so phones load the 3D code quickly
function page(name) {
  const raw = readFileSync(path.join(HERE, 'public', name)), tag = '"' + createHash('sha1').update(raw).digest('base64url') + '"';
  if (packed.get(name)?.tag !== tag) packed.set(name, { tag, raw, gz: gzipSync(raw) });
  return packed.get(name);
}
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/healthz') return res.end('ok');
  const f = Object.hasOwn(FILES, url) ? FILES[url] : null;
  if (!f || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404); return res.end('Not found'); }
  const { tag, raw, gz } = page(f[0]), zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag, 'cache-control': 'no-cache' }); return res.end(); }
  res.writeHead(200, {
    etag: tag, vary: 'accept-encoding', ...(zip ? { 'content-encoding': 'gzip' } : {}),
    'content-type': f[1] + '; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self' ws: wss: https://0.peerjs.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(zip ? gz : raw);
});

// ---------- saving: a restart does not lose a game ----------
let dirty = false;
const SAVE = path.join(DATA, 'rooms.json');
function save() {
  if (!dirty) return;
  dirty = false;
  try {
    mkdirSync(DATA, { recursive: true });
    writeFileSync(SAVE + '.tmp', JSON.stringify([...rooms.values()].map(({ code, host, seats, cfg, game, chat, touched }) =>
      ({ code, host, seats, cfg, game, chat, touched }))));
    renameSync(SAVE + '.tmp', SAVE);
  } catch (e) { console.error('Could not save games:', e.message); }
}
if (existsSync(SAVE)) try {
  for (const r of JSON.parse(readFileSync(SAVE, 'utf8'))) rooms.set(r.code, { ...r, socks: new Set(), away: {}, deadline: null });
  console.log(`Picked up ${rooms.size} saved room(s).`);
} catch (e) { console.error('Saved games could not be read, starting fresh:', e.message); }
setInterval(save, 3000).unref();

// ---------- rooms ----------
const online = (room, i) => [...room.socks].some(w => w.seat === i);
const auto = (room, i) => room.seats[i].bot || room.seats[i].cover;
const newSeat = (name, memory) => ({ token: randomBytes(18).toString('base64url'), name, memory, bot: false, cover: false });
function makeRoom() {
  if (rooms.size >= 500) oops('The server is full right now. Try again in a bit.');
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let code;
  do code = Array.from({ length: 5 }, () => abc[randomInt(abc.length)]).join(''); while (rooms.has(code));
  const room = { code, host: 0, seats: [], cfg: { map: 'lake', length: 'normal', timer: 0 }, game: null, chat: [], touched: Date.now(), socks: new Set(), away: {}, deadline: null };
  rooms.set(code, room); return room;
}
function broadcast(room) {
  room.touched = Date.now(); dirty = true;
  const watching = [...room.socks].filter(w => w.seat === null).length;
  for (const ws of room.socks) send(ws, {
    t: 'state', code: room.code, seat: ws.seat, host: room.host, cfg: room.cfg, chat: room.chat, watching,
    left: room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
    goal: room.seats.length > 1 ? goal(room.seats.length, room.cfg.length) : null,
    seats: room.seats.map((s, i) => ({ name: s.name, bot: s.bot, cover: s.cover, online: online(room, i) })),
    game: room.game && view(room.game, ws.seat),
  });
}
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

/** Apply a move, then wind the clock and wake whichever bot is next. */
function move(room, seat, a) {
  const before = room.game; room.game = act(before, seat, a);
  const g = room.game;
  if (g.turn !== before.turn || g.round !== before.round || (g.phase === 'setup' && g.setup.length !== before.setup.length) || g.phase === 'over') wind(room);
  broadcast(room); drive(room);
}
function wind(room) {
  clearTimeout(room.clock); room.deadline = null;
  const g = room.game, ms = room.cfg.timer * 1000;
  if (!g || g.phase === 'over' || !ms || auto(room, g.turn)) return;
  room.deadline = Date.now() + ms;
  room.clock = setTimeout(() => {
    if (!room.socks.size) { room.deadline = null; return; } // everyone left: the clock waits too
    const who = room.game.turn, round = room.game.round, left = room.game.setup.length;
    for (let i = 0; i < 12; i++) {
      const g = room.game;
      if (g.phase === 'over' || g.turn !== who || g.round !== round || g.setup.length !== left) break;
      room.game = act(g, who, idleMove(g, who));
    }
    wind(room); broadcast(room); drive(room);
  }, ms);
}
function drive(room) {
  clearTimeout(room.botTimer);
  const g = room.game;
  if (!g || g.phase === 'over' || !room.socks.size) return; // nobody watching: the game waits
  if (g.trade?.id !== room.offerId) { room.offerId = g.trade?.id; room.offerAt = Date.now(); }
  const late = g.trade && Date.now() - room.offerAt > OFFER_MS;
  for (const i of [...g.order.filter(i => i !== g.turn), g.turn]) {
    if (!auto(room, i)) continue;
    const a = botMove(g, i, late);
    if (!a) continue;
    room.botTimer = setTimeout(() => {
      try { if (room.game === g) move(room, i, a); } catch (e) { console.error('Bot move refused:', e.message, a); if (room.game.turn === i) try { move(room, i, idleMove(room.game, i)); } catch {} }
    }, BOT_MS);
    return;
  }
  if (g.trade && auto(room, g.turn)) room.botTimer = setTimeout(() => drive(room), Math.max(200, OFFER_MS - (Date.now() - room.offerAt) + 50));
}
function sit(ws, room, seat) {
  leave(ws);
  Object.assign(ws, { room, seat }); room.socks.add(ws);
  if (seat !== null) {
    clearTimeout(room.away[seat]);
    if (room.seats[seat].cover) { room.seats[seat].cover = false; if (room.game?.turn === seat) wind(room); }
  }
  if (room.game && !room.deadline) wind(room);
  send(ws, { t: 'you', code: room.code, token: seat === null ? null : room.seats[seat].token });
  broadcast(room); drive(room);
}
function leave(ws) {
  const { room, seat } = ws; if (!room) return;
  room.socks.delete(ws); ws.room = null; ws.seat = null;
  if (seat !== null && !online(room, seat)) watchAway(room, seat);
  broadcast(room);
}
function watchAway(room, seat) {
  const s = room.seats[seat];
  clearTimeout(room.away[seat]);
  room.away[seat] = setTimeout(() => {
    if (room.seats[seat] !== s || online(room, seat)) return;
    if (room.game && room.game.phase !== 'over') { s.cover = true; if (room.game.turn === seat) wind(room); }
    if (room.host === seat) { const h = room.seats.findIndex((x, i) => !x.bot && online(room, i)); if (h >= 0) room.host = h; }
    broadcast(room); drive(room);
  }, AWAY_MS);
  room.away[seat].unref();
}
function dropSeat(room, i) {
  room.seats.splice(i, 1);
  if (room.host > i) room.host--; else if (room.host === i) room.host = Math.max(0, room.seats.findIndex(s => !s.bot));
  for (const w of room.socks) if (w.seat === i) w.seat = null; else if (w.seat > i) w.seat--;
  // Seat numbers moved, so restart the "gone quiet" timers.
  Object.values(room.away).forEach(clearTimeout); room.away = {};
  room.seats.forEach((s, j) => { if (!s.bot && !online(room, j)) watchAway(room, j); });
}

for (const r of rooms.values()) r.seats.forEach((s, i) => { if (!s.bot) watchAway(r, i); }); // restored games

const inLobby = r => !r.game;
const handlers = {
  create(ws, m) {
    const name = clean(m.name, 16) || oops('Tell your friends who you are first.');
    const room = makeRoom(); room.seats.push(newSeat(name, recall(m.memory))); sit(ws, room, 0);
  },
  join(ws, m) {
    const room = rooms.get(clean(m.code, 8).toUpperCase()) || oops('No island has that code. Check it with your friend.');
    const back = room.seats.findIndex(s => !s.bot && m.token && s.token === m.token);
    if (back >= 0) return sit(ws, room, back);
    if (m.quiet) oops('That seat is gone.');
    const name = clean(m.name, 16) || oops('Tell your friends who you are first.');
    ws.guest = [name, recall(m.memory)];
    if (!inLobby(room) || room.seats.length >= 6) return sit(ws, room, null); // watch, and maybe take over a bot
    if (room.seats.some(s => s.name.toLowerCase() === name.toLowerCase())) oops('Someone here already uses that name.');
    room.seats.push(newSeat(...ws.guest)); sit(ws, room, room.seats.length - 1);
  },
  claim(ws, m, room) {
    const s = room.seats[m.seat];
    if (ws.seat !== null || !s?.bot || !ws.guest) oops('That seat is taken.');
    if (room.seats.some(x => x.name.toLowerCase() === ws.guest[0].toLowerCase())) oops('Someone here already uses that name.');
    room.seats[m.seat] = newSeat(...ws.guest);
    if (room.game) Object.assign(room.game.players[m.seat], { name: ws.guest[0], memory: ws.guest[1] });
    const r = room; sit(ws, r, m.seat);
  },
  leave(ws, m, room) {
    const i = ws.seat;
    if (i !== null && inLobby(room)) dropSeat(room, i);
    else if (i !== null && room.game.phase !== 'over') { room.seats[i].cover = true; if (room.game.turn === i) wind(room); }
    leave(ws); drive(room); send(ws, { t: 'left' });
    if (!room.seats.some(s => !s.bot)) rooms.delete(room.code);
  },
  cfg(ws, m, room) {
    if (!inLobby(room)) oops('The game has already started.');
    if (MAPS.includes(m.map)) room.cfg.map = m.map;
    if (LENGTHS.includes(m.length)) room.cfg.length = m.length;
    if (TIMERS.includes(m.timer)) room.cfg.timer = m.timer;
    broadcast(room);
  },
  bot(ws, m, room) {
    if (!inLobby(room) || room.seats.length >= 6) oops('There is no free seat.');
    const b = BOTS.find(([n]) => !room.seats.some(s => s.name === n));
    room.seats.push({ ...newSeat(...b), bot: true }); broadcast(room);
  },
  kick(ws, m, room) {
    if (!inLobby(room) || !room.seats[m.seat] || m.seat === room.host) oops('You cannot remove that seat.');
    dropSeat(room, m.seat); broadcast(room);
  },
  start(ws, m, room) {
    if (!inLobby(room)) oops('The game has already started.');
    if (room.seats.length < 2) oops('Invite a friend or add a bot first.');
    room.game = newGame(room.seats, { map: room.cfg.map, target: goal(room.seats.length, room.cfg.length) });
    room.seats.forEach((s, i) => { s.cover = !s.bot && !online(room, i); });
    wind(room); broadcast(room); drive(room);
  },
  again(ws, m, room) {
    if (room.game?.phase !== 'over') oops('This game is still going.');
    room.game = null; room.deadline = null; room.seats.forEach(s => { s.cover = false; }); broadcast(room);
  },
  cover(ws, m, room) {
    const s = room.seats[m.seat];
    if (!room.game || !s || s.bot || online(room, m.seat)) oops('That player is here.');
    s.cover = true; if (room.game.turn === m.seat) wind(room); broadcast(room); drive(room);
  },
  act(ws, m, room) {
    if (ws.seat === null) oops('You are watching this game.');
    if (!room.game) oops('The game has not started.');
    move(room, ws.seat, m.a);
  },
  chat(ws, m, room) {
    const text = clean(m.text, 240); if (!text) return;
    room.chat.push({ i: (room.chat.at(-1)?.i ?? 0) + 1, p: ws.seat, name: ws.seat === null ? ws.guest?.[0] ?? 'Guest' : room.seats[ws.seat].name, text });
    if (room.chat.length > 80) room.chat.shift();
    broadcast(room);
  },
};
const HOST_ONLY = new Set(['cfg', 'bot', 'kick', 'start', 'again', 'cover']);

// ---------- sockets ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', ws => {
  Object.assign(ws, { room: null, seat: null, guest: null, alive: true, tokens: 30, at: Date.now() });
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    const now = Date.now(); // token bucket: 30 burst, 10 a second
    ws.tokens = Math.min(30, ws.tokens + (now - ws.at) / 100); ws.at = now;
    if (--ws.tokens < 0) return;
    ws.alive = true;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || m.t === 'ping') return m?.t === 'ping' ? send(ws, { t: 'pong' }) : undefined;
    try {
      if (!Object.hasOwn(handlers, m.t)) oops('Unknown request.');
      if (!['create', 'join'].includes(m.t)) {
        if (!ws.room) oops('You are not on an island.');
        if (HOST_ONLY.has(m.t) && ws.seat !== ws.room.host) oops('Only the host can do that.');
      }
      handlers[m.t](ws, m, ws.room);
    } catch (e) { send(ws, { t: 'err', m: e instanceof TypeError || e instanceof RangeError ? (console.error(e), 'Something went wrong with that move.') : e.message, for: m.t }); }
  });
  ws.on('close', () => leave(ws));
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [c, r] of rooms) if (!r.socks.size && Date.now() - r.touched > 7 * 864e5) { rooms.delete(c); dirty = true; }
}, 25_000).unref();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { dirty = true; save(); process.exit(0); });
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Close the other program or set PORT to another number.` : e.message); process.exit(1);
});
server.listen(PORT, () => {
  const port = server.address().port;
  console.log(`\n  Kinlight is lit.\n\n  On this computer:  http://localhost:${port}`);
  for (const n of Object.values(networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`  On your network:   http://${n.address}:${port}`);
  console.log('\n  Friends far away? See README.md for a public link.\n');
});
