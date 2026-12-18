// Peer to peer play. The host's tab talks straight to each friend's browser over WebRTC
// and passes their messages to the game server on the host's own computer.
// Outside help is only used to find each other: PeerJS introduces the browsers, STUN tells
// each one its own public address. No game traffic goes through either.
export const PAGE = 'https://aditya-shandilya.github.io/kinlight/'; // where friends load the page from
const PREFIX = 'kinlight-', QUIET = 45000, MAX_FRIENDS = 16;
const OPTIONS = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.nextcloud.com:3478'] }] } };

let lib = null;
const load = () => lib ??= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'peerjs.min.js';
  s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; s.remove(); no(new Error('peerjs did not load')); };
  document.head.append(s);
});
export const newHostId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// Long messages are cut up, because some browsers refuse big ones. Plain ASCII keeps every cut safe.
function cutUp(text, send) {
  const t = text.replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  for (let i = 0; i < t.length || !i; i += 15000) send((i + 15000 >= t.length ? '1' : '0') + t.slice(i, i + 15000));
}
function joinUp(limit, done) {
  let buf = '';
  return d => {
    if (typeof d !== 'string' || buf.length + d.length > limit) { buf = ''; return false; }
    buf += d.slice(1); if (d[0] === '1') { const t = buf; buf = ''; done(t); }
    return true;
  };
}

/** A friend's line to the host. Looks like a WebSocket to the rest of the page. */
export function friendLine(hostId) {
  const line = { readyState: 0, send: t => cutUp(t, x => conn.send(x)), close: () => end(), onopen: null, onmessage: null, onclose: null };
  let peer = null, conn = null;
  const end = () => {
    if (line.readyState === 3) return;
    line.readyState = 3; clearTimeout(slow); peer?.destroy(); setTimeout(() => line.onclose?.());
  };
  const slow = setTimeout(end, 20000);
  load().then(Peer => {
    if (line.readyState === 3) return;
    peer = new Peer(OPTIONS); peer.on('error', end);
    peer.on('open', () => {
      if (conn || line.readyState === 3) return;
      conn = peer.connect(PREFIX + hostId, { reliable: true, serialization: 'raw' });
      conn.on('open', () => { clearTimeout(slow); line.readyState = 1; line.onopen?.(); });
      conn.on('data', joinUp(4e6, data => line.onmessage?.({ data })));
      conn.on('close', end); conn.on('error', end);
    });
  }).catch(end);
  return line;
}

/** Runs in the host's tab. onChange gets (ready, friendCount). */
export function openDoor(hostId, socketUrl, onChange) {
  const friends = new Set(); let peer = null, ready = false, tries = 0, again = null;
  const tell = () => onChange(ready, friends.size);
  const retry = () => { ready = false; tell(); clearTimeout(again); again = setTimeout(start, Math.min(15000, 1500 * 2 ** tries++)); };
  async function start() {
    let Peer; try { Peer = await load(); } catch { return retry(); }
    // Losing the introduction service does not drop friends who are already connected.
    if (peer && !peer.destroyed && peer.disconnected) { try { peer.reconnect(); return; } catch { /* make a new one */ } }
    peer?.destroy();
    const p = peer = new Peer(PREFIX + hostId, OPTIONS);
    p.on('open', () => { ready = true; tries = 0; tell(); });
    p.on('connection', welcome);
    p.on('disconnected', () => { if (p === peer && !p.destroyed) retry(); });
    p.on('error', e => { if (p === peer && ['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (e.type === 'unavailable-id') p.destroy(); retry(); } });
  }
  function welcome(conn) {
    if (friends.size >= MAX_FRIENDS) return conn.close();
    let heard = Date.now(), over = false; const waiting = [], ws = new WebSocket(socketUrl);
    const stop = () => { if (over) return; over = true; clearInterval(watch); friends.delete(conn); ws.close(); conn.close(); tell(); };
    const watch = setInterval(() => { if (Date.now() - heard > QUIET) stop(); }, 5000);
    const read = joinUp(4096, t => { if (ws.readyState === 1) ws.send(t); else if (waiting.length < 20) waiting.push(t); });
    friends.add(conn);
    conn.on('open', tell);
    conn.on('data', d => { heard = Date.now(); if (!read(d)) stop(); });
    conn.on('close', stop); conn.on('error', stop);
    ws.onopen = () => { for (const t of waiting.splice(0)) ws.send(t); };
    ws.onmessage = e => { if (conn.open) cutUp(e.data, x => conn.send(x)); else conn.once('open', () => cutUp(e.data, x => conn.send(x))); };
    ws.onclose = stop;
  }
  start(); tell();
}
