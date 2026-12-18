// Every picture in Kinlight is drawn here as SVG.
export const COLORS = ['#e5344e', '#2563d9', '#8a35cc', '#1b1d2e', '#f062b0', '#0aa5bd'];
const EMBLEM = [
  'M0-5 1.5-1.6 5-1.5 2.3.8 3.2 4.4 0 2.3-3.2 4.4-2.3.8-5-1.5-1.5-1.6z',
  'M2-5A5 5 0 1 0 4.4 2.6 4.2 4.2 0 0 1 2-5z',
  'M-4.5 4.5C-5-2 0-5 4.5-4.5 5 1 1 5-2.4 3z',
  'M-5 0C-2-4 2-3.6 3 0L5.5-3V3L3 0C2 3.6-2 4-5 0z',
  'M1-5.5-3.5 1H-.4L-1.4 5.5 3.6-1H.6z',
  'M0 5C-7 0-4.5-5 0-2 4.5-5 7 0 0 5z',
];
export const emblem = (i, x = 0, y = 0, k = 1, fill = '#fff') => `<path d="${EMBLEM[i]}" fill="${fill}" transform="translate(${x} ${y}) scale(${k})"/>`;
export const badge = (i, size = 28) => `<svg class="badge" width="${size}" height="${size}" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="9.4" fill="${COLORS[i]}" stroke="#fff" stroke-width="1.2"/>${emblem(i, 0, 0, 1.05)}</svg>`;

const ICON = {
  timber: '<path d="M3 15 16 4l5 5L8 20z" fill="#9a5b34"/><path d="M3 15 16 4l2 2L5 17z" fill="#b97446"/><ellipse cx="6" cy="17.5" rx="2.6" ry="3.6" transform="rotate(-45 6 17.5)" fill="#f1cf9b"/><ellipse cx="6" cy="17.5" rx="1.1" ry="1.6" transform="rotate(-45 6 17.5)" fill="none" stroke="#9a5b34"/>',
  reed: '<path d="M7 22Q6 12 5 7M12 22V5M17 22q1-9 2-13" fill="none" stroke="#5d8a2a" stroke-width="2" stroke-linecap="round"/><rect x="3.2" y="3" width="3.6" height="8" rx="1.8" fill="#8a4f2d"/><rect x="10.2" y="1" width="3.6" height="9" rx="1.8" fill="#8a4f2d"/><rect x="17.2" y="4.500" width="3.600" height="8" rx="1.800" fill="#8a4f2d"/>',
  honey: '<path d="M5 8h14v10q0 4-4 4H9q-4 0-4-4z" fill="#f5a81c"/><path d="M5 8h5v14H9q-4 0-4-4z" fill="#ffc645"/><path d="M4 4h16v4H4z" fill="#b5562c"/><path d="M13 8h4v5a2 2 0 0 1-4 0z" fill="#ffe39a"/>',
  copper: '<path d="M2 18 6 8h12l4 10z" fill="#c65a2e"/><path d="M6 8h12l-2 4H8z" fill="#f09a66"/><path d="M2 18 6 8l2 4-1 6z" fill="#df7743"/>',
  salt: '<path d="m12 2 7 7-3 12H8L5 9z" fill="#b9d3ee"/><path d="m12 2 2 8-2 11H8L5 9z" fill="#e9f3fd"/><path d="m12 2 2 8 5-1z" fill="#8fb3da"/>',
  ember: '<path d="M12 2q7 6 6 13a6 6 0 0 1-12 0q0-4 3-6 0 3 2 3 2-5 1-10z" fill="#ff5f3c"/><path d="M12 12q4 4 2.500 7a3 3 0 0 1-5.200-1Q9 15 12 12z" fill="#ffd35c"/>',
  light: '<path d="M8 3h8v3H8z" fill="#31505c"/><path d="M6 6h12l1 12H5z" fill="#ffd65c"/><path d="M12 8q4 4 2 7a2.500 2.500 0 0 1-4 0q-1-3 2-7z" fill="#ff7a3c"/><path d="M4 18h16v3H4z" fill="#31505c"/>',
  trail: '<path d="M3 20 21 4" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M3 20 21 4" stroke="#ff5f52" stroke-width="3.500" stroke-linecap="round"/>',
  hearth: '<path d="M5 11 12 4l7 7v10H5z" fill="#ff5f52"/><path d="M2 12 12 3l10 9" fill="none" stroke="#6d2531" stroke-width="3" stroke-linecap="round"/><path d="M10 14h4v7h-4z" fill="#ffe08a"/>',
  hall: '<path d="M2 12h9v9H2zM11 8h10v13H11z" fill="#ff5f52"/><path d="m10 9 6-7 6 7zM1 13l5.500-5L11 12z" fill="#6d2531"/><path d="M14 14h4v7h-4zM5 15h3v3H5z" fill="#ffe08a"/>',
  keepsake: '<rect x="4" y="3" width="16" height="18" rx="2" fill="#fff" stroke="#2a6f80" stroke-width="1.500"/><path d="M6.500 5.500h11v9h-11z" fill="#8fd0d6"/><path d="m6.500 14.500 4-5 3 3 2-2 2 2v2z" fill="#2f8f63"/>',
  reunion: '<circle cx="8" cy="9" r="4" fill="#ff5f52"/><circle cx="16" cy="9" r="4" fill="#2563d9"/><path d="M2 21q1-8 7-7l3 2 3-2q6-1 7 7z" fill="#ffd65c"/>',
};
export const icon = (k, size = 22) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

const PIPS = { 1: [[0, 0]], 2: [[-5, -5], [5, 5]], 3: [[-5.5, -5.5], [0, 0], [5.5, 5.5]], 4: [[-5, -5], [5, -5], [-5, 5], [5, 5]], 5: [[-5.5, -5.5], [5.5, -5.5], [0, 0], [-5.5, 5.5], [5.5, 5.5]], 6: [[-5, -6], [5, -6], [-5, 0], [5, 0], [-5, 6], [5, 6]] };
export const pips = (n, fill = '#17323c') => PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.500" fill="${fill}"/>`).join('');
export const die = (n, size = 54) => `<svg width="${size}" height="${size}" viewBox="-14 -14 28 28" aria-hidden="true"><rect x="-12.500" y="-12.500" width="25" height="25" rx="6" fill="#fff"/><path d="M-12.500 6.500v0a6 6 0 0 0 6 6h13a6 6 0 0 0 6-6z" fill="#d5e6ea"/>${pips(n, '#e5344e')}</svg>`;

const pine = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="4" cy="11" rx="10" ry="3" fill="#1d5a41"/><path d="M-2 6h4v6h-4z" fill="#6d4226"/><path d="M0-18 10 8H-10z" fill="#1f6b4a"/><path d="M0-18 2 8H-10z" fill="#4aa873"/></g>`;
const DECOR = {
  timber: pine(-22, -12, .9) + pine(20, -14, 1) + pine(-2, -22, 1.15) + pine(-30, 16, .7) + pine(31, 14, .75),
  reed: '<path d="M-36-8q16-14 34-5t36-3q-2 14-20 14t-28 3-22-9z" fill="#5ab6b8"/><path d="M-26-9q12-5 22 0M8-6q10 3 18-1" stroke="#c9f0ea" stroke-width="2" fill="none" stroke-linecap="round"/>'
    + [[-30, -14], [-23, -20], [22, -19], [30, -13], [-33, 18], [33, 18]].map(([x, y]) => `<path d="M${x} ${y + 12}v-18" stroke="#4d7a25" stroke-width="2.200"/><rect x="${x - 2.2}" y="${y - 12}" width="4.400" height="10" rx="2.200" fill="#7d4627"/>`).join(''),
  honey: '<ellipse cx="3" cy="-11" rx="19" ry="5" fill="#d99518"/><path d="M-15-14q0-22 15-24 15 2 15 24z" fill="#c97a1c"/><path d="M-15-14q0-22 15-24Q-4-30-4-14z" fill="#eda63a"/><path d="M-14-21h28M-11-29h22" stroke="#9c5712" stroke-width="2"/><circle cy="-17" r="3.500" fill="#4c2a10"/>'
    + [[-30, -8, '#fff'], [29, -12, '#f0567a'], [-32, 14, '#f0567a'], [32, 12, '#fff'], [-24, -24, '#fff'], [24, 28, '#f0567a'], [-22, 30, '#fff']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.500" fill="#8a4f0c"/>`).join(''),
  copper: '<path d="M-40-2-20-34-2-6 14-38 40-2q-40 10-80 0z" fill="#8c3d24"/><path d="m-20-34-6 32q-8 0-14-1zM14-38 6-1l-8-5z" fill="#e88a5b"/><path d="m-20-34 4 8-5 3-4-3zM14-38l5 8-6 4-4-5z" fill="#ffd9bd"/><circle cx="-30" cy="18" r="4" fill="#f3a06e"/><circle cx="31" cy="17" r="5" fill="#f3a06e"/>',
  salt: '<ellipse cy="-8" rx="34" ry="8" fill="#b4c9e2"/><path d="m-14-34 9 12-4 16h-14l-3-14z" fill="#8fb0d6"/><path d="m-14-34 2 13-2 15h-9l-3-14z" fill="#fff"/><path d="m13-28 9 10-3 13H5L3-17z" fill="#8fb0d6"/><path d="m13-28 1 11-2 12H5L3-17z" fill="#fff"/><path d="m-32 12 5 6-2 6h-7l-1-6zM32 10l5 6-2 6h-7l-1-6z" fill="#fff"/>',
};
export const LAND = { timber: ['#3d9467', '#2d7a55'], reed: ['#a6c65a', '#87ab3f'], honey: ['#ffcf57', '#f5b32e'], copper: ['#db7a4e', '#c2603a'], salt: ['#e8eff8', '#cbd9ea'] };
export const decor = t => DECOR[t];
export const fog = '<g class="fog"><path d="M-40 8q-12-2-10-13t15-9q2-18 20-17 13-12 26 1 17-3 19 13 16 0 16 13t-14 13z" fill="#5c7386" opacity=".93"/><path d="M-32 0q-6-9 6-13 3-14 18-12 10-9 21 1 14-1 14 12" fill="none" stroke="#b9cad6" stroke-width="4" stroke-linecap="round"/><path d="M-26 18h34M-4 27h34" stroke="#5c7386" stroke-width="6" stroke-linecap="round" opacity=".85"/></g>';

export function house(p, big) {
  const c = COLORS[p];
  if (big) return `<g><ellipse cx="3" cy="13" rx="23" ry="5" fill="#0b2c36" opacity=".35"/><g stroke="#fff" stroke-width="5" stroke-linejoin="round"><path d="M-19 13V-2l9-8 9 8v15z"/><path d="M-2 13v-25l10-12 10 12v25z"/></g><path d="M-19 13V-2h18v15zM-2 13v-25h20v25z" fill="${c}"/><path d="M8 13v-25h10v25z" fill="#000" opacity=".2"/><path d="m-21-1 11-11L1-1zM-5-11 8-27l13 16z" fill="#26222f"/><path d="M-14 4h7v9h-7zM11 3h5v7h-5z" fill="#ffe08a"/>${emblem(p, 5, -3, .95)}</g>`;
  return `<g><ellipse cx="3" cy="12" rx="17" ry="4.500" fill="#0b2c36" opacity=".35"/><path d="M-12 12V-3L0-15 12-3v15z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M-12 12V-4h24v16z" fill="${c}"/><path d="M4 12V-4h8v16z" fill="#000" opacity=".2"/><path d="M-15-2 0-17 15-2z" fill="#26222f"/>${emblem(p, 0, 5, 1)}</g>`;
}
export function beacon(owner) {
  const c = owner === undefined ? '#8ba3ab' : COLORS[owner], lit = owner !== undefined;
  return `<g>${lit ? '<circle class="glow" cy="-21" r="19" fill="#ffe27a" opacity=".5"/>' : ''}<ellipse cx="2" cy="10" rx="14" ry="4" fill="#0b2c36" opacity=".35"/><path d="M-8 10-5-15H5L8 10z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="m-6.500-2-.8 6H7.300l-.8-6zM-5.500-11l-.5 4H6l-.5-4z" fill="${c}"/><path d="M-5-25H5v9H-5z" fill="${lit ? '#ffd23f' : '#526a73'}" stroke="#fff" stroke-width="1.500"/><path d="M-8-25 0-32l8 7z" fill="${lit ? c : '#3c5059'}"/></g>`;
}

// The opening picture: two lit houses on far shores, and a string of lanterns between them.
export const poster = () => {
  const lamps = [[300, 548], [372, 573], [450, 589], [532, 597], [616, 597], [700, 588], [780, 571], [852, 547]];
  return `<svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1c4f78"/><stop offset=".5" stop-color="#e77f7c"/><stop offset=".72" stop-color="#ffc98a"/></linearGradient>
<linearGradient id="sea" x2="0" y2="1"><stop stop-color="#e79a83"/><stop offset=".3" stop-color="#2c8792"/><stop offset="1" stop-color="#0b4553"/></linearGradient>
<linearGradient id="hill" x2="1" y2="1"><stop stop-color="#4fb37c"/><stop offset="1" stop-color="#186049"/></linearGradient></defs>
<path fill="url(#sky)" d="M0 0h1200v560H0z"/><circle cx="640" cy="446" r="74" fill="#fff0c4"/>
<g fill="#fff" opacity=".85">${[[90, 70], [210, 130], [360, 50], [520, 110], [700, 60], [860, 120], [1010, 60], [1120, 150]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 2 : 3}"/>`).join('')}</g>
<path d="M0 250q80-40 170-8 70-40 140 4 60 0 70 26H0zM830 200q60-36 130-6 90-30 130 16 70-6 110 20v22H820q-10-30 10-52z" fill="#fff" opacity=".28"/>
<path d="M330 470q110-90 230-30 60-60 160-20 90-60 210 50z" fill="#a7647c" opacity=".7"/>
<path fill="url(#sea)" d="M0 466h1200v334H0z"/><path d="M596 480h92M570 505h150M604 532h76M580 640h120M260 700h170M820 690h210M480 750h230" stroke="#ffe6ba" stroke-width="5" stroke-linecap="round" opacity=".6"/>
<path d="M0 420q90-70 190-20t150 150q-60 60-340 60z" fill="url(#hill)"/><path d="M0 556q170 20 344-12-14 60-344 78z" fill="#f2d79f"/>
<path d="M1200 400q-100-50-190 10T836 550q70 60 364 60z" fill="url(#hill)"/><path d="M1200 556q-190 20-368-12 14 62 368 80z" fill="#f2d79f"/>
<g transform="translate(60 430) scale(2.300)">${pine(0, 0, 1)}${pine(22, 14, .8)}</g><g transform="translate(1130 420) scale(2.500)">${pine(0, 0, 1)}${pine(-24, 12, .8)}</g>
<g transform="translate(216 474) scale(3.200)">${house(0, false)}</g><g transform="translate(962 464) scale(3)">${house(1, true)}</g>
<path d="M${lamps.map(l => l.join(' ')).join('L')}" fill="none" stroke="#5a3525" stroke-width="4"/>
${lamps.map(([x, y]) => `<circle cx="${x}" cy="${y + 12}" r="25" fill="#ffd978" opacity=".28"/><path d="M${x - 8} ${y + 3}h16l3 20h-22z" fill="#ffe08a"/><path d="M${x - 9} ${y}h18v4h-18zM${x - 12} ${y + 22}h24v4h-24z" fill="#4a2c22"/>`).join('')}
</svg>`;
};
