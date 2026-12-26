// The painting's light. The figure is the lamp: mint green, with a shaft of blue rising above it. Screens glow, the pile sinks into deep blue, and the wall is hot pink only where it broke.
// Every effect has a switch in `fx`, so each can be timed or compared on its own.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { V, px, hash } from './shapes.js';
import { time } from './motion.js';
import { COLS, ROWS, ON, glyphs, words, writeScreens } from './screens.js';

const LAMP = px(1000, 960, 6.1), SHAFT = V(.62, 0, -7.4); // the middle of the arched figure; the shaft of light above it
const rgb = (c, k = 1) => { const q = new THREE.Color(c); return `vec3(${[q.r, q.g, q.b].map(v => (v * k).toFixed(4)).join()})`; }, v3 = p => `vec3(${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)})`;
const KIND = { wall: 1, case: 2, back: 2, screen: 3, drawn: 3, hand: 4, body: 4, wire: 5, lash: 6 };

// Bristle marks, painted once into a repeating picture instead of being worked out for every pixel: red = streaks, green = soft blotches
const bristles = (() => {
  const W = 512, H = 1024, data = new Uint8Array(W * H * 4), field = (nx, ny, seed) => { const g = Float32Array.from({ length: nx * ny }, (_, i) => hash(i % 977 + seed, Math.floor(i / 977) + seed * 3)), s = t => t * t * (3 - 2 * t);
    return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), at = (i, j) => g[(j % ny) * nx + i % nx]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const long = field(12, 80, 1), thin = field(28, 192, 2), blot = field(16, 16, 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = y / H, i = (y * W + x) * 4; data[i] = 255 * (long(u, v) * .65 + thin(u, v) * .35); data[i + 1] = 255 * blot(u, v); data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t; })();
for (const k of ['standard', 'physical', 'basic']) THREE.ShaderLib[k].uniforms.bristles = { value: bristles };

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `varying vec3 vSeen, vPaint, vPaintN; varying float vWho;
#if defined(KIND) && KIND == 3
attribute float channel; varying float vChannel; varying vec2 vGlass; // only screens carry text
#endif
`;
C.fog_vertex = `vSeen = mvPosition.xyz; vPaint = position; vPaintN = normal; vWho = 0.; // paint sticks to the unmoved shape, so strokes travel with whatever they are on
  #if defined(KIND) && KIND == 3
    vChannel = channel; vGlass = uv;
    #ifdef PILE
      vGlass = position.xy / vec2(.85, .68) + .5;
    #endif
  #endif
  #ifdef USE_INSTANCING
    vPaint += instanceMatrix[3].xyz; vWho = fract(dot(instanceMatrix[3].xyz, vec3(3.71, 5.13, 7.77)));
  #endif`;
C.fog_pars_fragment = `varying vec3 vSeen, vPaint, vPaintN; varying float vWho; uniform sampler2D bristles; uniform float clock;
  float dot1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // One coat of paint: patches of bristle streaks, every patch brushed in its own direction. x = streak, y = how light that patch is
  vec2 coat(vec2 p, vec2 dx, vec2 dy, float size, float seed, float lean){ vec2 w = p + .16 * size * vec2(sin(p.y * 23. + p.x * 7.), sin(p.x * 19. - p.y * 11.)), id = floor(w / size) + seed; float r = dot1(id), a = lean + (r - .5) * 1.7; mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a)); return vec2(textureGrad(bristles, m * p * .5 + r * vec2(7.3, 3.7), m * dx * .5, m * dy * .5).r, dot1(id + 31.7)); }
  float facing3(){ vec3 n = abs(normalize(vPaintN + 1e-5)) + .1 * (dot1(floor(vPaint.xy * 30.)) - .5); return n.z > n.x && n.z > n.y ? 2. : n.y > n.x ? 1. : 0.; } // which way a spot faces, so strokes lie flat on it
  vec2 onPlane(vec3 q, float k){ return k > 1.5 ? q.xy : k > .5 ? q.xz : q.zy; }
  vec2 paint(vec2 p, vec2 dx, vec2 dy, float lean){ vec2 a = coat(p, dx, dy, .34, 0., lean), b = coat(p + 9.1, dx, dy, .21, 5., lean + .5); return mix(a, b, smoothstep(.42, .58, textureGrad(bristles, p * .31, dx * .31, dy * .31).g)); }
  // What the glass mirrors: the glowing figure, the shaft of light, the red wall behind you, and one soft window-shaped glint
  vec3 mirrored(vec3 at, vec3 r){ vec2 to = normalize(${v3(SHAFT)}.xz - at.xz); vec2 g = abs(r.xy - vec2(-.42, .5)) - vec2(.13, .1);
    return ${rgb('#5cffd8', 1.5)} * exp((dot(r, normalize(${v3(LAMP)} - at)) - 1.) * 12.) + ${rgb('#3fa8ff', .8)} * exp((dot(normalize(r.xz + 1e-4), to) - 1.) * 50.) * smoothstep(-.2, .5, r.y)
      + ${rgb('#ff2a5a', .42)} * smoothstep(.25, .6, length(r.xy)) * smoothstep(0., .35, r.z) + ${rgb('#bfe6ff', .5)} * smoothstep(.05, -.03, max(g.x, g.y)) * step(0., r.z); }
  #if defined(KIND) && KIND == 3
  varying float vChannel; varying vec2 vGlass; uniform sampler2D glyphs, words;
  // The letter shown at this spot of the glass, if any
  float letter(){ if (vChannel < .5) return 0.; vec2 grid = vec2(${COLS}., ${ROWS}.), q = (vec2(vGlass.x, 1. - vGlass.y) - .1) / .8 * grid, dx = dFdx(q), dy = dFdy(q), id = floor(q), f = q - id; if (q.x < 0. || q.y < 0. || q.x >= grid.x || q.y >= grid.y) return 0.;
    vec2 d = texelFetch(words, ivec2(id.x, (floor(vChannel + .5) - 1.) * grid.y + id.y), 0).rg; float code = floor(d.r * 255. + .5); if (code < 33.) return 0.; vec2 size = vec2(1. / 16., 1. / 8.); return d.g * textureGrad(glyphs, (vec2(mod(code, 16.), floor(code / 16.)) + clamp(f, .02, .98)) * size, dx * size, dy * size).r; }
  #endif
  // Thin scratches of pale paint: at most one short stroke in each cell
  float scratch(vec2 p, float size, float seed){ vec2 id = floor(p / size), f = fract(p / size) - .5; float r = dot1(id + seed), a = (dot1(id + seed + 3.) > .5 ? 1.5 : .05) + (r - .8) * 1.1; vec2 d = vec2(cos(a), sin(a)), q = f - (vec2(dot1(id + seed + 7.), dot1(id + seed + 11.)) - .5) * .1; float along = dot(q, d), off = abs(dot(q, vec2(-d.y, d.x)) + .025 * sin(along * 5. + r * 6.)); return step(.62, r) * smoothstep(.0045, .0012, off * size) * smoothstep(.46, .1, abs(along)); }
  vec3 worldAt(){ return cameraPosition + vSeen * mat3(viewMatrix); }
  // Light scattered towards the eye by haze around a lamp, all along the line of sight (exact, so solid things cut the glow off at the right depth)
  float halo(vec3 ro, vec3 rd, float far, vec3 at, float soft){ vec3 q = ro - at; float b = dot(q, rd), h = sqrt(max(dot(q, q) - b*b, 0.) + soft); return (atan((far + b) / h) - atan(b / h)) / h * exp(-h * .8); }
  // The same for a tall shaft of light: how near the line of sight passes to its middle, and whether it gets that far
  float shaft(vec3 ro, vec3 rd, float far){ vec2 d = rd.xz, q = ro.xz - ${v3(SHAFT)}.xz; float n = max(length(d), .05), b = -dot(q, d) / (n*n); vec2 near = q + d * b; float y = ro.y + rd.y * b, wide = .5 + .1 * max(0., 1.6 - y), side = dot(near, vec2(-d.y, d.x) / n) / wide;
    float streak = .8 + .2 * sin(side * 6. + 1. + clock * .11) * sin(side * 13.7 + y * .35 - clock * .17); return exp(-side * side * 1.3) * streak * smoothstep(-.7, .7, (far - b) * n) / n * smoothstep(-1.9, .6, y); }`;
C.fog_fragment = `#ifdef FX_FOG
  { float far = length(vSeen); vec3 rd = normalize(worldAt() - cameraPosition), ro = cameraPosition;
    float clear = exp(-pow(max(0., far - 5.6) * .12, 1.25));
    float veil = 1.;
    #if defined(KIND) && KIND == 1
      veil = .2; // the wall stands in front of the haze
    #endif
    vec3 deep = mix(${rgb('#020a26')}, ${rgb('#07306f')}, exp(-pow((rd.x / max(.2, -rd.z) - .085) * 2.6, 2.)) * smoothstep(-.35, .15, rd.y));
    gl_FragColor.rgb = gl_FragColor.rgb * clear + deep * (1. - clear) + ${rgb('#12cf9c')} * .085 * veil * halo(ro, rd, far, ${v3(LAMP)}, .3) + ${rgb('#1c9be0')} * .25 * veil * shaft(ro, rd, far);
    #ifdef FX_BRUSH
      { vec2 s = vec2(rd.x, rd.y) / max(.2, -rd.z); float g = texture2D(bristles, vec2(s.y * .42 + clock * .004, s.x * .62 + .02 * sin(s.y * 5. + clock * .1))).r; gl_FragColor.rgb *= 1. + (1. - clear) * (g - .5) * .7; } // the air is brushed on too, in long upright strokes
    #endif
  }
  #else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, ${rgb('#0a1a44')}, smoothstep(7.5, 25., length(vSeen)));
  #endif`;
C.normal_fragment_maps += `
  #ifdef KIND
    float seenAt = length(vSeen); vec2 brush = vec2(.5);
    #if KIND == 3 && defined(USE_COLOR)
      diffuseColor.rgb *= mix(vec3(.45, .8, 1.7), vec3(1.), smoothstep(.12, .62, vColor.g)); // dark paint on a screen is blue, never grey
    #endif
    #if defined(FX_BRUSH) && KIND < 5
      float side3 = facing3(); vec2 flat2 = onPlane(vPaint, side3), fx2 = onPlane(dFdx(vPaint), side3), fy2 = onPlane(dFdy(vPaint), side3); brush = paint(flat2, fx2, fy2, KIND == 1 ? 1.2 : KIND == 4 ? .9 : .35);
      float fine = smoothstep(.03, .008, length(abs(fx2) + abs(fy2))), much = (KIND == 4 ? .55 : KIND == 3 ? .36 : 1.) * mix(.35, 1., fine), lift = (brush.x - .5) * 1.5 + (brush.y - .5) * .5;
      diffuseColor.rgb *= max(vec3(.12), 1. + lift * much * vec3(1.15, .95, .75)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (brush.y > .5 ? vec3(.75, 1.14, 1.) : vec3(1.2, .88, 1.08)), .7 * much); // neighbouring strokes lean teal or violet
      { vec3 sx = dFdx(vSeen), sy = dFdy(vSeen), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(brush.x), dFdy(brush.x)); dh *= smoothstep(.3, .12, max(abs(dh.x), abs(dh.y))) * step(fwidth(brush.y), .02) * .007 * much * fine * step(fwidth(side3), .01); normal = normalize(abs(det) * normal - sign(det) * (dh.x * a + dh.y * b)); }
      roughnessFactor = clamp(roughnessFactor + (brush.x - .5) * .5, .08, 1.); // thick paint is duller, bare patches shine // ridges left by the bristles
    #endif
  #endif`;
C.opaque_fragment = `#if defined(KIND)
  { vec3 at = worldAt(), eye = normalize(vViewPosition); float facing = saturate(dot(normal, eye)), form = .5 + .5 * dot(normal, normalize((viewMatrix * vec4(-.45, .75, .5, 0.)).xyz)), gap = 1.;
    #if defined(FX_AO) && (KIND == 2 || KIND == 3)
      // the deeper something lies in the pile, the less light finds its way down to it
      float top = -2.62 + .32 * sin(at.x * .7 + at.z * .35) + .25 * sin(at.z * .9 - at.x * .4) + .75 * saturate((abs(at.x) - 2.) / 2.4) * saturate((-at.z - 6.5) / 2.5);
      gap = mix(.1, 1., smoothstep(-.42, .42, at.y - top)); outgoingLight *= gap;
    #endif
    #ifdef FX_GLOW
      #if KIND == 3
        float tube = 1. + .07 * sin(vPaint.y * 210.) * smoothstep(.012, .003, fwidth(vPaint.y)) + .16 * smoothstep(.12, 0., abs(fract(vPaint.y * .4 - clock * .07 + vWho) - .5)); // faint scan lines and a slow rolling band
        #ifdef PILE
          { float who = vWho; tube *= .82 + .3 * sin(clock * (.5 + who) + who * 40.); }
        #endif
        outgoingLight += tube * diffuseColor.rgb * mix(${rgb('#289cf2', .5)}, ${rgb('#2fe6bc', .56)}, exp(-length(at - ${v3(LAMP)}) * .55)) * (.1 + 2.1 * form * form * form * form) * mix(1., gap, .8);
        if (vChannel > .5) { float ink = letter(); outgoingLight *= .13; // a set showing text is darker, so the letters stand out
          #ifdef PILE
            outgoingLight += ink * mix(${rgb('#58ffd2', .8)}, ${rgb('#ff6a9c', .9)}, step(.8, vWho)) * gap;
          #else
            outgoingLight += ink * ${rgb('#a8fff0', 1.5)} * (.9 + .1 * tube);
          #endif
        }
        { float ndv = saturate(dot(nonPerturbedNormal, eye)); vec3 r = reflect(-eye, normalize(mix(nonPerturbedNormal, normal, .25))) * mat3(viewMatrix); outgoingLight += mirrored(at, r) * (.07 + .93 * pow(1. - ndv, 4.)) * gap * (.75 + .5 * brush.x); }
      #elif KIND == 4
        // Light soaks in: it comes out deep teal where the body is thick, warm rose where it is thin or where light turns to shade
        float thin = vColor.a; vec3 toHigh = normalize((viewMatrix * vec4(.62, 2., -7.6, 1.)).xyz - vSeen), toLamp = normalize((viewMatrix * vec4(${v3(LAMP)}, 1.)).xyz - vSeen);
        float through = pow(saturate(dot(eye, -normalize(toHigh + normal * .4))), 2.) + .7 * pow(saturate(dot(eye, -normalize(toLamp + normal * .5))), 2.), turn = exp(-pow((form - .46) * 5.5, 2.));
        outgoingLight += diffuseColor.rgb * mix(${rgb('#0f8f9e', .5)}, ${rgb('#7dffe2', .95)}, smoothstep(.35, 1., form)) * (.03 + .36 * form * form * form);
        outgoingLight += ${rgb('#ff5f70')} * (thin * (.14 + .8 * through) + .16 * turn) + ${rgb('#6fffe0', .35)} * through * (1. - thin);
      #elif KIND == 5
        outgoingLight += ${rgb('#8ff5ea', 1.1)} * exp(-pow(length(at.xz - ${v3(LAMP)}.xz) * .85, 2.));
      #endif
    #endif
    #if KIND == 1 && defined(FX_BRUSH)
      { vec2 p = onPlane(vPaint, facing3()); float s = max(max(scratch(p, .42, 0.), scratch(p + .19, .33, 40.)), .7 * scratch(p + .07, .22, 80.)); outgoingLight += ${rgb('#ff8fa0')} * s * (.1 + .8 * smoothstep(.015, .3, vColor.r)); }
    #endif
    #ifdef FX_RIM
      float edge = pow(1. - facing, KIND == 4 ? 2.2 : 3.);
      #if KIND == 1
        outgoingLight += ${rgb('#ff3f7a')} * edge * vColor * 1.6 + vColor * vec3(.5, .42, .8) * (.35 + .65 * form);
      #elif KIND == 4
        outgoingLight += ${rgb('#a8ffe6')} * edge * .9;
      #elif KIND < 4
        outgoingLight += mix(${rgb('#1f6cff')}, ${rgb('#38ffd0')}, exp(-length(at - ${v3(LAMP)}) * .7)) * edge * .7 * gap;
        { vec2 out2 = at.xy / max(1., -at.z) * vec2(1., 1.15); float by = smoothstep(.42, .72, length(out2)) * exp(-max(0., -at.z - 5.) * .8); outgoingLight += (diffuseColor.rgb * .25 + .05) * ${rgb('#ff2450')} * by * saturate(dot(normal, normalize((viewMatrix * vec4(normalize(out2), .7, 0.)).xyz))) * 1.6; } // the glowing red edge lights whatever hangs near it
      #endif
    #endif
  }
  #endif
  ` + C.opaque_fragment;
// The picture's spare channel carries one number per spot, made from its angle and distance. Wherever that number jumps there is an edge to draw.
C.fog_fragment += `
  #ifdef KIND
    { float d = length(vSeen); gl_FragColor.a = (2. + dot(nonPerturbedNormal, vec3(.62, .4, .25)) * (KIND == 1 || KIND == 4 ? .12 : .42) + log2(d) * 4.) * exp(-pow(max(0., d - 5.8) * .3, 1.5))
      #ifdef PILE
        * .36
      #endif
      ; }
  #else
    gl_FragColor.a = 0.;
  #endif`;

// Bloom: keep the bright parts, shrink them step by step, then add the steps back together from small to large. Each step is tiny, so it costs almost nothing.
const screenVertex = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const Shrink = { uniforms: { from: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } }, vertexShader: screenVertex, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D from; uniform vec2 px; uniform float cut; varying vec2 at; vec3 g(float x, float y){ return min(texture2D(from, at + px * vec2(x, y)).rgb, vec3(8.)); }
  void main(){ vec3 c = (g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) * .25; if (cut > 0.) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut + .7, m); } gl_FragColor = vec4(c, 1.); }` };
const Spread = { uniforms: { from: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: screenVertex, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  fragmentShader: `uniform sampler2D from; uniform vec2 px; varying vec2 at; vec3 g(float x, float y){ return texture2D(from, at + px * vec2(x, y)).rgb; }
  void main(){ gl_FragColor = vec4((g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.) + 2. * (g(0., -1.) + g(0., 1.) + g(-1., 0.) + g(1., 0.)) + 4. * g(0., 0.)) / 16. * .8, 1.); }` };

const Finish = { uniforms: { tDiffuse: { value: null }, tGlow: { value: null }, bloom: { value: .16 }, grade: { value: 1 }, exposure: { value: 1.15 }, aces: { value: .7 }, px: { value: new THREE.Vector2() }, line: { value: .8 }, brush: { value: 1 } },
  vertexShader: screenVertex, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D tDiffuse, tGlow; uniform float grade, exposure, aces, bloom, line, brush; uniform vec2 px; varying vec2 at;
  vec3 film(vec3 x){ return clamp(x * (2.51*x + .03) / (x * (2.43*x + .59) + .14), 0., 1.); }
  vec3 gentle(vec3 x){ float m = max(x.r, max(x.g, x.b)), k = .55; if (m > k) { float n = k + (1. - k) * (1. - exp(-(m - k) / (1. - k))); x *= n / m; x = mix(x, vec3(n), .5 * smoothstep(1., 5., m)); } return x; } // bright colours keep their hue instead of bleaching
  float dot1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float grain(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(dot1(i), dot1(i + vec2(1., 0.)), f.x), mix(dot1(i + vec2(0., 1.)), dot1(i + 1.), f.x), f.y); }
  float jump(vec2 p, vec2 d){ float m = texture2D(tDiffuse, p).a; return max(abs(texture2D(tDiffuse, p + vec2(d.x, 0.)).a + texture2D(tDiffuse, p - vec2(d.x, 0.)).a - 2. * m), abs(texture2D(tDiffuse, p + vec2(0., d.y)).a + texture2D(tDiffuse, p - vec2(0., d.y)).a - 2. * m)); }
  void main(){ float unit = 1. / (px.y * 1000.); vec2 on = at / px / unit, shake = vec2(grain(on * .026), grain(on * .026 + 40.)) - .5; // measured in thousandths of the picture's height, so it looks alike at any size
    vec2 p = at + brush * shake * px * unit * 2.4; vec3 c = texture2D(tDiffuse, p).rgb;
    if (line > 0.) { float press = grain(on * .021 + 9.), e = jump(at + shake * px * unit * 3.6, px * unit * mix(.7, 1.5, press)), l = dot(c, vec3(.3, .5, .2)); e = smoothstep(.12, .34, e) * smoothstep(.12, .6, press) * (.7 + .3 * grain(on * .5));
      c += line * e * (c.r > c.b * 1.1 ? vec3(1., .3, .34) * (.12 + 1.1 * l) : mix(vec3(.12, .5, .85), vec3(.5, 1., .92), smoothstep(.02, .3, l)) * (.22 + .9 * l)); }
    c += texture2D(tGlow, at).rgb * bloom;
    if (grade > .5) { c *= exposure; c = mix(gentle(c), film(c), aces); float l = dot(c, vec3(.2126, .7152, .0722)); vec2 v = at - .5; c *= 1. - .55 * smoothstep(.22, .8, length(v * vec2(1., .95))); c = max(vec3(0.), mix(vec3(l), c, 1.12)); c += vec3(.0008, .0016, .006) * (1. - l); }
    c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1./2.4)) - .055, step(.0031308, c));
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; // breaks up banding in the haze
    gl_FragColor = vec4(c, 1.); }` };

// Extras drawn as pure light: they add to the picture but leave its spare channel (used for outlines) alone
const added = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false };
function dust(n = 620) { // specks drifting through the light; the few close to the eye are large and soft
  const pos = new Float32Array(n * 3), who = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const near = i % 9 === 0, z = near ? -(1.6 + 2.6 * hash(i, 1)) : -(4.5 + 6 * hash(i, 1) ** 1.2), w = -z * (near ? .5 : .75); pos.set([(hash(i, 2) - .5) * 2 * w + .2, (hash(i, 3) - .5) * 1.7 * w, z], i * 3); who.set([hash(i, 4), hash(i, 5), hash(i, 6)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('who', new THREE.BufferAttribute(who, 3));
  const m = new THREE.ShaderMaterial({ ...added, uniforms: { clock: time, tall: { value: 1000 } },
    vertexShader: `attribute vec3 who; uniform float clock, tall; varying vec3 tint; varying float soft;
      void main(){ vec3 p = position; float t = clock * (.5 + who.x); p += vec3(sin(t * .23 + who.y * 40.) * .35, mod(t * .035 + who.z * 2., 2.) - 1. + .1 * sin(t * .4 + who.x * 20.), cos(t * .19 + who.z * 30.) * .3);
        vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float d = -v.z, toFigure = distance(p, ${v3(LAMP)}), toShaft = length(p.xz - ${v3(SHAFT)}.xz) + max(0., -.6 - p.y) * 2.;
        soft = smoothstep(4.2, 2., d); gl_PointSize = clamp((.009 + .014 * who.y * who.y) * tall / d * mix(1., 2.6, soft), 1.5, 60.);
        float life = mod(t * .035 + who.z * 2., 2.) * .5; life = smoothstep(0., .15, life) * smoothstep(1., .85, life);
        tint = 1.9 * (${rgb('#7dffdc')} * 1.3 * exp(-toFigure * .9) + ${rgb('#58b4ff')} * .9 * exp(-toShaft * toShaft * 1.4) + ${rgb('#3c7fd8')} * .1) * (.45 + .55 * sin(t * 1.3 + who.x * 50.)) * life * mix(1., .16, soft) * smoothstep(.5, 1.4, d); }`,
    fragmentShader: `varying vec3 tint; varying float soft; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint * mix(exp(-d * d * 5.) * smoothstep(1., .7, d), smoothstep(1., .75, d) * (.6 + .4 * d), soft), 0.); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; return p; }
// A soft beam in front of a lit screen, fading as it spreads
const beamStuff = new THREE.ShaderMaterial({ ...added, side: THREE.DoubleSide, uniforms: { clock: time },
  vertexShader: 'varying vec3 seen, n; varying vec2 at; void main(){ at = uv; vec4 v = modelViewMatrix * vec4(position, 1.); seen = v.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * v; }',
  fragmentShader: `uniform float clock; varying vec3 seen, n; varying vec2 at; void main(){ float face = abs(dot(normalize(n), normalize(seen))), fade = pow(clamp(1. - at.y, 0., 1.), 1.7) * smoothstep(0., .06, at.y); gl_FragColor = vec4(${rgb('#4fd2ff', .2)} * smoothstep(.05, .75, face) * fade * (.85 + .15 * sin(at.x * 44. + clock * .3) * sin(at.x * 101. - clock * .2)), 0.); }` });
function beam(tv, long) { tv.glass.geometry.computeBoundingBox(); const { min, max } = tv.glass.geometry.boundingBox, w = (max.x - min.x) / 2, h = (max.y - min.y) / 2, g = new THREE.CylinderGeometry(1.75, .82, long, 40, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, long / 2 + .02); g.scale(w, h, 1); g.translate((min.x + max.x) / 2, (min.y + max.y) / 2, 0);
  const m = new THREE.Mesh(g, beamStuff); m.renderOrder = 5; m.castShadow = m.receiveShadow = false; tv.g.add(m); return m; }

export function lightScene(renderer, scene, camera, made) {
  const fx = { shadow: true, glow: true, bloom: true, rim: true, fog: true, ao: true, grade: true, brush: true, line: true, dust: true }, mats = new Set();
  scene.background = null; scene.fog = new THREE.Fog('#000', 1, 100);
  const dark = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 16), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide })); dark.frustumCulled = false; dark.renderOrder = 3; scene.add(dark);
  for (const name in ON) { const g = made[name].glass.geometry; g.setAttribute('channel', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ON[name]), 1)); }
  scene.traverse(o => { if (o.isInstancedMesh && o.material.name === 'screen' && o.castShadow) o.geometry.setAttribute('channel', new THREE.InstancedBufferAttribute(Float32Array.from({ length: o.count }, (_, i) => hash(i, 91) < .4 ? 9 + Math.floor(8 * hash(i, 92)) : 0), 1)); }); // two in five of the nearer sets in the pile
  writeScreens(0);
  const specks = dust(), beams = [['topEye', 1.3], ['midEye', 1.2], ['closedEye', 1.2], ['topLips', 1.3], ['rightEye', 1.3], ['cornerBlank', 1.1], ['lowBlank', 1]].filter(([n]) => made[n]).map(([n, long]) => beam(made[n], long)); scene.add(specks);
  const piles = new Map(); scene.traverse(o => { if (o.isInstancedMesh) { const m = o.material; if (!piles.has(m)) { const q = m.clone(); q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey; q.defines = { ...q.defines, PILE: 1 }; q.side = THREE.BackSide; /* these are wound the other way round */ piles.set(m, q); } o.material = piles.get(m); } }); // the pile gets fainter outlines
  scene.traverse(o => { if (o.material) { if (o.isInstancedMesh) o.renderOrder = 1; else if (o.material.name === 'back') o.renderOrder = 2; else if (o.material.name === 'wall') o.renderOrder = -1; // near things first, so hidden ones cost nothing
    mats.add(o.material); const k = KIND[o.material.name]; if (k > 1 && o.material.name !== 'back' && !o.isInstancedMesh) o.material.side = THREE.FrontSide; /* solid things: skip the faces turned away */ if (k) (o.material.defines ??= {}).KIND = k; } });
  for (const m of mats) if (!m.isShaderMaterial) { const before = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = function (s, r) { before.call(this, s, r); s.uniforms.clock = time; s.uniforms.glyphs = { value: glyphs }; s.uniforms.words = { value: words }; }; if (Object.hasOwn(m, 'customProgramCacheKey')) m.customProgramCacheKey = key; }
  const sky = new THREE.HemisphereLight('#1f4fc0', '#0a0f48', .42), key = new THREE.DirectionalLight('#6fa6ff', 1.05); scene.add(sky, key, key.target);
  key.position.set(-4, 5.5, 1); key.target.position.set(.4, -.4, -6.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .025;
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: .5, far: 18 });
  const lamp = new THREE.PointLight('#2ff0d8', 2.6, 7, 1.7), high = new THREE.PointLight('#2f9dff', 4.5, 9, 1.6); lamp.position.copy(LAMP).add(V(0, .15, .75)); high.position.set(.62, 2, -6.6); scene.add(lamp, high);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), steps = [4, 8, 16, 32, 64].map(k => ({ k, t: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }) }));
  const [shrink, spread, finish] = [Shrink, Spread, Finish].map(d => new FullScreenQuad(new THREE.ShaderMaterial(d))), pass = (quad, from, to) => { const u = quad.material.uniforms; if (u.from) { u.from.value = from.texture; u.px.value.set((quad === shrink ? .5 : 1) / from.width, (quad === shrink ? .5 : 1) / from.height); } renderer.setRenderTarget(to); quad.render(renderer); };
  const strength = Finish.uniforms.bloom.value; finish.material.uniforms.tDiffuse.value = target.texture; finish.material.uniforms.tGlow.value = steps[0].t.texture;
  function draw() { renderer.setRenderTarget(target); renderer.autoClear = true; renderer.render(scene, camera); renderer.autoClear = false;
    if (fx.bloom) { steps.forEach(({ t }, i) => { shrink.material.uniforms.cut.value = i ? 0 : .6; pass(shrink, i ? steps[i - 1].t : target, t); }); for (let i = steps.length - 1; i > 0; i--) pass(spread, steps[i].t, steps[i - 1].t); }
    pass(finish, null, null); }
  function effects(change = {}) { Object.assign(fx, change);
    renderer.shadowMap.type = fx.shadow ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; key.shadow.radius = fx.shadow ? 4.5 : 1; finish.material.uniforms.bloom.value = fx.bloom ? strength : 0; finish.material.uniforms.grade.value = +fx.grade; finish.material.uniforms.line.value = fx.line ? .8 : 0; finish.material.uniforms.brush.value = +fx.brush; lamp.visible = high.visible = fx.glow; specks.visible = fx.dust; for (const b of beams) b.visible = fx.dust;
    for (const m of mats) { m.defines ??= {}; for (const k of ['glow', 'rim', 'fog', 'ao', 'brush']) fx[k] ? m.defines['FX_' + k.toUpperCase()] = 1 : delete m.defines['FX_' + k.toUpperCase()]; m.needsUpdate = true; } return fx; }
  effects();
  return { fx: effects, finish: finish.material, lamp, high, sky, key, draw, size: (w, h, r) => { target.setSize(Math.round(w * r), Math.round(h * r)); finish.material.uniforms.px.value.set(1 / target.width, 1 / target.height); specks.material.uniforms.tall.value = target.height; for (const { k, t } of steps) t.setSize(Math.max(1, Math.round(w * r / k)), Math.max(1, Math.round(h * r / k))); }, breathe: t => { writeScreens(t); lamp.intensity = 2.6 * (1 + .07 * Math.sin(t * 1.35)); } };
}
