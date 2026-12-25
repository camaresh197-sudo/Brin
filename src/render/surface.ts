import * as THREE from 'three';
import type { Creature, Planet } from '../sim/types';
import { biome, temperature } from '../sim/gen';
import { B, BIOMES, GRID } from '../sim/data';
import { cellHeight, cellKind } from '../sim/planet';
import { Rng } from '../sim/rng';
import { creatureSvg } from '../sim/species';

/** Collects coloured primitives into one mesh, so a whole city is a single draw call. */
class Builder {
  pos: number[] = []; nor: number[] = []; colr: number[] = []; glow: number[] = [];
  private c = new THREE.Color(); private m = new THREE.Matrix4(); private n = new THREE.Matrix3(); private v = new THREE.Vector3(); private e = new THREE.Euler();
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, glow = 0, ry = 0, rx = 0) {
    this.m.makeRotationFromEuler(this.e.set(rx, ry, 0)).scale(this.v.set(sx, sy, sz)).setPosition(x, y, z); this.n.getNormalMatrix(this.m); this.c.set(color);
    const p = g.attributes.position, q = g.attributes.normal, ix = g.index!;
    for (let i = 0; i < ix.count; i++) {
      const k = ix.getX(i);
      this.v.fromBufferAttribute(p, k).applyMatrix4(this.m); this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(q, k).applyMatrix3(this.n).normalize(); this.nor.push(this.v.x, this.v.y, this.v.z);
      this.colr.push(this.c.r, this.c.g, this.c.b); this.glow.push(glow);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.colr, 3)); g.setAttribute('glow', f(this.glow, 1));
    return g;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), CONE = new THREE.ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0), PYR = new THREE.ConeGeometry(0.707, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0), BALL = new THREE.IcosahedronGeometry(0.5, 1), DOME = new THREE.SphereGeometry(0.5, 12, 6, 0, 6.3, 0, 1.571);
for (const g of [BALL]) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));

const WALL = ['#b08a5c', '#d9c39a', '#cdb9a0', '#a8604a', '#b9bcbf', '#dfe6ea', '#c9dcea', '#efe9ff'], ROOF = ['#7a5a32', '#b5633c', '#8c3d30', '#4d4a50', '#6b7580', '#7fa8c4', '#5f7fd0', '#b79be8'];

export class Surface {
  group = new THREE.Group(); tiles: THREE.Mesh; water: THREE.Mesh; private cursor: THREE.Mesh; private mat: THREE.MeshLambertMaterial;
  private key = ''; private walkers: { s: THREE.Sprite; x: number; z: number; tx: number; tz: number; v: number; h: number; t: number }[] = []; private fall: THREE.Points; private glowU = { value: 0.4 };
  private flash: { m: THREE.Mesh; t: number }[] = []; private wk = '';
  constructor(public p: Planet) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uGlow = this.glowU;
      s.vertexShader = 'attribute float glow; varying float vGl;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGl=glow;');
      s.fragmentShader = 'uniform float uGlow; varying float vGl;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vGl*uGlow;\n#include <opaque_fragment>');
    };
    this.tiles = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.water = new THREE.Mesh(new THREE.BoxGeometry(GRID - 0.03, 0.5, GRID - 0.03), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.82 }));
    this.cursor = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 1.02), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.75 })); this.cursor.visible = false;
    const n = 260, a = new Float32Array(n * 3), r = new Rng(3); for (let i = 0; i < n; i++) { a[i * 3] = r.range(-6, 6); a[i * 3 + 1] = r.range(0, 7); a[i * 3 + 2] = r.range(-6, 6); }
    this.fall = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)), new THREE.PointsMaterial({ size: 0.07, transparent: true, opacity: 0.8 }));
    this.group.add(this.tiles, this.water, this.cursor, this.fall);
    this.refresh();
  }
  h(i: number) { const p = this.p; return p.gas ? 0.25 : cellKind(p, i) === 'water' ? Math.max(0.05, cellHeight(p, i) * 0.9) : 0.18 + cellHeight(p, i) * 0.9 + (cellHeight(p, i) > 0.9 ? 0.5 : 0); }
  private level() { return this.p.gas ? -1 : this.p.env.water * 0.005 + 0.09; }
  top(i: number) { return Math.max(this.h(i), this.p.gas ? 0 : cellKind(this.p, i) === 'water' ? this.level() : 0); }
  xz(i: number): [number, number] { return [(i % GRID) - 4.5, ((i / GRID) | 0) - 4.5]; }

  refresh() {
    const p = this.p, b = biome(p), t = temperature(p), lush = p.life ? (p.life.stage < 2 ? 0 : Math.round(p.life.biomass / 12)) : 0;
    const key = [b, Math.round(p.env.water / 3), Math.round(t / 8), lush, p.civ?.age, p.life?.flora[0]?.id, p.grid.join('')].join();
    if (key !== this.key) { this.key = key; this.rebuild(b, t, lush); }
    const wk = (p.life?.fauna || []).map((f) => f.id).join() + (p.civ?.species.id || '');
    if (wk !== this.wk) { this.wk = wk; this.populate(); }
  }
  private rebuild(b: ReturnType<typeof biome>, t: number, lush: number) {
    const p = this.p, m = new Builder(), r = new Rng(p.seed), age = p.civ?.age ?? 0, snowy = t < -4;
    const base = new THREE.Color(BIOMES[b].land), dry = new THREE.Color(b === 'lava' ? '#4a2f28' : b === 'toxic' ? '#8f8b4a' : b === 'irradiated' ? '#6b7c70' : b === 'ice' ? '#c5d8e2' : '#b59a6a'), snow = new THREE.Color('#e9f1f5');
    for (let i = 0; i < 100; i++) {
      const [x, z] = this.xz(i), h = this.h(i), k = cellKind(p, i), c = dry.clone().lerp(base, b === 'desert' || b === 'lava' ? 0.7 : Math.min(1, lush / 5)), q = r.next();
      if (k === 'rock') c.set(b === 'lava' ? '#2d2426' : '#8a8078'); if (k === 'water') c.multiplyScalar(0.7); if (snowy) c.lerp(snow, 0.8);
      c.offsetHSL(0, 0, (q - 0.5) * 0.05 + ((i + ((i / 10) | 0)) % 2) * 0.012);
      m.add(BOX, x, -0.7, z, 1, h + 0.7, 1, '#' + c.getHexString());
      if (k === 'rock') { m.add(PYR, x, h, z, 0.95, 0.9 + q * 0.6, 0.95, b === 'lava' ? '#231b1e' : '#776e68'); m.add(PYR, x, h + 0.62 + q * 0.4, z, 0.36, 0.34 + q * 0.2, 0.36, b === 'lava' ? '#ff6a2a' : '#f0f4f6', b === 'lava' ? 1 : 0); }
      if (!p.grid[i] && k === 'land' && lush > 0) { const n = r.next() * 10 < lush ? r.int(1, 3) : 0; for (let j = 0; j < n; j++) this.tree(m, x + r.range(-0.36, 0.36), h, z + r.range(-0.36, 0.36), r.range(0.7, 1.25), p.life!.flora[r.int(0, 1)], snowy); }
      else if (!p.grid[i] && k === 'land' && q > 0.8) m.add(BALL, x + 0.2, h, z - 0.1, 0.3, 0.2, 0.26, '#8d8378');
      if (p.grid[i]) this.building(m, p.grid[i], x, this.top(i), z, age, new Rng(p.seed + i * 13), k === 'water');
    }
    this.tiles.geometry.dispose(); this.tiles.geometry = m.geometry();
    const wm = this.water.material as THREE.MeshLambertMaterial, hot = t > 120;
    this.water.visible = !p.gas && p.env.water > 5; this.water.position.y = this.level() - 0.25;
    wm.color.set(hot ? '#ff5a1c' : t < -8 ? '#dcebf2' : b === 'toxic' ? '#7d8a26' : b === 'irradiated' ? '#2a9a84' : '#2b7fae'); wm.emissive.set(hot ? '#c22f06' : '#000'); wm.opacity = t < -8 || hot ? 1 : 0.8;
  }
  private tree(m: Builder, x: number, y: number, z: number, s: number, f: Creature | undefined, snowy: boolean) {
    if (!f) return;
    const r = new Rng(f.seed), hue = f.biome === 'toxic' ? r.range(0.72, 0.85) : f.biome === 'irradiated' ? r.range(0.4, 0.5) : f.biome === 'lava' ? r.range(0, 0.06) : f.biome === 'ice' ? 0.53 : r.range(0.24, 0.38);
    const leaf = '#' + new THREE.Color().setHSL(hue, 0.42, snowy ? 0.62 : 0.34).getHexString(), leaf2 = '#' + new THREE.Color().setHSL(hue + 0.02, 0.45, snowy ? 0.72 : 0.42).getHexString(), bark = '#5a4230', g = f.biome === 'irradiated' || f.biome === 'lava' ? 0.8 : 0;
    switch (f.body) {
      case 'conifer': m.add(CYL, x, y, z, 0.06 * s, 0.14 * s, 0.06 * s, bark); m.add(CONE, x, y + 0.1 * s, z, 0.34 * s, 0.34 * s, 0.34 * s, leaf); m.add(CONE, x, y + 0.27 * s, z, 0.25 * s, 0.32 * s, 0.25 * s, leaf2); break;
      case 'palm': m.add(CYL, x, y, z, 0.05 * s, 0.5 * s, 0.05 * s, bark); for (let i = 0; i < 5; i++) m.add(BOX, x + Math.cos(i * 1.26) * 0.1 * s, y + 0.48 * s, z + Math.sin(i * 1.26) * 0.1 * s, 0.28 * s, 0.03, 0.08 * s, i % 2 ? leaf : leaf2, 0, -i * 1.26); break;
      case 'mushroom': m.add(CYL, x, y, z, 0.09 * s, 0.3 * s, 0.09 * s, '#d8cdb8'); m.add(DOME, x, y + 0.24 * s, z, 0.42 * s, 0.34 * s, 0.42 * s, leaf, g); break;
      case 'crystal': for (let i = -1; i < 2; i++) m.add(PYR, x + i * 0.07, y, z + i * 0.04, 0.1, (0.5 - Math.abs(i) * 0.18) * s, 0.1, i ? leaf : leaf2, g || 0.3); break;
      case 'cactus': m.add(CYL, x, y, z, 0.11 * s, 0.44 * s, 0.11 * s, '#4f7d45'); m.add(CYL, x + 0.1 * s, y + 0.18 * s, z, 0.07 * s, 0.17 * s, 0.07 * s, '#5b8a4e'); break;
      case 'spire': m.add(CONE, x, y, z, 0.15 * s, 0.7 * s, 0.15 * s, '#8a6a58', g * 0.4); break;
      case 'kelp': case 'coral': for (let i = 0; i < 3; i++) m.add(CYL, x + (i - 1) * 0.08, y, z + (i % 2) * 0.08, 0.05, (0.25 + i * 0.09) * s, 0.05, i % 2 ? leaf : f.body === 'coral' ? '#d9776a' : leaf2); break;
      default: m.add(CYL, x, y, z, 0.07 * s, 0.22 * s, 0.07 * s, bark); m.add(BALL, x, y + 0.36 * s, z, 0.4 * s, 0.38 * s, 0.4 * s, leaf, g); m.add(BALL, x + 0.08 * s, y + 0.46 * s, z + 0.05, 0.24 * s, 0.22 * s, 0.24 * s, leaf2, g);
    }
  }
  private building(m: Builder, b: number, x: number, y: number, z: number, age: number, r: Rng, afloat: boolean) {
    const w = WALL[age], o = ROOF[age], lit = '#ffd98a', cool = age >= 6 ? '#8fe6ff' : lit;
    if (afloat) m.add(CYL, x, y - 0.06, z, 0.98, 0.1, 0.98, '#8b7a5e');
    m.add(BOX, x, y, z, 0.94, 0.025, 0.94, age < 1 ? '#9a8258' : age < 3 ? '#a89b80' : '#6d7075');
    const win = (X: number, Y: number, Z: number, W: number, H: number) => { for (let k = 0.12; k < H - 0.05; k += 0.13) if (r.chance(0.75)) m.add(BOX, X, Y + k, Z, W + 0.012, 0.045, W + 0.012, cool, 1); };
    const tower = (X: number, Z: number, W: number, H: number) => { m.add(BOX, X, y, Z, W, H, W, w); win(X, y, Z, W, H); m.add(age >= 6 ? CONE : BOX, X, y + H, Z, W * (age >= 6 ? 0.9 : 0.6), age >= 6 ? 0.3 : 0.05, W * (age >= 6 ? 0.9 : 0.6), o, age >= 6 ? 0.4 : 0); };
    switch (b) {
      case B.home:
        if (age === 0) for (let i = 0; i < 3; i++) { const a = i * 2.1 + r.next(); m.add(CONE, x + Math.cos(a) * 0.24, y, z + Math.sin(a) * 0.24, 0.36, 0.34, 0.36, i % 2 ? w : '#9c7748'); }
        else if (age < 4) for (const [dx, dz] of [[-0.22, -0.22], [0.22, 0.2], [0.23, -0.24], [-0.22, 0.22]]) { const h = 0.16 + r.next() * 0.1 + age * 0.05; m.add(BOX, x + dx, y, z + dz, 0.34, h, 0.3, w); m.add(PYR, x + dx, y + h, z + dz, 0.4, 0.18, 0.36, o); m.add(BOX, x + dx, y + 0.06, z + dz, 0.09, 0.06, 0.31, lit, 0.8); }
        else { tower(x - 0.2, z - 0.18, 0.34, 0.5 + r.next() * 0.4 + age * 0.08); tower(x + 0.22, z + 0.16, 0.32, 0.4 + r.next() * 0.7 + (age - 4) * 0.2); tower(x + 0.22, z - 0.24, 0.22, 0.25 + r.next() * 0.2); }
        break;
      case B.farm: for (let i = -2; i <= 2; i++) m.add(BOX, x + i * 0.17, y + 0.02, z, 0.1, 0.09, 0.84, i % 2 ? '#c9b04a' : '#7f9c3f'); if (age > 4) m.add(DOME, x, y, z, 0.9, 0.5, 0.9, '#cfeee6', 0.15); else { m.add(BOX, x + 0.28, y, z - 0.28, 0.24, 0.2, 0.22, w); m.add(PYR, x + 0.28, y + 0.2, z - 0.28, 0.3, 0.14, 0.28, o); } break;
      case B.temple: for (let i = 0; i < 3; i++) m.add(BOX, x, y + i * 0.07, z, 0.8 - i * 0.14, 0.08, 0.8 - i * 0.14, '#e4d8bd'); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.add(CYL, x + a * 0.17, y + 0.2, z + c * 0.17, 0.08, 0.3, 0.08, '#f3ead6'); m.add(PYR, x, y + 0.5, z, 0.56, 0.24, 0.56, '#d9a63e', 0.25); m.add(BALL, x, y + 0.8, z, 0.12, 0.12, 0.12, '#ffe9a8', 1); break;
      case B.barracks: m.add(BOX, x, y, z, 0.66, 0.28, 0.66, '#7d7468'); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { m.add(BOX, x + a * 0.32, y, z + c * 0.32, 0.2, 0.44, 0.2, '#8f8576'); m.add(PYR, x + a * 0.32, y + 0.44, z + c * 0.32, 0.22, 0.16, 0.22, '#a8372c'); } m.add(BOX, x, y + 0.28, z, 0.03, 0.4, 0.03, '#444'); m.add(BOX, x + 0.09, y + 0.54, z, 0.18, 0.12, 0.02, '#c8402f', 0.3); break;
      case B.lab: m.add(CYL, x, y, z, 0.6, 0.3, 0.6, w); m.add(DOME, x, y + 0.3, z, 0.58, 0.5, 0.58, age > 3 ? '#8fc7dd' : '#5f8a7e', 0.2); m.add(BOX, x + 0.1, y + 0.42, z + 0.1, 0.07, 0.3, 0.07, '#3d4148', 0, 0.8, 0.6); m.add(BOX, x, y + 0.1, z, 0.62, 0.07, 0.2, cool, 0.8); break;
      case B.park: m.add(BOX, x, y + 0.02, z, 0.88, 0.04, 0.88, '#5f9c4e'); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; m.add(CYL, x + Math.cos(a) * 0.27, y, z + Math.sin(a) * 0.27, 0.05, 0.2, 0.05, '#5a4230'); m.add(BALL, x + Math.cos(a) * 0.27, y + 0.3, z + Math.sin(a) * 0.27, 0.27, 0.27, 0.27, i % 2 ? '#e89ab0' : '#6fae56'); } m.add(CYL, x, y + 0.04, z, 0.22, 0.05, 0.22, '#7fd0ea', 0.3); break;
      case B.factory: m.add(BOX, x - 0.08, y, z, 0.62, 0.3, 0.7, '#8b6250'); for (let i = -1; i < 2; i++) m.add(PYR, x - 0.08, y + 0.3, z + i * 0.22, 0.6, 0.13, 0.22, '#5d5a5c'); m.add(CYL, x + 0.33, y, z - 0.2, 0.15, 0.75, 0.15, '#a37660'); m.add(CYL, x + 0.33, y, z + 0.16, 0.13, 0.6, 0.13, '#a37660'); m.add(BALL, x + 0.36, y + 0.92, z - 0.2, 0.26, 0.22, 0.26, '#77706c'); m.add(BALL, x + 0.44, y + 1.1, z - 0.14, 0.34, 0.26, 0.34, '#8a827d'); m.add(BOX, x - 0.08, y + 0.08, z, 0.63, 0.08, 0.5, '#ff9a48', 0.9); break;
      case B.power: if (age < 5) { m.add(CONE, x - 0.18, y, z, 0.56, 0.9, 0.56, '#c9c6c0'); m.add(CYL, x - 0.18, y + 0.45, z, 0.34, 0.14, 0.34, '#d9d6d0'); m.add(BOX, x + 0.26, y, z, 0.3, 0.26, 0.56, '#7b7f86'); } else { m.add(CYL, x, y, z, 0.7, 0.14, 0.7, '#5b6270'); m.add(BALL, x, y + 0.42, z, 0.46, 0.46, 0.46, '#7ff0ff', 1); } m.add(BOX, x + 0.26, y + 0.1, z, 0.31, 0.06, 0.3, '#ffe070', 1); break;
      case B.shield: m.add(CYL, x, y, z, 0.42, 0.2, 0.42, '#5d6673'); m.add(CONE, x, y + 0.2, z, 0.18, 0.5, 0.18, '#aab6c4'); m.add(BALL, x, y + 0.76, z, 0.2, 0.2, 0.2, '#7fd6ff', 1); for (let i = 0; i < 3; i++) m.add(BOX, x + Math.cos(i * 2.1) * 0.32, y, z + Math.sin(i * 2.1) * 0.32, 0.07, 0.42, 0.07, '#8fdcff', 0.7); break;
      case B.port: m.add(CYL, x, y, z, 0.86, 0.06, 0.86, '#4f545c'); m.add(CYL, x, y + 0.1, z, 0.2, 0.62, 0.2, '#eef1f4'); m.add(CONE, x, y + 0.72, z, 0.2, 0.28, 0.2, '#d8503c'); for (let i = 0; i < 3; i++) m.add(BOX, x + Math.cos(i * 2.1) * 0.13, y + 0.06, z + Math.sin(i * 2.1) * 0.13, 0.06, 0.24, 0.06, '#d8503c'); m.add(BOX, x + 0.28, y, z, 0.07, 0.8, 0.07, '#a4553c'); break;
      case B.wonder: m.add(BOX, x, y, z, 0.92, 0.1, 0.92, '#e8dcc0'); m.add(PYR, x, y + 0.1, z, 0.6, 1.9, 0.6, '#f1e4c2', 0.1); m.add(PYR, x, y + 1.5, z, 0.16, 0.5, 0.16, '#ffcf5c', 1); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { m.add(CYL, x + a * 0.36, y + 0.1, z + c * 0.36, 0.09, 0.42, 0.09, '#d9c594'); m.add(BALL, x + a * 0.36, y + 0.58, z + c * 0.36, 0.13, 0.13, 0.13, '#ffe08a', 1); } break;
    }
  }
  private populate() {
    for (const w of this.walkers) { this.group.remove(w.s); w.s.material.map?.dispose(); w.s.material.dispose(); }
    this.walkers = [];
    const r = new Rng(this.p.seed ^ this.wk.length), l = this.p.life;
    const list: Creature[] = [...(l?.stage && l.stage >= 3 ? l.fauna.slice(0, 5) : [])].flatMap((f) => (f.size < 1 ? [f, f] : [f]));
    if (this.p.civ) list.push(...Array(4).fill(this.p.civ.species));
    for (const c of list) {
      const img = new Image(), tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; img.onload = () => { tex.needsUpdate = true; };
      img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(creatureSvg(c));
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.15 })), h = c.kind === 'sentient' ? 0.55 : 0.42 + c.size * 0.32;
      s.center.set(0.5, 0.12); s.scale.set(h, h, 1); this.group.add(s);
      const x = r.range(-4, 4), z = r.range(-4, 4);
      this.walkers.push({ s, x, z, tx: x, tz: z, v: r.range(0.15, 0.4), h, t: r.range(0, 9) });
    }
  }
  at(x: number, z: number) { const i = Math.floor(x + 5), j = Math.floor(z + 5); return i < 0 || j < 0 || i > 9 || j > 9 ? -1 : j * GRID + i; }
  select(i: number | null) { this.cursor.visible = i !== null && i >= 0; if (i !== null && i >= 0) { const [x, z] = this.xz(i); this.cursor.position.set(x, this.top(i) + 0.05, z); } }
  boom(color: string, i = Math.floor(Math.random() * 100)) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), [x, z] = this.xz(i);
    m.position.set(x, this.top(i) + 0.2, z); this.group.add(m); this.flash.push({ m, t: 0 });
  }
  update(dt: number, time: number, cam: THREE.Camera) {
    this.glowU.value = 0.55 + 0.1 * Math.sin(time * 2);
    this.water.scale.y = 1 + Math.sin(time * 0.9) * 0.03;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    for (const w of this.walkers) {
      const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz); w.t -= dt;
      if (d < 0.05) { if (w.t < 0) { w.t = 2 + Math.random() * 5; const nx = Math.max(-4.8, Math.min(4.8, w.x + (Math.random() - 0.5) * 3.4)), nz = Math.max(-4.8, Math.min(4.8, w.z + (Math.random() - 0.5) * 3.4)), c = this.at(nx, nz); if (c >= 0 && !this.p.grid[c] && cellKind(this.p, c) !== 'rock') { w.tx = nx; w.tz = nz; } } }
      else { w.x += (dx / d) * w.v * dt; w.z += (dz / d) * w.v * dt; w.s.material.map!.repeat.x = dx * right.x + dz * right.z < 0 ? -1 : 1; w.s.material.map!.offset.x = w.s.material.map!.repeat.x < 0 ? 1 : 0; w.s.material.map!.wrapS = THREE.RepeatWrapping; }
      const c = this.at(w.x, w.z), y = c >= 0 ? this.top(c) : 0;
      w.s.position.set(w.x, w.s.position.y + (y + (d > 0.05 ? Math.abs(Math.sin(time * 9 + w.h * 20)) * 0.04 : 0) - w.s.position.y) * Math.min(1, dt * 9), w.z);
    }
    const p = this.p, t = temperature(p), fm = this.fall.material as THREE.PointsMaterial, wet = p.env.water > 30 && p.env.air > 20;
    const kind = p.fx.ash || t > 120 ? 'ash' : t < -4 && wet ? 'snow' : wet && Math.sin(time * 0.07 + p.seed) > 0.35 ? 'rain' : '';
    this.fall.visible = !!kind;
    if (kind) { fm.color.set(kind === 'ash' ? '#7a6a62' : kind === 'snow' ? '#ffffff' : '#a9d3ee'); fm.size = kind === 'rain' ? 0.045 : 0.075; const a = this.fall.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (kind === 'rain' ? 7 : 0.8); if (y < 0) y += 7; a.setY(i, y); } a.needsUpdate = true; }
    this.flash = this.flash.filter((f) => { f.t += dt * 1.6; f.m.scale.setScalar(0.2 + f.t * 1.8); (f.m.material as THREE.MeshBasicMaterial).opacity = 1 - f.t; if (f.t >= 1) { this.group.remove(f.m); f.m.geometry.dispose(); (f.m.material as THREE.Material).dispose(); } return f.t < 1; });
  }
  dispose() { this.walkers.forEach((w) => { w.s.material.map?.dispose(); w.s.material.dispose(); }); this.tiles.geometry.dispose(); this.mat.dispose(); }
}
