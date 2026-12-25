import * as THREE from 'three';
import type { Planet } from '../sim/types';
import { biome, radiation, temperature } from '../sim/gen';
import { BIOMES } from '../sim/data';
import { Rng } from '../sim/rng';
import { dir, heightMap, HH, HW } from './height';

const DW = 128, DH = 64;
export const NOISE = /* glsl */ `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<6;i++){if(i>=o)break;s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

const VERT = /* glsl */ `
precision highp float; uniform sampler2D tH,tD; uniform float uSea,uGas,uTemp; varying vec3 vN; varying vec3 vP; varying vec3 vW;
void main(){ vN=normalize(position); vec2 uv=vec2(atan(vN.z,vN.x)/6.2831853+.5,asin(clamp(vN.y,-1.,1.))/3.1415926+.5);
 float h=texture2D(tH,uv).r+(texture2D(tD,uv).a-.5)*1.2; float d=uGas>.5?0.:max(0.,h-uSea)*.055;
 vec3 p=position*(1.+d); vec4 mv=modelViewMatrix*vec4(p,1.); vP=mv.xyz; vW=normalMatrix*vN; gl_Position=projectionMatrix*mv; }`;
const FRAG = /* glsl */ `
precision highp float; uniform sampler2D tH,tD; uniform float uSea,uTemp,uAir,uTox,uRad,uBio,uT,uGas,uAsh,uPlague,uWar,uSwarm,uDead;
uniform vec3 uSeed,uSun,uRock,uVeg,uSeaC,uSand,uSunC,uSky; uniform vec4 uWave; uniform vec3 uWaveC; varying vec3 vN,vP,vW;
${NOISE}
vec2 toUv(vec3 n){return vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.1415926+.5);}
float H(vec2 u){return texture2D(tH,u).r+(texture2D(tD,u).a-.5)*1.2;}
void main(){
 vec3 n=normalize(vN),N=normalize(vW),V=normalize(-vP),col; float spec=0.,glow=0.; vec3 emit=vec3(0.);
 vec2 uv=toUv(n); vec4 d=texture2D(tD,uv);
 float cl=0.;
 if(uGas>.5){
  float w=fbm(n*vec3(2.,5.,2.)+uSeed+vec3(uT*.02,0,0),OCT)-.5; float b=n.y*5.5+w*1.9;
  float s1=.5+.5*sin(b*2.+uSeed.x), s2=.5+.5*sin(b*5.3+uSeed.y);
  col=mix(uRock,uSand,s1); col=mix(col,uSky,s2*.35); col*=.78+.45*fbm(n*vec3(3.,18.,3.)+uSeed+w*2.,OCT);
  vec3 sp=normalize(vec3(sin(uSeed.x),-.35,cos(uSeed.x))); float ds=length((n-sp)*vec3(1.,1.9,1.)); col=mix(col,uSand*1.15,smoothstep(.34,.2,ds)*.75); col*=1.-.35*smoothstep(.05,0.,abs(ds-.3));
  col=mix(col,col*vec3(.7,1.1,.75)+vec3(0.,.05,.02),uBio*.35);
 } else {
  float e=1./256.; float dt=(fbm(n*13.+uSeed,OCT)-.48)*.13; float h0=H(uv),h=h0+dt;
  float hx=H(uv+vec2(e,0.))-H(uv-vec2(e,0.)), hy=H(uv+vec2(0.,e*2.))-H(uv-vec2(0.,e*2.));
  float lat=n.y, T=uTemp+13.-40.*lat*lat-max(0.,h-uSea)*30.+(vn(n*6.+uSeed)-.5)*9.;
  float land=smoothstep(-.006,.008,h-uSea), up=clamp((h-uSea)/(1.02-uSea),0.,1.);
  float wet=clamp(uSea*1.05+(fbm(n*2.6+uSeed.zxy,OCT)-.5)*1.1-abs(abs(lat)-.38)*.3+.16,0.,1.);
  vec3 g=mix(uSand,uRock,smoothstep(.25,.8,up+dt*2.)); g*=.84+.4*vn(n*32.+uSeed);
  float veg=uBio*smoothstep(-14.,4.,T)*smoothstep(130.,60.,T)*smoothstep(.12,.5,wet+uBio*.22)*(1.-smoothstep(.6,.88,up));
  vec3 vg=mix(uVeg*1.28,uVeg*.62,smoothstep(.35,.85,wet+dt)); g=mix(g,vg,clamp(veg*1.25,0.,.95));
  g=mix(g,uSand*1.05,smoothstep(.028,.0,h-uSea)*.7*step(.02,uSea));
  g=mix(g,vec3(.9,.94,.98),smoothstep(1.,-7.,T)*smoothstep(.0,.12,uSea+uAir*.1));
  vec3 bN=vec3(0.); if(land>.5){ vec3 tu=normalize(cross(vec3(0.,1.,0.),n)+1e-4),tv=cross(n,tu); bN=(tu*hx-tv*hy)*3.1; }
  float dep=clamp((uSea-h)*3.4,0.,1.); vec3 o=mix(uSeaC*1.75+vec3(.02,.07,.06),uSeaC*.62,smoothstep(0.,.75,dep));
  float ice=smoothstep(-5.,-13.,T+dt*30.); o=mix(o,vec3(.8,.9,.95)*(.86+.2*vn(n*24.)),ice); spec=(1.-land)*(1.-ice);
  float hot=smoothstep(120.,190.,uTemp);
  if(hot>0.){ float cr=1.-abs(fbm(n*7.+uSeed,OCT)*2.-.95); vec3 lv=vec3(1.,.24,.03)*(.45+.95*vn(n*11.+vec3(uT*.15))); float seaL=(1.-land)*hot; float ck=smoothstep(.86,.98,cr)*hot*land;
   emit+=lv*(seaL*1.05+ck*.95); o*=1.-hot; g*=mix(1.,.6,hot); spec*=1.-hot; }
  col=mix(o,g,land);
  col=mix(col,vec3(.09,.075,.07),d.g*land*.88); emit+=vec3(1.,.36,.08)*d.b*(.7+.5*vn(n*30.+uT*.4))*1.4;
  if(uRad>.4){ float gv=smoothstep(.6,.8,vn(n*9.+uSeed.yzx)); emit+=vec3(.1,.9,.6)*gv*(uRad-.4)*.75*(.7+.3*sin(uT+n.x*9.)); }
  if(uPlague>0.) col=mix(col,vec3(.42,.5,.1),smoothstep(.5,.72,fbm(n*5.+uT*.05,OCT)+uPlague*.12)*.75);
  N=normalize(N-(mat3(viewMatrix)*bN));
  vec3 q=n*2.7+uSeed+vec3(uT*.012,0.,uT*.007); float c=fbm(q+fbm(q*1.7,OCT)*1.1,OCT);
  float cov=clamp(uAir*.7+uSea*.35,0.,1.)*step(.08,uAir); cl=smoothstep(.66-cov*.2,.86-cov*.2,c)*min(1.,uAir*2.2);
  cl=max(cl,uAsh*smoothstep(.3,.6,c)); vec3 cc=mix(vec3(.96),uSky,.25+uTox*.75); cc=mix(cc,vec3(.23,.2,.19),uAsh); col=mix(col,cc,cl*.86); emit*=1.-cl*.75; spec*=1.-cl;
 }
 float L=dot(N,uSun), day=smoothstep(-.12,.42,L), wrap=max(0.,L)*.92+.045;
 vec3 lit=col*(uSunC*wrap*1.3+vec3(.03,.035,.055));
 vec3 hv=normalize(uSun+V); lit+=uSunC*spec*pow(max(0.,dot(normalize(vW),hv)),240.)*.3*day;
 float city=d.r*(1.-cl*.5); float grid=.35+.95*step(.45,vn(n*70.+uSeed)); lit+=vec3(1.,.78,.42)*city*grid*(.16+1.25*(1.-day));
 if(uWar>0.) lit+=vec3(1.,.45,.12)*city*step(.84,vn(n*40.+floor(uT*5.)))*2.2;
 if(uSwarm>0.) lit=mix(lit,vec3(.16,.02,.2),smoothstep(.55,.7,fbm(n*6.+vec3(uT*.3,0.,0.),OCT))*.8);
 lit+=emit;
 float rim=pow(1.-max(0.,dot(normalize(vW),V)),3.); lit+=uSky*rim*(uGas>.5?.5:min(1.,uAir*1.7))*(.15+day)*.95;
 if(uWave.w>0.){ float a=acos(clamp(dot(n,uWave.xyz),-1.,1.)),k=uWave.w*3.3; float ring=smoothstep(.34,0.,abs(a-k)); lit+=uWaveC*(ring*1.25+smoothstep(k,0.,a)*.22)*(1.-uWave.w); }
 gl_FragColor=vec4(pow(lit,vec3(.92)),1.);
 #include <colorspace_fragment>
}`;
const ATM_F = /* glsl */ `precision highp float; varying vec3 vN,vP; uniform vec3 uSky,uSun; uniform float uA;
void main(){ vec3 V=normalize(-vP); float f=dot(normalize(vN),V);
 float r=smoothstep(0.,-.62,f); float s=smoothstep(-.5,.6,dot(normalize(vN),uSun)); gl_FragColor=vec4(uSky*r*r*(s*1.15+.06)*uA,1.);
 #include <colorspace_fragment>
}`;
const ATM_V = `varying vec3 vN,vP; void main(){ vN=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position,1.); vP=m.xyz; gl_Position=projectionMatrix*m; }`;

const hCache = new Map<number, THREE.DataTexture>();
function heightTex(p: Planet) {
  let t = hCache.get(p.id);
  // The seed guards against a planet id being reused by a new universe.
  if (t && t.userData.seed === p.seed) return t;
  t?.dispose();
  const a = p.gas ? new Uint8Array(HW * HH) : heightMap(p);
  t = new THREE.DataTexture(a, HW, HH, THREE.RedFormat);
  t.userData.seed = p.seed;
  t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  hCache.set(p.id, t);
  if (hCache.size > 48) { const k = hCache.keys().next().value!; hCache.get(k)!.dispose(); hCache.delete(k); }
  return t;
}
const geoHi = new THREE.SphereGeometry(1, 128, 80), geoLo = new THREE.SphereGeometry(1, 48, 32), geoAtm = new THREE.SphereGeometry(1, 64, 40);
const WHITE = new THREE.Color('#fff');
const col = (s: string) => new THREE.Color(s);

export class Globe {
  group = new THREE.Group(); body = new THREE.Group(); mat: THREE.ShaderMaterial; atm: THREE.ShaderMaterial; atmMesh: THREE.Mesh;
  private data = new Uint8Array(DW * DH * 4); private dataTex: THREE.DataTexture; private stamp = -1; private look = '';
  private moons: THREE.Mesh[] = []; private ring: THREE.Mesh | null = null; private wave = -1;
  constructor(public p: Planet, private hi: boolean) {
    const r = new Rng(p.seed);
    this.dataTex = new THREE.DataTexture(this.data, DW, DH, THREE.RGBAFormat);
    this.dataTex.wrapS = THREE.RepeatWrapping; this.dataTex.magFilter = this.dataTex.minFilter = THREE.LinearFilter;
    const u = (v: unknown) => ({ value: v });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, defines: { OCT: hi ? 5 : 3 },
      uniforms: {
        tH: u(heightTex(p)), tD: u(this.dataTex), uSea: u(0), uTemp: u(0), uAir: u(0), uTox: u(0), uRad: u(0), uBio: u(0), uT: u(0), uGas: u(p.gas ? 1 : 0), uAsh: u(0), uPlague: u(0), uWar: u(0), uSwarm: u(0), uDead: u(0),
        uSeed: u(new THREE.Vector3(r.range(0, 30), r.range(0, 30), r.range(0, 30))), uSun: u(new THREE.Vector3(0.5, 0.5, 0.7).normalize()), uSunC: u(col('#fff')),
        uRock: u(col('#777')), uVeg: u(col('#484')), uSeaC: u(col('#148')), uSand: u(col('#ca8')), uSky: u(col('#8bf')), uWave: u(new THREE.Vector4(0, 1, 0, 0)), uWaveC: u(col('#fff')),
      },
    });
    this.body.add(new THREE.Mesh(hi ? geoHi : geoLo, this.mat));
    this.atm = new THREE.ShaderMaterial({ vertexShader: ATM_V, fragmentShader: ATM_F, uniforms: { uSky: u(col('#8bf')), uSun: this.mat.uniforms.uSun, uA: u(1) }, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.atmMesh = new THREE.Mesh(geoAtm, this.atm); this.atmMesh.scale.setScalar(1.13);
    this.group.add(this.body, this.atmMesh);
    this.body.rotation.z = r.range(-0.35, 0.35);
    this.snap();
  }
  /** Jump straight to the planet's current climate instead of easing there. */
  snap() { this.sync(1); }
  private sync(k: number) {
    const p = this.p, u = this.mat.uniforms, to = (n: string, v: number) => (u[n].value += (v - u[n].value) * k), b = biome(p), r = new Rng(p.seed ^ 9);
    to('uSea', p.gas ? 0 : (p.env.water / 100) * 0.97); to('uTemp', temperature(p)); to('uAir', p.env.air / 100); to('uTox', Math.max(0, (p.env.tox - 25) / 75)); to('uRad', radiation(p) / 100); to('uBio', p.life ? (p.life.stage === 1 ? 0.12 : p.life.biomass / 100) : 0);
    to('uAsh', p.fx.ash ? 0.85 : 0); to('uPlague', p.fx.plague ? 1 : 0); to('uWar', p.fx.war ? 1 : 0); to('uSwarm', p.fx.swarm ? 1 : 0);
    const key = b;
    if (key !== this.look || k < 1) {
      this.look = key;
      const j = r.range(-0.03, 0.03), hs = (c: string, dh = 0, ds = 0, dl = 0) => col(c).offsetHSL(j + dh, ds, dl);
      const rock: Record<string, string> = { lava: '#2b2023', toxic: '#6b6836', irradiated: '#4a5a58', ice: '#8fa3b0', desert: '#a4623c', barren: '#7a7068', gas: '#c98d63', ocean: '#7d7a5a', tundra: '#77766a', jungle: '#5d5236', temperate: '#77684c' };
      const sand: Record<string, string> = { lava: '#4a322c', toxic: '#a39a4c', irradiated: '#7d8a74', ice: '#cfdde6', desert: '#dba869', barren: '#a59a8c', gas: '#f0dcb8', ocean: '#e2cf9d', tundra: '#a39c80', jungle: '#a08d58', temperate: '#c4ab74' };
      const veg: Record<string, string> = { lava: '#a5432a', toxic: '#8a4f9e', irradiated: '#2fae8c', ice: '#6d96a8', desert: '#8a8f3e', tundra: '#66804f', jungle: '#1f7a3a', ocean: '#4d9a55', temperate: '#4f8c3c', barren: '#777', gas: '#4a8' };
      const sea: Record<string, string> = { toxic: '#5c6a18', irradiated: '#146a5c', ice: '#1f5877', desert: '#1c6a7a', jungle: '#0d6470', lava: '#331', tundra: '#24536f' };
      const sky: Record<string, string> = { toxic: '#c6c84e', irradiated: '#5fe8c0', ice: '#b8e0f5', desert: '#efb98a', jungle: '#8fe0d0', lava: '#ff7a42', tundra: '#a6cde0', barren: '#999', gas: '#f0c8a0' };
      const gh = p.gas ? r.range(0, 1) : 0, ease = (n: string, c: THREE.Color) => (k < 1 ? u[n].value.lerp(c, k) : u[n].value.copy(c));
      ease('uRock', hs(rock[b], gh)); ease('uSand', hs(sand[b], gh)); ease('uVeg', hs(veg[b], r.range(-0.05, 0.05))); ease('uSeaC', hs(sea[b] || '#12518a')); ease('uSky', hs(sky[b] || '#7db8f5', p.gas ? gh : 0));
    }
    this.atm.uniforms.uSky.value.copy(u.uSky.value); this.atm.uniforms.uA.value = p.gas ? 0.7 : Math.min(1, p.env.air / 45);
  }
  /** Repaint city lights, scorches, lava and terrain edits. */
  paint() {
    const p = this.p, d = this.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = 128; }
    const stampAt = (lat: number, lon: number, rad: number, f: (k: number, i: number) => void) => {
      const c = dir(lat, lon), jr = Math.ceil((rad / Math.PI) * DH) + 1, j0 = Math.floor((lat / Math.PI + 0.5) * DH);
      for (let j = Math.max(0, j0 - jr); j <= Math.min(DH - 1, j0 + jr); j++) for (let i = 0; i < DW; i++) {
        const q = dir(((j + 0.5) / DH - 0.5) * Math.PI, ((i + 0.5) / DW - 0.5) * 2 * Math.PI), a = Math.acos(Math.min(1, q[0] * c[0] + q[1] * c[1] + q[2] * c[2])) / rad;
        if (a < 1) f(1 - a, (j * DW + i) * 4);
      }
    };
    const add = (i: number, v: number) => (d[i] = Math.max(0, Math.min(255, d[i] + v)));
    if (p.civ) { const a = 60 + p.civ.age * 28; for (const t of p.towns) stampAt(t.lat, t.lon, 0.07 + t.size * 0.05 + p.civ.age * 0.014, (k, i) => add(i, a * Math.sqrt(k) * (p.civ!.age < 1 ? 0.5 : 1))); }
    for (const s of p.scars) stampAt(s.lat, s.lon, s.r, (k, i) => {
      if (s.kind === 'raise') add(i + 3, 62 * k);
      else if (s.kind === 'crater') { add(i + 3, k > 0.45 ? -46 * k : 24 * k); add(i + 1, 190 * k * (0.35 + s.heat * 0.65)); if (k > 0.4) add(i + 2, 230 * k * s.heat); }
      else if (s.kind === 'lava') { add(i + 3, 40 * k); add(i + 1, 200 * k); add(i + 2, 255 * k * k * Math.max(0.12, s.heat)); }
      else { add(i + 1, 210 * k * s.heat); add(i + 2, 130 * k * k * s.heat ** 3); }
    });
    this.dataTex.needsUpdate = true;
  }
  pulse(lat: number, lon: number, color: string) { const [x, y, z] = dir(lat, lon); this.mat.uniforms.uWave.value.set(x, y, z, 0.001); this.mat.uniforms.uWaveC.value.set(color); this.wave = 0; }
  private satellites() {
    const p = this.p;
    while (this.moons.length < p.moons) {
      const r = new Rng(p.seed + this.moons.length * 31), m = new THREE.Mesh(geoLo, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(r.range(0.05, 0.13), 0.12, r.range(0.45, 0.7)), roughness: 1 }));
      m.scale.setScalar(r.range(0.07, 0.16)); m.userData = { d: 1.55 + this.moons.length * 0.27, s: r.range(0.1, 0.25), i: r.range(-0.4, 0.4), p: r.range(0, 6) };
      this.moons.push(m); this.group.add(m);
    }
    if (p.rings && !this.ring) {
      const g = new THREE.RingGeometry(1.35, 2.15, 96, 1);
      this.ring = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { c: this.mat.uniforms.uSand },
        vertexShader: 'varying float r; void main(){ r=length(position.xy); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `precision highp float; varying float r; uniform vec3 c; ${NOISE} void main(){ float a=.25+.75*vn(vec3(r*26.,1.,2.)); a*=smoothstep(1.35,1.45,r)*smoothstep(2.15,2.0,r)*(1.-.85*smoothstep(.03,.0,abs(r-1.82))); gl_FragColor=vec4(c*1.05,a*.72);\n#include <colorspace_fragment>\n}` }));
      this.ring.rotation.x = Math.PI / 2 - 0.25; this.group.add(this.ring);
    }
  }
  update(dt: number, time: number, sunView: THREE.Vector3, sunColor: THREE.Color) {
    const u = this.mat.uniforms;
    u.uT.value = time; u.uSun.value.copy(sunView); u.uSunC.value.copy(sunColor).lerp(WHITE, 0.45);
    this.sync(Math.min(1, dt * 1.6));
    const now = Math.floor(time * 1.3);
    if (now !== this.stamp) { this.stamp = now; this.paint(); this.satellites(); }
    this.body.rotation.y += dt * (this.hi ? 0.035 : 0.12);
    if (this.wave >= 0) { this.wave += dt * 0.55; u.uWave.value.w = this.wave >= 1 ? 0 : Math.max(0.001, this.wave); if (this.wave >= 1) this.wave = -1; }
    for (const m of this.moons) { const o = m.userData, a = o.p + time * o.s; m.position.set(Math.cos(a) * o.d, Math.sin(a) * o.i, Math.sin(a) * o.d); }
  }
  dispose() { this.mat.dispose(); this.atm.dispose(); this.dataTex.dispose(); this.moons.forEach((m) => (m.material as THREE.Material).dispose()); }
}
export const biomeColor = (p: Planet) => BIOMES[biome(p)].color;
