// Gets the artworks ready before anyone clicks one. The slowest part of opening a 3D scene is that the browser has to translate its
// graphics programs for the graphics card. Browsers remember translated programs, so doing it here, a little at a time, saves the wait later.
// In a hurry (someone clicked), everything that artwork still needs is started at once: the graphics card translates several side by side.
// may() says whether now is a good moment for a small job, first() which artwork looks likely to be opened next
export function preparer({ may = () => true, first = () => null } = {}) {
  const base = new URL('scenes/', import.meta.url), pause = ms => new Promise(done => setTimeout(done, ms)), jobs = new Map();
  const list = fetch(new URL('files.json', base)).then(r => r.json()), get = name => fetch(new URL('files/' + name, base), { priority: 'low' }).then(r => r.ok ? r : Promise.reject(r.status));
  let gl = null, side = null, begun = null, urgent = null, free = 0, marked = 0;
  const begin = () => begun ??= (async () => {
    const { lines, texts, states, scenes } = await get((await list).programs).then(r => r.json());
    gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return; side = gl.getExtension('KHR_parallel_shader_compile'); for (const more of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear']) gl.getExtension(more); // the scenes draw with extra-fine colours
    const text = i => { const out = [], runs = texts[i]; for (let n = 0; n < runs.length; n += 2) for (let k = 0; k < runs[n + 1]; k++) out.push(lines[runs[n] + k]); return out.join('\n'); };
    for (const name in scenes) jobs.set(name, scenes[name].map(job => ({ ...job, draws: [...job.draws], program: null, done: false })));
    const start = job => { const make = (type, i) => { const s = gl.createShader(type); gl.shaderSource(s, text(i)); gl.compileShader(s); return s; }; job.at = performance.now(); job.program = gl.createProgram();
      for (const s of [make(gl.VERTEX_SHADER, job.v), make(gl.FRAGMENT_SHADER, job.f)]) gl.attachShader(job.program, s); for (const [n, name] of job.names) gl.bindAttribLocation(job.program, n, name); gl.linkProgram(job.program); };
    // some browsers cannot say when a program is translated without stopping to wait for it; there, a short while is allowed for each
    const translated = job => job.ok ||= side ? gl.getProgramParameter(job.program, side.COMPLETION_STATUS_KHR) : performance.now() - job.at > 150;
    // The second half of the work only happens when a program first draws, and depends on how. So each one draws a speck, the way its scene will, on a tiny hidden picture
    const nothing = gl.createBuffer(), pictures = new Map(); gl.bindBuffer(gl.ARRAY_BUFFER, nothing); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW);
    const picture = to => { if (!to) return null; const key = JSON.stringify(to); if (pictures.has(key)) return pictures.get(key); const fb = gl.createFramebuffer(); pictures.set(key, fb); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      [[to[0], gl.COLOR_ATTACHMENT0], [to[1], to[2] ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT]].forEach(([kind, spot]) => { if (!kind) return; const [format, samples] = kind, sized = { [gl.RGBA]: gl.RGBA8, [gl.DEPTH_COMPONENT]: gl.DEPTH_COMPONENT24 }[format] ?? format, r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, sized, 4, 4); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, r); });
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { pictures.set(key, undefined); return; } return fb; };
    const speck = job => { const { mode, to, mask, blend, cover, arrays } = states[job.draws.shift()]; gl.useProgram(job.program);
      if (!job.set) { job.set = true; const kinds = []; for (let i = 0, n = gl.getProgramParameter(job.program, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(job.program, i); if (u.type < 0x8B5E || u.type > 0x8DD7 || u.type > 0x8B62 && u.type < 0x8DC1) continue; // each kind of picture a program reads needs a slot of its own
          if (!kinds.includes(u.type)) kinds.push(u.type); gl.uniform1iv(gl.getUniformLocation(job.program, u.name), new Int32Array(u.size).fill(kinds.indexOf(u.type))); } }
      const on = picture(to); if (on === undefined) return; gl.bindFramebuffer(gl.FRAMEBUFFER, on); gl.viewport(0, 0, 4, 4); gl.colorMask(...mask.map(Boolean)); gl.depthMask(false); gl[cover ? 'enable' : 'disable'](gl.SAMPLE_ALPHA_TO_COVERAGE);
      if (blend) { gl.enable(gl.BLEND); gl.blendEquationSeparate(blend[0], blend[1]); gl.blendFuncSeparate(...blend.slice(2)); } else gl.disable(gl.BLEND);
      for (let i = 0; i < 16; i++) { gl.disableVertexAttribArray(i); gl.vertexAttribDivisor(i, 0); } for (const [i, size, type, normal, stride, every] of arrays) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, !!normal, stride, 0); gl.vertexAttribDivisor(i, every); }
      gl.drawArraysInstanced(mode, 0, 3, 1); gl.flush(); };
    // after each speck, wait until the graphics card has really got through it
    let fence = null; const idle = () => { if (!fence) return true; const s = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED; if (s) { gl.deleteSync(fence); fence = null; const now = performance.now(); free = now + Math.max(50, Math.min(300, 1.5 * (now - marked))); } return s; }; // the longer a job took, the longer the break after it
    const mark = () => { fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); marked = performance.now(); };
    (async () => { const few = (navigator.hardwareConcurrency ?? 4) > 4 ? 2 : 1, all = [...jobs.values()].flat();
      for (;;) { if (gl.isContextLost()) { for (const j of all) j.done = true; return; }
        const mine = urgent && jobs.get(urgent), likely = !mine && jobs.get(first()), good = mine || !document.hidden && may(), pool = mine || (likely && !likely.every(j => j.done) ? likely : all), going = all.filter(j => j.program && !translated(j)), next = pool.filter(j => !j.program);
        if (mine) next.forEach(start); else if (good && going.length < few && next.length) start(next[0]);
        if (idle() && (mine || performance.now() > free)) { for (const j of pool) if (j.program && j.ok && !j.draws.length) j.done = true; // its last speck is through
          const j = pool.find(j => j.ok && j.draws.length); if (j && good && !(mine && going.length)) { speck(j); mark(); } } // in a hurry, translate everything first: asking about one program while others are being translated would hold up the page
        if (mine && mine.every(j => j.done)) urgent = null;
        if (all.every(j => j.done)) break; await pause(urgent ? 4 : 16); }
      gl.getExtension('WEBGL_lose_context')?.loseContext(); })(); // hand the memory back; the browser keeps the results
  })().catch(() => {});
  return {
    begin,
    // resolves when everything this artwork needs is translated (or after a while, whatever happens: the scene can always do it itself)
    ready: async name => { await Promise.race([begin(), pause(4000)]); const mine = jobs.get(name); if (!mine) return; if (!mine.every(j => j.done)) urgent = name; const from = performance.now(); while (!mine.every(j => j.done) && performance.now() - from < 12000) await pause(8); },
    // keep copies of the files of these artworks in the browser
    fetch: async (big = true) => { const all = await list.catch(() => ({})); const names = new Set(Object.values(all).flatMap(s => s.files ?? [])); for (const n of names) if (big === n.endsWith('.bin')) await get(n).then(r => r.arrayBuffer()).catch(() => {}); },
  };
}
