/** Seedable generator whose state lives in the save, so a run can be resumed exactly. */
export class Rng {
  constructor(public s: number) {}
  next = () => { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  int = (a: number, b: number) => a + Math.floor(this.next() * (b - a + 1));
  pick = <T>(a: readonly T[]): T => a[Math.floor(this.next() * a.length)];
  chance = (p: number) => this.next() < p;
  shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  sample = <T>(a: readonly T[], n: number): T[] => this.shuffle([...a]).slice(0, n);
}
