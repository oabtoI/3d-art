// Opens each packed scene in Chrome, notes the graphics programs it uses and saves them for warm.js. Used by sync.sh: node save-programs.mjs <gallery>
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';

const gallery = resolve(process.argv[2]), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (q, r) => { let path = new URL(q.url, 'http://x').pathname; if (path.endsWith('/')) path += 'index.html'; try { const data = await readFile(join(gallery, path)); r.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); } });
await new Promise(done => server.listen(0, '127.0.0.1', done));
const profile = mkdtempSync(join(tmpdir(), 'programs-'));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, userDataDir: profile, args: ['--use-angle=metal', '--mute-audio', '--no-first-run'] });
const lines = new Map(), texts = new Map(), states = new Map(), saved = { lines: [], texts: [], states: [], scenes: {} };
// The programs repeat the same passages over and over, so each line is kept once and a program is a list of runs of lines: from, how many, from, how many…
const keep = text => { if (!texts.has(text)) { const runs = []; for (const line of text.split('\n')) { if (!lines.has(line)) { lines.set(line, lines.size); saved.lines.push(line); } const n = lines.get(line), end = runs.length - 2; if (end >= 0 && runs[end] + runs[end + 1] === n) runs[end + 1]++; else runs.push(n, 1); } texts.set(text, texts.size); saved.texts.push(runs); } return texts.get(text); };
// Runs inside the scene's page: writes down every program, and every way it is drawn with that makes the graphics card prepare it anew
function watch() {
  const G = WebGL2RenderingContext.prototype, source = new WeakMap(), info = new WeakMap(), all = [], made = new WeakMap(), hook = (name, before) => { const f = G[name]; G[name] = function (...a) { before.call(this, ...a); return f.apply(this, a); }; };
  const of = p => { if (!info.has(p)) { info.set(p, { texts: [], names: [], draws: new Set() }); all.push(info.get(p)); } return info.get(p); };
  hook('shaderSource', (s, t) => source.set(s, t)); hook('attachShader', (p, s) => of(p).texts.push(source.get(s))); hook('bindAttribLocation', (p, n, name) => of(p).names.push([n, name]));
  const flat = function (target, format) { const t = this.getParameter(target === this.TEXTURE_2D ? this.TEXTURE_BINDING_2D : target === this.TEXTURE_3D ? this.TEXTURE_BINDING_3D : target === this.TEXTURE_2D_ARRAY ? this.TEXTURE_BINDING_2D_ARRAY : this.TEXTURE_BINDING_CUBE_MAP); if (t) made.set(t, [format, 0]); };
  hook('texStorage2D', function (t, l, f) { flat.call(this, t, f); }); hook('texImage2D', function (t, l, f) { flat.call(this, t, f); });
  hook('renderbufferStorage', function (t, f) { made.set(this.getParameter(this.RENDERBUFFER_BINDING), [f, 0]); }); hook('renderbufferStorageMultisample', function (t, n, f) { made.set(this.getParameter(this.RENDERBUFFER_BINDING), [f, n]); });
  const state = function (mode) { const g = this, p = g.getParameter(g.CURRENT_PROGRAM); if (!p) return; const get = n => g.getParameter(n), fb = get(g.DRAW_FRAMEBUFFER_BINDING);
    const at = a => { const o = g.getFramebufferAttachmentParameter(g.DRAW_FRAMEBUFFER, a, g.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) && g.getFramebufferAttachmentParameter(g.DRAW_FRAMEBUFFER, a, g.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME); return o ? made.get(o) ?? 0 : 0; };
    const stencil = fb && at(g.STENCIL_ATTACHMENT), arrays = []; for (let i = 0; i < 16; i++) if (g.getVertexAttrib(i, g.VERTEX_ATTRIB_ARRAY_ENABLED)) arrays.push([i, ...['SIZE', 'TYPE', 'NORMALIZED', 'STRIDE'].map(n => +g.getVertexAttrib(i, g['VERTEX_ATTRIB_ARRAY_' + n])), g.getVertexAttrib(i, g.VERTEX_ATTRIB_ARRAY_DIVISOR)]);
    of(p).draws.add(JSON.stringify({ mode, to: fb ? [at(g.COLOR_ATTACHMENT0), at(g.DEPTH_ATTACHMENT), stencil ? 1 : 0] : 0, mask: get(g.COLOR_WRITEMASK).map(Number), blend: get(g.BLEND) ? ['BLEND_EQUATION_RGB', 'BLEND_EQUATION_ALPHA', 'BLEND_SRC_RGB', 'BLEND_DST_RGB', 'BLEND_SRC_ALPHA', 'BLEND_DST_ALPHA'].map(n => get(g[n])) : 0, cover: +g.isEnabled(g.SAMPLE_ALPHA_TO_COVERAGE), arrays })); };
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) hook(n, state);
  window.programs = () => all.map(x => ({ ...x, draws: [...x.draws] }));
}
try {
  for (const scene of ['eyes', 'big-eye', 'lightbulb']) {
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument(watch);
    await page.goto(`http://127.0.0.1:${server.address().port}/scenes/${scene}/`); await page.waitForFunction('window.scene3d', { timeout: 60000 }); await new Promise(done => setTimeout(done, 1500));
    const pairs = new Map();
    for (const { texts: [v, f], names, draws } of await page.evaluate(() => window.programs())) { const key = v + '\0' + f + names, one = pairs.get(key) ?? pairs.set(key, { v: keep(v), f: keep(f), names, draws: [] }).get(key); for (const d of draws) { if (!states.has(d)) { states.set(d, states.size); saved.states.push(JSON.parse(d)); } const n = states.get(d); if (!one.draws.includes(n)) one.draws.push(n); } }
    saved.scenes[scene] = [...pairs.values()]; console.log(`${scene}: ${pairs.size} programs, ${saved.scenes[scene].reduce((n, x) => n + x.draws.length, 0)} ways of drawing`); await page.close();
  }
} finally { await browser.close(); server.close(); rmSync(profile, { recursive: true, force: true }); }
const files = join(gallery, 'scenes/files'), data = JSON.stringify(saved), name = `programs-${createHash('sha256').update(data).digest('hex').slice(0, 8)}.json`;
for (const old of readdirSync(files)) if (old.startsWith('programs-')) rmSync(join(files, old));
writeFileSync(join(files, name), data);
const list = join(gallery, 'scenes/files.json'); writeFileSync(list, JSON.stringify({ ...JSON.parse(readFileSync(list, 'utf8')), programs: name })); console.log(name, Math.round(data.length / 1000) + ' KB');
