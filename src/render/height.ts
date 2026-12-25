import type { Planet } from '../sim/types';
import { Rng } from '../sim/rng';

export const HW = 256, HH = 128;
/** Direction on the unit sphere for a latitude and longitude, shared by CPU and shader. */
export const dir = (lat: number, lon: number): [number, number, number] => [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];

function makeNoise(seed: number) {
  const r = new Rng(seed), p = new Float32Array(512).map(() => r.next()), perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  const v = (x: number, y: number, z: number) => p[perm[(perm[(perm[x & 255] + y) & 255] + z) & 255]];
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, z: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = s(x - X), b = s(y - Y), c = s(z - Z);
    const l = (m: number, n: number, t: number) => m + (n - m) * t;
    return l(l(l(v(X, Y, Z), v(X + 1, Y, Z), a), l(v(X, Y + 1, Z), v(X + 1, Y + 1, Z), a), b), l(l(v(X, Y, Z + 1), v(X + 1, Y, Z + 1), a), l(v(X, Y + 1, Z + 1), v(X + 1, Y + 1, Z + 1), a), b), c);
  };
}
/** Terrain ranked 0..255, so `water` percent of the texels always sit below sea level. */
export function heightMap(p: Planet): Uint8Array {
  const n = makeNoise(p.seed), out = new Float32Array(HW * HH), r = new Rng(p.seed ^ 77), base = r.range(1.1, 2.3), ridge = r.range(0, 0.6);
  for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
    const [x, y, z] = dir(((j + 0.5) / HH - 0.5) * Math.PI, ((i + 0.5) / HW - 0.5) * 2 * Math.PI);
    let f = base, a = 1, s = 0, t = 0;
    const w = n(x * 2 + 40, y * 2 + 40, z * 2 + 40) * 0.9;
    for (let o = 0; o < 6; o++) {
      const q = n(x * f + w + 60 + o * 9, y * f + w + 60, z * f + 60);
      s += a * (o > 1 ? q * (1 - ridge) + (1 - Math.abs(q * 2 - 1)) * ridge : q); t += a; a *= 0.52; f *= 2.05;
    }
    out[j * HW + i] = s / t;
  }
  const idx = Array.from({ length: 512 }, () => 0), lo = Math.min(...out.subarray(0, 4096), 0.15), hi = 0.9, bytes = new Uint8Array(HW * HH);
  const bin = (v: number) => Math.max(0, Math.min(511, Math.floor(((v - lo) / (hi - lo)) * 511)));
  let total = 0;
  for (let j = 0; j < HH; j++) { const c = Math.cos(((j + 0.5) / HH - 0.5) * Math.PI); for (let i = 0; i < HW; i++) { idx[bin(out[j * HW + i])] += c; total += c; } }
  for (let k = 1; k < 512; k++) idx[k] += idx[k - 1];
  for (let k = 0; k < bytes.length; k++) {
    const v = ((out[k] - lo) / (hi - lo)) * 511, b = Math.max(0, Math.min(510, Math.floor(v))), t = Math.max(0, Math.min(1, v - b));
    bytes[k] = Math.round(((idx[b] + (idx[b + 1] - idx[b]) * t) / total) * 255);
  }
  return bytes;
}
