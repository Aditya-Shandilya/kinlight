// All sound is synthesised on the spot. The music picks its own notes, so it never repeats.
let ctx = null, timer = null;
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const on = { sfx: read('kl-sfx') !== '0', music: read('kl-music') === '1' };

function tone(f, at = 0, len = .25, vol = .12, type = 'triangle') {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .05);
}
const FX = {
  roll: () => [0, .07, .13, .22, .34].forEach((t, i) => tone(190 + i * 37, t, .06, .1, 'square')),
  wake: () => [523, 659].forEach((f, i) => tone(f, i * .08, .3, .1)),
  build: () => [220, 330].forEach((f, i) => tone(f, i * .07, .16, .16)),
  beacon: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * .1, .6, .1)),
  fog: () => [180, 150, 120].forEach((f, i) => tone(f, i * .14, .5, .12, 'sine')),
  turn: () => [587, 880].forEach((f, i) => tone(f, i * .13, .4, .13)),
  trade: () => [440, 554].forEach((f, i) => tone(f, i * .09, .2, .1)),
  chat: () => tone(740, 0, .12, .06),
  reunion: () => [262, 330, 392, 494, 587, 784].forEach((f, i) => tone(f, i * .16, 1.4, .1)),
  win: () => [392, 494, 587, 784, 988, 1175].forEach((f, i) => tone(f, i * .13, 1.1, .12)),
};
export function play(k) { if (on.sfx && ctx?.state === 'running') FX[k](); }
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3]; let at = 3;
function drift() {
  if (ctx?.state === 'running' && !document.hidden) {
    at = Math.max(0, Math.min(SCALE.length - 1, at + Math.floor(Math.random() * 5) - 2));
    tone(SCALE[at], 0, 2.6, .035, 'sine');
    if (Math.random() < .35) tone(SCALE[Math.max(0, at - 3)] / 2, .05, 3.4, .04, 'sine');
  }
  timer = setTimeout(drift, 600 + Math.random() * 900);
}
function sync() { clearTimeout(timer); if (on.music) drift(); }
export function toggle(k) { on[k] = !on[k]; write('kl-' + k, on[k] ? '1' : '0'); wakeUp(); if (k === 'music') sync(); }
export function wakeUp() { // browsers only allow sound after a tap
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); sync(); }
  if (ctx.state === 'suspended') ctx.resume();
}
