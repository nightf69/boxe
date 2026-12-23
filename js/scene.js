// La salle : ring, cordes, public, projecteurs, et la chaîne de rendu.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const BLUE = 0x0b2f86, RED = 0xb3121d, RING = 3.05;
const FONT = '"Big Shoulders Display", Impact, sans-serif';

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function heightToNormal(w, h, f, k) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), H = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = f(i, j);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (H[j * w + (i + 1) % w] - H[j * w + (i + w - 1) % w]) * k, dy = (H[((j + 1) % h) * w + i] - H[((j + h - 1) % h) * w + i]) * k, l = 1 / Math.hypot(dx, dy, 1), o = (j * w + i) * 4;
    im.data[o] = (-dx * l * .5 + .5) * 255; im.data[o + 1] = (dy * l * .5 + .5) * 255; im.data[o + 2] = (l * .5 + .5) * 255; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/** Traînée d'air derrière un gant ou un pied lancé. */
class Trainee {
  constructor(scene, couleur, n = 16) {
    this.n = n; this.pts = []; this.a = 0; const g = new THREE.BufferGeometry(), idx = []; this.pos = new Float32Array(n * 6); this.k = new Float32Array(n * 2); this.v = new Float32Array(n * 2); for (let i = 0; i < n; i++) { this.v[i * 2] = -1; this.v[i * 2 + 1] = 1; if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.k, 1)); g.setAttribute('v', new THREE.BufferAttribute(this.v, 1)); g.setIndex(idx);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(couleur) } }, vertexShader: 'attribute float k,v;varying float K,W;void main(){K=k;W=v;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float K,W;void main(){float e=1.-W*W;gl_FragColor=vec4(mix(c,vec3(1.),.35)*e*e*K*K*.42,1.);}' })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m);
  }
  /** p : position du gant ou du pied, null si rien ne part. */
  suivre(p, dt, cam, large) {
    for (const q of this.pts) q.t -= dt / .16; if (p && dt > 0) { const d = this.pts[0]; if (d && d.p.distanceTo(p) > .9) this.pts.length = 0; this.pts.unshift({ p: p.clone(), t: 1, l: large }); } this.pts = this.pts.filter(q => q.t > 0).slice(0, this.n); const N = this.pts.length; if (!(this.m.visible = N > 2)) return;
    const t = new THREE.Vector3(), o = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i < this.n; i++) { const j = Math.min(i, N - 1), q = this.pts[j]; t.copy(this.pts[Math.max(0, j - 1)].p).sub(this.pts[Math.min(N - 1, j + 1)].p); o.copy(q.p).sub(cam.position); w.crossVectors(t, o); if (w.lengthSq() > 1e-10) w.normalize(); w.multiplyScalar(q.l * (.35 + .65 * q.t)); this.pos.set([q.p.x - w.x, q.p.y - w.y, q.p.z - w.z, q.p.x + w.x, q.p.y + w.y, q.p.z + w.z], i * 6); const k = i < N ? q.t * Math.min(1, t.length() * 9) * Math.min(1, i / 2) : 0; this.k[i * 2] = this.k[i * 2 + 1] = k; }
    const A = this.m.geometry.attributes; A.position.needsUpdate = A.k.needsUpdate = true;
  }
}

export class Arena {
  constructor(canvas, quality) {
    this.nom = 'KICKBOXING';
    this.q = quality; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.22; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x05060a); this.scene.fog = new THREE.FogExp2(0x0a0c14, .042);
    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, .08, 80); this.shake = 0; this.time = 0;
    this.buildEnv(); this.buildLights(); this.buildRing(); this.buildHall(); this.buildParticles(); this.trainees = [new Trainee(this.scene, 0x6f94ff), new Trainee(this.scene, 0xff6a4a)];
  }

  buildEnv() { // éclairage d'ambiance : boîtes à lumière au-dessus d'un ring clair
    const s = new THREE.Scene(), box = (w, h, d, c, i, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    s.background = new THREE.Color(0x07080d);
    box(1.6, .1, 6, 0xfff0dc, 13, -2.6, 5.4, 0); box(1.6, .1, 6, 0xfff0dc, 13, 2.6, 5.4, 0); box(5, .1, 1.2, 0xf2f5ff, 9, 0, 5.4, -4); box(5, .1, 1.2, 0xf2f5ff, 9, 0, 5.4, 4);
    box(.4, 3, 5, 0x3a62ff, 2.4, -9, 2, -3); box(.4, 3, 5, 0xff3b30, 2.0, 9, 2, -3); box(9, .1, 9, 0xc9c2b4, .42, 0, -1.3, 0); box(20, 5, .2, 0x20283c, .6, 0, 1.5, 11); box(20, 5, .2, 0x20283c, .6, 0, 1.5, -11);
    const p = new THREE.PMREMGenerator(this.renderer); this.scene.environment = p.fromScene(s, .025).texture; this.scene.environmentIntensity = .40; p.dispose();
  }

  buildLights() {
    const S = this.scene, spot = (c, i, p, t, ang, pen, sh) => { const l = new THREE.SpotLight(c, i, 0, ang, pen, 1.6); l.position.copy(p); l.target.position.copy(t); S.add(l, l.target); if (sh) { l.castShadow = true; l.shadow.mapSize.set(sh, sh); l.shadow.camera.near = 2; l.shadow.camera.far = 11; l.shadow.bias = -.00012; l.shadow.normalBias = .012; l.shadow.radius = 3; } return l; };
    this.key = spot(0xfff1de, 92, V(-2.1, 6.1, 1.6), V(0, .7, -.3), .62, .7, this.q.shadow);
    this.key2 = spot(0xe8efff, 22, V(2.7, 5.9, -1.2), V(0, .7, 0), .66, .8, this.q.shadow2);
    this.rimB = spot(0x5f86ff, 62, V(-4.6, 3.4, -4.6), V(0, 1.2, 0), .5, .9); this.rimR = spot(0xff6a4a, 44, V(4.8, 3.2, -4.4), V(0, 1.2, 0), .5, .9); this.back = spot(0xdfe8ff, 20, V(0, 5.6, 4.6), V(0, 1.1, 0), .55, .9);
    S.add(new THREE.HemisphereLight(0x8fa0c8, 0xb8a78c, .20));
  }

  buildRing() {
    const S = this.scene, R = RING, A = R + .62; this.ring = new THREE.Group(); S.add(this.ring);
    const tapis = (x, w) => {
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#cfcabd'; x.fillRect(0, 0, w, w); const m = w / (2 * A), c = w / 2;
      x.save(); x.globalAlpha = .5; for (let i = 0; i < 240; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1), s = rnd(60, 340); x.save(); x.translate(rnd(w), rnd(w)); x.rotate(rnd(6)); x.scale(s, s * rnd(.3, 1)); g.addColorStop(0, i % 3 ? 'rgba(120,112,98,.10)' : 'rgba(236,232,220,.14)'); g.addColorStop(1, 'rgba(120,112,98,0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } x.restore();
      x.fillStyle = '#12348f'; for (const [a, b, d, e] of [[0, 0, w, .52 * m], [0, w - .52 * m, w, .52 * m], [0, 0, .52 * m, w], [w - .52 * m, 0, .52 * m, w]]) x.fillRect(a, b, d, e);
      x.fillStyle = '#a5141d'; for (const [a, b] of [[0, 0], [w, w]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a + (a ? -1 : 1) * 1.55 * m, b); x.lineTo(a, b + (b ? -1 : 1) * 1.55 * m); x.fill(); }
      x.translate(c, c); x.strokeStyle = '#12348f'; x.lineWidth = .075 * m; x.beginPath(); x.arc(0, 0, 1.32 * m, 0, 7); x.stroke(); x.lineWidth = .02 * m; x.beginPath(); x.arc(0, 0, 1.20 * m, 0, 7); x.stroke();
      x.fillStyle = '#12348f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${1.02 * m}px ${FONT}`; x.fillText(this.nom, 0, .05 * m, 1.86 * m); x.fillStyle = '#a5141d'; x.fillRect(-.86 * m, .50 * m, 1.72 * m, .055 * m); x.fillRect(-.86 * m, -.52 * m, 1.72 * m, .055 * m);
      x.setTransform(1, 0, 0, 1, 0, 0); // traces de semelles, plis, gouttes
      for (let i = 0; i < 900; i++) { const a = rnd(6.28), d = Math.pow(rnd(), .7) * 2.5 * m; x.save(); x.translate(c + Math.cos(a) * d, c + Math.sin(a) * d); x.rotate(rnd(6)); x.strokeStyle = `rgba(48,42,36,${rnd(.02, .11)})`; x.lineWidth = rnd(2, 9); x.beginPath(); x.arc(0, 0, rnd(10, 60), 0, rnd(.3, 1.4)); x.stroke(); x.restore(); }
      x.strokeStyle = 'rgba(40,36,30,.16)'; x.lineWidth = 2; for (const k of [w / 3, 2 * w / 3]) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, w); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(w, k); x.stroke(); }
      for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(60,50,40,${rnd(.04, .14)})`; x.beginPath(); x.arc(c + rnd(-2.2, 2.2) * m, c + rnd(-2.2, 2.2) * m, rnd(1, 5), 0, 7); x.fill(); }
    }, cv = canvasTex(2048, 2048, tapis); this.repeindre = () => { tapis(cv.image.getContext('2d'), 2048); cv.needsUpdate = true; };
    const nm = heightToNormal(256, 256, (i, j) => Math.sin(i * Math.PI / 4) * .5 * (((i >> 3) + (j >> 3)) & 1 ? 1 : .4) + Math.sin(j * Math.PI / 4) * .5 * (((i >> 3) + (j >> 3)) & 1 ? .4 : 1) + Math.random() * .3, .55); nm.repeat.set(26, 26);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2 * A).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: cv, normalMap: nm, color: 0x8f8f8f, normalScale: new THREE.Vector2(.5, .5), roughness: .82 })); top.receiveShadow = true; this.ring.add(top);
    const sk = canvasTex(2048, 256, (x, w, h) => { x.fillStyle = '#0a1c4d'; x.fillRect(0, 0, w, h); x.fillStyle = '#a5141d'; x.fillRect(0, h * .86, w, h * .05); x.fillStyle = '#d9d3c4'; x.fillRect(0, h * .80, w, h * .025); x.font = `900 ${h * .5}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 3; i++) x.fillText('COMBAT EN DIRECT', w * (i + .5) / 3, h * .44, w * .3); for (let i = 0; i < 60; i++) { const g = x.createLinearGradient(i * 34, 0, i * 34 + 34, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, `rgba(0,0,0,${rnd(.05, .22)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(i * 34, 0, 34, h); } });
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 1.05), new THREE.MeshStandardMaterial({ map: sk, roughness: .8 })); m.position.set(Math.sin(i * Math.PI / 2) * A, -.525, Math.cos(i * Math.PI / 2) * A); m.rotation.y = i * Math.PI / 2; this.ring.add(m); }
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: .32 }), pad = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .38, clearcoat: .4, clearcoatRoughness: .35 });
    const post = new THREE.CylinderGeometry(.055, .055, 2.7, 20), cush = new THREE.CapsuleGeometry(.085, .12, 6, 14), big = new THREE.CapsuleGeometry(.14, 1.02, 8, 20);
    const col = [0x163da3, 0xe6e1d4, 0xc01622, 0xe6e1d4], hs = [.46, .77, 1.08, 1.39]; this.ropes = [];
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
      const p = new THREE.Mesh(post, steel); p.position.set(sx * (R + .3), .2, sz * (R + .3)); p.castShadow = true; this.ring.add(p);
      const b = new THREE.Mesh(big, pad(col[i])); b.position.set(sx * (R + .08), .93, sz * (R + .08)); b.scale.set(1, 1, .62); b.rotation.y = Math.atan2(sx, sz); b.castShadow = true; this.ring.add(b);
      for (const h of hs) { const c = new THREE.Mesh(cush, steel); c.rotation.set(0, Math.atan2(sx, sz), 0); c.rotateX(Math.PI / 2); c.scale.setScalar(.32); c.position.set(sx * (R + .19), h, sz * (R + .19)); this.ring.add(c); }
    });
    const rc = [0xb5121c, 0xe9e5da, 0x163da3, 0xe9e5da];
    for (let s = 0; s < 4; s++) hs.forEach((h, k) => {
      const g = new THREE.CylinderGeometry(.021, .021, 2 * R + .1, 10, 40).rotateZ(Math.PI / 2), pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / R; pa.setY(i, pa.getY(i) - .035 * (1 - u * u)); } g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: rc[k], roughness: .42, clearcoat: .25 })); const a = s * Math.PI / 2; m.position.set(Math.sin(a) * R, h, Math.cos(a) * R); m.rotation.y = a; m.castShadow = true; this.ring.add(m); this.ropes.push({ m, s, y: h, v: 0, d: 0 });
    });
    for (let s = 0; s < 4; s++) for (const u of [-1.05, 1.05]) { const a = s * Math.PI / 2, m = new THREE.Mesh(new THREE.BoxGeometry(.035, .98, .012), new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: .8 })); m.position.set(Math.sin(a) * R + Math.cos(a) * u, .9, Math.cos(a) * R - Math.sin(a) * u); m.rotation.y = a; this.ring.add(m); }
    // table officielle et bord de ring
    const fl = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: .42, metalness: .1 })); fl.position.y = -1.05; S.add(fl);
  }

  buildHall() {
    const S = this.scene, hall = this.hall = new THREE.Group(); S.add(hall);
    // pont de lumière
    const tm = new THREE.MeshStandardMaterial({ color: 0x23262d, metalness: .9, roughness: .5 }), bar = (l, x, y, z, ry, r = .035) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 8), tm); m.rotation.set(Math.PI / 2, 0, ry, 'YXZ'); m.rotation.y = ry; m.rotation.x = Math.PI / 2; m.position.set(x, y, z); hall.add(m); };
    for (const s of [-1, 1]) for (const [dy, dz] of [[0, 0], [.35, 0], [0, .35], [.35, .35]]) { bar(9.6, s * (4 + dz), 6.3 + dy, 0, 0); bar(9.6, 0, 6.3 + dy, s * (4 + dz), Math.PI / 2); }
    const can = new THREE.CylinderGeometry(.15, .19, .36, 18, 1, true), cm = new THREE.MeshStandardMaterial({ color: 0x111318, metalness: .6, roughness: .5, side: THREE.DoubleSide }), disc = new THREE.CircleGeometry(.155, 20);
    const coneG = new THREE.ConeGeometry(1.5, 6.4, 40, 1, true).translate(0, -3.2, 0), coneM = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c) }, t: { value: 0 }, k: { value: .010 } },
      vertexShader: 'varying vec3 vN,vV;varying float h;varying vec3 vW;void main(){h=-position.y/6.4;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform vec3 c;uniform float t,k;varying vec3 vN,vV,vW;varying float h;void main(){float e=pow(abs(dot(vN,vV)),2.2);float s=.75+.25*sin(vW.x*2.1+vW.y*1.3+t*.35)*sin(vW.z*1.7-t*.27);gl_FragColor=vec4(c*e*s*k*pow(1.-h,1.4)*smoothstep(0.,.03,h)*4.,1.);}' });
    this.cones = []; this.discs = [];
    const add = (x, z, c, tilt) => { const g = new THREE.Group(); g.position.set(x, 6.15, z); g.lookAt(x * tilt, -1, z * tilt); g.rotateX(-Math.PI / 2); const a = new THREE.Mesh(can, cm), d = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(9), side: THREE.DoubleSide })); d.rotation.x = Math.PI / 2; d.position.y = -.12; g.add(a, d); if (this.q.cones) { const k = new THREE.Mesh(coneG, coneM(c)); g.add(k); this.cones.push(k); } hall.add(g); this.discs.push(d); };
    for (let i = 0; i < 6; i++) { const u = -3.2 + i * 1.28; add(u, -4, i % 2 ? 0xfff0d8 : 0xdbe6ff, .28); add(u, 4, 0xfff0d8, .28); } for (const u of [-2.2, 0, 2.2]) { add(-4, u, 0x6f94ff, .3); add(4, u, 0xff7a5c, .3); }
    // écrans géants
    this.screenC = document.createElement('canvas'); this.screenC.width = 1024; this.screenC.height = 384; this.screenT = new THREE.CanvasTexture(this.screenC); this.screenT.colorSpace = THREE.SRGBColorSpace;
    for (const [x, z, r] of [[0, -15.5, 0], [-14.5, -4, Math.PI / 2 * .85], [14.5, -4, -Math.PI / 2 * .85], [0, 15.5, Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.85), new THREE.MeshBasicMaterial({ map: this.screenT, color: new THREE.Color(1.7, 1.7, 1.7), fog: false })); m.position.set(x, 6.1, z); m.rotation.y = r; hall.add(m); const f = new THREE.Mesh(new THREE.BoxGeometry(7.9, 3.15, .2), tm); f.position.copy(m.position).addScaledVector(V(Math.sin(r), 0, Math.cos(r)), -.13); f.rotation.y = r; hall.add(f); }
    this.screen(this.nom, '');
  }
  /** Nom de la discipline, peint sur le tapis et affiché sur les écrans. */
  baptiser(nom) { if (this.nom === nom) return; this.nom = nom; this.repeindre(); }
  screen(big, small, col = '#f4efe2') {
    if (this._s === big + small) return; this._s = big + small; const c = this.screenC, x = c.getContext('2d'); x.fillStyle = '#071233'; x.fillRect(0, 0, 1024, 384); x.fillStyle = '#a5141d'; x.fillRect(0, 344, 1024, 40); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${small ? 210 : 280}px ${FONT}`; x.fillText(big, 512, small ? 135 : 180, 960); if (small) { x.font = `700 84px ${FONT}`; x.fillStyle = '#8fb0ff'; x.fillText(small, 512, 282, 960); }
    x.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 384; y += 4) x.fillRect(0, y, 1024, 1.4); this.screenT.needsUpdate = true;
  }

  async buildCrowd(url = 'modeles/public.json') {
    const d = await fetch(url).then(r => r.json()), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.a, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(d.b, 3)); g.setAttribute('reg', new THREE.Float32BufferAttribute(d.r, 1)); g.setIndex(d.i);
    const O = [], C = [], K = [], tops = [0x1c2230, 0x2b2f3a, 0x7a1f22, 0x23407a, 0x8a8578, 0x3a3127, 0x14161b, 0x54606e, 0x9c9486, 0x2f4a3c, 0x5b2b45], c = new THREE.Color();
    const seat = (x, y, z, ry) => { if (Math.random() < .06) return; O.push(x + rnd(-.05, .05), y, z + rnd(-.05, .05), ry + rnd(-.16, .16)); c.set(tops[Math.floor(rnd(tops.length))]); C.push(c.r, c.g, c.b); K.push(rnd(), rnd(.15, 1), rnd(.93, 1.07)); };
    const rows = this.q.rows; for (let s = 0; s < 4; s++) for (let r = 0; r < rows; r++) { const D = 5.4 + r * .92 + (r > 2 ? .8 : 0), y = -1.05 + (r > 2 ? (r - 2) * .36 : 0), n = Math.floor((D * 2 - 1.2) / .62); for (let i = 0; i < n; i++) { const u = -D + .9 + i * .62; const a = s * Math.PI / 2; if (Math.abs(u) < .5 && s % 2 && r < 9) continue; seat(Math.sin(a) * D + Math.cos(a) * u, y, Math.cos(a) * D - Math.sin(a) * u, a + Math.PI); } }
    g.setAttribute('off', new THREE.InstancedBufferAttribute(new Float32Array(O), 4)); g.setAttribute('top', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); g.setAttribute('rk', new THREE.InstancedBufferAttribute(new Float32Array(K), 3)); g.instanceCount = O.length / 4;
    this.crowdM = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, ex: { value: 0 }, fl: { value: 0 }, fog: { value: new THREE.Color(0x0a0c14) } },
      vertexShader: `attribute vec3 up,top,rk;attribute vec4 off;attribute float reg;uniform float t,ex;varying vec3 vC,vW;varying float vY;
        void main(){ float th=rk.y; float go=smoothstep(th*.85,th*.85+.22,ex); float b=sin(t*(6.+rk.x*3.)+rk.x*40.);
        vec3 p=mix(position,up,go*(.86+.14*b)); p.y+=go*max(0.,b)*.07; p*=rk.z; p.x+=sin(t*.7+rk.x*30.)*.018*p.y; float c=cos(off.w),s=sin(off.w); vec3 w=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z)+off.xyz; vW=w; vY=p.y;
        vec3 sk=mix(vec3(.42,.24,.16),vec3(.09,.045,.028),step(.62,rk.x)*fract(rk.x*7.)+step(.86,rk.x)*.4); vec3 hr=mix(vec3(.02,.014,.01),vec3(.16,.10,.05),step(.8,fract(rk.x*13.)));
        vC=reg<.5?top:reg<1.5?sk:reg<2.5?hr:vec3(.018,.02,.028); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform float t,fl;uniform vec3 fog;varying vec3 vC,vW;varying float vY;void main(){ vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); vec3 L=vec3(0.,4.2,0.)-vW; float d=length(L); L/=d; float k=max(dot(n,L),0.); vec3 v=normalize(cameraPosition-vW); float rim=pow(1.-max(dot(n,v),0.),3.)*max(L.y+.35,0.);
        vec3 bl=vec3(.22,.36,1.)*max(dot(n,normalize(vec3(-.6,.5,-.3))),0.)*.35+vec3(1.,.26,.16)*max(dot(n,normalize(vec3(.6,.4,-.3))),0.)*.22;
        vec3 c=vC*(vec3(1.,.93,.82)*(k*13./(d*d)*3.+rim*.32)+bl*.5+vec3(.035,.042,.065)+fl*k*.6); float D=length(cameraPosition-vW); c=mix(c,fog,1.-exp(-D*D*.0017)); gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` });
    const m = new THREE.Mesh(g, this.crowdM); m.frustumCulled = false; this.scene.add(m); this.excite = 0;
    // flashs d'appareils photo
    const N = 26, fg = new THREE.BufferGeometry(); this.fpos = new Float32Array(N * 3); this.fint = new Float32Array(N); fg.setAttribute('position', new THREE.BufferAttribute(this.fpos, 3)); fg.setAttribute('k', new THREE.BufferAttribute(this.fint, 1)); this.seats = O;
    this.flash = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float k;varying float v;void main(){v=k;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=k>0.01?420./-p.z:0.;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float v;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);float a=exp(-r*r*26.)*9.+exp(-r*r*4.)*.5*(1.-r);a+=(exp(-abs(q.x)*40.)*exp(-abs(q.y)*5.)+exp(-abs(q.y)*40.)*exp(-abs(q.x)*5.))*1.2*(1.-r);gl_FragColor=vec4(vec3(.85,.92,1.)*max(a,0.)*v,1.);}' })); this.flash.frustumCulled = false; this.scene.add(this.flash);
  }

  buildParticles() { // gouttes de sueur et éclats
    const N = this.NP = 900, g = new THREE.BufferGeometry(); this.pp = new Float32Array(N * 3); this.pv = new Float32Array(N * 3); this.pl = new Float32Array(N); this.ps = new Float32Array(N); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('l', new THREE.BufferAttribute(this.pl, 1)); g.setAttribute('s', new THREE.BufferAttribute(this.ps, 1));
    this.parts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float l,s;varying float v;void main(){v=min(l*3.,1.);vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=l>0.?s*900./-p.z:0.;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float v;void main(){float r=length(gl_PointCoord*2.-1.);float a=smoothstep(1.,.2,r);gl_FragColor=vec4(vec3(.85,.93,1.)*a*v*.85,1.);}' })); this.parts.frustumCulled = false; this.scene.add(this.parts);
    // halo d'impact
    this.hit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(1, .8, .5) }, a: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float k,a;uniform vec3 c;varying vec2 u;void main(){float r=length(u),t=atan(u.y,u.x)+a;float s=pow(abs(sin(t*3.5))*.6+abs(sin(t*6.+1.))*.4,6.);float R=1.-k;float ring=exp(-pow((r-R*.75)*14.,2.))*k;float core=exp(-r*r*(18.+R*30.))*k*1.6;gl_FragColor=vec4(c*(core+ring*.35+s*exp(-r*5.)*k*.9)*(1.-smoothstep(.8,1.,r)),1.);}' })); this.hit.frustumCulled = false; this.hit.visible = false; this.scene.add(this.hit);
  }
  burst(p, dir, n, sp = 3, size = .012) { for (let i = 0; i < n; i++) { const k = this.pi = (this.pi + 1) % this.NP; this.pp.set([p.x, p.y, p.z], k * 3); this.pv.set([dir.x * sp * rnd(.3, 1.1) + rnd(-1, 1) * sp * .35, dir.y * sp * rnd(.3, 1) + rnd(-.3, .9) * sp * .4, dir.z * sp * rnd(.3, 1.1) + rnd(-1, 1) * sp * .35], k * 3); this.pl[k] = rnd(.35, .8); this.ps[k] = size * rnd(.4, 1.5); } }
  /** Colonne d'eau qui sort du tapis sous le boxeur. */
  jet(p, dt) { this.jetN = (this.jetN || 0) + 1500 * dt; for (; this.jetN >= 1; this.jetN--) { const k = this.pi = (this.pi + 1) % this.NP, a = rnd(6.283), r = rnd(.05, .30), v = rnd(2.4, 6.8) * (1.15 - r); this.pp.set([p.x + Math.sin(a) * r, .03, p.z + Math.cos(a) * r], k * 3); this.pv.set([Math.sin(a) * rnd(.1, .55), v, Math.cos(a) * rnd(.1, .55)], k * 3); this.pl[k] = rnd(.45, .95); this.ps[k] = rnd(.007, .022); } }
  impact(p, power, blocked) { this.hit.position.copy(p); this.hit.scale.setScalar(.30 + power * .42); this.hit.material.uniforms.k.value = blocked ? .28 : .55; this.hit.material.uniforms.c.value.setRGB(...(blocked ? [.5, .7, 1] : [1, .84, .6])); this.hit.material.uniforms.a.value = rnd(6); this.hit.visible = true; }
  shakeRope(z, x, k) { for (const r of this.ropes) if ((r.s === 2 && z < 0) || (r.s === 0 && z > 0)) r.v += k * rnd(.6, 1); }

  setupComposer(w, h) {
    const q = this.q, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: q.dof ? new THREE.DepthTexture(w, h) : null }); const c = this.composer = new EffectComposer(this.renderer, rt); c.addPass(new RenderPass(this.scene, this.camera));
    if (q.dof) { // flou de l'arrière-plan seulement
      this.dof = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tD: { value: null }, n: { value: .08 }, f: { value: 80 }, foc: { value: 3.8 }, asp: { value: w / h } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform sampler2D tDiffuse,tD;uniform float n,f,foc,asp;varying vec2 u;float Z(vec2 p){float d=texture2D(tD,p).r;return n*f/(f-d*(f-n));}float C(float z){return clamp((z-foc)/z*1.25,0.,1.);}
          void main(){float z=Z(u),c=C(z);vec4 b=texture2D(tDiffuse,u);if(c<.03){gl_FragColor=b;return;}vec3 s=b.rgb;float w=1.;float R=.0085*c,J=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*smoothstep(.15,.75,c);for(int i=1;i<30;i++){float r=sqrt((float(i)-.5+J)/30.),a=float(i)*2.39996+J*6.2832;vec2 o=vec2(cos(a),sin(a)*asp)*r*R;float k=C(Z(u+o));float g=smoothstep(.0,.25,k);vec3 q=texture2D(tDiffuse,u+o).rgb;q=min(q,vec3(3.));float l=1.+max(q.r,max(q.g,q.b))*.35;s+=q*g*l;w+=g*l;}gl_FragColor=vec4(s/w,1.);}` })); c.addPass(this.dof); }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .20, .55, 1.15); c.addPass(this.bloom); c.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hurt: { value: 0 }, rb: { value: 0 }, sat: { value: 1.16 }, ko: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float t,hurt,rb,sat,ko;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){vec2 d=u-.5;vec3 c=vec3(0.);if(rb>.01){for(int i=0;i<8;i++){c+=texture2D(tDiffuse,u-d*rb*float(i)*.011).rgb;}c/=8.;}else{float a=.0011*dot(d,d)*4.;c=vec3(texture2D(tDiffuse,u+d*a).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-d*a).b);}
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat*(1.-ko*.75));c=mix(c,c*c*(3.-2.*c),.62);c+=vec3(-.006,.0,.012)*(1.-l);float v=smoothstep(.95,.25,length(d*vec2(1.,.86)));c*=mix(.52,1.,v);c=mix(c,vec3(.55,.02,.03)*(.35+l),hurt*(1.-v)*.95+hurt*.10);c+=(h(u*911.+fract(t))-.5)*.022;gl_FragColor=vec4(c,1.);}` }); c.addPass(this.grade);
  }
  resize(w, h) {
    const r = this.renderer, pr = Math.min(devicePixelRatio || 1, this.q.pr) * (this.scaleF || 1); r.setPixelRatio(1); const W = Math.round(w * pr), H = Math.round(h * pr); r.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (!this.composer) this.setupComposer(W, H); else { this.composer.setPixelRatio(1); this.composer.setSize(W, H); } if (this.dof) this.dof.uniforms.asp.value = w / h;
  }
  update(dt) {
    this.time += dt; const t = this.time;
    if (this.crowdM) { this.excite = Math.max(0, this.excite - dt * .42); const u = this.crowdM.uniforms; u.t.value = t; u.ex.value = Math.min(1.1, this.excite); const p = (.6 + this.excite * 14) * dt; let any = 0; for (let i = 0; i < this.fint.length; i++) { this.fint[i] *= Math.exp(-dt * 16); any = Math.max(any, this.fint[i]); } if (Math.random() < p) { const i = Math.floor(rnd(this.fint.length)), s = Math.floor(rnd(this.seats.length / 4)) * 4; this.fpos.set([this.seats[s], this.seats[s + 1] + 1.35, this.seats[s + 2]], i * 3); this.fint[i] = rnd(.5, 1.3); } this.flash.geometry.attributes.position.needsUpdate = this.flash.geometry.attributes.k.needsUpdate = true; u.fl.value = any * .3; }
    for (const c of this.cones) c.material.uniforms.t.value = t;
    for (let i = 0; i < this.NP; i++) if (this.pl[i] > 0) { this.pl[i] -= dt; this.pv[i * 3 + 1] -= 8.5 * dt; for (let k = 0; k < 3; k++) this.pp[i * 3 + k] += this.pv[i * 3 + k] * dt; if (this.pp[i * 3 + 1] < .01) this.pl[i] = 0; } const a = this.parts.geometry.attributes; a.position.needsUpdate = a.l.needsUpdate = a.s.needsUpdate = true;
    const h = this.hit; if (h.visible) { const k = h.material.uniforms.k; k.value -= dt * 4.6; if (k.value <= 0) h.visible = false; }
    for (const r of this.ropes) { r.v += (-r.d * 260 - r.v * 5) * dt; r.d += r.v * dt; r.m.position.y = r.y + r.d * .4; const s = r.s * Math.PI / 2; r.m.position.x = Math.sin(s) * (RING + r.d); r.m.position.z = Math.cos(s) * (RING + r.d); }
  }
  render(dt) {
    const g = this.grade.uniforms; g.t.value = this.time; this.shake *= Math.exp(-dt * 7.5); if (this.shake > .002) { const c = this.camera, s = this.shake, h = this.horloge = (this.horloge || 0) + dt, o = (a, b) => Math.sin(h * a + b) * .6 + Math.sin(h * a * 1.7 + b * 2.3) * .4; c.position.x += o(47, 0) * s * .030; c.position.y += o(53, 1.7) * s * .030; c.rotateZ(o(41, 3.1) * s * .010); } // vibration continue, pas un tirage au sort à chaque image
    if (this.dof) this.dof.uniforms.tD.value = this.composer.readBuffer.depthTexture || this.composer.renderTarget2.depthTexture; this.renderer.info.reset(); this.composer.render(dt);
  }
}
export const QUALITY = { haute: { shadow: 4096, shadow2: 2048, msaa: 4, dof: true, cones: true, rows: 12, pr: 1.5 }, moyenne: { shadow: 2048, shadow2: 1024, msaa: 4, dof: true, cones: true, rows: 9, pr: 1 }, basse: { shadow: 1024, shadow2: 0, msaa: 0, dof: false, cones: false, rows: 5, pr: .75 } };
