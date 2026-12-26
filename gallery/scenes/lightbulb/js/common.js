import * as THREE from 'three';

// The painting is 2000 x 1386. A point is given as painting pixel (u, v) plus distance t from the painting viewpoint.
export const W = 2000, H = 1386, F = 2000, HORIZON = 790, EYE = 2.6, BULB_T = 13;
export const P = (u, v, t) => new THREE.Vector3((u - W / 2) / F * t, EYE - (v - HORIZON) / F * t, -t);
export const S = (px, t) => px / F * t;
export const project = p => [W / 2 + F * p.x / -p.z, HORIZON - F * (p.y - EYE) / -p.z];

// Each world is cut along one plane through the painting viewpoint, so from there the cut is a straight vertical line.
export const planes = { swirl: new THREE.Plane(), garden: new THREE.Plane() };
export function setLine(u) {
  const k = (u - W / 2) / F;               // the line is x = k * -z
  const n = new THREE.Vector3(1, 0, k).normalize();
  planes.garden.normal.copy(n);            // keeps the right side
  planes.swirl.normal.copy(n).negate();    // keeps the left side
}

export function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export const uTime = { value: 0 };

// a tile of soft natural noise (two independent layers in red and green) that wraps without seams
function noiseTile() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), rand = seeded(5);
  const layers = [0, 1].map(() => {
    const sum = new Float32Array(N * N);
    for (let cells = 6, amp = .5; cells <= 192; cells *= 2, amp *= .58) {
      const g = Array.from({ length: cells * cells }, () => rand() - .5), at = (i, j) => g[(j % cells) * cells + (i % cells)];
      for (let y = 0; y < N; y++) for (let u = 0; u < N; u++) {
        const fx = u / N * cells, fy = y / N * cells, i = fx | 0, j = fy | 0;
        const a = (fx - i) ** 2 * (3 - 2 * (fx - i)), b = (fy - j) ** 2 * (3 - 2 * (fy - j));
        sum[y * N + u] += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
    }
    return sum;
  });
  for (let i = 0; i < N * N; i++) img.data.set([128 + layers[0][i] * 260, 128 + layers[1][i] * 260, 128, 255], i * 4);
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
export const brush = { value: noiseTile() };

// normal map worked out from the height held in the noise tile's red channel
function normalTile(tile) {
  const N = tile.image.width, src = tile.image.getContext('2d').getImageData(0, 0, N, N).data;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), h = (i, j) => src[(((j + N) % N) * N + (i + N) % N) * 4] / 255;
  const n = new THREE.Vector3();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    n.set((h(i - 1, j) - h(i + 1, j)) * 7, (h(i, j + 1) - h(i, j - 1)) * 7, 1).normalize();
    img.data.set([128 + n.x * 127, 128 + n.y * 127, 128 + n.z * 127, 255], (j * N + i) * 4);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
const bumps = { value: normalTile(brush.value) };
export const sunDir = { value: new THREE.Vector3(13, 17, -17).normalize() };
export const mirrorMap = { value: null }, mirrorMatrix = { value: new THREE.Matrix4() };

// moving net of light, as thrown by rippling water or curved glass
const CAUSTIC = `float caustic(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y);
    vec2 h = fract(sin(vec2(dot(i+g, vec2(127.1,311.7)), dot(i+g, vec2(269.5,183.3))))*43758.55);
    float d = length(g + .5 + .42*sin(uTime*.9 + 6.283*h) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return pow(1. - clamp(b - a, 0., 1.), 7.); }`;

// Standard material with noise colour, a normal map, a roughness map, rim light, light passing through thin
// things (subsurface), optional mirror reflection and wind.
function painted(params, { name = 'plain', rim = '#000000', sway = false, code = '', scale = .28, bump = .5, sss = 0, leaf = false, mirror = 0 }) {
  const m = new THREE.MeshStandardMaterial({ roughness: .78, side: THREE.DoubleSide, ...params });
  const own = { uRim: { value: new THREE.Color(rim) }, uScale: { value: scale }, uBump: { value: bump }, uSss: { value: sss }, uMirror: { value: mirror } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { uTime, uBrush: brush, uBumps: bumps, uSunDir: sunDir, tMirror: mirrorMap, uMirrorM: mirrorMatrix });
    s.vertexShader = 'uniform float uTime; varying vec3 vW; varying vec3 vWN;\n' + (sway ? 'attribute float sway;\n' : '')
      + (leaf ? 'attribute vec2 vein; varying vec2 vVein;\n' : '') + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `float gust = sin(uTime*1.3 + position.x*.55 + position.z*.4) + .45*sin(uTime*2.7 + position.x*1.7);
        transformed.x += gust * sway * .13; transformed.z += cos(uTime*1.1 + position.x*.8) * sway * .07;` : ''}
        ${leaf ? 'vVein = vein;' : ''}
        mat4 world = modelMatrix;
        #ifdef USE_INSTANCING
          world = modelMatrix * instanceMatrix;
        #endif
        vW = (world * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(world) * objectNormal);`);
    s.fragmentShader = `uniform float uTime, uScale, uBump, uSss, uMirror; uniform sampler2D uBrush, uBumps, tMirror; uniform mat4 uMirrorM;
      uniform vec3 uRim, uSunDir; varying vec3 vW; varying vec3 vWN; ${leaf ? 'varying vec2 vVein;' : ''}
      vec3 blend(){ vec3 w = pow(abs(vWN), vec3(4.)); return w / (w.x + w.y + w.z + 1e-4); }
      vec2 stroke(vec3 p){ vec3 w = blend();
        return texture2D(uBrush, p.zy*uScale).rg*w.x + texture2D(uBrush, p.xz*uScale).rg*w.y + texture2D(uBrush, p.xy*uScale).rg*w.z; }
      vec3 relief(vec3 p){ vec3 w = blend();
        vec2 a = texture2D(uBumps, p.zy*uScale).xy*2.-1., b = texture2D(uBumps, p.xz*uScale).xy*2.-1., c = texture2D(uBumps, p.xy*uScale).xy*2.-1.;
        return vec3(0., a.y, a.x)*w.x + vec3(b.x, 0., b.y)*w.y + vec3(c.x, c.y, 0.)*w.z; }
      ${CAUSTIC}
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${code}
        vec2 st = stroke(vW);
        diffuseColor.rgb *= .68 + .64*st.r;
        diffuseColor.rgb *= mix(vec3(.93,1.,1.08), vec3(1.08,1.,.9), st.g);
        ${leaf ? `float rib = exp(-vVein.x*vVein.x*60.), veins = pow(abs(sin(vVein.x*11.)), 12.);
        diffuseColor.rgb *= 1. + rib*.22 - veins*.05;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (.45 + 1.1*stroke(vW*1.7 + 3.1).g), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * relief(vW) * uBump);
        ${leaf ? `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1), h = .002*pow(abs(sin(vVein.x*11.)), 12.) - .008*exp(-vVein.x*vVein.x*60.);
          normal = normalize(abs(det)*normal - sign(det)*(dFdx(h)*r1 + dFdy(h)*r2)); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uRim * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);
        { vec3 v = normalize(cameraPosition - vW), ng = normalize(vWN); if (dot(ng, v) < 0.) ng = -ng;
          float through = pow(max(dot(-v, uSunDir), 0.), 3.)*1.3 + max(dot(-ng, uSunDir), 0.)*.8 + .12;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.25, 1.1, .55) * through * uSss; }`)
      .replace('#include <opaque_fragment>', `${name === 'swirlGround' ? 'outgoingLight -= reflectedLight.indirectSpecular + reflectedLight.directSpecular;' : ''}
        if (uMirror > 0.) {
          vec4 mp = uMirrorM * vec4(vW.x, 0., vW.z, 1.);
          vec2 wob = (texture2D(uBumps, vW.xz*.16 + vec2(uTime*.012, 0.)).xy + texture2D(uBumps, vW.xz*.41 - vec2(0., uTime*.019)).xy - 1.);
          vec3 seen = texture2D(tMirror, mp.xy/mp.w + wob*.035).rgb;
          float fres = .18 + .82*pow(1. - clamp(normalize(cameraPosition - vW).y, 0., 1.), 3.);
          outgoingLight = mix(outgoingLight, seen, fres*uMirror);
          diffuseColor.a = mix(diffuseColor.a, 1., fres);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => [name, sway, leaf].join();
  return m;
}

// shader for flat painted things (sky, glass, beams) that still obeys the line between the worlds
export function raw(world, { uniforms = {}, body, head = '', move = '', ...rest }) {
  return new THREE.ShaderMaterial({
    clipping: true, clippingPlanes: [planes[world]], fog: false, side: THREE.DoubleSide, ...rest,
    uniforms: { uTime, uBrush: brush, ...uniforms },
    vertexShader: `#include <clipping_planes_pars_vertex>
      uniform float uTime; varying vec2 vUv; varying vec3 vW, vN; ${head}
      void main(){ vUv = uv; vec3 p = position; ${move}
        vW = (modelMatrix*vec4(p,1.)).xyz; vN = normalize(mat3(modelMatrix)*normal);
        vec4 mvPosition = viewMatrix*vec4(vW,1.); gl_Position = projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform float uTime; uniform sampler2D uBrush; varying vec2 vUv; varying vec3 vW, vN;
      void main(){
        #include <clipping_planes_fragment>
        ${body}
      }`,
  });
}

// a kit of shapes whose materials are all clipped to one world
export function kit(world) {
  const mats = new Map();
  const paint = (color, opts = {}) => {
    const { opacity = 1, emissive = '#000000', metalness = 0, roughness = .78, vertex = false } = opts;
    const key = [color, JSON.stringify(opts)].join();
    if (!mats.has(key)) mats.set(key, painted({
      color, emissive, metalness, roughness, vertexColors: vertex, clippingPlanes: [planes[world]], clipShadows: true,
      transparent: opacity < 1, opacity, depthWrite: opacity === 1, fog: world === 'garden',
    }, opts));
    return mats.get(key);
  };
  const mesh = (geo, color, parent, opts) => {
    const m = new THREE.Mesh(geo, color.isMaterial ? color : paint(color, opts));
    m.castShadow = !(opts?.opacity < 1); m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const tube = (parent, points, radius, color, opts) => {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    return mesh(new THREE.TubeGeometry(curve, points.length * 8, radius, 7), color, parent, opts);
  };
  // flat strip along a curve: a grass blade or petal. width(s) is the half width at 0..1,
  // tint(s, edge) gives each vertex its colour (edge is 0 along the middle rib)
  const strip = (parent, points, width, color, across, fold = 0, { tint, sway = 0, steps = 24, opts } = {}) => {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), pos = [], idx = [], col = [], sw = [], uv = [];
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, c = curve.getPoint(s), tan = curve.getTangent(s);
      const side = new THREE.Vector3().crossVectors(tan, across).normalize(), up = new THREE.Vector3().crossVectors(side, tan).normalize();
      const w = width(s);
      for (const [a, b] of [[-1, 1], [0, 0], [1, 1]]) {
        const q = c.clone().addScaledVector(side, a * w).addScaledVector(up, b * w * fold);
        pos.push(q.x, q.y, q.z);
        if (tint) col.push(...tint(s, Math.abs(a)).toArray());
        sw.push(sway * s * s); uv.push(a, s);
      }
      if (i < steps) for (const j of [0, 1]) { const o = i * 3 + j; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1));
    g.setAttribute('vein', new THREE.Float32BufferAttribute(uv, 2));
    return mesh(g, color, parent, opts);
  };
  return { world, paint, mesh, tube, strip };
}
