// The sound of each artwork, made live from tones and noise, so there are no audio files to load.
// A scene has steady layers that never stop, and small events that come at random.
const rnd = (a, b) => a + Math.random() * (b - a);
function noises(c) { // four seconds each of hiss (white) and rumble (brown), looped without a click
  const n = c.sampleRate * 4, make = fill => { const b = c.createBuffer(1, n, c.sampleRate); fill(b.getChannelData(0)); return b; };
  return { hiss: make(d => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }),
    rumble: make(d => { let v = 0; const lap = c.sampleRate / 2, head = new Float32Array(lap); for (let i = 0; i < n + lap; i++) { v = (v + .02 * (Math.random() * 2 - 1)) / 1.02; if (i < lap) head[i] = v * 3.5; else d[i - lap] = v * 3.5; }
      for (let i = 0; i < lap; i++) { const k = i / lap; d[n - lap + i] = d[n - lap + i] * Math.sqrt(1 - k) + head[i] * Math.sqrt(k); } }) };
}
export function scene(name, c, out) {
  const steady = [], noise = noises(c), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, side = (p, to) => { const s = c.createStereoPanner(); s.pan.value = p; s.connect(to); return s; };
  // an echoing space, made from fading noise
  const cave = c.createConvolver(), len = c.sampleRate * 2.4, room = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = room.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; } cave.buffer = room; cave.connect(gain(.7, out));
  const filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const hold = (type, f, v, to) => { const g = gain(v, to), o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(g); o.start(); steady.push(o); return g; };
  const bed = (kind, to) => { const s = c.createBufferSource(); s.buffer = noise[kind]; s.loop = true; s.connect(to); s.start(0, rnd(0, 3)); steady.push(s); };
  const sway = (rate, depth, param) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); steady.push(o); };
  const shape = (t, long, v, soft, to) => { const g = c.createGain(), p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + long * soft); p.exponentialRampToValueAtTime(v * .001, t + long); g.connect(to); return g; };
  const note = (t, f, f2, long, v, to, soft = .08) => { const o = c.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + long); o.connect(shape(t, long, v, soft, to)); o.start(t); o.stop(t + long + .02); };
  const puff = (t, long, v, type, f, to, soft = .1, kind = 'hiss') => { const s = c.createBufferSource(); s.buffer = noise[kind]; s.connect(filter(type, f, .8, shape(t, long, v, soft, to))); s.start(t, rnd(0, 3), long + .02); };
  const both = to => { const g = gain(1, to); g.connect(cave); return g; }; // heard directly and as an echo
  let events = [], mix = () => {};
  if (name === 'eyes') { // a cave of old televisions: mains hum, static, channels flipping, words being typed
    hold('sine', 60, .06, out); hold('sine', 120, .05, out); hold('sawtooth', 120, .045, filter('lowpass', 700, .7, out)); hold('sine', 55, .06, out); hold('sine', 82.8, .03, out);
    const fizz = gain(.036, out); bed('hiss', filter('bandpass', 2800, .5, fizz)); sway(.11, .014, fizz.gain); sway(.37, .008, fizz.gain);
    const left = side(-.5, both(out)), right = side(.5, both(out)), any = () => Math.random() < .5 ? left : right;
    events = [[3.2, t => { const to = any(); for (let i = 0, n = rnd(1, 4); i < n; i++) puff(t + i * rnd(.06, .16), rnd(.04, .22), rnd(.09, .2), 'bandpass', rnd(1400, 4600), to, .02); }],
      [3.8, t => { const to = any(); for (let i = 0, n = rnd(6, 18); i < n; i++) puff(t += rnd(.05, .15), .018, rnd(.14, .28), 'highpass', 2600, to, .05); }],
      [7, t => note(t, rnd(620, 990), rnd(600, 960), .16, .02, any())], [10, t => puff(t, 3, .2, 'lowpass', 520, out, .45)]];
  } else if (name === 'big-eye') { // a night cave: wind, a low uneasy chord, drips, wings
    const air = gain(.34, out), low = filter('lowpass', 340, .9, air); bed('rumble', low); sway(.06, 170, low.frequency); sway(.09, .12, air.gain);
    for (const [f, v, r] of [[49, .09, .05], [58.3, .05, .07], [73.4, .045, .043], [98.4, .02, .09]]) sway(r, v * .5, hold('sine', f, v, out).gain);
    const left = side(-.6, both(out)), right = side(.6, both(out)), any = () => Math.random() < .5 ? left : right;
    events = [[2.4, t => { const f = rnd(850, 1700); note(t, f, f * 1.7, .07, rnd(.03, .08), any(), .05); }],
      [7, t => { const to = any(); for (let i = 0, n = rnd(5, 10); i < n; i++) puff(t += rnd(.13, .17), .13, .3 * Math.sin((i + 1) / (n + 1) * Math.PI), 'lowpass', 480, to, .35); }],
      [4.5, t => { const f = rnd(1700, 3300); note(t, f, f * .995, 1.6, .012, any(), .02); }]];
  } else { // two worlds: the lit bulb buzzing on the left, a garden on the right. mix follows the line between them
    const lit = gain(.7, side(-.3, out)), green = gain(.7, side(.3, out)), litRoom = both(lit), greenRoom = both(green);
    const buzz = hold('sawtooth', 120, .035, filter('lowpass', 850, 1, lit)); sway(7.3, .008, buzz.gain); sway(.4, .008, buzz.gain); hold('sine', 60, .07, lit);
    for (const [f, r] of [[220, .08], [277.2, .11], [329.6, .06]]) sway(r, .011, hold('sine', f, .016, lit).gain);
    const breeze = gain(.1, green); bed('hiss', filter('lowpass', 750, .4, breeze)); sway(.13, .045, breeze.gain); const pond = gain(.13, green), run = filter('bandpass', 620, 1.4, pond); bed('hiss', run); sway(.9, 160, run.frequency); sway(2.3, .05, pond.gain);
    events = [[2.8, t => { for (let i = 0, n = rnd(1, 5); i < n; i++) puff(t += rnd(.02, .09), .025, rnd(.05, .12), 'highpass', 3000, lit, .05); }],
      [1.3, t => { for (let i = 0; i < 3; i++) note(t + i * .055, 4300, 4350, .045, .03, green, .3); }],
      [3.6, t => { const f = rnd(2100, 3000); for (let i = 0, n = rnd(2, 6); i < n; i++) { const g = f * rnd(.9, 1.25); note(t, g, g * rnd(.75, 1.35), rnd(.07, .16), .07, greenRoom, .2); t += rnd(.11, .24); } }]];
    mix = v => { lit.gain.setTargetAtTime(Math.sin(v * Math.PI / 2), c.currentTime, .15); green.gain.setTargetAtTime(Math.cos(v * Math.PI / 2), c.currentTime, .15); };
  }
  const next = events.map(([every]) => c.currentTime + rnd(.3, every));
  return { mix, plan: until => events.forEach(([every, play], i) => { next[i] = Math.max(next[i], c.currentTime + .02); while (next[i] < until) { play(next[i]); next[i] += every * rnd(.5, 1.6); } }), end: () => steady.forEach(s => s.stop()) };
}
export const LOUD = { eyes: .9, 'big-eye': .7, lightbulb: 1.3 };

// One player for the whole gallery. It sleeps when no artwork is open or the tab is hidden
export function player() {
  let c, master, now = null, muted = false; try { muted = localStorage.getItem('muted') === 'yes'; } catch {}
  const rest = () => { if (!c) return; now && !muted && !document.hidden ? c.resume().catch(() => {}) : c.suspend().catch(() => {}); };
  document.addEventListener('visibilitychange', rest);
  const api = {
    get muted() { return muted; },
    wake() { if (!c) { const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return; c = new Audio(); const safe = c.createDynamicsCompressor(); safe.threshold.value = -10; safe.connect(c.destination); master = c.createGain(); master.connect(safe); } c.resume().catch(() => {}); }, // browsers only allow sound that starts with a click
    play(name, line) { api.stop(); if (!c) return; const bus = c.createGain(), t = c.currentTime; bus.gain.setValueAtTime(0, t); bus.gain.linearRampToValueAtTime(LOUD[name], t + 2.5); bus.connect(master); const s = scene(name, c, bus), beat = () => { if (c.state !== 'running') return; s.plan(c.currentTime + 1.2); if (line) s.mix(line()); }; now = { s, bus, timer: setInterval(beat, 300) }; rest(); },
    stop() { if (!now) { rest(); return; } const { s, bus, timer } = now; now = null; clearInterval(timer); const t = c.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, .12); setTimeout(() => { s.end(); bus.disconnect(); rest(); }, 700); },
    mute(on) { muted = on; try { localStorage.setItem('muted', on ? 'yes' : 'no'); } catch {} if (!on) api.wake(); rest(); },
  };
  return api;
}
