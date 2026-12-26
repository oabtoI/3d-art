// Sculpting the body, the hand and the drawn screens is slow and always gives the same result, so the gallery loads it ready made.
// keep(kinds, make) hands back the saved result, or works it out when there is no saved file. Calls must always come in the same order.
// Kinds: '12x3' = numbers in threes, stored with 12 bits each; 'whole' = whole numbers, stored exactly.
let saved = null, at = 0, record = null;
export const startRecording = () => record = [];
export const keep = (kinds, make) => { if (saved && at < saved.length) return saved[at++]; const made = make(); record?.push(kinds.map((kind, i) => ({ kind, data: made[i] }))); return made; };

const split = kind => kind === 'whole' ? [32, 1] : kind.split('x').map(Number);
// each number is stored as the step from the one before it, one byte layer at a time, which packs down small
export function pack(calls) {
  const parts = [], head = calls.map(call => call.map(({ kind, data }) => {
    const [bits, wide] = split(kind), n = data.length, lo = Array(wide).fill(0), size = Array(wide).fill(1), whole = kind === 'whole', layers = whole ? 4 : bits > 7 ? 2 : 1, out = new Uint8Array(n * layers), last = Array(wide).fill(0);
    if (!whole) for (let c = 0; c < wide; c++) { let a = Infinity, b = -Infinity; for (let i = c; i < n; i += wide) { a = Math.min(a, data[i]); b = Math.max(b, data[i]); } lo[c] = a; size[c] = (b - a) / (2 ** bits - 1) || 1; }
    for (let i = 0; i < n; i++) { const c = i % wide, v = whole ? data[i] : Math.round((data[i] - lo[c]) / size[c]), d = v - last[c], z = d < 0 ? -d * 2 - 1 : d * 2; last[c] = v; for (let l = 0; l < layers; l++) out[i + l * n] = z >>> (l * 8); if (z >= 2 ** (layers * 8)) throw Error('step too big'); }
    parts.push(out); return { kind, n, lo, size, layers }; }));
  const text = new TextEncoder().encode(JSON.stringify(head)), all = new Uint8Array(4 + text.length + parts.reduce((s, p) => s + p.length, 0)); new DataView(all.buffer).setUint32(0, text.length); all.set(text, 4); let o = 4 + text.length; for (const p of parts) { all.set(p, o); o += p.length; } return all;
}
export function unpack(all) {
  const len = new DataView(all.buffer, all.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + len))); let o = 4 + len;
  return head.map(call => call.map(({ kind, n, lo, size, layers }) => { const wide = split(kind)[1], whole = kind === 'whole', out = whole ? new Uint32Array(n) : new Float32Array(n), last = Array(wide).fill(0);
    for (let i = 0, c = 0; i < n; i++) { let z = 0; for (let l = 0; l < layers; l++) z += all[o + i + l * n] * 2 ** (l * 8); const v = last[c] += z % 2 ? -(z + 1) / 2 : z / 2; out[i] = whole ? v : lo[c] + v * size[c]; if (++c === wide) c = 0; }
    o += n * layers; return out; }));
}
export async function loadSaved(url, tries = 3) {
  for (let n = 1; n <= tries; n++) try { const r = await fetch(url); if (r.status === 404) return; if (!r.ok) throw Error(r.status); saved = unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); at = 0; return; }
    catch { saved = null; await new Promise(done => setTimeout(done, 300 * n)); }
}
