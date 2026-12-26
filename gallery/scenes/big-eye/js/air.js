import * as THREE from 'three';
import { P, seeded } from './common.js';

// the glows and the pink sparkles of the painting
export function air(scene, time) {
  // pure light: adds to the picture and leaves the outline channel alone
  const added = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const rnd = seeded(7);
  const soft = (color, pos, size, strength) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.35, 'rgba(255,255,255,.45)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, opacity: strength, ...added, depthWrite: false, fog: false }));
    s.position.copy(pos); s.scale.set(size, size, 1); scene.add(s);
  };
  const lamp = (color, pos, power, reach) => { const l = new THREE.PointLight(color, power, reach, 1.8); l.position.copy(pos); scene.add(l); };
  soft('#ff8ac4', P(660, 960, 22), 9, .14);          // pink light behind the creature
  soft('#ffe2d0', P(660, 1010, 20.5), 3, .08);
  lamp('#ff7ab8', P(660, 980, 21), 55, 30);
  lamp('#ffd9b0', P(660, 1050, 16), 24, 16);
  lamp('#ffc460', P(340, 1500, 11.5), 8, 8);       // the lit bed
  soft('#ffb84a', P(340, 1630, 11.8), 2.6, .08);
  lamp('#8fd8ff', new THREE.Vector3(0, 15, -18), 26, 24);
  lamp('#b0307a', new THREE.Vector3(-14, -3, -14), 40, 24); // glimmers down in the drop
  lamp('#4a48c8', new THREE.Vector3(15, -4, -20), 40, 24);

  const n = 300, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 21;
    pos.set([Math.cos(a) * d, rnd() * 13 - 6, Math.sin(a) * d - 15], i * 3);
    seed[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { time, tall: { value: 800 } }, transparent: true, depthWrite: false, ...added,
    vertexShader: `attribute float seed; uniform float time, tall; varying float glint;
      void main(){ vec3 p = position;
        p.y = mod(p.y + 6. - time * (.25 + seed * .35), 13.) - 6.; p.x += sin(time * .4 + seed * 40.) * .4;
        vec4 v = modelViewMatrix * vec4(p, 1.);
        glint = .55 + .45 * sin(time * (1.5 + seed * 2.) + seed * 30.);
        gl_PointSize = min(34., (.12 + seed * seed * .3) * tall / -v.z);
        gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying float glint;
      void main(){ vec2 p = (gl_PointCoord - .5) * 2.;
        float star = max(0., 1. - abs(p.x) * 7. - abs(p.y)) + max(0., 1. - abs(p.y) * 7. - abs(p.x) * 1.6) + max(0., 1. - length(p) * 2.6);
        gl_FragColor = vec4(vec3(1.6, .55, 1.05) * star * glint, 1.); }` }));
  points.frustumCulled = false;
  scene.add(points);
  return points.material.uniforms.tall;
}
