// Kinlight client: draws what the server says and sends back what you tap. It holds no rules.
import { COLORS, LAND, badge, icon, die, pips, decor, fog, house, beacon, poster, emblem } from './art.js';
import * as sound from './sound.js';
import { PAGE, newHostId, friendLine, openDoor } from './net.js';

const $ = s => document.querySelector(s);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem('kl-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('kl-' + k, v); } catch {} } };
const RES = ['timber', 'reed', 'honey', 'copper', 'salt'], U = 60;
const cap = s => s[0].toUpperCase() + s.slice(1);
const zero = () => Object.fromEntries(RES.map(r => [r, 0]));
const total = o => RES.reduce((n, r) => n + (o?.[r] || 0), 0);
const goods = (o, none = 'nothing') => total(o) ? `<span class="goods">${RES.filter(r => o[r]).map(r => `<span title="${cap(r)}">${o[r]}${icon(r, 20)}</span>`).join('')}</span>` : none;

const KEEPS = {
  shortcut: ['Old shortcut', 'Lay one trail for free and gain 2 embers.'],
  keeper: ['Keeper’s lamp', 'Send the fog to any other tile and salvage 2 goods there.'],
  again: ['One more time', 'Pick any number. Those tiles wake again, just for you.'],
  potluck: ['Potluck', 'Take any 2 goods. Everyone else gains an ember.'],
  photo: ['Old photograph', 'Worth 1 light. It stays secret until the game ends.'],
};
const MAPS = { lake: ['Mirror lake', 'M50 8 84 22 92 46 68 60H30L8 44 18 18zM42 28 36 40 50 46 64 40 58 26z'], crescent: ['The long bay', 'M62 4Q18 0 14 32T60 62Q40 50 40 34T62 4z'], twins: ['Two shores', 'M6 32 18 14 36 18 42 29H58L64 18 82 14 94 32 82 50 64 46 58 36H42L36 46 18 50z'], wild: ['Wild coast', 'M20 10 40 18 60 4 72 20 92 24 80 42 86 58 60 50 44 62 34 44 10 48 20 30z'] };
const QUICK = ['Trade with me?', 'Good one!', 'That was cruel', 'Remember this?', 'I missed this', 'Your turn!'];

// Invite links end in #CODE, or #CODE-host when friends connect peer to peer.
const readHash = () => { const [c = '', h = ''] = location.hash.slice(1).split('-'); return [c.toUpperCase(), h]; };
const setHash = c => history.replaceState(null, '', c ? '#' + c + (hostId ? '-' + hostId : '') : location.pathname);
// Served by a Kinlight server, or just a plain copy of the page?
const served = await fetch('healthz').then(async r => r.ok && await r.text() === 'ok', () => false);
const atHome = served && /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
let hostId = readHash()[1], door = null;
let S = null, G = null, ws = null, code = readHash()[0], tries = 0, heard = 0, seenEvent = null, seenChat = null, clockEnd = null;
let ui = { mode: null, sel: null, card: null, modal: null, draft: null, pick: {} }, fresh = new Set(), woke = null, moments = [], gained = new Set(), cam = { k: 1, x: 0, y: 0 }, bubbles = {};

// ---------- 3D ----------
// The 3D island loads while people gather in the lobby. Until it is ready, or where it cannot run, the flat map is used.
let view3d = null, want3d = store.get('3d') !== '0', raising = false;
async function raise3d() {
  if (!want3d || view3d || raising) return;
  raising = true;
  const fail = e => { view3d = null; want3d = false; console.warn('3D is not available, using the flat map.', e ?? ''); render(); };
  try { view3d = (await import('./board3d.js')).createBoard($('#stage'), { onPick: choose, onFail: fail, dock: $('#dock') }); window.kinlight3d = view3d; } catch (e) { fail(e); }
  raising = false; render();
}
function choose(id) { if (touch) { ui.sel = id; drawBoard(); drawDock(); } else place(id); } // fingers get a second chance

// ---------- connection ----------
const SOCKET = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
function connect() {
  clearTimeout(connect.t);
  if (!served && !hostId) return; // nothing to connect to until there is an invite link
  const s = ws = served ? new WebSocket(SOCKET) : friendLine(hostId);
  s.onopen = () => {
    heard = Date.now(); tries = 0; document.body.classList.remove('lost');
    const token = code && store.get('seat-' + code);
    if (waiting) { const m = waiting; waiting = null; send(m); }
    else if (token) send({ t: 'join', code, token, quiet: true });
    else if (S && code) send({ t: 'join', code, name: $('#name').value, memory: $('#memory').value });
  };
  s.onmessage = e => { if (s !== ws) return; heard = Date.now(); hear(JSON.parse(e.data)); };
  s.onclose = () => {
    if (s !== ws) return;
    if (!served) $('#lost').textContent = S ? 'Connection lost. Finding your friend’s game again…' : 'Can’t reach your friend’s game yet. They need to have it open. Still trying…';
    if (S || tries) document.body.classList.add('lost');
    connect.t = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++) * (.7 + Math.random() * .6));
  };
}
let waiting = null; // a tap on Join or Start made before the connection was ready
const send = m => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
  else if (['create', 'join'].includes(m.t)) { waiting = m; toast('Connecting…'); }
  else toast('Still reconnecting. Try again in a moment.', true);
};
const act = a => { ui.mode = ui.sel = ui.card = null; send({ t: 'act', a }); };
setInterval(() => { if (ws?.readyState !== 1) return; if (Date.now() - heard > 45000) ws.close(); else ws.send('{"t":"ping"}'); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ws?.readyState > 1) { tries = 0; connect(); } });

function hear(m) {
  if (m.t === 'err') { toast(m.m, true); if (m.for === 'join' && S === null) showCode(); return; }
  if (m.t === 'you') {
    code = m.code; if (m.token) store.set('seat-' + code, m.token);
    setHash(code); return;
  }
  if (m.t === 'left') { S = G = null; moments = []; code = ''; seenEvent = seenChat = null; closeModal(); if (served) setHash(''); else code = readHash()[0]; showCode(); render(); return; }
  if (m.t !== 'state') return;
  const old = G; S = m; G = m.game; clockEnd = m.left === null ? null : Date.now() + m.left;
  fresh.clear(); woke = null; gained.clear();
  if (G) news(old); else { seenEvent = 0; moments = []; if (ui.modal) if (ui.modal !== 'rules') closeModal(); }
  talk();
  if (G && old && (old.turn !== G.turn || old.phase !== G.phase || old.round !== G.round)) ui.mode = ui.sel = ui.card = null;
  render();
}
function news(old) {
  if (seenEvent === null || G.eventNo < seenEvent) { if (seenEvent !== null && G.eventNo < seenEvent) seenEvent = 0; else { seenEvent = G.eventNo; if (G.phase === 'over') ui.modal = 'end'; return; } }
  for (const e of G.events) {
    if (e.i <= seenEvent) continue;
    if (['hearth', 'hall', 'beacon'].includes(e.k)) fresh.add('v' + e.v);
    if (e.k === 'trail') fresh.add('e' + e.e);
    if (e.k === 'wake' || e.k === 'again') { woke = e.n; sound.play('wake'); }
    if (e.k === 'roll') { sound.play('roll'); view3d?.roll(e.dice); }
    if (['hearth', 'hall', 'trail', 'keepsake'].includes(e.k)) sound.play('build');
    if (e.k === 'beacon') sound.play('beacon');
    if (e.k === 'fog') sound.play('fog');
    if (['deal', 'offer'].includes(e.k)) sound.play('trade');
    if (e.k === 'turn' && e.p === G.me) { sound.play('turn'); if (document.hidden) document.title = 'Your turn! Kinlight'; }
    if (e.k === 'reunion') { moments.push(e); sound.play('reunion'); view3d?.celebrate(26); }
    if (e.k === 'win') { sound.play('win'); moments.push(e); view3d?.celebrate(90); }
    if (['beacon', 'deal', 'play', 'dawn', 'fog'].includes(e.k) && e.p !== G.me || e.k === 'dawn') toast(say(e), false, true);
  }
  seenEvent = G.eventNo;
  if (G.me !== null && old?.me === G.me) for (const r of RES) if (G.players[G.me].res[r] > old.players[G.me].res[r]) gained.add(r);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = 'Kinlight'; });
function talk() {
  const last = S.chat.at(-1)?.i ?? 0;
  if (seenChat !== null) for (const c of S.chat) if (c.i > seenChat) {
    if (c.p !== S.seat) { sound.play('chat'); if (!sideOpen()) { $('#sidebtn').classList.add('unread'); if (!G || c.p === null) toast(c.name + ': ' + c.text); } }
    if (c.p !== null) { bubbles[c.p] = c.text; const i = c.i; setTimeout(() => { if ((S?.chat.filter(x => x.p === c.p).at(-1)?.i) === i) { delete bubbles[c.p]; if (G) drawPlayers(); } }, 5000); }
  }
  seenChat = last;
}
function toast(text, bad = false, html = false) {
  const d = document.createElement('div'); if (html) d.innerHTML = text; else d.textContent = text;
  if (bad) d.className = 'bad'; $('#toasts').append(d); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  setTimeout(() => d.remove(), 3800);
}

// ---------- words ----------
const nm = i => i === G.me ? 'You' : esc(G.players[i].name);
const has = (i, plural = 'have', one = 'has') => i === G.me ? plural : one;
function say(e) {
  const n = `<b>${nm(e.p)}</b>`;
  switch (e.k) {
    case 'trail': return `${n} laid a trail.`;
    case 'hearth': return `${n} lit a hearth.`;
    case 'hall': return `${n} raised a hall.`;
    case 'keepsake': return `${n} found a keepsake.`;
    case 'play': return `${n} played ${KEEPS[e.c][0]}.`;
    case 'roll': return `${n} rolled ${e.dice[0]} and ${e.dice[1]}.`;
    case 'wake': { const g = e.got.map((x, i) => total(x) ? `${nm(i)} ${goods(x)}` : '').filter(Boolean); return `Every ${e.n} woke up. ${g.length ? g.join(' ') : 'Nobody gathered anything.'}`; }
    case 'again': return `The ${e.n}s woke again for ${n}: ${goods(e.g)}`;
    case 'fog': return `${n} sent the fog away and salvaged ${goods({ [e.r]: e.n })}`;
    case 'bank': return `${n} traded ${goods({ [e.give]: e.n })} for ${goods({ [e.get]: 1 })} at the harbor.`;
    case 'ember': return `${n} burned 2 embers for ${goods({ [e.get]: 1 })}`;
    case 'offer': return `${n} offered ${goods(e.give)} for ${goods(e.want)}`;
    case 'deal': return `${n} and <b>${nm(e.q)}</b> traded ${goods(e.give)} for ${goods(e.want)}`;
    case 'beacon': return `${n} lit a beacon.`;
    case 'discard': return `${n} left ${e.n} goods behind.`;
    case 'dawn': return `Day is breaking. Now ${e.target} light wins.`;
    case 'reunion': return `${n} and <b>${nm(e.q)}</b> found each other.${e.memories.map((m, i) => m ? `<br>${nm(i ? e.q : e.p)}: “Remember when… ${esc(m)}”` : '').join('')}`;
    case 'win': return `${n} brought everyone home.`;
  }
  return '';
}

// ---------- drawing ----------
function render() {
  const screen = !S ? 'home' : G ? 'game' : 'lobby';
  if (document.body.dataset.screen !== screen) { document.body.dataset.screen = screen; cam = { k: 1, x: 0, y: 0 }; }
  $('#sfxbtn').textContent = 'Sound ' + (sound.on.sfx ? 'on' : 'off'); $('#musicbtn').textContent = 'Music ' + (sound.on.music ? 'on' : 'off');
  $('#viewbtn').textContent = '3D ' + (want3d ? 'on' : 'off'); view3d?.setActive(screen === 'game' && want3d);
  if (!S) return;
  raise3d(); drawLog();
  if (!G) return drawLobby();
  drawPlayers(); drawBoard(); drawOffer(); drawDock(); drawModal();
}
function doorText() {
  if (!door) return 'Friends anywhere can join with the link.';
  if (!door.ready) return 'Opening the door for friends…';
  return `Open to friends. Keep this tab open while you play.${door.n ? ` ${door.n} connected directly.` : ''}`;
}
function goOnline() {
  if (door) return; door = { ready: false, n: 0 }; store.set('online', '1');
  let id = store.get('host'); if (!/^[a-z2-9]{12}$/.test(id ?? '')) store.set('host', id = newHostId());
  door.id = id; openDoor(id, SOCKET, (ready, n) => { Object.assign(door, { ready, n }); const el = $('#door'); if (el) el.textContent = doorText(); });
}
addEventListener('beforeunload', e => { if (door?.n) e.preventDefault(); }); // closing this tab would drop everyone
function drawLobby() {
  const host = S.seat === S.host, off = host ? '' : 'disabled', n = S.seats.length;
  const sel = (k, label, o) => `<label>${label}<select data-cfg="${k}" id="cfg-${k}" ${off}>${o.map(([v, t]) => `<option value="${v}" ${S.cfg[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  if ($('#lobby').contains(document.activeElement) && document.activeElement.tagName === 'SELECT') document.activeElement.blur();
  $('#lobby').innerHTML = `<div class="in"><h1>Who’s washing ashore?</h1>
  <div class="invite"><span class="code" aria-label="Island code">${S.code}</span><button class="btn main" data-do="copy">Copy invite link</button>${atHome ? `<span id="door">${doorText()}</span>` : ''}</div>
  <div class="seats">${S.seats.map((s, i) => `<div class="seat">${badge(i, 36)}<div><b>${esc(s.name)}${i === S.seat ? ' (you)' : ''}</b><small>${s.bot ? 'Bot' : i === S.host ? 'Host' : s.online ? 'Ready' : 'Away'}</small></div>${host && i !== S.host ? `<button class="link" data-do="kick" data-v="${i}" aria-label="Remove ${esc(s.name)}">Remove</button>` : ''}</div>`).join('')}
  ${n < 6 ? `<div class="seat free"><div><b>${n < 2 ? 'Waiting for a friend' : 'Room for more'}</b><small style="color:#d5edf0">${6 - n} ${n === 5 ? 'seat' : 'seats'} free</small></div>${host ? '<button class="btn" data-do="bot">Add bot</button>' : ''}</div>` : ''}</div>
  <div class="maps">${Object.entries(MAPS).map(([k, [t, d]]) => `<button data-do="map" data-v="${k}" aria-pressed="${S.cfg.map === k}" ${off}><svg viewBox="0 0 100 66"><path d="${d}" fill="#4fb37c" stroke="#f2d79f" stroke-width="5" stroke-linejoin="round" fill-rule="evenodd"/></svg>${t}</button>`).join('')}</div>
  <div class="opts">${sel('length', 'Game length', [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']])}${sel('timer', 'Turn clock', [[0, 'No clock'], [60, '1 minute'], [120, '2 minutes'], [180, '3 minutes']])}</div>
  <p>${S.goal ? `First to ${S.goal} light on their own turn wins.` : 'Send the link to your friends, or add a bot to try it out.'}</p>
  ${host ? `<button class="btn main" data-do="start" ${n < 2 ? 'disabled' : ''}>Set sail</button>` : S.seat === null ? '<p>You are watching.</p>' : `<p>${esc(S.seats[S.host]?.name)} will start the game.</p>`}</div>`;
}
function drawPlayers() {
  const at = $('#players').scrollLeft;
  $('#players').innerHTML = G.order.map(i => {
    const p = G.players[i], s = S.seats[i], gone = !s.bot && !s.online;
    return `<div class="who ${i === G.turn && G.phase !== 'over' ? 'turn' : ''} ${gone ? 'off' : ''}"><div class="top">${badge(i, 26)}<span>${esc(p.name)}${i === G.me ? '<i> (you)</i>' : ''}</span>${icon('light', 20)}<b class="num" title="Light">${p.light}</b></div>
    <div class="bits"><span title="Goods in hand">${p.goods} goods</span><span title="Embers">${icon('ember', 17)}${p.embers}</span><span title="Keepsakes">${icon('keepsake', 17)}${p.keepCount}</span>${s.bot ? '<span>Bot</span>' : s.cover ? '<span>Bot covering</span>' : gone ? '<span>Away</span>' : ''}</div>
    ${S.seat === null && s.bot ? `<button data-do="claim" data-v="${i}">Take this seat</button>` : ''}${S.seat === S.host && gone && !s.cover && G.phase !== 'over' ? `<button data-do="cover" data-v="${i}">Let a bot cover</button>` : ''}
    ${bubbles[i] ? `<div class="say">${esc(bubbles[i])}</div>` : ''}</div>`;
  }).join('');
  const row = $('#players'), cur = row.querySelector('.turn'); row.scrollLeft = at;
  if (cur && drawPlayers.turn !== G.turn) { drawPlayers.turn = G.turn; row.scrollLeft = cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2; }
}
function mode() {
  if (!G || G.me !== G.turn) return null;
  return G.phase === 'setup' ? (G.last === null ? 'hearth' : 'trail') : G.phase === 'fog' ? 'fog' : G.phase === 'main' ? ui.mode : null;
}
let box = [0, 0, 100, 100];
function drawBoard() {
  const deep = !!view3d && want3d; $('#stage').hidden = !deep; $('#board').toggleAttribute('hidden', deep);
  if (deep) return drawDeep();
  const { tiles, verts, edges, beacons } = G.board, r = $('#sea').getBoundingClientRect();
  const ext = k => [Math.min(...verts.map(v => v[k])), Math.max(...verts.map(v => v[k]))], [x0, x1] = ext('x'), [y0, y1] = ext('y');
  const turn = (x1 - x0 > y1 - y0) !== (r.width > r.height); // turn the island to suit the screen
  const P = o => turn ? [o.y * U, o.x * U] : [o.x * U, o.y * U];
  const [ax, ay] = P({ x: x0, y: y0 }), [bx, by] = P({ x: x1, y: y1 }), pad = 52;
  box = [ax - pad, ay - pad, bx - ax + pad * 2, by - ay + pad * 2]; aim();
  const poly = t => t.vs.map(v => P(verts[v]).map(n => n.toFixed(1)).join(',')).join(' ');
  const line = (e, k = .17) => { const a = P(verts[edges[e].a]), b = P(verts[edges[e].b]); return `x1="${a[0] + (b[0] - a[0]) * k}" y1="${a[1] + (b[1] - a[1]) * k}" x2="${b[0] - (b[0] - a[0]) * k}" y2="${b[1] - (b[1] - a[1]) * k}"`; };
  const put = (v, s, c = '') => { const [x, y] = P(verts[v]); return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="${c}">${s}</g></g>`; };
  let h = `<defs>${Object.entries(LAND).map(([k, [a, b]]) => `<linearGradient id="g-${k}" x2=".6" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}</defs>`;
  for (const [w, c] of [[78, '#1b7985'], [54, '#3796a0'], [30, '#f2d79f']]) h += `<g fill="${c}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round">${tiles.map(t => `<polygon points="${poly(t)}"/>`).join('')}</g>`;
  tiles.forEach((t, i) => {
    const [x, y] = P(t);
    h += `<g class="${woke === t.n && i !== G.fog ? 'woke' : ''}"><title>${cap(t.t)}, number ${t.n}${i === G.fog ? ', covered by fog' : ''}</title><polygon points="${poly(t)}" fill="url(#g-${t.t})" stroke="#f2d79f" stroke-width="5" stroke-linejoin="round"/><g transform="translate(${x} ${y})"><g transform="scale(.9)">${decor(t.t)}</g><g transform="translate(0 19)"><rect x="-13" y="-12" width="26" height="28" rx="7" fill="#12303a" opacity=".35"/><rect x="-13" y="-14" width="26" height="27" rx="7" fill="#fff"/>${pips(t.n)}</g>${i === G.fog ? fog : ''}</g></g>`;
  });
  for (const e in G.e) h += `<g class="${fresh.has('e' + e) ? 'new' : ''}"><line ${line(e)} stroke="#fff" stroke-width="15" stroke-linecap="round"/><line ${line(e)} stroke="${COLORS[G.e[e]]}" stroke-width="9.500" stroke-linecap="round"/><line ${line(e, .24)} stroke="#ffe9a6" stroke-width="3" stroke-dasharray="0 9" stroke-linecap="round"/></g>`;
  // Lower things are drawn later, so they overlap the ones behind them.
  const standing = [...beacons.map(v => [v, beacon(G.lit[v])]), ...Object.entries(G.v).map(([v, b]) => [+v, house(b.p, b.l === 2)])].sort((a, b) => P(verts[a[0]])[1] - P(verts[b[0]])[1]);
  h += standing.map(([v, s]) => put(v, s, fresh.has('v' + v) ? 'new' : '')).join('');
  const m = mode(), s = G.spots, spot = (kind, id, label, body) => `<g class="spot ${ui.sel === id ? 'sel' : ''}" data-kind="${kind}" data-id="${id}" tabindex="0" role="button" aria-label="${label}">${body}</g>`;
  if (m && s) {
    if (m === 'trail' || m === 'shortcut') h += s.e.map(e => spot('e', e, 'Lay a trail here', `<line ${line(e, 0)} stroke="#000" stroke-opacity="0" stroke-width="32"/><line class="ring" ${line(e, .24)}/>`)).join('');
    if (m === 'hearth' || m === 'hall') h += s[m === 'hall' ? 'hall' : 'v'].map(v => { const [x, y] = P(verts[v]), t = verts[v].tiles.map(i => `${tiles[i].t} ${tiles[i].n}`).join(', '); return spot('v', v, `Build here: ${t}`, `<circle cx="${x}" cy="${y}" r="26" fill-opacity="0"/><circle class="ring" cx="${x}" cy="${y}" r="${m === 'hall' ? 23 : 12}" ${m === 'hall' ? 'style="fill-opacity:.1"' : ''}/>`); }).join('');
    if (m === 'fog' || m === 'keeper') h += s.tiles.map(i => spot('t', i, `Send the fog to ${tiles[i].t} ${tiles[i].n}`, `<polygon class="ring" points="${poly(tiles[i])}"/>`)).join('');
  }
  $('#board').innerHTML = h;
}
function drawDeep() {
  const m = mode(), s = G.spots, { tiles, verts } = G.board, name = i => `${tiles[i].t} ${tiles[i].n}`; let spots = [];
  if (m && s) {
    if (m === 'trail' || m === 'shortcut') spots = s.e.map(id => ({ id, kind: 'e', label: 'Lay a trail here' }));
    if (m === 'hearth') spots = s.v.map(id => ({ id, kind: 'v', label: `Build here: ${verts[id].tiles.map(name).join(', ')}` }));
    if (m === 'hall') spots = s.hall.map(id => ({ id, kind: 'hall', label: `Raise a hall here: ${verts[id].tiles.map(name).join(', ')}` }));
    if (m === 'fog' || m === 'keeper') spots = s.tiles.map(id => ({ id, kind: 't', label: `Send the fog to ${name(id)}` }));
  }
  view3d.update(G, { spots, sel: ui.sel, fresh, woke });
}
function aim() {
  const w = box[2] / cam.k, h = box[3] / cam.k;
  cam.x = Math.max(-box[2] / 2, Math.min(box[2] / 2, cam.x)); cam.y = Math.max(-box[3] / 2, Math.min(box[3] / 2, cam.y));
  $('#board').setAttribute('viewBox', `${box[0] + (box[2] - w) / 2 + cam.x} ${box[1] + (box[3] - h) / 2 + cam.y} ${w} ${h}`);
}
const zoom = f => { if (view3d && want3d) return view3d.zoom(f); cam.k = Math.max(1, Math.min(4, cam.k * f)); if (cam.k === 1) cam.x = cam.y = 0; aim(); };

function drawOffer() {
  const t = G.trade, el = $('#offer'); if (!t) { el.innerHTML = ''; return; }
  const mine = G.me === G.turn, me = G.me !== null && G.players[G.me], my = t.replies[G.me];
  const can = o => RES.every(r => (me?.res?.[r] || 0) >= (o[r] || 0));
  const swap = (a, b, la, lb) => `<div class="swap"><div><small>${la}</small>${goods(a, 'Nothing')}</div><div><small>${lb}</small>${goods(b, 'Nothing')}</div></div>`;
  if (mine) el.innerHTML = `<div><b>Your offer</b>${swap(t.give, t.want, 'You give', 'You get')}${G.order.filter(i => i !== G.me).map(i => {
    const r = t.replies[i], name = esc(G.players[i].name);
    return `<div class="reply">${badge(i, 24)}<span>${!r ? `${name} is thinking` : r.s === 'no' ? `${name} said no` : r.s === 'ok' ? `${name} says yes` : `${name} wants ${goods(r.give)} for ${goods(r.want)}`}</span>${r && r.s !== 'no' ? `<button class="btn main" data-do="accept" data-v="${i}" data-rev="${r.rev}" ${can(r.give) ? '' : 'disabled'}>Trade</button>` : ''}</div>`;
  }).join('')}<button class="btn" data-do="cancel">Withdraw offer</button></div>`;
  else el.innerHTML = `<div><b>${esc(G.players[G.turn].name)} offers a trade</b>${swap(t.want, t.give, me ? 'You give' : 'They want', me ? 'You get' : 'They give')}${!me ? '' : `${my ? `<p>${my.s === 'no' ? 'You said no.' : my.s === 'ok' ? 'You said yes. Waiting for them to choose.' : 'You sent a counteroffer.'}</p>` : ''}<div class="row"><button class="btn main" data-do="yes" ${can(t.want) && my?.s !== 'ok' ? '' : 'disabled'}>Yes</button><button class="btn" data-do="counter">Counter</button><button class="btn" data-do="no" ${my?.s === 'no' ? 'disabled' : ''}>No</button></div>`}</div>`;
}
function drawDock() {
  const me = G.me !== null ? G.players[G.me] : null, mine = G.me !== null && G.me === G.turn, m = mode(), who = esc(G.players[G.turn].name);
  const touchPick = ui.sel !== null, WORD = { trail: 'Choose where your trail goes.', hearth: 'Choose a corner for your hearth.', hall: 'Choose a hearth to turn into a hall.', fog: 'Doubles! Send the fog to another tile.', keeper: 'Choose where the fog goes.', shortcut: 'Choose where the free trail goes.' };
  let p, a = '';
  if (G.phase === 'over') { p = `${nm(G.winner)} ${has(G.winner, 'win', 'wins')} with ${G.players[G.winner].light} light.`; a = '<button class="act main" data-do="results">See results</button>'; }
  else if (!mine) p = { setup: `${who} is picking a shore.`, roll: `${who} is about to roll.`, choose: `${who} is choosing between ${G.dice?.join(' and ')}.`, fog: `${who} is moving the fog.`, discard: `${who} is packing light.`, main: `${who} is building and trading.` }[G.phase];
  else if (touchPick) p = `<span>Right here?</span><button class="btn main" data-do="confirm">Yes, here</button><button class="btn" data-do="unpick">Pick another</button>`;
  else if (m) p = (G.phase === 'setup' ? (G.last === null ? 'Choose a corner to wash ashore. More kinds of land is better.' : 'Now lay a trail from your hearth.') : WORD[m]) + (ui.mode ? ' <button class="btn" data-do="stop">Back</button>' : '');
  else if (G.phase === 'roll') { p = 'Your turn.'; a = '<button class="act main" data-do="roll">Roll the dice</button>'; }
  else if (G.phase === 'choose') p = `<span>Which number wakes up?</span><span class="dice">${G.dice.map(n => `<button data-do="choose" data-v="${n}" aria-label="Wake every ${n}">${die(n, 50)}<span>${gain(n)}</span></button>`).join('')}</span>`;
  else if (G.phase === 'discard') p = `You can only carry ${G.limit.hand} goods.`;
  else p = 'Build, trade, or end your turn.';
  $('#prompt').innerHTML = `${p}<span class="clock" ${clockEnd ? '' : 'hidden'}></span>`; tick();
  $('#hand').hidden = !me;
  if (me) $('#hand').innerHTML = RES.map(r => `<div class="good ${me.res[r] ? '' : 'none'} ${gained.has(r) ? 'up' : ''}">${icon(r, 26)}<b>${me.res[r]}</b>${cap(r)}</div>`).join('');
  if (mine && G.phase === 'main') {
    const s = G.spots, left = { trail: s.e.length, hearth: s.v.length, hall: s.hall.length, keepsake: G.deck };
    const why = { trail: 'No room for another trail', hearth: 'No open corner on your trails yet', hall: 'You need a hearth to turn into a hall', keepsake: 'No keepsakes left' };
    a = Object.entries(G.cost).map(([k, c]) => `<button class="act" data-do="build" data-v="${k}" aria-pressed="${ui.mode === k}" ${G.can[k] && left[k] ? '' : 'disabled'} title="${!left[k] ? why[k] : G.can[k] ? '' : 'Not enough goods'}">${icon(k, 24)}${cap(k)}<span class="price">${RES.flatMap(r => Array(c[r] || 0).fill(icon(r, 15))).join('')}</span></button>`).join('')
      + `<button class="act" data-do="trade" ${G.trade ? 'disabled' : ''}>${icon('ember', 24)}Trade</button><button class="act" data-do="keeps" ${me.keeps.length ? '' : 'disabled'}>${icon('keepsake', 24)}Cards (${me.keeps.length})</button><button class="act main" data-do="end">End turn</button>`;
  } else if (me?.keeps.length && G.phase !== 'over') a += `<button class="act" data-do="keeps">${icon('keepsake', 24)}Cards (${me.keeps.length})</button>`;
  if (mine && G.phase === 'discard') a = '<button class="act main" data-do="discardopen">Choose what to leave</button>';
  $('#actions').innerHTML = a; $('#actions').hidden = !a;
}
function gain(n) {
  let c = 0; G.board.tiles.forEach((t, i) => { if (t.n === n && i !== G.fog) for (const v of t.vs) if (G.v[v]?.p === G.me) c += G.v[v].l; });
  return c ? `+${c} for you` : 'ember';
}
function tick() {
  const el = $('#prompt .clock'); if (!el || !clockEnd) return;
  const s = Math.max(0, Math.ceil((clockEnd - Date.now()) / 1000)); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('low', s <= 15);
}
setInterval(tick, 500);
const sideOpen = () => document.body.classList.contains('side');
function drawLog() {
  const el = $('#log'), low = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  // History first in play order, then chat, each in its own order.
  const ev = G ? G.events.slice(-40).filter(e => !['turn', 'roll'].includes(e.k)).map(e => `<div class="${['reunion', 'win', 'dawn'].includes(e.k) ? 'big' : ''}">${say(e)}</div>`) : [];
  const ch = S.chat.map(c => `<div class="c"><b>${esc(c.name)}</b> ${esc(c.text)}</div>`);
  el.innerHTML = (ev.join('') + ch.join('')) || '<p class="hint">No messages yet. Say hi.</p>';
  if (low) el.scrollTop = el.scrollHeight;
}

// ---------- dialogs ----------
const dlg = $('#modal');
function closeModal() { // done at once, so an update arriving mid-close cannot reopen it
  if (ui.modal === 'moment') moments.shift();
  ui.modal = null; ui.draft = null; if (dlg.open) dlg.close();
  if (G && moments.length) drawModal();
}
function open(k) { ui.modal = k; drawModal(); }
const pickRow = (id, o = {}) => `<div class="pick">${RES.map(r => `<button data-do="pick" data-slot="${id}" data-v="${r}" aria-pressed="${ui.pick[id] === r}" ${o.off?.(r) ? 'disabled' : ''}>${icon(r, 26)}${cap(r)}</button>`).join('')}</div>`;
const steps = (side, max) => `<div class="pick">${RES.map(r => `<div>${icon(r, 26)}${cap(r)}<span class="stepper"><button data-do="step" data-side="${side}" data-v="${r}" data-n="-1" ${ui.draft[side][r] ? '' : 'disabled'} aria-label="Less ${r}">−</button><b>${ui.draft[side][r]}</b><button data-do="step" data-side="${side}" data-v="${r}" data-n="1" ${ui.draft[side][r] < max(r) ? '' : 'disabled'} aria-label="More ${r}">+</button></span></div>`).join('')}</div>`;
function rules() {
  const c = G?.cost ?? { trail: { timber: 1, reed: 1 }, hearth: { timber: 1, reed: 1, honey: 2 }, hall: { copper: 3, salt: 1 }, keepsake: { salt: 2, honey: 1 } };
  const what = { trail: 'Leads to new corners, beacons and friends.', hearth: '1 light. Must sit on your trail, at least two steps from any other.', hall: '2 light. Replaces a hearth and gathers double.', keepsake: 'A secret card. Play one per turn, starting next turn.' };
  return `<h2>How to play</h2><div class="rules"><p>Collect <b>light</b>. Reach the goal on your own turn and you win.</p>
  <h3>Your turn</h3><ul><li><b>Roll two dice and choose one.</b> Every tile with that number wakes up, and everyone with a home touching it gathers goods.</li><li><b>Doubles move the fog.</b> The number wakes, then you send the fog to a new tile and salvage 1 good. A fogged tile gives nothing.</li><li><b>Gathered nothing?</b> You get an ember. Burn 2 embers for any good you like.</li><li>Then build and trade as much as you want. You can carry 10 goods past the end of your turn.</li></ul>
  <h3>Finding each other</h3><ul><li><b>Reunion:</b> when a trail reaches a friend’s home, you <b>both</b> gain 1 light and an ember, and your memories are revealed. Once per pair.</li><li><b>Beacons:</b> the first trail to reach one earns 1 light. Each beacon you reach also improves your harbor trades, from 4 for 1 down to 2 for 1.</li><li>Trails pass freely through friends’ homes.</li></ul>
  <h3>What you can build</h3><div class="costs">${Object.entries(c).map(([k, v]) => `<div><b>${icon(k, 20)} ${cap(k)}</b>${goods(v)}<p class="hint">${what[k]}</p></div>`).join('')}</div>
  <p>Games that run very long reach daybreak: the goal then drops by 1 each round until someone wins.</p></div><button class="btn main" data-do="close">Got it</button>`;
}
function drawModal() {
  let h = '', cls = '';
  const me = G && G.me !== null ? G.players[G.me] : null, mainTurn = me && G.me === G.turn && G.phase === 'main';
  if (mainTurn === false && ['trade', 'bank'].includes(ui.modal) || ui.modal === 'counter' && !G?.trade || ui.modal === 'discard' && G?.phase !== 'discard' || ['again', 'potluck'].includes(ui.modal) && !mainTurn) { closeModal(); }
  if (!ui.modal && moments.length) ui.modal = 'moment';
  if (!ui.modal && me && G.me === G.turn && G.phase === 'discard') { ui.modal = 'discard'; ui.draft = { drop: zero() }; }
  const k = ui.modal;
  if (!k) { if (dlg.open) dlg.close(); return; }
  if (k === 'rules') h = rules();
  if (k === 'moment') {
    const e = moments[0]; cls = 'moment';
    if (e.k === 'win') { moments.shift(); ui.modal = 'end'; return drawModal(); }
    const b = (i, m) => `<blockquote><small>${nm(i)}</small>${m ? `“Remember when… ${esc(m)}”` : 'No words. Just a very long hug.'}</blockquote>`;
    h = `<div class="faces">${badge(e.p, 72)}${icon('light', 44)}${badge(e.q, 72)}</div><h2>${nm(e.p)} and ${e.q === G.me ? 'you' : nm(e.q)} found each other</h2>${b(e.p, e.memories[0])}${b(e.q, e.memories[1])}<p>Both gain 1 light and an ember.</p><button class="btn main" data-do="nextmoment">Keep going</button>`;
  }
  if (k === 'trade') {
    ui.draft ??= { give: zero(), want: zero() };
    const d = ui.draft, r = me.rate, clash = RES.some(x => d.give[x] && d.want[x]), ok = total(d.give) + total(d.want) > 0 && !clash;
    h = `<h2>Trade</h2><h3>With friends</h3><b>You give</b>${steps('give', x => me.res[x])}<b>You get</b>${steps('want', () => 10)}
    ${clash ? '<p>The same good can’t be on both sides.</p>' : ''}<button class="btn main" data-do="sendoffer" ${ok ? '' : 'disabled'}>${ok && !total(d.want) ? 'Offer as a gift' : 'Send offer'}</button>
    <h3>At the harbor: ${r} for 1</h3><b>You give ${r}</b>${pickRow('bg', { off: x => me.res[x] < r })}<b>You get 1</b>${pickRow('bt', { off: x => x === ui.pick.bg })}<button class="btn" data-do="bank" ${ui.pick.bg && ui.pick.bt && ui.pick.bg !== ui.pick.bt && me.res[ui.pick.bg] >= r ? '' : 'disabled'}>Trade at the harbor</button>
    <h3>Burn 2 embers (you have ${me.embers})</h3>${pickRow('em', { off: () => me.embers < 2 })}<button class="btn" data-do="ember" ${ui.pick.em && me.embers > 1 ? '' : 'disabled'}>Burn embers</button><button class="link" data-do="close">Close</button>`;
  }
  if (k === 'counter') {
    const d = ui.draft, clash = RES.some(x => d.give[x] && d.want[x]);
    h = `<h2>Counteroffer</h2><b>You give</b>${steps('give', x => me.res[x])}<b>You get</b>${steps('want', () => 10)}${clash ? '<p>The same good can’t be on both sides.</p>' : ''}<button class="btn main" data-do="sendcounter" ${clash || !(total(d.give) + total(d.want)) || RES.some(x => d.give[x] > me.res[x]) ? 'disabled' : ''}>Send to ${esc(G.players[G.turn].name)}</button><button class="link" data-do="close">Close</button>`;
  }
  if (k === 'discard') {
    const need = total(me.res) - G.limit.hand, n = total(ui.draft.drop);
    h = `<h2>Pack light</h2><p>Leave ${need} behind. Chosen: ${n}.</p>${steps('drop', x => n < need ? me.res[x] : ui.draft.drop[x])}<button class="btn main" data-do="discard" ${n === need ? '' : 'disabled'}>Leave them</button>`;
  }
  if (k === 'keeps') h = `<h2>Your keepsakes</h2><div class="cards">${me.keeps.map(c => {
    const why = c.k === 'photo' ? '' : !mainTurn ? 'On your turn' : c.round === G.round ? 'Next turn' : G.played ? 'One per turn' : c.k === 'shortcut' && !G.spots.e.length ? 'No room' : null;
    return `<div class="keep"><h3>${KEEPS[c.k][0]}</h3>${why === null ? `<button class="btn main" data-do="play" data-v="${c.id}">Play</button>` : `<small>${why}</small>`}<p>${KEEPS[c.k][1]}</p></div>`;
  }).join('') || '<p>None yet.</p>'}</div><button class="link" data-do="close">Close</button>`;
  if (k === 'again') h = `<h2>One more time</h2><p>Which number wakes again, just for you?</p><div class="dice" style="flex-wrap:wrap">${[1, 2, 3, 4, 5, 6].map(n => `<button data-do="again" data-v="${n}" aria-label="Wake every ${n}">${die(n)}<span>${gain(n).replace('ember', 'nothing')}</span></button>`).join('')}</div><button class="link" data-do="close">Close</button>`;
  if (k === 'potluck') h = `<h2>Potluck</h2><b>First good</b>${pickRow('p1')}<b>Second good</b>${pickRow('p2')}<button class="btn main" data-do="potluck" ${ui.pick.p1 && ui.pick.p2 ? '' : 'disabled'}>Take both</button><button class="link" data-do="close">Close</button>`;
  if (k === 'leave') h = `<h2>Leave the island?</h2><p>${G && G.phase !== 'over' && S.seat !== null ? 'A bot will cover for you. Open the same link on this device to take your seat back.' : 'You can come back with the same link.'}</p><div class="row"><button class="btn main" data-do="leave">Leave</button><button class="btn" data-do="close">Stay</button></div>`;
  if (k === 'end') {
    const pairs = G.players.reduce((n, p) => n + p.reunions.length, 0) / 2, all = G.players.length * (G.players.length - 1) / 2;
    h = `<h2>${nm(G.winner)} brought everyone home</h2><p>${pairs === all ? 'Every friend found every other friend.' : pairs ? `${pairs} of ${all} reunions happened on this island.` : 'Nobody found each other this time. There’s always another island.'}</p>
    <div class="stand">${[...G.order].sort((a, b) => (b === G.winner) - (a === G.winner) || G.players[b].light - G.players[a].light).map(i => { const p = G.players[i]; return `<div>${badge(i, 34)}<b>${esc(p.name)}</b><b class="num">${p.light} light</b><p>${p.stats.gathered} goods gathered, ${p.stats.trades} trades, ${p.reunions.length} reunions${p.memory ? `<br>“Remember when… ${esc(p.memory)}”` : ''}</p></div>`; }).join('')}</div>
    ${S.seat === S.host ? '<button class="btn main" data-do="again2">Play again together</button>' : `<p>${esc(S.seats[S.host]?.name)} can start another game.</p>`}<button class="link" data-do="close">Look at the island</button>`;
  }
  const same = dlg.open && dlg.dataset.k === k, y = same ? dlg.scrollTop : 0, f = same && document.activeElement?.dataset ? { ...document.activeElement.dataset } : null;
  dlg.dataset.k = k; dlg.className = cls; dlg.innerHTML = `<div class="in">${h}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = y;
  if (k === 'moment' && !same && ![moments[0].p, moments[0].q].includes(G.me)) { // someone else's moment passes by itself
    const e = moments[0]; setTimeout(() => { if (ui.modal === 'moment' && moments[0] === e) closeModal(); }, 7000);
  }
  if (f?.do) [...dlg.querySelectorAll('[data-do]')].find(b => Object.keys(f).every(x => b.dataset[x] === f[x]))?.focus({ preventScroll: true });
}
dlg.addEventListener('cancel', e => { e.preventDefault(); closeModal(); });
dlg.addEventListener('close', () => { if (!dlg.open && ui.modal) closeModal(); });

// ---------- input ----------
const n = v => Number(v);
const DO = {
  rules: () => open('rules'), close: closeModal, askleave: () => open('leave'), leave: () => { closeModal(); send({ t: 'leave' }); },
  side: () => { document.body.classList.toggle('side'); $('#sidebtn').classList.remove('unread'); $('#log').scrollTop = 1e6; if (G) drawBoard(); },
  sfx: () => { sound.toggle('sfx'); render(); }, music: () => { sound.toggle('music'); render(); },
  view: () => { want3d = !want3d; store.set('3d', want3d ? '1' : '0'); render(); },
  zoomin: () => zoom(1.4), zoomout: () => zoom(1 / 1.4), zoomfit: () => zoom(.01),
  copy: async () => {
    if (!S) return; if (atHome) goOnline();
    const l = atHome ? `${PAGE}#${S.code}-${door.id}` : location.href;
    try { await navigator.clipboard.writeText(l); toast('Invite link copied.'); } catch { toast(l); }
  },
  kick: d => send({ t: 'kick', seat: n(d.v) }), bot: () => send({ t: 'bot' }), map: d => send({ t: 'cfg', map: d.v }), start: () => send({ t: 'start' }),
  claim: d => send({ t: 'claim', seat: n(d.v) }), cover: d => send({ t: 'cover', seat: n(d.v) }), again2: () => { closeModal(); send({ t: 'again' }); }, results: () => open('end'),
  roll: () => act({ t: 'roll' }), choose: d => act({ t: 'choose', n: n(d.v) }), end: () => act({ t: 'end' }),
  build: d => { if (d.v === 'keepsake') return act({ t: 'keepsake' }); ui.mode = ui.mode === d.v ? null : d.v; ui.sel = null; render(); },
  stop: () => { ui.mode = ui.sel = ui.card = null; render(); }, unpick: () => { ui.sel = null; render(); }, confirm: () => place(ui.sel),
  trade: () => { ui.draft = null; ui.pick = {}; open('trade'); }, keeps: () => open('keeps'), discardopen: () => { ui.draft = { drop: zero() }; open('discard'); },
  step: d => { ui.draft[d.side][d.v] = Math.max(0, ui.draft[d.side][d.v] + n(d.n)); drawModal(); }, pick: d => { ui.pick[d.slot] = d.v; drawModal(); },
  sendoffer: () => { const { give, want } = ui.draft; closeModal(); act({ t: 'offer', give, want }); },
  bank: () => { const { bg, bt } = ui.pick; ui.pick = {}; act({ t: 'bank', give: bg, get: bt }); }, ember: () => { const get = ui.pick.em; ui.pick = {}; act({ t: 'ember', get }); },
  cancel: () => act({ t: 'cancel' }), accept: d => act({ t: 'accept', with: n(d.v), rev: n(d.rev) }),
  yes: () => act({ t: 'respond', id: G.trade.id, s: 'ok' }), no: () => act({ t: 'respond', id: G.trade.id, s: 'no' }),
  counter: () => { ui.draft = { id: G.trade.id, give: { ...G.trade.want }, want: { ...G.trade.give } }; open('counter'); },
  sendcounter: () => { const { id, give, want } = ui.draft; closeModal(); act({ t: 'respond', id, s: 'counter', give: want, want: give }); },
  discard: () => { const res = ui.draft.drop; closeModal(); act({ t: 'discard', res }); },
  play: d => {
    const c = G.players[G.me].keeps.find(x => x.id === n(d.v)); closeModal(); ui.card = c.id; ui.pick = {};
    if (c.k === 'shortcut' || c.k === 'keeper') { ui.mode = c.k; render(); } else open(c.k);
  },
  again: d => { const id = ui.card; closeModal(); act({ t: 'play', id, n: n(d.v) }); }, potluck: () => { const id = ui.card, { p1, p2 } = ui.pick; closeModal(); act({ t: 'play', id, a: p1, b: p2 }); },
  nextmoment: closeModal,
};
function place(id) {
  const m = mode(); if (id === null || !m) return;
  if (m === 'fog') act({ t: 'fog', tile: id }); else if (m === 'keeper') act({ t: 'play', id: ui.card, tile: id }); else if (m === 'shortcut') act({ t: 'play', id: ui.card, e: id });
  else if (m === 'trail') act({ t: 'trail', e: id }); else act({ t: m, v: id });
}
let touch = false, dragged = false;
document.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; sound.wakeUp(); }, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'); if (b && !b.disabled) return DO[b.dataset.do]?.(b.dataset);
  const s = e.target.closest('.spot'); if (!s || dragged) return;
  choose(n(s.dataset.id));
});
document.addEventListener('keydown', e => {
  const s = e.target.closest?.('.spot'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); place(n(s.dataset.id)); }
  if (e.key === 'Escape' && !ui.modal && (ui.mode || ui.sel !== null)) DO.stop();
});
$('#lobby').addEventListener('change', e => { const k = e.target.dataset.cfg; if (k) send({ t: 'cfg', [k]: k === 'timer' ? n(e.target.value) : e.target.value }); });

// drag, wheel and pinch on the map
const bd = $('#board'), fingers = new Map(); let gap = 0, far = 0;
const unit = () => { const r = bd.getBoundingClientRect(); return Math.max(box[2] / cam.k / r.width, box[3] / cam.k / r.height); };
bd.addEventListener('pointerdown', e => { if (!fingers.size) { dragged = false; far = 0; } fingers.set(e.pointerId, e); gap = 0; });
addEventListener('pointermove', e => {
  const p = fingers.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; fingers.set(e.pointerId, e);
  if ((far += Math.hypot(dx, dy)) > 10) dragged = true;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], g = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (gap) zoom(g / gap); gap = g; dragged = true; }
  if (dragged && cam.k > 1) { cam.x -= dx * unit() / fingers.size; cam.y -= dy * unit() / fingers.size; aim(); }
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { fingers.delete(e.pointerId); gap = 0; });
bd.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
let rs, wide = innerWidth >= 1080; addEventListener('resize', () => {
  if (wide && innerWidth < 1080) document.body.classList.remove('side'); // no room beside the map any more
  wide = innerWidth >= 1080; clearTimeout(rs); rs = setTimeout(() => { if (G) drawBoard(); }, 120); });

const enter = m => {
  sound.wakeUp(); store.set('name', $('#name').value); store.set('memory', $('#memory').value);
  if (!$('#name').value.trim()) { $('#name').focus(); return toast('Tell your friends who you are first.', true); }
  send({ ...m, name: $('#name').value, memory: $('#memory').value });
};
const showCode = () => { $('#code').value = code; $('#join').classList.toggle('main', !!code); $('#create').classList.toggle('main', !code); };
$('#entry').addEventListener('submit', e => {
  e.preventDefault();
  if (!served && !hostId) { const h = $('#code').value.trim().split('#')[1]; if (!h?.includes('-')) return toast('Paste the whole invite link your friend sent you.', true); store.set('name', $('#name').value); store.set('memory', $('#memory').value); location.hash = h; return; }
  const c = $('#code').value.trim().toUpperCase(); if (!c) return $('#code').focus(), toast('Type the code your friend sent you.', true); enter({ t: 'join', code: c, token: store.get('seat-' + c) }); });
$('#create').addEventListener('click', () => enter({ t: 'create' }));
$('#chatform').addEventListener('submit', e => { e.preventDefault(); const t = $('#chat').value.trim(); if (t) { send({ t: 'chat', text: t }); $('#chat').value = ''; } });
$('#quick').innerHTML = QUICK.map(q => `<button type="button">${q}</button>`).join('');
$('#quick').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') send({ t: 'chat', text: e.target.textContent }); });
addEventListener('hashchange', () => { const [c, h] = readHash(); if (c && (c !== code || h !== hostId)) location.reload(); });

$('#poster').innerHTML = poster(); $('#name').value = store.get('name') ?? ''; $('#memory').value = store.get('memory') ?? '';
if (innerWidth >= 1080) document.body.classList.add('side');
if (!served) { $('#create').hidden = true; if (!hostId) Object.assign($('#code'), { maxLength: 200, placeholder: 'Invite link' }); }
if (atHome && store.get('online') === '1') goOnline();
showCode(); render(); connect();
