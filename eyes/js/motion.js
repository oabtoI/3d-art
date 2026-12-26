// Everything that moves. All motion is a function of one clock, so the scene can be paused or posed at any moment.
import * as THREE from 'three';
import { V, hash, M, scene3d } from './shapes.js';
export const time = { value: 0 };
const { sin, cos, max, min, floor } = Math, ease = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Hanging things drift like slow pendulums: [reach, speed, phase]. The same formula runs here for the painted TVs and on the graphics card for cords.
export const swingOf = (k, reach = .035) => [reach * (.7 + .6 * hash(k, 21)), .5 + .35 * hash(k, 22), 6.28 * hash(k, 23)];
const swingAt = ([a, f, p], t, out) => out.set(a * sin(t * f + p), 0, .7 * a * sin(t * f * .83 + p * 1.7));
const SWING = 'vec3 swingAt(vec3 s){ return vec3(s.x*sin(time*s.y+s.z), 0., .7*s.x*sin(time*s.y*.83+s.z*1.7)); }';

// The figure: slow breath, a little sway from the knees, loose arms, a nodding head. part = how much a point belongs to (near arm, far arm, head)
const v3 = p => `vec3(${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)})`;
let BODY = '';
export function setJoints({ near, far, wrists, neck, knee, top, chest }) {
  BODY = `vec3 turn(vec3 d, float a, float b){ return vec3(-d.y*a, d.x*a - d.z*b, d.y*b); }
  vec3 bodyMove(vec3 p, vec3 part){ float up = smoothstep(${knee.toFixed(3)}, ${top.toFixed(3)}, p.y), breath = sin(time*1.35);
    vec3 m = vec3(.034*sin(time*.55), .02*breath, .028*sin(time*.43+1.)) * up;
    m += part.x * turn(p - ${v3(near)}, .05*sin(time*.95), .035*sin(time*.7+.6)); m += part.y * turn(p - ${v3(far)}, .055*sin(time*.88+1.4), .035*sin(time*.63+2.)); ${wrists.map((w, i) => `{ float d = max(0., ${w.y.toFixed(4)} - p.y), k = part.${'xy'[i]} * smoothstep(0., .1, d), c = ${i ? '.88' : '.95'}, q = ${i ? '1.4' : '0.'}; // the hand trails behind the arm, and the fingers curl and ease
      m += k * turn(p - ${v3(w)}, -.13*sin(time*c + q - .9) - .05*sin(time*.41 + q), .07*sin(time*.57 + q)); m.x -= k * d * d * (.32 + .3*sin(time*.5 + q*2.)); m.y += k * d * d * .1; }`).join('\n    ')}
    m += part.z * turn(p - ${v3(neck)}, .075*sin(time*.62+2.2), .05*sin(time*.47)); return m; }
  float ribs(vec3 p){ return exp(-dot(p - ${v3(chest)}, p - ${v3(chest)}) * 7.) * .014 * sin(time*1.35); }`;
}
function patch(mat, head, move) { mat.onBeforeCompile = s => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;\n' + head()).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move); }; mat.customProgramCacheKey = () => head() + move; return mat; }
const depth = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
const fleshHead = () => 'attribute vec3 part;\n' + BODY, fleshMove = 'transformed += bodyMove(position, part) + normal * ribs(position);';
export function moveBody(mesh) { mesh.material = patch(M.body.clone(), fleshHead, fleshMove); mesh.customDepthMaterial = patch(depth(), fleshHead, fleshMove); mesh.frustumCulled = false; }

// Cords. anchor/part: the spot on the figure a wire is fixed to; pull = how much it follows (the figure, its own swing)
const cordHead = () => 'attribute vec3 anchor, part, swing; attribute vec2 pull;\n' + SWING + BODY, cordMove = 'transformed += bodyMove(anchor, part) * pull.x + swingAt(swing) * pull.y;';
let cordMat, cordDepth;
export function moveCord(mesh, { grip, swing, follow }) {
  cordMat ??= patch(M.wire.clone(), cordHead, cordMove); cordDepth ??= patch(depth(), cordHead, cordMove); mesh.material = cordMat; mesh.customDepthMaterial = cordDepth; mesh.frustumCulled = false;
  const g = mesh.geometry, P = g.attributes.position, n = P.count, a = new Float32Array(n * 3), b = new Float32Array(n * 3), c = new Float32Array(n * 3), d = new Float32Array(n * 2), p = V(0, 0, 0);
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); if (grip) { a.set([grip.at.x, grip.at.y, grip.at.z], i * 3); b.set(grip.part, i * 3); } c.set(swing, i * 3); const k = grip ? 1 - ease(.1, 2.2, p.distanceTo(grip.at)) : 0; d.set([k, follow ? follow(p) : 1 - k], i * 2); }
  g.setAttribute('anchor', new THREE.BufferAttribute(a, 3)); g.setAttribute('part', new THREE.BufferAttribute(b, 3)); g.setAttribute('swing', new THREE.BufferAttribute(c, 3)); g.setAttribute('pull', new THREE.BufferAttribute(d, 2));
}
// The many hanging sets in the background
export function moveSets(mesh, swings) {
  mesh.geometry = mesh.geometry.clone(); mesh.geometry.setAttribute('swing', new THREE.InstancedBufferAttribute(new Float32Array(swings.flat()), 3)); const m = mesh.material = mesh.material.clone();
  m.onBeforeCompile = s => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; attribute vec3 swing;\n' + SWING).replace('#include <project_vertex>', 'vec4 mvPosition = instanceMatrix * vec4(transformed, 1.); mvPosition.xyz += swingAt(swing); mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;'); }; m.customProgramCacheKey = () => 'sets';
}

const blink = (t, k) => { // 0 open, 1 shut. Each eye keeps its own rhythm, and now and then blinks twice
  const P = 3.4 + 2.2 * hash(k, 31), c = floor(t / P + hash(k, 32)), s = (t / P + hash(k, 32) - c) * P - (.4 + (P - 1.6) * hash(c, k)), one = x => ease(0, .11, x) * (1 - ease(.17, .4, x)); return max(one(s), hash(c, k + 7) > .72 ? one(s - .46) : 0); };
const talk = (t, k) => { const on = ease(.15, .5, sin(t * .55 + k * 2.1)); return on * max(0, .5 + .32 * sin(t * 6.1 + k) + .24 * sin(t * 9.7 + k * 3)); };
// The reaching hand, one long unhurried try after another: it stretches out with open fingers, strains, closes on nothing from the little finger to the index, and sinks back.
const SPAN = 7.2;
export function handAt(t) {
  const c = floor(t / SPAN), x = t - c * SPAN - .5 * hash(c, 41), far = .75 + .25 * hash(c, 42), out = far * ease(0, 2.5, x) * (1 - ease(4.3, 6.6, x)), strain = ease(1.8, 2.6, x) * (1 - ease(3, 3.5, x)), shut = .9 + .15 * hash(c, 43);
  const fingers = [0, 1, 2, 3].map(i => { const late = i * (.1 + .05 * hash(c, 44)); return max(-.12, .3 - .4 * ease(.2, 2.3, x - late * .6) + shut * ease(3, 3.75, x - late) - (shut - .4) * ease(4.7, 6.3, x - late * .7) + .05 * sin(t * (.8 + .11 * i) + i * 1.7) + .02 * strain * sin(t * 17 + i * 2.3)); });
  return [...fingers, max(-.1, .2 - .3 * ease(.3, 2.2, x) + .75 * shut * ease(3.25, 4, x) - (.75 * shut - .3) * ease(4.8, 6.4, x)), out + .03 * sin(t * .9) + .012 * strain * sin(t * 15), .45 * sin(t * .47 + 1) + .2 * sin(t * .83), .3 * sin(t * .6) + .4 * ease(.4, 2.4, x) * (1 - ease(3, 4.6, x))];
}
const flicker = (t, k) => 1 + .035 * sin(t * 2.1 + k) - (hash(floor(t * 11), k) > .965 ? .16 : 0);

const q = new THREE.Quaternion(), e = new THREE.Euler(), off = V(0, 0, 0), arm = V(0, 0, 0);
export function pose(t, made, lids) { // lids: hold every blinking eye at this point, for checking
  time.value = t; let i = 0;
  for (const name in made) { const m = made[name], g = m.g; i++;
    if (m.plug) { m.home ??= { p: g.position.clone(), q: g.quaternion.clone() }; swingAt(m.swing, t, off); const [, f, p] = m.swing; q.setFromEuler(e.set(.022 * sin(t * f * .9 + p), .04 * sin(t * f * .6 + p * 2), .02 * sin(t * f + p + .5))); g.quaternion.copy(q).multiply(m.home.q); g.position.copy(arm.copy(m.home.p).sub(m.plug).applyQuaternion(q)).add(m.plug).add(off); }
    const A = m.act, I = (A?.mesh ?? m.glass).morphTargetInfluences; if (m.flicker) m.glass.material.color.setScalar(flicker(t, i));
    if (!A) continue;
    if (A.kind === 'reach') { handAt(t).forEach((v, j) => { I[j] = v; }); continue; }
    const k = A.kind === 'blink' ? lids ?? blink(t, i) : min(1, talk(t, i)); I.fill(0); for (let j = 0, a = 0; j < A.states.length; a = A.states[j++]) { const b = A.states[j]; if (k > a && k <= b) { const u = (k - a) / (b - a); I[j] = u; if (j) I[j - 1] = 1 - u; } }
    for (const l of A.lashes ?? []) { k < l.at ? l.mesh.position.lerpVectors(l.open, l.half, k / l.at) : l.mesh.position.lerpVectors(l.half, l.shut, (k - l.at) / (1 - l.at)); /* rides on the lid */ l.mesh.quaternion.setFromAxisAngle(l.axis, l.turn * k); l.mesh.scale.setScalar(1 - .5 * k); /* shorter as they fold down, so they stay inside the screen */ } }
}
