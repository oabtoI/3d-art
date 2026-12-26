// Text on the televisions. Each "channel" is a grid of characters that types, scrolls or flashes. Only the character codes change, so it costs almost nothing.
import * as THREE from 'three';
import { hash } from './shapes.js';
export const COLS = 16, ROWS = 9, CHANNELS = 16;
const { floor, min, max, sin } = Math;

// The alphabet, drawn once: 16 letters across, 8 down, in the order of their ASCII codes
export const glyphs = (() => {
  const w = 40, h = 56, c = document.createElement('canvas'); c.width = w * 16; c.height = h * 8; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `bold ${h * .8}px ui-monospace, Menlo, Consolas, monospace`;
  for (let i = 33; i < 127; i++) { x.setTransform(1.36, 0, 0, 1.08, (i % 16 + .5) * w, (floor(i / 16) + .52) * h); x.fillText(String.fromCharCode(i), 0, 0); } x.resetTransform(); // stretched to fill the cell, so letters are bold and drawings join up
  x.fillRect(127 % 16 * w + 4, 7 * h + 5, w - 8, h - 10); // 127 is a solid block: the cursor
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; })();
const cells = new Uint8Array(COLS * ROWS * CHANNELS * 2); // for every spot: which letter, how bright
export const words = new THREE.DataTexture(cells, COLS, ROWS * CHANNELS, THREE.RGFormat, THREE.UnsignedByteType); words.magFilter = words.minFilter = THREE.NearestFilter; words.unpackAlignment = 1; words.needsUpdate = true;

const put = (ch, row, col, text, light = 1) => { if (row < 0 || row >= ROWS) return; for (let i = 0; i < text.length; i++) { const x = col + i; if (x < 0 || x >= COLS) continue; const k = ((ch * ROWS + row) * COLS + x) * 2, code = text.charCodeAt(i); if (code === 32) continue; cells[k] = code; cells[k + 1] = 255 * light; } };
const middle = s => floor((COLS - s.length) / 2), BLOCK = String.fromCharCode(127), on = (t, rate, share = .5) => t * rate - floor(t * rate) < share;

// Types page after page. A line starting with ~ appears all at once, like an answer from the machine
const typing = (pages, speed = 11) => { const plan = pages.map(p => { let at = .5; const lines = p.map(l => { const quick = l[0] === '~', s = quick ? l.slice(1) : l, from = at; at += quick ? .5 : s.length / speed + .35; return { s, from, quick }; }); return { lines, long: at + 3 }; }), all = plan.reduce((a, p) => a + p.long, 0);
  return (ch, t) => { let x = t % all, p = 0; while (x > plan[p].long) x -= plan[p++].long; const { lines, long } = plan[p]; let row = 0, col = 0; const end = x > long - .45, dim = end ? .35 : 1;
    lines.forEach(({ s, from, quick }, i) => { if (x < from) return; const n = quick ? s.length : min(s.length, floor((x - from) * speed * (.85 + .3 * hash(i, p))) + 1); put(ch, i, 0, s.slice(0, n), dim); row = i; col = n; });
    if (on(x, 1.6, .6)) put(ch, row, min(col, COLS - 1), BLOCK, dim); }; };

const OPEN = ['', '    .-""""-.', "  .'  .--.  '.", ' /   / () \\   \\', ' \\   \\    /   /', "  '.  '--'  .'", "    '-....-'"], HALF = ['', '    .-""""-.', "  .'________'.", ' /   \\ () /   \\', ' \\    `--`    /', "  '.        .'", "    '-....-'"], SHUT = ['', '', '    .------.', "  .'        '.", ' (____________)', "   / / || \\ \\"];
const eye = (ch, t) => { const x = t % 5.2, f = x < .1 || (x > .3 && x < .42) ? HALF : x < .3 ? SHUT : OPEN, look = f === OPEN ? floor(sin(t * .7) * 1.6) : 0; f.forEach((l, i) => { if (i === 3 && f === OPEN) l = ' /   ' + (look < 0 ? '/()  \\' : look > 0 ? '/  ()\\' : '/ () \\') + '   \\'; put(ch, i, 0, l); }); const s = "DON'T BLINK"; if (on(t, .8, .7)) put(ch, 8, middle(s), s, .8); };
const LIPS = ['', '   _.-.  .-._', "  .'  `--'  '.", ' <------------>', "  '.        .'", "    '-....-'"], SPEAK = ['', '   _.-.  .-._', "  .' .----. '.", ' <  (      )  >', "  '. '----' .'", "    '-....-'"];
const lips = (ch, t) => { const says = ['HELLO', 'BUY ME', 'COME IN', 'STAY'][floor(t / 3.2) % 4], x = t % 3.2; (x < 1.7 && on(t, 3) ? SPEAK : LIPS).forEach((l, i) => put(ch, i, 0, l)); const s = `"${says.slice(0, floor(x * 7))}"`; put(ch, 7, middle(`"${says}"`), s); };
const banner = (...signs) => (ch, t) => { const k = floor(t / 2.6) % signs.length, lines = signs[k], lit = on(t, 1.15, .62), top = floor((ROWS - lines.length) / 2); if (lit) { put(ch, top - 2, 1, '**************', .7); put(ch, top + lines.length + 1, 1, '**************', .7); } lines.forEach((l, i) => put(ch, top + i, middle(l), l, lit ? 1 : .3)); };
const RAIN = '01$#*+=:<>/\\|%&@';
const rain = seed => (ch, t) => { for (let c = 0; c < COLS; c++) { const v = 2.5 + 4 * hash(c, seed), head = (t * v + 30 * hash(c, seed + 1)) % (ROWS + 7); for (let r = 0; r < ROWS; r++) { const back = head - r; if (back > 0 && back < 6) put(ch, r, c, RAIN[floor(16 * hash(c * 31 + r + seed, floor(t * 3 + r)))], back < 1 ? 1 : .75 - back * .11); } } };
const dump = seed => (ch, t) => { const s = floor(t * 2.2), hex = (a, n) => floor(hash(a, seed) * 16 ** n).toString(16).toUpperCase().padStart(n, '0'); for (let r = 0; r < ROWS; r++) { const k = s + r; put(ch, r, 0, k % 9 === 4 ? '> EYE FOUND <' : `${hex(k, 4)}: ${hex(k + .3, 4)} ${hex(k + .6, 4)}`, k % 9 === 4 ? 1 : .65); } };
const snow = (sign, seed) => (ch, t) => { const f = floor(t * 5), m = '.:-=+*#%'; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = hash(c + r * COLS + seed, f + seed); if (v > .45) put(ch, r, c, m[floor((v - .45) / .551 * 8)], .4); } if (on(t, .7, .65)) { put(ch, 3, 0, ' '.repeat(COLS)); for (let r = 3; r < 6; r++) for (let c = 1; c < COLS - 1; c++) { const k = ((ch * ROWS + r) * COLS + c) * 2; cells[k] = 0; } put(ch, 4, middle(sign), sign); } };
const loading = (ch, t) => { const T = 9, x = t % T, p = min(1, x / 6.5), n = floor(p * 12); put(ch, 1, 1, 'UPLOADING YOU'); put(ch, 3, 1, `[${'#'.repeat(n)}${'.'.repeat(12 - n)}]`); put(ch, 5, 1, `${floor(p * 100)}%`); put(ch, 5, 13, '|/-\\'[floor(t * 6) % 4]); if (p === 1 && on(x, 1.2, .6)) put(ch, 7, 2, 'YOU ARE HERE'); };
const pulse = (ch, t) => { const s = floor(t * 7), wave = [5, 5, 5, 5, 4, 5, 6, 1, 8, 5, 5, 4, 4, 5, 5, 5]; for (let c = 0; c < COLS; c++) { const k = (s + c) % 16, r = wave[k]; put(ch, r, c, r === 5 ? '_' : r < 5 ? '^' : 'v', .45 + .55 * c / COLS); } put(ch, 0, 0, `BPM ${72 + floor(6 * hash(floor(t), 3))}`); if (on(t, 1.2, .3)) put(ch, 0, 14, '<3'); };

const shows = [ // 0-7 play on the blank sets in front, 8-15 in the pile
  typing([['> HELLO?', '> ANYONE THERE', '~...', '~I SEE YOU', '> WHO IS THIS', '~LOOK UP'], ['> OPEN EYES', '~2 EYES FOUND', '> WHOSE', '~YOURS']]),
  eye,
  typing([['> SEARCH LIPS', '~214 RESULTS', '~SORT: LOUDEST', '> SAY HELLO', '~HELLO', '~HELLO', '~HELLO'], ['> EXIT', '~NO EXIT FOUND', '> EXIT', '~STAY A WHILE']], 9),
  dump(5), banner(['EYES', 'FOR SALE'], ['$5001'], ['BUY 1', 'GET 1 LOOK'], ['SOLD']), snow('NO SIGNAL', 7), loading, rain(3),
  rain(11), dump(9), banner(['LOOK'], ['AT'], ['ME']), pulse, lips, snow('ON AIR', 19), typing([['> WAKE UP', '~...', '> WAKE UP', '~5 MORE MIN'], ['> WHO AM I', '~SEE SCREEN 4']], 8), rain(23),
];
export const ON = { lowBlank: 1, archBlank: 2, flatMid: 3, sideBlank: 4, flatRight: 5, cornerBlank: 6, smallBlank: 7, diamond: 8 }; // which channel each blank set shows, counted from 1
let last = -1;
export function writeScreens(t) { const f = floor(t * 15); if (f === last) return; last = f; cells.fill(0); shows.forEach((show, i) => show(i, t + 5 + i * 1.7)); words.needsUpdate = true; }
