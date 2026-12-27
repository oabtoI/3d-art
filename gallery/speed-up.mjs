// Makes the gallery's copy of each scene load quickly. Used by sync.sh: node speed-up.mjs <work folder with the scenes and three> <gallery/scenes>
// It never touches the scenes themselves: it swaps a few slow steps in the copies for quicker ones with the same result,
// works out slow answers once and saves them, then packs each scene into one small file.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const [work, out] = process.argv.slice(2).map(p => resolve(p)), files = join(out, 'files');
const stamp = data => createHash('sha256').update(data).digest('hex').slice(0, 8);
// swap one piece of a file for another; stops loudly if the scene has changed and the piece is no longer there
function swap(file, ...pairs) {
  const path = join(work, file); let text = readFileSync(path, 'utf8');
  for (const [from, to] of pairs) { if (text.split(from).length !== 2) throw new Error(`${file} has changed, so this quicker step no longer fits:\n${from}`); text = text.replace(from, () => to); }
  writeFileSync(path, text);
}
const breathe = 'await new Promise(done => setTimeout(done));'; // lets the page draw between two heavy steps
const calm = name => `await parent.scenes?.calm('${name}');`, ready = name => `await parent.scenes?.ready('${name}');`; // see warm.js
const quiet = 'renderer.debug.checkShaderErrors = false;'; // asking for errors makes the browser stop and wait for every program

// ---- the watcher ----
swap('big-eye/js/common.js',
  ['export function ball(', 'const spheres = new Map(), sphere = d => spheres.get(d) ?? spheres.set(d, new THREE.SphereGeometry(1, d, Math.ceil(d * .7))).get(d);\nexport function ball('],
  ['mesh(new THREE.SphereGeometry(1, detail, Math.ceil(detail * .7)), color, parent)', 'mesh(sphere(detail), color, parent)']);
swap('big-eye/js/creature.js',
  ['near = Math.min(near, Math.hypot(u - a.x - dx * k, v - a.y - dy * k));', 'const ex = u - a.x - dx * k, ey = v - a.y - dy * k; near = Math.min(near, ex * ex + ey * ey);'],
  ['if (inside) { const k = Math.min(1, near / 140);', 'if (inside) { const k = Math.min(1, Math.sqrt(near) / 140);'],
  ["import * as THREE from 'three';", "import * as THREE from 'three';\nimport { DEPTHS } from './answers.js';\nexport const found = [];"],
  ['for (let i = 0; i < 25; i++) {\n      const a = i * 2.4', 'if (DEPTHS) k = DEPTHS[found.length]; else for (let i = 0; i < 25; i++) {\n      const a = i * 2.4'],
  // three.js builds a standard ball or rod first whenever it copies one; a plain copy skips that
  ['const g = m.geometry.clone().applyMatrix4(m.matrixWorld), a', 'const g = new THREE.BufferGeometry().copy(m.geometry).applyMatrix4(m.matrixWorld), a'],
  ['    k = Math.max(k, .8);', '    found.push(k); k = Math.max(k, .8);']);
swap('big-eye/js/detail.js',
  ['export function noise(', `// the wrapped grid of random numbers, looked up instead of worked out again for every dot
const grids = new Map(), grid = (s, wrap) => { const key = s * 4096 + wrap; let g = grids.get(key); if (!g) { grids.set(key, g = new Float64Array(wrap * wrap)); for (let y = 0; y < wrap; y++) for (let x = 0; x < wrap; x++) g[y * wrap + x] = hash(x, y, s); } return g; };
function wrapped(x, y, s, wrap) {
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi), g = grid(s, wrap), x0 = xi % wrap, x1 = (xi + 1) % wrap, y0 = yi % wrap * wrap, y1 = (yi + 1) % wrap * wrap;
  const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function noise(`],
  ['const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);\n  const w', 'if (wrap && x >= 0 && y >= 0) return wrapped(x, y, s, wrap);\n  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);\n  const w']);
// In all three: wait for the opening animation, build every shape, wait for the programs, and only then start talking to the graphics card
swap('big-eye/js/main.js',
  ["const $ = id => document.getElementById(id), canvas = $('view');", `${calm('big-eye')}\nconst beast = creature(); ${breathe}\nconst cave = world(); ${breathe}\nbakeTextures(); ${ready('big-eye')}\nconst $ = id => document.getElementById(id), canvas = $('view');`],
  ['const scene = new THREE.Scene();\nscene.background', quiet + '\nconst scene = new THREE.Scene();\nscene.background'],
  ['const beast = creature();\nscene.add(world(), beast.root);', 'scene.add(cave, beast.root);'],
  ['\nbakeTextures();\n', '\n'],
  // the shadows are the slowest part of the picture: refresh them every other picture instead of every one
  ['  clock.value = time;', '  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (tick.n = (tick.n || 0) + 1) % 2 === 1;\n  clock.value = time;']);

// ---- the bulb ----
swap('lightbulb/js/worlds.js',
  ['  g.remove(...parts);', '  { const loose = new Set(parts); g.children = g.children.filter(m => !loose.has(m)); for (const m of parts) m.parent = null; }']);
swap('lightbulb/js/bulb.js',
  ["import * as THREE from 'three';", "import * as THREE from 'three';\nimport { RIMS } from './answers.js';\nexport const found = [];"],
  ['function rims(k, group, full) {', `function rims(k, group, full) {
  if (RIMS) { for (const run of RIMS) k.tube(group, run.map(p => new THREE.Vector3(...p)), .008, '#e4f6ec', { opacity: .85, roughness: .08, emissive: '#2a352c' }); return; }`],
  ['if (run.length > 1) k.tube(', 'if (run.length > 1) found.push(run.map(p => p.toArray()));\n      if (run.length > 1) k.tube(']);
swap('lightbulb/js/main.js',
  ["const $ = id => document.getElementById(id), canvas = $('view');", `${calm('lightbulb')}\nconst worlds = [swirlWorld()]; ${breathe}\nworlds.push(gardenWorld()); ${ready('lightbulb')}\nconst $ = id => document.getElementById(id), canvas = $('view');`],
  ['let ratio = ', quiet + '\nlet ratio = '],
  ['const worlds = [swirlWorld(), gardenWorld()];\n', '']);

// ---- the eyes ----
swap('eyes/js/main.js',
  ["const $ = id => document.getElementById(id), stage = $('stage');", `const saved = loadSaved(SHAPES); ${calm('eyes')} await saved; // ready-made shapes\nconst made = buildMonitors(); ${breathe} buildCave(made); ${ready('eyes')}\nconst $ = id => document.getElementById(id), stage = $('stage');`],
  ['const scene = new THREE.Scene(), camera', quiet + '\nconst scene = new THREE.Scene(), camera'],
  ["await loadSaved(new URL('../shapes.bin', import.meta.url)); // ready-made shapes, when there are any\n", ''],
  ['const made = buildMonitors(); buildCave(made); scene.add', 'scene.add']);

// ---- phones held upright ----
// A tall, narrow screen would cut off the sides, so these two look a little wider there; the eyes scene comes closer instead of leaving the top and bottom empty
const tall = (across, most) => `camera.fov = Math.min(${most}, Math.max(70, 2 * Math.atan(Math.tan(${across} * Math.PI / 360) / camera.aspect) * 180 / Math.PI));`;
swap('big-eye/js/main.js', ['camera.fov = 70;', tall(48, 84)]);
swap('lightbulb/js/main.js', ['camera.fov = 70;', tall(58, 94)]);
swap('eyes/js/main.js', ['2 * Math.atan(t * (W / H) / a)', '2 * Math.atan(t * (W / H) * Math.min(1, Math.max(.87, a)) / a)']);

// Work out the slow answers with the scenes' own code. Only shapes matter here, so drawing on a canvas does nothing
const dots = new Uint8ClampedArray(1024 * 1024 * 4), nothing = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'data' ? dots : nothing, set: () => true, apply: () => nothing });
globalThis.document = { createElement: () => ({ getContext: () => nothing }) };
const answers = (scene, text) => writeFileSync(join(work, scene, 'js/answers.js'), text), from = f => import(pathToFileURL(join(work, f)));
answers('big-eye', 'export const DEPTHS = null;'); answers('lightbulb', 'export const RIMS = null;');
const watcher = await from('big-eye/js/creature.js'); watcher.creature();
const garden = await from('lightbulb/js/worlds.js'), glass = await from('lightbulb/js/bulb.js'); garden.gardenWorld();
if (watcher.found.length < 5 || glass.found.length < 1) throw new Error('some answers are missing');
answers('big-eye', `export const DEPTHS = ${JSON.stringify(watcher.found)};`); answers('lightbulb', `export const RIMS = ${JSON.stringify(glass.found)};`);

// Pack: one file per scene, and one with the parts of three.js they share. The names change when the contents do, so browsers can keep them for good
rmSync(files, { recursive: true, force: true }); mkdirSync(files, { recursive: true });
const shapes = readFileSync(join(work, 'shapes.bin')), shapesName = `shapes-${stamp(shapes)}.bin`; writeFileSync(join(files, shapesName), shapes);
const names = ['eyes', 'big-eye', 'lightbulb'];
const made = await build({ absWorkingDir: work, entryPoints: Object.fromEntries(names.map(n => [n, `${n}/js/main.js`])), outdir: files, bundle: true, minify: true, splitting: true, format: 'esm', target: 'es2022', legalComments: 'none',
  entryNames: '[name]-[hash]', chunkNames: 'shared-[hash]', metafile: true, define: { SHAPES: 'SHAPES_URL' }, banner: { js: `const SHAPES_URL=new URL("${shapesName}",import.meta.url);` } });
const list = {};
for (const [path, info] of Object.entries(made.metafile.outputs)) { const name = names.find(n => info.entryPoint === `${n}/js/main.js`); if (name) list[name] = { files: [path, ...info.imports.map(i => i.path)].map(p => p.split('/').pop()) }; }
list.eyes.files.push(shapesName);
for (const name of names) {
  let page = readFileSync(join(work, name, 'index.html'), 'utf8');
  const [main, ...rest] = list[name].files, more = rest.filter(f => f.endsWith('.js')).map(f => `<link rel="modulepreload" href="../files/${f}">`).join('');
  page = page.replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace('</head>', `<link rel="stylesheet" href="../scene.css"><script src="../pace.js"></script>${more}</head>`).replace('src="js/main.js"', `src="../files/${main}"`);
  page = page.replace(/(<img id="art") src="painting\.\w+"/, '$1'); // the flat painting only shows with the control bar, which the gallery hides
  if (page.includes('src="painting') || page.includes('importmap') || !page.includes(main)) throw new Error(`${name}/index.html has changed`);
  writeFileSync(join(out, name, 'index.html'), page);
}
writeFileSync(join(out, 'files.json'), JSON.stringify(list));
for (const f of readdirSync(files)) console.log(f, Math.round(readFileSync(join(files, f)).length / 1000) + ' KB');
