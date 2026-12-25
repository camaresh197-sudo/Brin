/** Small seedable generator (mulberry32). */
export class Rng {
  constructor(public s: number) {}
  next = () => {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  range = (a: number, b: number) => a + (b - a) * this.next();
  int = (a: number, b: number) => Math.floor(this.range(a, b + 1));
  pick = <T>(a: readonly T[]): T => a[Math.floor(this.next() * a.length)];
  chance = (p: number) => this.next() < p;
  weighted = <T extends string>(w: Record<T, number>): T => {
    const e = Object.entries(w) as [T, number][];
    let r = this.next() * e.reduce((s, x) => s + x[1], 0);
    for (const [k, v] of e) if ((r -= v) <= 0) return k;
    return e[0][0];
  };
}
export const clamp = (v: number, a = 0, b = 100) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
