import * as THREE from 'three';
import type { Galaxy, Planet, SimEvent, StarType, System } from '../sim/types';
import { STARS } from '../sim/data';
import { biome } from '../sim/gen';
import { inSystem } from '../sim/disasters';
import { creatureSvg, makeFauna } from '../sim/species';
import { Rng } from '../sim/rng';
import { G } from '../sim/state';
import { Globe, NOISE } from './globe';
import { Surface } from './surface';
import { dir } from './height';

export type Level = 'universe' | 'galaxy' | 'system' | 'planet' | 'surface';
export interface View { level: Level; id: number }
export interface Label { key: string; text: string; sub: string; color: string; x: number; y: number; show: boolean; tap: () => void }
type Tick = (dt: number, time: number) => void;
interface Fx { t: number; life: number; o: THREE.Object3D; f: (k: number) => void }

const glowTex = (() => {
  let t: THREE.Texture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.62)'); g.addColorStop(0.45, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return (t = new THREE.CanvasTexture(c));
  };
})();
const glow = (color: string | THREE.Color, size: number, op = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, transparent: true, opacity: op, depthWrite: false })); s.scale.setScalar(size); return s; };

export class World {
  renderer: THREE.WebGLRenderer; cam = new THREE.PerspectiveCamera(42, 1, 0.05, 400); scene = new THREE.Scene(); view: View = { level: 'universe', id: 0 };
  onTapPoint: (lat: number, lon: number) => void = () => {}; onTapCell: (i: number) => void = () => {}; onZoomOut: () => void = () => {}; onZoomIn: () => void = () => {};
  labels: Label[] = []; globe: Globe | null = null; surface: Surface | null = null;
  private root = new THREE.Group(); private stars: THREE.Points; private ticks: Tick[] = []; private fx: Fx[] = []; private anchors: { l: Label; o: THREE.Object3D; off: number }[] = [];
  private th = 0.6; private ph = 1.1; private dist = 5; private vt = 0; private vp = 0; private zoom = 1; private zoomTo = 1; private limits: [number, number] = [0.6, 1.8]; private lookY = 0;
  private time = 0; private last = 0; private shake = 0; private w = 1; private h = 1; private pointers = new Map<number, { x: number; y: number }>(); private pinch = 0; private moved = 0; private overshoot = 0; private slow = 0; private ratio = 1;
  private systemPlanets = new Map<number, THREE.Object3D>(); private amb = new THREE.HemisphereLight('#fff', '#445', 1); private sun = new THREE.DirectionalLight('#fff', 2);
  private persistent = new Map<string, THREE.Object3D>();
  /** Share of the screen hidden by the bottom dock; the view centres in what remains. */
  bottomInset = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene.add(this.root, this.amb, this.sun);
    const r = new Rng(9), n = 1600, a = new Float32Array(n * 3), c = new Float32Array(n * 3), k = new THREE.Color();
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize().multiplyScalar(180); a.set([v.x, v.y, v.z], i * 3); k.setHSL(r.pick([0.08, 0.6, 0.12, 0.55]), 0.4, r.range(0.25, 0.85) ** 1.5); c.set([k.r, k.g, k.b], i * 3); }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)).setAttribute('color', new THREE.BufferAttribute(c, 3)), new THREE.PointsMaterial({ size: 1.7, vertexColors: true, sizeAttenuation: false }));
    this.scene.add(this.stars);
    this.input(); this.resize();
  }
  resize() {
    this.w = this.canvas.clientWidth || 1; this.h = this.canvas.clientHeight || 1;
    this.ratio = Math.min(window.devicePixelRatio || 1, G?.settings.quality === 'low' ? 1.2 : 2);
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h;
  }
  private fit() { return Math.max(1, 1.02 / this.cam.aspect); }

  go(v: View) {
    this.view = v; this.clear(); this.overshoot = -0.5; this.vt = this.vp = 0;
    const set = (th: number, ph: number, dist: number, lim: [number, number], ly = 0) => { this.th = th; this.ph = ph; this.dist = dist; this.limits = lim; this.zoom = 1.35; this.zoomTo = 1; this.lookY = ly; };
    this.scene.background = new THREE.Color('#07070d'); this.stars.visible = true; this.amb.intensity = 0.25; this.sun.intensity = 2;
    if (v.level === 'universe') { set(0.5, 0.95, 17, [0.45, 1.9]); this.universe(); }
    if (v.level === 'galaxy') { set(0.4, 0.82, 11, [0.5, 1.7]); this.galaxy(G.galaxies.find((g) => g.id === v.id)!); }
    if (v.level === 'system') { set(0.7, 1.0, 15, [0.4, 1.6]); this.system(G.systems[v.id]); }
    if (v.level === 'planet') { set(1.2, 1.35, 3.9, [0.6, 1.7]); this.planet(G.planets[v.id]); }
    if (v.level === 'surface') { set(0.78, 0.92, 19, [0.4, 1.35], 0.2); this.land(G.planets[v.id]); }
  }
  private clear() {
    const drop = (o: THREE.Object3D) => { const m = o as THREE.Mesh; if (m.geometry && !m.userData.shared && !(o as THREE.Sprite).isSprite && m.geometry.type === 'BufferGeometry') m.geometry.dispose(); };
    this.root.traverse(drop); this.root.clear(); this.globe?.dispose(); this.surface?.dispose(); this.globe = null; this.surface = null;
    this.ticks = []; this.fx = []; this.anchors = []; this.labels = []; this.systemPlanets.clear(); this.persistent.clear(); this.root.rotation.set(0, 0, 0);
  }
  private label(o: THREE.Object3D, key: string, text: string, sub: string, color: string, tap: () => void, off = 0) { const l: Label = { key, text, sub, color, x: 0, y: 0, show: false, tap }; this.labels.push(l); this.anchors.push({ l, o, off }); }
  onOpen: (v: View) => void = () => {};

  /* ---------- universe & galaxy ---------- */
  private cloud(g: Galaxy, n: number, R: number, size: number) {
    const r = new Rng(g.seed), a = new Float32Array(n * 3), c = new Float32Array(n * 3), k = new THREE.Color(), arms = r.pick([2, 2, 3, 4]), h = g.hue / 360, bar = g.shape === 'barred';
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0; const u = r.next(), core = r.chance(0.2), gs = () => (r.next() + r.next() + r.next() - 1.5) / 1.5;
      if (core) { const q = u * u * 0.26; const t = r.range(0, 6.28); x = Math.cos(t) * q * (bar ? 1.9 : 1); z = Math.sin(t) * q * (bar ? 0.6 : 1); y = gs() * 0.1 * (1 - q); }
      else if (g.shape === 'elliptical') { x = gs() * 0.95; z = gs() * 0.7; y = gs() * 0.4; }
      else if (g.shape === 'ring') { const q = 0.78 + gs() * 0.13, t = r.range(0, 6.28); x = Math.cos(t) * q; z = Math.sin(t) * q; y = gs() * 0.05; }
      else if (g.shape === 'irregular') { const b = i % 5, q = new Rng(g.seed + b); x = q.range(-0.6, 0.6) + gs() * 0.45; z = q.range(-0.6, 0.6) + gs() * 0.45; y = gs() * 0.16; }
      else { const q = Math.sqrt(u) * 1.02, t = q * 4.4 + ((i % arms) / arms) * 6.283 + gs() * (0.75 - q * 0.35); x = Math.cos(t) * q; z = Math.sin(t) * q; y = gs() * 0.05; }
      const d = Math.hypot(x, z); a.set([x * R, y * R, z * R], i * 3);
      if (core || d < 0.2) k.setHSL(0.1, 0.65, r.range(0.35, 0.62)); else k.setHSL((h + d * 0.16 + r.range(-0.03, 0.03)) % 1, 0.55, r.range(0.1, 0.42) * (r.chance(0.05) ? 1.9 : 1));
      c.set([k.r, k.g, k.b], i * 3);
    }
    return new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)).setAttribute('color', new THREE.BufferAttribute(c, 3)),
      new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  private universe() {
    const span = Math.max(7, ...G.galaxies.map((g) => Math.hypot(g.x, g.y) + 4)), k = 7 / span; if (G.galaxies.length > 1) this.dist = 21;
    for (const g of G.galaxies) {
      const o = new THREE.Group(), R = 3.3 * g.radius * Math.max(0.6, k), pts = this.cloud(g, 5200, R, 0.13), r = new Rng(g.seed);
      o.add(pts, glow('#ffdca0', R * 0.9, 0.8), glow(new THREE.Color().setHSL(g.hue / 360, 0.6, 0.5), R * 2.8, 0.14)); o.position.set(g.x * k, r.range(-0.6, 0.6), g.y * k); o.rotation.set(r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4));
      this.root.add(o); this.ticks.push((dt) => { pts.rotation.y += dt * 0.025; });
      const ps = g.systems.flatMap((s) => inSystem(G.systems[s]));
      this.label(o, `g${g.id}`, g.name, `${g.systems.length} stars, ${ps.filter((p) => p.life).length} living worlds`, '#f3e6c8', () => this.onOpen({ level: 'galaxy', id: g.id }), 0.9);
    }
  }
  private sysPos(s: System, R: number) { R *= 0.8; return new THREE.Vector3(s.x * R, ((s.id * 7919) % 100) / 250 - 0.2, s.y * R); }
  private galaxy(g: Galaxy) {
    const R = 5 * Math.min(1.12, 0.9 + g.radius * 0.15), pts = this.cloud(g, 9000, R, 0.15); (pts.material as THREE.PointsMaterial).opacity = 0.75; this.root.add(pts, glow('#ffd9a0', 3.6, 0.6));
    for (const id of g.systems) {
      const s = G.systems[id], st = STARS[s.star], o = new THREE.Group(); o.position.copy(this.sysPos(s, R));
      o.add(glow(st.color, 0.75 + st.size * 0.35), glow('#fff', 0.26 + st.size * 0.1));
      if (s.star === 'blackhole') { const d = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: '#000' })); o.add(d); }
      const ps = inSystem(s), civs = ps.filter((p) => p.civ), emp = civs.length ? G.empires[civs.sort((a, b) => b.civ!.pop - a.civ!.pop)[0].civ!.empire] : null;
      if (emp) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 40), new THREE.MeshBasicMaterial({ color: emp.color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); ring.rotation.x = -Math.PI / 2; o.add(ring); }
      this.root.add(o); const alive = ps.filter((p) => p.life).length;
      this.label(o, `s${id}`, s.name, civs.length ? `${civs.length} inhabited` : alive ? `${alive} living` : ps.length ? `${ps.length} worlds` : 'rubble', emp?.color || (alive ? '#9fd6a8' : '#a9a4b5'), () => this.onOpen({ level: 'system', id }), 0.36);
    }
    this.ticks.push((dt) => { pts.rotation.y += dt * 0.004; });
  }

  /* ---------- system ---------- */
  private star(t: StarType, R: number) {
    const st = STARS[t], g = new THREE.Group();
    if (t === 'blackhole') {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.62, 48, 32), new THREE.MeshBasicMaterial({ color: '#000' })));
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, R: { value: R } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `precision highp float; varying vec2 p; uniform float t,R; ${NOISE} void main(){ float r=length(p)/R; float a=atan(p.y,p.x); float n=fbm(vec3(cos(a+t*1.5/r)*r*2.,sin(a+t*1.5/r)*r*2.,r*7.),4); float k=smoothstep(.72,.95,r)*smoothstep(2.3,1.1,r); vec3 c=mix(vec3(1.,.9,.7),vec3(1.,.32,.08),smoothstep(.8,1.9,r)); gl_FragColor=vec4(c*k*(.3+n*1.6),1.); }` });
      const d = new THREE.Mesh(new THREE.RingGeometry(R * 0.7, R * 2.3, 96, 1), m); d.rotation.x = -Math.PI / 2 + 0.12; const halo = new THREE.Mesh(new THREE.RingGeometry(R * 0.63, R * 0.7, 64), new THREE.MeshBasicMaterial({ color: '#ffcf96', side: THREE.DoubleSide })); this.ticks.push((_, T) => { m.uniforms.t.value = T; halo.quaternion.copy(this.cam.quaternion); }); g.add(d, halo, glow('#ff9a50', R * 6, 0.35));
      return g;
    }
    const one = (r: number, color: string) => {
      const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec3 n,q; void main(){ n=normalize(normalMatrix*normal); q=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `precision highp float; varying vec3 n,q; uniform float t; uniform vec3 c; ${NOISE} void main(){ float f=fbm(q*5.+vec3(t*.08)+fbm(q*3.-vec3(t*.05),4)*1.5,5); float e=pow(max(0.,n.z),.45); vec3 k=mix(c*c*.75,mix(c,vec3(1.),.62),smoothstep(.3,.68,f)); gl_FragColor=vec4(k*(.55+e*.75),1.);\n#include <colorspace_fragment>\n}` });
      this.ticks.push((_, T) => { m.uniforms.t.value = T; });
      const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m), glow(color, r * 5.2, 0.85), glow(color, r * 11, 0.22)); return o;
    };
    if (t === 'binary') { const a = one(R * 0.72, '#ffd98a'), b = one(R * 0.5, '#ff9a6a'); g.add(a, b); this.ticks.push((_, T) => { a.position.set(Math.cos(T * 0.6) * R * 0.75, 0, Math.sin(T * 0.6) * R * 0.75); b.position.set(-Math.cos(T * 0.6) * R * 1.0, 0, -Math.sin(T * 0.6) * R * 1.0); }); }
    else g.add(one(R, st.color));
    if (t === 'pulsar') for (const s of [1, -1]) { const beam = new THREE.Mesh(new THREE.ConeGeometry(0.5, 7, 24, 1, true).translate(0, -3.5, 0), new THREE.MeshBasicMaterial({ color: '#9ffcf0', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); beam.rotation.z = s > 0 ? 0.5 : Math.PI + 0.5; const h = new THREE.Group(); h.add(beam); g.add(h); this.ticks.push((_, T) => { h.rotation.y = T * 3; }); }
    return g;
  }
  private system(s: System) {
    const st = STARS[s.star], ps = inSystem(s).sort((a, b) => a.orbit - b.orbit), R = 0.55 + st.size * 0.42; this.root.add(this.star(s.star, R));
    const n = Math.max(1, ps.length), gap = Math.min(1.55, 8 / n), at = (i: number) => R + 1.05 + i * gap, white = new THREE.Color('#fff'), sunC = new THREE.Color(st.color).lerp(white, 0.3);
    this.dist = 7 + at(n - 1) * 1.05;
    ps.forEach((p, i) => {
      const rad = at(i), pts = Array.from({ length: 129 }, (_, k) => new THREE.Vector3(Math.cos((k / 128) * 6.2832) * rad, 0, Math.sin((k / 128) * 6.2832) * rad));
      const col = p.civ ? G.empires[p.civ.empire]?.color : p.life ? '#5f9e74' : '#4b4a5e';
      this.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.6 })));
      const g = new Globe(p, false), h = new THREE.Group(), sz = Math.min(gap * 0.42, 0.27 + p.size * 0.15), sv = new THREE.Vector3(); h.add(g.group); h.scale.setScalar(sz); this.root.add(h); this.systemPlanets.set(p.id, h);
      const w = 0.16 / Math.pow(1 + i, 0.8);
      this.ticks.push((dt, T) => { const a = p.phase + T * w; h.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); sv.copy(h.position).negate().normalize().transformDirection(this.cam.matrixWorldInverse); g.update(dt, T, sv, sunC); });
      this.label(h, `p${p.id}`, p.name, p.civ ? p.civ.species.name : p.life ? 'alive' : '', p.civ ? col : p.life ? '#9fd6a8' : '#aaa5b8', () => this.onOpen({ level: 'planet', id: p.id }), sz * 1.5);
    });
    const belts = s.belts.length; for (let b = 0; b < Math.min(3, belts); b++) {
      const r = new Rng(s.id + b), rad = b === 0 ? at(n) - gap * 0.35 : at(Math.min(n - 1, b)) - gap * 0.5, a = new Float32Array(900); for (let i = 0; i < 300; i++) { const t = r.range(0, 6.283), q = rad + r.range(-0.16, 0.16) + r.range(-0.12, 0.12); a.set([Math.cos(t) * q, r.range(-0.07, 0.07), Math.sin(t) * q], i * 3); }
      const o = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)), new THREE.PointsMaterial({ color: '#a89680', size: 0.055 })); this.root.add(o); this.ticks.push((dt) => { o.rotation.y += dt * 0.03; });
    }
  }

  /* ---------- planet & surface ---------- */
  private planet(p: Planet) {
    this.globe = new Globe(p, true); this.globe.paint(); this.root.add(this.globe.group); this.sun.position.set(-3, 3, 4);
    const sunV = new THREE.Vector3(-0.62, 0.42, 0.66).normalize(), sc = new THREE.Color();
    // Start with the biggest town facing the viewer.
    const t = p.towns[0]; if (t) this.globe.body.rotation.y = this.th + t.lon - Math.PI / 2 - 0.25;
    this.ticks.push((dt, T) => { sc.set(STARS[G.systems[p.sys].star].color); this.globe!.update(dt, T, sunV, sc); this.sun.position.copy(sunV).applyQuaternion(this.cam.quaternion).multiplyScalar(5); this.auras(p); });
  }
  private auras(p: Planet) {
    const want = (k: string, on: boolean, make: () => THREE.Object3D) => { const h = this.persistent.get(k); if (on && !h) { const o = make(); this.persistent.set(k, o); this.globe!.group.add(o); } if (!on && h) { h.removeFromParent(); this.persistent.delete(k); } };
    want('blessed', !!p.fx.blessed, () => glow('#ffe7a0', 4.2, 0.35)); want('avatar', !!p.fx.avatar, () => { const o = glow('#fff2c0', 0.8, 1); const g = new THREE.Group(); o.position.y = 1.2; g.add(o); return g; });
    want('obey', !!p.fx.obey, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.012, 8, 90), new THREE.MeshBasicMaterial({ color: '#ffd36a' })); m.rotation.x = 1.3; return m; });
    want('aegis', (G.boosts.aegis || 0) > 0, () => new THREE.Mesh(new THREE.IcosahedronGeometry(1.24, 2), new THREE.MeshBasicMaterial({ color: '#7fd0ff', wireframe: true, transparent: true, opacity: 0.1 })));
    want('kaiju', !!p.fx.kaiju, () => {
      const c = makeFauna(new Rng(p.seed), p.gas ? 'gas' : biome(p)), img = new Image(), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; img.onload = () => (t.needsUpdate = true); img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(creatureSvg({ ...c, body: 'quad' }));
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); s.scale.setScalar(0.75); s.center.set(0.5, 0.14); return s;
    });
    const k = this.persistent.get('kaiju'); if (k) { const a = this.time * 0.25; const v = new THREE.Vector3(Math.sin(a) * 0.8, 0.45 + Math.abs(Math.sin(this.time * 3)) * 0.03, 0.8).normalize().multiplyScalar(1.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.th); k.position.copy(v); }
    const o = this.persistent.get('obey'); if (o) o.rotation.z = this.time * 0.5; const av = this.persistent.get('avatar'); if (av) av.rotation.z = Math.sin(this.time * 0.4) * 0.9;
  }
  private land(p: Planet) {
    this.surface = new Surface(p); this.root.add(this.surface.group); this.stars.visible = false; this.amb.intensity = 1.5; this.sun.intensity = 2.3; this.sun.position.set(4, 8, 3);
    const sky: Record<string, string> = { temperate: '#a9cfe0', jungle: '#a5d3c0', ocean: '#9ccbe6', tundra: '#c0d0d6', ice: '#cfe2ec', desert: '#ecca9c', lava: '#4a1f1c', toxic: '#b7b85e', irradiated: '#5f9d92', barren: '#1b1a22', gas: '#e8bd90' };
    let n = 0;
    this.ticks.push((dt, T) => { if ((n -= dt) < 0) { n = 0.4; this.surface!.refresh(); (this.scene.background as THREE.Color).set(p.fx.ash ? '#5b5250' : sky[biome(p)]); } this.surface!.update(dt, T, this.cam); });
  }

  /* ---------- event effects ---------- */
  private addFx(o: THREE.Object3D, life: number, f: (k: number) => void, parent: THREE.Object3D = this.root) { parent.add(o); this.fx.push({ t: 0, life, o, f }); }
  effect(e: Extract<SimEvent, { t: 'fx' }>) {
    const v = this.view, big = ['asteroid', 'shatter', 'supernova', 'devourer', 'entropy', 'gamma'].includes(e.kind), good: Record<string, string> = { seed: '#9dff9a', warm: '#ffb45e', chill: '#a5dcff', rain: '#5fb0ff', dry: '#ffd08a', air: '#d5efff', thin: '#c8b8d8', raise: '#d8b27a', enrich: '#b4e07a', cleanse: '#b8fff0', evolve: '#c6ff8f', bless: '#fff0b0', miracle: '#ffffff', uplift: '#ffe08a', moon: '#dfe6ff', prophet: '#ffd36a', inspire: '#9fe0ff', ally: '#a8ffc8', obey: '#ffc84a', reshape: '#f0a8ff', avatar: '#fff0b8', exodus: '#a8e0ff', awaken: '#ffe9a8', age: '#ffe0a0', unify: '#ffd36a', colony: '#a8ffd8', orbitin: '#ffb070', orbitout: '#90b8ff', contact: '#c8f0ff' };
    const bad: Record<string, string> = { quake: '#ffb070', flood: '#4a9cff', plague: '#a8d040', madness: '#d060ff', iceage: '#c8f0ff', kaiju: '#ff7050', volcano: '#ff6a2a', wildfire: '#ff8a30', storm: '#b8d0ff', machine: '#ff5050', devourer: '#8a40c0', swarm: '#a050d0', flare: '#ffd070', gamma: '#90ffd0', entropy: '#c090ff', bolt: '#e8f0ff', meteor: '#ff9a50', asteroid: '#ff7a3a' };
    if (v.level === 'surface' && e.planet === v.id && this.surface) { const c = good[e.kind] || bad[e.kind]; if (c && !good[e.kind]) { for (let i = 0; i < (big ? 9 : e.kind === 'bolt' ? 1 : 4); i++) setTimeout(() => this.surface?.boom(c), i * 110); this.shake = Math.max(this.shake, big ? 1 : 0.4); } return; }
    if (v.level === 'system' && e.sys === v.id && (e.kind === 'supernova' || e.kind === 'flare' || e.kind === 'ignite' || e.kind === 'collapse')) {
      const s = glow(e.kind === 'collapse' ? '#ff9a50' : e.kind === 'ignite' ? '#ffe9b0' : '#fff', 1); this.addFx(s, e.kind === 'supernova' ? 3 : 1.6, (k) => { s.scale.setScalar(2 + k * (e.kind === 'supernova' ? 60 : 24)); s.material.opacity = 1 - k * k; }); this.shake = e.kind === 'supernova' ? 1.6 : 0.4; return;
    }
    if (v.level === 'system' && e.planet) {
      const o = this.systemPlanets.get(e.planet); if (!o) return;
      if (e.kind === 'fleet') { for (let i = 0; i < 7; i++) { const s = glow('#ffcf80', 0.16), from = new THREE.Vector3((Math.random() - 0.5) * 3, 0.8 + Math.random(), (Math.random() - 0.5) * 3).add(o.position); this.addFx(s, 1.2 + i * 0.1, (k) => { s.position.lerpVectors(from, o.position, k); }); } }
      const f = glow(good[e.kind] || bad[e.kind] || '#ffcf80', 0.5); this.addFx(f, 0.9, (k) => { f.position.copy(o.position); f.scale.setScalar(0.5 + k * 1.8); f.material.opacity = 1 - k; }); return;
    }
    if (v.level !== 'planet' || !this.globe) return;
    if (['gamma', 'entropy', 'swarm', 'flare', 'supernova'].includes(e.kind)) { this.globe.pulse(0.3, Math.random() * 6 - 3, bad[e.kind] || '#fff'); this.shake = 0.7; return; }
    if (e.planet !== v.id) return;
    const g = this.globe, lat = e.lat ?? 0.35, lon = e.lon ?? Math.PI / 2 - this.th + g.body.rotation.y, n = new THREE.Vector3(...dir(lat, lon));
    if (e.kind === 'shatter') { this.shatterFx(); return; }
    if (e.kind === 'fleet') { for (let i = 0; i < 9; i++) { const s = glow('#ff9a50', 0.09), a = new THREE.Vector3().randomDirection(), b = new THREE.Vector3().randomDirection(); this.addFx(s, 1.4 + i * 0.12, (k) => { s.position.copy(a).multiplyScalar(2.6 - k * 1.55).lerp(b.clone().multiplyScalar(1.05), k * 0.4); s.scale.setScalar(k > 0.9 ? 0.4 : 0.09); }); } return; }
    if (e.kind === 'bolt') {
      const pts: THREE.Vector3[] = []; for (let i = 0; i <= 9; i++) pts.push(n.clone().multiplyScalar(1 + (i / 9) * 0.6).add(new THREE.Vector3().randomDirection().multiplyScalar(i ? 0.045 : 0)));
      const l = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 40, 0.008, 5), new THREE.MeshBasicMaterial({ color: '#eaf4ff', transparent: true })), f = glow('#cfe2ff', 0.7); f.position.copy(n).multiplyScalar(1.03);
      this.addFx(l, 0.35, (k) => { (l.material as THREE.MeshBasicMaterial).opacity = Math.random() > 0.3 ? 1 - k : 0.2; }, g.body); this.addFx(f, 0.5, (k) => { f.material.opacity = 1 - k; }, g.body); this.shake = Math.max(this.shake, 0.15); return;
    }
    if (e.kind === 'meteor' || e.kind === 'asteroid') {
      const s = big ? 0.13 : 0.045, rock = new THREE.Group(), from = n.clone().multiplyScalar(3.2).add(new THREE.Vector3(0.9, 1.3, 0.4)), to = n.clone(); rock.add(new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), new THREE.MeshBasicMaterial({ color: '#ffb27a' })), glow('#ff8a3a', s * 9));
      for (let i = 1; i < 7; i++) { const q = glow('#ff6a2a', s * (7 - i), 0.5); q.position.copy(from).sub(to).normalize().multiplyScalar(i * s * 1.7); rock.add(q); }
      // The simulation has already applied the hit; the wave is held until the rock lands.
      this.addFx(rock, 0.6, (k) => { rock.position.lerpVectors(from, to, k * k); }, g.body);
      setTimeout(() => { if (this.globe !== g) return; const f = glow('#fff0d0', 1); f.position.copy(to).multiplyScalar(1.04); this.addFx(f, big ? 1.8 : 0.8, (k) => { f.scale.setScalar((big ? 3.2 : 1) * (0.4 + k)); f.material.opacity = 1 - k; }, g.body); g.paint(); g.pulse(lat, lon, big ? '#ff6a30' : '#ffb070'); this.shake = big ? 1.5 : 0.5; }, 600); return;
    }
    g.pulse(lat, lon, good[e.kind] || bad[e.kind] || '#fff');
    if (bad[e.kind]) this.shake = Math.max(this.shake, e.kind === 'quake' || big ? 1 : 0.35);
    if (e.kind === 'volcano') for (let i = 0; i < 12; i++) { const s = glow(i % 2 ? '#ff7a30' : '#ffcf70', 0.16), q = n.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.35)).normalize(); this.addFx(s, 0.9 + i * 0.09, (k) => { s.position.copy(n).lerp(q, k).normalize().multiplyScalar(1 + Math.sin(k * 3.14) * 0.42); s.material.opacity = 1 - k; }, g.body); }
    if (e.kind === 'devourer') { const o = new THREE.Group(); for (let i = 0; i < 9; i++) { const c = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => { const a = i * 0.7 + k * 0.42, d = 2.3 - k * 0.26; return new THREE.Vector3(Math.cos(a) * d, (1.6 - k * 0.42) * (i % 2 ? 1 : -1), Math.sin(a) * d); })); o.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.05, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#2b1038' : '#451a58', transparent: true }))); } this.addFx(o, 3.2, (k) => { o.rotation.y = k * 2.2; o.scale.setScalar(1.9 - Math.sin(k * 3.14) * 0.85); o.children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.sin(k * 3.14))); }); }
  }
  private shatterFx() {
    const g = this.globe!, u = g.mat.uniforms, a = u.uRock.value as THREE.Color, r = new Rng(4); g.group.visible = false; this.shake = 2;
    const core = glow('#fff2d0', 3); this.addFx(core, 2.6, (k) => { core.scale.setScalar(2.4 + k * 7); core.material.opacity = (1 - k) ** 1.5; });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 90), new THREE.MeshBasicMaterial({ color: '#ffb070', side: THREE.DoubleSide, transparent: true })); ring.rotation.x = 1.2; this.addFx(ring, 2, (k) => { ring.scale.setScalar(1 + k * 6); (ring.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
    for (let i = 0; i < 80; i++) { const d = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), m = new THREE.Mesh(new THREE.IcosahedronGeometry(r.range(0.07, 0.3), 0), new THREE.MeshStandardMaterial({ color: a, roughness: 1, flatShading: true, emissive: '#ff3a08', emissiveIntensity: 0.8 })), v = r.range(0.4, 1.5), s = r.range(1, 4); this.addFx(m, 60, (k) => { const t = k * 60, q = 0.8 + v * (1 - Math.exp(-t * 0.8)) * 1.3; m.position.copy(d).multiplyScalar(q); m.rotation.set(t * s * 0.3, t * s * 0.2, 0); (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.8 * Math.exp(-t * 0.6); }); }
  }

  /* ---------- input ---------- */
  private input() {
    const c = this.canvas, xy = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
    c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.pointers.set(e.pointerId, xy(e)); if (this.pointers.size === 1) this.moved = 0; else { this.pinch = this.span(); this.moved = 99; } this.overshoot = 0; });
    c.addEventListener('pointermove', (e) => {
      const o = this.pointers.get(e.pointerId); if (!o) return;
      const n = xy(e), dx = n.x - o.x, dy = n.y - o.y; this.pointers.set(e.pointerId, n);
      if (this.pointers.size === 1) { this.moved += Math.abs(dx) + Math.abs(dy); if (this.moved > 7) { const k = this.view.level === 'planet' ? 0.0055 * this.zoom : 0.006; this.vt = -dx * k; this.vp = -dy * k; this.orbit(this.vt, this.vp); } }
      else { const s = this.span(); if (this.pinch) this.scale(this.pinch / s); this.pinch = s; }
    });
    const up = (e: PointerEvent) => { const o = this.pointers.get(e.pointerId); this.pointers.delete(e.pointerId); if (this.pointers.size === 1) this.pinch = 0; if (o && !this.pointers.size && this.moved <= 7 && e.type === 'pointerup') { this.vt = this.vp = 0; this.tap(e.clientX, e.clientY); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.scale(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }
  private span() { const [a, b] = [...this.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  private orbit(t: number, p: number) { this.th += t; const flat = this.view.level === 'surface' ? 1.25 : this.view.level === 'planet' ? 2.7 : 1.5; this.ph = Math.max(this.view.level === 'planet' ? 0.4 : 0.15, Math.min(flat, this.ph + p)); }
  private scale(k: number) {
    const z = this.zoomTo * k, [a, b] = this.limits; this.zoomTo = Math.max(a, Math.min(b, z));
    // Pinching past the limit moves between scales of the universe.
    if (z > b) { this.overshoot += Math.log(z / b); if (this.overshoot > 0.35) { this.overshoot = -9; this.onZoomOut(); } } else if (z < a) { this.overshoot += Math.log(a / z); if (this.overshoot > 0.45) { this.overshoot = -9; this.onZoomIn(); } }
  }
  private tap(x: number, y: number) {
    const rc = this.canvas.getBoundingClientRect(), nd = new THREE.Vector2(((x - rc.left) / this.w) * 2 - 1, 1 - ((y - rc.top) / this.h) * 2), ray = new THREE.Raycaster(); ray.setFromCamera(nd, this.cam);
    if (this.view.level === 'planet' && this.globe) {
      const s = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3()); if (!s) return;
      const l = this.globe.body.worldToLocal(s).normalize(); this.onTapPoint(Math.asin(l.y), Math.atan2(l.z, l.x)); return;
    }
    if (this.view.level === 'surface' && this.surface) { const h = ray.intersectObjects([this.surface.tiles, this.surface.water])[0]; if (h) { const q = h.point.clone().addScaledVector(h.face!.normal, -0.02), i = this.surface.at(q.x, q.z); if (i >= 0) this.onTapCell(i); } return; }
    let best: Label | null = null, bd = 52; for (const a of this.anchors) { const v = a.o.getWorldPosition(new THREE.Vector3()).project(this.cam), d = Math.hypot(((v.x + 1) / 2) * this.w - (x - rc.left), ((1 - v.y) / 2) * this.h - (y - rc.top)); if (v.z < 1 && d < bd) { bd = d; best = a.l; } } best?.tap();
  }

  /* ---------- frame ---------- */
  frame(now: number) {
    const raw = (now - this.last) / 1000, dt = Math.min(0.05, raw || 0.016); this.last = now; this.time += dt;
    // Shed resolution on phones that cannot keep up.
    if (raw > 0.03 && raw < 0.4) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 90 && this.ratio > 1) { this.slow = 0; this.ratio = Math.max(1, this.ratio * 0.8); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(this.w, this.h, false); }
    if (!this.pointers.size) { this.orbit(this.vt, this.vp); this.vt *= 0.93; this.vp *= 0.93; if (this.view.level === 'galaxy' || this.view.level === 'universe') this.th += dt * 0.012; }
    this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 7);
    const d = this.dist * this.zoom * (this.view.level === 'planet' ? this.fit() * 0.98 : Math.pow(this.fit(), this.view.level === 'galaxy' ? 0.85 : this.view.level === 'surface' ? 0.78 : 0.62)), sp = Math.sin(this.ph); this.shake *= Math.exp(-dt * 3.5);
    const j = () => (Math.random() - 0.5) * this.shake * d * 0.022;
    this.cam.position.set(Math.sin(this.th) * sp * d + j(), Math.cos(this.ph) * d + this.lookY + j(), Math.cos(this.th) * sp * d + j()); this.cam.lookAt(0, this.lookY, 0);
    // Shift the projection so the subject sits in the free area above the dock.
    this.cam.setViewOffset(this.w, this.h, 0, this.h * this.bottomInset * 0.5, this.w, this.h); this.cam.updateMatrixWorld();
    for (const t of this.ticks) t(dt, this.time);
    this.fx = this.fx.filter((f) => { f.t += dt; const k = Math.min(1, f.t / f.life); f.f(k); if (k >= 1) f.o.removeFromParent(); return k < 1; });
    this.renderer.render(this.scene, this.cam);
    const v = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion);
    for (const a of this.anchors) { a.o.getWorldPosition(v).addScaledVector(upv, -a.off).project(this.cam); a.l.x = ((v.x + 1) / 2) * this.w; a.l.y = ((1 - v.y) / 2) * this.h; a.l.show = v.z < 1; }
    // Push overlapping labels downwards so every name stays readable.
    const ls = this.labels.filter((l) => l.show).sort((p, q) => p.y - q.y);
    for (let i = 1; i < ls.length; i++) for (let k = 0; k < i; k++) if (Math.abs(ls[i].x - ls[k].x) < 92 && ls[i].y - ls[k].y < 38 && ls[i].y >= ls[k].y - 38) ls[i].y = ls[k].y + 38;
  }
}
