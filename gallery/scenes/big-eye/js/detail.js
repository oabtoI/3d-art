// Noise textures baked in code, as in the pink room: a detail map (slope, height, roughness) and a caustic map
import * as THREE from 'three';
export const U = { uTime: { value: 0 }, uBulb: { value: new THREE.Vector3() }, uAim: { value: new THREE.Vector3(0, -1, 0) }, tDetail: { value: null }, tCaustic: { value: null } };
export const hash = (x, y, s = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = t => t * t * (3 - 2 * t);
export function noise(x, y, s = 0, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
  const w = wrap ? n => ((n % wrap) + wrap) % wrap : n => n;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s = 0, oct = 4, wrap = 0) {
  let v = 0, a = 0.5;
  for (let i = 0; i < oct; i++) { v += a * noise(x, y, s + i, wrap); x *= 2; y *= 2; wrap *= 2; a *= 0.5; }
  return v;
}

function tex(data, n) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// Detail map: RG = slope (the normal map), B = height, A = roughness. All from noise, no photos.
export function bakeTextures() {
  const n = 512, h = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * 8, v = y / n * 8;
    const ridge = 1 - Math.abs(2 * fbm(u, v, 5, 5, 8) - 0.97);
    h[y * n + x] = 0.6 * fbm(u, v, 11, 6, 8) + 0.4 * ridge * ridge;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, X = (x + 1) % n, Y = (y + 1) % n;
    d[i * 4] = Math.max(0, Math.min(255, 128 + (h[i] - h[y * n + X]) * 1500));
    d[i * 4 + 1] = Math.max(0, Math.min(255, 128 + (h[i] - h[Y * n + x]) * 1500));
    d[i * 4 + 2] = h[i] * 255;
    d[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (fbm(x / n * 4, y / n * 4, 31, 5, 4) - 0.3) * 2.6));
  }
  U.tDetail.value = tex(d, n);

  // Caustic map: bright lines along the borders of random cells. Two copies slide over each other in the shader.
  const m = 256, g = 8, c = new Uint8Array(m * m * 4);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const u = x / m * g, v = y / m * g, ui = Math.floor(u), vi = Math.floor(v);
    let f1 = 9, f2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const cx = (ui + i + g) % g, cy = (vi + j + g) % g;
      const q = Math.hypot(ui + i + hash(cx, cy, 71) - u, vi + j + hash(cx, cy, 72) - v);
      if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q;
    }
    const k = 255 * Math.pow(1 - Math.min(1, (f2 - f1) * 1.6), 2.2), i = (y * m + x) * 4;
    c[i] = c[i + 1] = c[i + 2] = k; c[i + 3] = 255;
  }
  U.tCaustic.value = tex(c, m);
}


