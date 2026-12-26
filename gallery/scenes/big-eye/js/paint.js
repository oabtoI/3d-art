import * as THREE from 'three';
import { U } from './detail.js';
import { flapping } from './flap.js';

// each clay grey and the colour it takes from the painting
export const PAINT = {
  // creature
  '#9b8f8a': '#d9601c', '#aea29b': '#b3263e', '#6f6668': '#3c0a18', '#887d7e': '#e0952a', '#c9c6bd': '#3fa9ab', '#mint': '#bfe6c4', '#e6f4f0': '#d8ece6', '#dedbd1': '#e4d9da', '#dedbd2': '#f3e2a0', '#6f7f80': '#127a74', '#26272b': '#020b0e',
  '#7d6f74': '#4a0c1e', '#8a7678': '#7c1a2a', '#b58f7c': '#e2661a', '#a8987a': '#b3851c', '#98706c': '#c23a5a', '#8f9486': '#76903c', '#b2a199': '#d8432c',
  // beds and ruins
  '#ded8c6': '#f0d58e', '#d3cbb4': '#e8ac48', '#b9b3aa': '#cbb29a', '#cfc8bb': '#a88e94', '#978489': '#84465c', '#a89c98': '#7c5068', '#6a666d': '#342a3e', '#66626a': '#423450', '#56525b': '#2c223e',
  '#8d857e': '#8c6e68', '#8e8689': '#6e485c', '#8a8086': '#a87e70', '#8f8983': '#66494f', '#98918c': '#8a6a74', '#80767c': '#63324c', '#8b8178': '#70484a', '#a39a8d': '#866058', '#75707a': '#3c3c60', '#96858a': '#742c42',
  '#a39a90': '#96785e', '#8c5f64': '#8e1228', '#8a7f86': '#604660', '#a59aa0': '#98748c', '#222228': '#0c060e', '#ffffff': '#ffffff',
  '#8b8286': '#664458', '#9a918c': '#805a58', '#948a80': '#7e5a48', '#b0a9a0': '#98766c', '#a9a293': '#967458', '#7c7178': '#523248',
  '#77706b': '#3a2a30', '#6f696b': '#4c3044', '#7d7674': '#5e405c', '#625e64': '#342238', '#4d4950': '#22111f', '#46434a': '#100811',
  // cave
  '#77717b': '#4e3248', '#69636d': '#3c223e', '#757079': '#482a46', '#645f68': '#321c3a', '#6a656d': '#3a223e', '#8a848d': '#5c3e58', '#746e78': '#482c44', '#77707a': '#4c2446',
};

// lines of loose text for the pages collaged into the wings
function pages() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#000'; g.font = '34px Georgia, serif';
  const lines = ['the night kept its eyes open', '“Anyway,” she said softly, “it', 'was only a dream about beds.”', 'Nobody in the house could sleep', 'while something watched them.', '“But you saw it too?” he asked.', 'A little pink light fell past', 'the window, and then another.', 'She counted every one of them', 'until the morning forgot her.'];
  for (let y = 0; y < 24; y++) g.fillText(`${lines[y % 10]}  ${lines[(y + 3) % 10]}`, -(y % 4) * 90, 40 + y * 43);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const book = { value: pages() };

const NOISE = `
  float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// colours, patterns and finishes for each part of the model, keyed by the clay grey it replaces
const C = new THREE.Vector2(-.29, 7.9); // where the wings meet, in the world
const wing = (mid, far, plume) => `
  vec2 q = vP.xy - vec2(${C.x.toFixed(2)}, ${C.y.toFixed(2)});
  float d = length(q) + 1.3 * (vn(vP * .6) - .5), a = atan(q.y, q.x) + .22 * (vn(vP * .45 + 4.) - .5);
  vec3 c = mix(vec3(1., .74, .3), ${mid}, smoothstep(.8, 3.4, d));
  c = mix(c, ${far}, smoothstep(3.8, 7.5, d));
  c = mix(c, ${plume}, smoothstep(.52, .7, vn(vP * .42 + 11.)));
  // collaged book pages showing through the thinner paint
  float page = smoothstep(.56, .64, vn(vP * .38 + 3.)), ink = 1. - texture2D(book, vP.xy * .17).r;
  c = mix(c, mix(vec3(.85, .3, .32), vec3(.9, .46, .12), step(.5, vn(vP * .2))), page * .75);
  c = mix(c, vec3(.05, .004, .01), ink * page * .8);
  // painted veins fanning out from the body, with a pale stroke beside each
  float fan = a * 6.5 + .9 * vn(vec3(d * .5, a * 2., 1.)), v1 = abs(fract(fan) - .5), v2 = abs(fract(fan * 3. + d * .45) - .5);
  float lines = smoothstep(.1, .02, v1) + .45 * smoothstep(.07, .02, v2) * smoothstep(.42, .1, v1) * smoothstep(3., 6., d);
  c = mix(c, vec3(1., .66, .34), smoothstep(.14, .02, abs(v1 - .2)) * .6 * (1. - page));
  c = mix(c, vec3(.06, .003, .012), clamp(lines, 0., 1.) * smoothstep(.7, 1.8, d));
  diffuseColor.rgb = c;`;

const KIND = {
  '#9b8f8a': wing('vec3(.82, .17, .006)', 'vec3(.36, .012, .03)', 'vec3(.9, .34, .008)'),
  '#aea29b': wing('vec3(.66, .03, .075)', 'vec3(.22, .006, .05)', 'vec3(.85, .12, .16)'),
  // bloodshot whites, redder towards the lids
  '#dedbd1': `float r = length(vP.xy), a = atan(vP.y, vP.x) + .12 * vn(vP * 7.);
    float vein = pow(1. - abs(vn(vec3(a * 9., r * 4., 1.)) - .5) * 2., 8.) + .8 * pow(1. - abs(vn(vec3(a * 23., r * 9., 4.)) - .5) * 2., 10.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6, .2, .26), smoothstep(.5, .95, r));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38, .004, .02), clamp(vein * smoothstep(.45, .85, r) + .8 * smoothstep(.86, 1., r), 0., 1.));`,
  // irises: dark rim, streaked teal, a bright crescent along the bottom
  '#6f7f80': `float r = length(vP.xz) / .523, a = atan(vP.z, vP.x);
    float fibre = vn(vec3(a * 16., r * 3., 2.)) + .5 * vn(vec3(a * 41., r * 6., 5.));
    vec3 c = mix(vec3(.0, .035, .06), vec3(.0, .22, .24), smoothstep(.3, .65, r)) * (.45 + .8 * fibre);
    c += vec3(.05, .6, .72) * smoothstep(.15, .9, vP.z / .523) * smoothstep(.95, .62, r) * smoothstep(.35, .6, r);
    c += vec3(.35, .3, .02) * smoothstep(.6, .46, r) * smoothstep(.34, .46, r);
    diffuseColor.rgb = mix(c, vec3(.0, .012, .02), smoothstep(.82, 1., r));`,
  // teal lids with a lighter edge
  '#c9c6bd': `diffuseColor.rgb = mix(vec3(.012, .13, .2), vec3(.05, .36, .36), smoothstep(.3, .7, vn(vP * 1.4)));`,
  // ringed body and jointed legs
  '#b58f7c': `float across = clamp(vP.z / .42, -1., 1.), round = atan(vP.y, vP.x);
    vec3 c = mix(vec3(.62, .13, .004), vec3(.9, .3, .006), 1. - across * across);
    c = mix(c, vec3(1., .58, .08), smoothstep(.34, .08, abs(across - .35)) * .7);
    diffuseColor.rgb = c * (.94 + .12 * vn(vec3(round * 2., across * 9., 2.)));`,
  '#a8987a': `diffuseColor.rgb = mix(vec3(.5, .24, .006), vec3(.66, .4, .012), smoothstep(.3, .7, vn(vP * .9)));
    diffuseColor.rgb = mix(vec3(.11, .035, .004), diffuseColor.rgb, smoothstep(2.6, 4.9, vP.y));`,
  // the veined leaf, and the long red petal beside the bulb
  '#8f9486': `vec2 q = vP.xy - vec2(.9, 8.2); float rib = abs(fract(q.x * 1.6 - abs(q.y) * 1.1 + .3 * vn(vP * 2.)) - .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .6, .22), smoothstep(.45, .7, vn(vP * 1.8))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .82, .5), smoothstep(.12, .02, rib));`,
  '#b2a199': wing('vec3(.75, .1, .02)', 'vec3(.38, .01, .05)', 'vec3(.9, .36, .05)'),
  // checked blankets
  '#978489': `vec2 k = step(vec2(.84), fract(vP.xz * 2.6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .012, .04), max(k.x, k.y));`,
  '#a89c98': `vec2 k = step(vec2(.84), fract(vP.xz * 2.6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .05, .09), max(k.x, k.y));`,
};

// finish per family: roughness, how glossy the smooth patches get, noise size, bump depth, light let through
const FINISH = {
  wing: { rough: .62, shine: .35, scale: .55, bump: .7, thin: .9, env: .35 },
  body: { rough: .5, shine: .3, scale: .9, bump: .25, thin: .2, env: .4 },
  chitin: { rough: .2, shine: .6, scale: 1.4, bump: .2, thin: .12, env: .9 },
  lid: { rough: .62, shine: .3, scale: 1.2, bump: .5, thin: .6, env: .3 },
  wet: { rough: .09, shine: .2, scale: .9, bump: .05, thin: .25, env: 1.1 },
  shell: { rough: .42, shine: .8, scale: .9, bump: .6, thin: .6, env: .7 },
  cloth: { rough: .9, shine: .1, scale: 1.1, bump: .8, thin: .25, env: .2 },
  wood: { rough: .7, shine: .35, scale: .8, bump: .9, thin: 0, env: .25 },
  rock: { rough: .95, shine: .15, scale: .32, bump: 1.6, thin: 0, env: .15 },
};
const family = {};
const set = (name, list) => { for (const k of list.split(' ')) family[k] = name; };
set('wing', '#9b8f8a #aea29b #7d6f74 #8a7678 #887d7e #8f9486 #b2a199 #6f6668');
set('wet', '#dedbd1 #6f7f80 #26272b #ffffff');
set('body', '#b58f7c');
set('chitin', '#a8987a #98706c');
set('lid', '#c9c6bd #mint');
set('shell', '#e6f4f0 #dedbd2');
set('cloth', '#ded8c6 #d3cbb4 #cfc8bb #978489 #a89c98 #8b8178 #80767c #a39a8d #75707a #96858a #98918c #66626a #56525b #8a8086 #8e8689 #8b8286 #9a918c #948a80 #b0a9a0 #a9a293 #7c7178 #8a7f86 #a59aa0 #8c5f64');
set('wood', '#b9b3aa #6a666d #8d857e #8f8983 #a39a90 #77706b');

const glsl = v => v.toFixed(3);
export function brushed(material, key = '') {
  const f = FINISH[family[key] ?? 'rock'];
  material.roughness = f.rough; material.envMapIntensity = f.env;
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { book });
    flapping(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP, vLN, vWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vP = position; vLN = normal; vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; vP = wp4.xyz;
        #endif
        vWP = (modelMatrix * wp4).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vP, vLN, vWP; uniform float uTime; uniform vec3 uBulb, uAim; uniform sampler2D tDetail, tCaustic, book;
        ${NOISE}
        vec3 gB; vec4 tX, tY, tZ;
        vec4 tri(vec3 p){ tX = texture2D(tDetail, p.zy); tY = texture2D(tDetail, p.xz); tZ = texture2D(tDetail, p.xy); return tX * gB.x + tY * gB.y + tZ * gB.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { ${KIND[key] ?? ''} }
        gB = pow(abs(normalize(vLN)), vec3(4.)); gB /= gB.x + gB.y + gB.z + 1e-5;
        vec4 det = tri(vP * ${glsl(f.scale)} * .55 + .13); float big = tri(vP * .09).b;
        // procedural noise: patches of warmer and cooler paint, and fine mottling
        ${['body', 'chitin', 'lid'].includes(family[key]) ? '' : 'diffuseColor.rgb *= mix(vec3(1.16, .94, .86), vec3(.82, .9, 1.2), smoothstep(.36, .7, det.b * .45 + big * .6));'}
        diffuseColor.rgb *= ${family[key] === 'wet' || ['body', 'chitin', 'lid'].includes(family[key]) ? '.95 + .1' : '.62 + .76'} * det.b;`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = clamp(mix(roughness * 1.1, roughness * .35, ${glsl(f.shine)} * smoothstep(.75, .2, det.a)), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', `
        { vec3 dn = vec3(0.); tri(vP * ${glsl(f.scale)});
          dn += vec3(0., tX.y - .5, tX.x - .5) * gB.x + vec3(tY.x - .5, 0., tY.y - .5) * gB.y + vec3(tZ.x - .5, tZ.y - .5, 0.) * gB.z;
          tri(vP * ${glsl(f.scale)} * 3.7);
          dn += .45 * (vec3(0., tX.y - .5, tX.x - .5) * gB.x + vec3(tY.x - .5, 0., tY.y - .5) * gB.y + vec3(tZ.x - .5, tZ.y - .5, 0.) * gB.z);
          normal = normalize(normal + (viewMatrix * vec4(dn, 0.)).xyz * ${glsl(f.bump)}); }`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        { // subsurface scattering: light from the moon side and from the bulb leaks through thin flesh
          vec3 tint = diffuseColor.rgb * vec3(1.3, .85, .72);
          #if NUM_DIR_LIGHTS > 0
            float back = max(-dot(normal, directLight.direction), 0.), wrap = max((dot(normal, directLight.direction) + .6) / 1.6, 0.) - max(dot(normal, directLight.direction), 0.);
            reflectedLight.directDiffuse += ${glsl(f.thin)} * directionalLights[0].color * tint * (back * .25 + wrap * .45) * RECIPROCAL_PI;
          #endif
          reflectedLight.directDiffuse += ${glsl(f.thin)} * vec3(1., .5, .66) * tint * exp(-distance(vWP, uBulb) * .42) * .9;
        }`)
      .replace('#include <opaque_fragment>', `
        { vec3 V = normalize(cameraPosition - vWP), WN = inverseTransformDirection(normal, viewMatrix);
          // Fresnel rim: pink from the cave behind, cool from the moon above
          float fr = pow(1. - clamp(abs(dot(V, WN)), 0., 1.), 3.5);
          outgoingLight += fr * mix(vec3(.9, .25, .5), vec3(.4, .7, 1.), smoothstep(-.1, .8, WN.y)) * ${family[key] === 'rock' || ['body', 'chitin', 'lid'].includes(family[key]) ? '.09' : '.3'} * (.35 + diffuseColor.rgb);
          // caustics: the glass bulb gathers its light into moving lines on whatever lies below it
          vec3 to = vWP - uBulb; float far = length(to); to /= far;
          float cone = smoothstep(.86, .97, dot(to, uAim)) * smoothstep(1.6, 3.5, far);
          if (cone > 0. && ${['body', 'chitin', 'lid'].includes(family[key]) ? 'false' : 'true'}) { vec2 uv = vec2(dot(to, normalize(cross(uAim, vec3(0., 0., 1.)))), dot(to, normalize(cross(uAim, cross(uAim, vec3(0., 0., 1.)))))) * 2.4;
            float c = min(texture2D(tCaustic, uv + uTime * vec2(.012, .02)).r, texture2D(tCaustic, uv * 1.25 - uTime * vec2(.017, .01) + .37).r);
            outgoingLight += cone * pow(c, 1.5) * 5. * diffuseColor.rgb * vec3(1., .82, .7) * max(dot(WN, -to) + .25, 0.); }
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'proc ' + (KIND[key] ? key : '') + (family[key] ?? 'rock');
  return material;
}
