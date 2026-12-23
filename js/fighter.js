// Un boxeur : chargement, matières, et solveur de pose (bras et jambes en cinématique inverse).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const UP = V(0, 1, 0), RIGHT = V(1, 0, 0), FWD = V(0, 0, 1), ID = Q();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4();
export const S2 = ['L', 'R'];

export const euler = (pitch, yaw, roll) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
/** Base orthonormée : axe principal, et une direction secondaire. */
function basis(out, axis, side) {
  _a.copy(axis).normalize(); _b.copy(side).addScaledVector(_a, -side.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.set(_a.y, _a.z, _a.x).cross(_a);
  _b.normalize(); _c.crossVectors(_a, _b); return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
function swingTwist(q, axis, swing, twist) {
  const p = _d.set(q.x, q.y, q.z).dot(axis); twist.set(axis.x * p, axis.y * p, axis.z * p, q.w);
  if (twist.lengthSq() < 1e-9) twist.identity(); else twist.normalize();
  swing.copy(q).multiply(_q2.copy(twist).invert());
}

// ------------------------------------------------------------------ matières
const SKIN_PARS = `
uniform float uSweat, uBruise, uTime; uniform vec3 uSSS;
varying vec3 vObj;
float h31(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
function patchSkin(m, u) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SKIN_PARS)
      // lumière qui traverse la peau : le terminateur rougit au lieu de passer au noir
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        /vec3 irradiance = dotNL \* directLight\.color;/, `vec3 irradiance = dotNL * directLight.color;
        float rawNL = dot( geometryNormal, directLight.direction ); vec3 wr = clamp( ( vec3( rawNL ) + uSSS ) / ( 1.0 + uSSS ), 0.0, 1.0 ); vec3 sss = max( wr * wr - vec3( dotNL ), 0.0 ) * directLight.color;`)
        .replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += sss * .85 * BRDF_Lambert( material.diffuseContribution );\n\treflectedLight.directDiffuse += irradiance *'))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float sw = smoothstep( .62 - uSweat * .42, .80 - uSweat * .30, n3( vObj * 9. ) * .62 + n3( vObj * 31. ) * .38 ) * uSweat;
        vec3 dp = vObj * 230.; float drop = smoothstep( .74, .84, n3( dp ) ) * uSweat * step( .35, n3( vObj * 24. ) );
        roughnessFactor = mix( roughnessFactor, .20, sw * .72 ); roughnessFactor = mix( roughnessFactor, .07, drop * .9 );`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float br = texture2D( aoMap, vAoMapUv ).b * uBruise; float bn = n3( vObj * 60. );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .95, .36, .40 ), clamp( br * ( .55 + bn * .5 ), 0., .85 ) );
        diffuseColor.rgb *= 1. - .10 * uSweat;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q = vObj * 230.; float e = .35; float n0 = n3( q ); vec3 gr = vec3( n3( q + vec3( e, 0, 0 ) ) - n0, n3( q + vec3( 0, e, 0 ) ) - n0, n3( q + vec3( 0, 0, e ) ) - n0 );
          float k = smoothstep( .66, .80, n0 ) * uSweat * step( .35, n3( vObj * 24. ) ); normal = normalize( normal - gr * k * .9 ); }`);
  };
  m.customProgramCacheKey = () => 'peau2';
}
function patchCloth(m, u) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _loose; uniform vec3 uSway; uniform float uTime;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { float L = _loose * _loose; float w = sin( position.x * 34. + uTime * 7. + position.y * 11. ) * .5 + sin( position.z * 41. - uTime * 5.3 ) * .5;
          transformed += uSway * L + normalize( vec3( position.x, 0., position.z ) + 1e-4 ) * w * L * length( uSway ) * .32; }`);
  };
  m.customProgramCacheKey = () => 'tissu1';
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), texL = new THREE.TextureLoader();
export async function loadFighter(name, { aniso = 8, base = 'modeles/', size = '', onStep = () => {} } = {}) {
  const T = (k, srgb) => texL.loadAsync(`${base}${name}_${k}${size && /corps_(col|nor)/.test(k) ? size : ''}.webp`).then(t => { t.flipY = false; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; onStep(); return t; });
  const [g, info, sc, so, sn, gc, go, gn, ey] = await Promise.all([loader.loadAsync(`${base}${name}.glb`).then(x => (onStep(), x)), fetch(`${base}${name}.json`).then(r => r.json()),
    T('corps_col', 1), T('corps_orm'), T('corps_nor'), T('tenue_col', 1), T('tenue_orm'), T('tenue_nor'), T('oeil', 1)]);
  return new Fighter(name, g.scene, info, { sc, so, sn, gc, go, gn, ey });
}

export class Fighter {
  constructor(name, scene, info, t) {
    this.name = name; this.group = new THREE.Group(); this.info = info; this.group.add(scene);
    const dark = name.startsWith('rival'), kick = this.kick = name.endsWith('_kick');
    this.u = { uSweat: { value: .25 }, uBruise: { value: 0 }, uTime: { value: 0 }, uSSS: { value: dark ? V(.26, .10, .06) : V(.42, .17, .11) }, uSway: { value: V() } };
    const skin = new THREE.MeshPhysicalMaterial({ color: dark ? 0xffffff : 0xf2d6c2, map: t.sc, aoMap: t.so, roughnessMap: t.so, normalMap: t.sn, normalScale: new THREE.Vector2(.6, .6), metalness: 0, roughness: 1, specularIntensity: .9, ior: 1.42, aoMapIntensity: 1, envMapIntensity: dark ? 1.15 : .9 }); patchSkin(skin, this.u);
    const gear = new THREE.MeshPhysicalMaterial({ map: t.gc, aoMap: t.go, roughnessMap: t.go, normalMap: t.gn, normalScale: new THREE.Vector2(.75, .75), metalness: 0, roughness: 1, side: THREE.DoubleSide, sheen: .35, sheenRoughness: .4, sheenColor: new THREE.Color(dark ? 0xff6a5a : 0x7fa0ff), clearcoat: .12, clearcoatRoughness: .3 }); patchCloth(gear, this.u);
    const hair = new THREE.MeshPhysicalMaterial({ color: dark ? 0x0d0a09 : 0x1a100a, roughness: .9, specularIntensity: .12, envMapIntensity: .3, side: THREE.DoubleSide });
    hair.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _shade; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = _shade;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vS;'); };
    const eye = new THREE.MeshPhysicalMaterial({ map: t.ey, roughness: .08, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.3 });
    this.bones = {}; this.meshes = {};
    scene.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh || o.isSkinnedMesh) {
        const n = o.name.replace(/[^a-z]/gi, '').toLowerCase(), k = n.startsWith('corps') ? 'skin' : n.startsWith('tenue') ? 'gear' : n.startsWith('poils') ? 'hair' : 'eye';
        o.material = { skin, gear, hair, eye }[k]; o.castShadow = k !== 'eye'; o.receiveShadow = true; o.frustumCulled = false; this.meshes[k] = o;
        if (k === 'hair') o.castShadow = false;
      }
    });
    if (kick) this.tenirCeinture(); this.trimSkin(); this.mat = { skin, gear, hair, eye }; this.initRig(); this.group.scale.setScalar(dark ? .945 : 1); // l'adversaire fait 1,91 m, le joueur 1,83 m
  }

  /** La ceinture du short reste sur le bassin : les poids de la cuisse s'effacent en montant vers la taille. */
  tenirCeinture() {
    const g = this.meshes.gear, A = g.geometry.attributes, I = A.skinIndex, W = A.skinWeight, sq = g.skeleton.bones.map(b => b.name.replace(/[.\s]/g, '')), root = sq.indexOf('root'), cuisse = new Set(sq.map((n, i) => /^upperleg/.test(n) ? i : -1).filter(i => i >= 0)), v = V(), haut = this.info.waist; this.group.updateMatrixWorld(true);
    for (let i = 0; i < I.count; i++) { g.getVertexPosition(i, v).applyMatrix4(g.matrixWorld); if (v.y < haut - .19 || v.y > haut + .1 || Math.abs(v.x) > .33) continue; const k = THREE.MathUtils.smoothstep(v.y, haut - .17, haut - .055); let pris = 0, r = -1, mince = 0; for (let j = 0; j < 4; j++) { const b = I.getComponent(i, j), w = W.getComponent(i, j); if (cuisse.has(b)) { pris += w * k; W.setComponent(i, j, w * (1 - k)); } if (b === root && w > 0) r = j; if (W.getComponent(i, j) < W.getComponent(i, mince)) mince = j; } if (pris > 0) { if (r < 0) { r = mince; pris += W.getComponent(i, r); W.setComponent(i, r, 0); I.setComponent(i, r, root); } W.setComponent(i, r, W.getComponent(i, r) + pris); } }
    I.needsUpdate = W.needsUpdate = true;
  }
  /** Retire la peau cachée par le short : sinon la cuisse avancée passe au travers. */
  trimSkin() {
    const c = this.meshes.skin, g = this.meshes.gear; if (!c || !g) return; const P = c.geometry.attributes.position, G = g.geometry.attributes.position, L = g.geometry.attributes._loose || g.geometry.attributes._LOOSE; if (!L) return;
    this.group.updateMatrixWorld(true); const v = V(), wy = (m, at, i) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); let lo = 9, hi = -9;
    for (let i = 0; i < G.count; i++) if (L.getX(i) > .02) { const y = wy(g, G, i).y; if (L.getX(i) > .9 && y < lo) lo = y; if (y > hi) hi = y; }
    lo += this.kick ? .16 : .035; hi -= .03; // short court : on garde la cuisse, qui se voit quand la jambe monte
    if (this.kick) this.rentrerCuisses(c, lo - .16, hi); const hid = new Uint8Array(P.count); for (let i = 0; i < P.count; i++) { wy(c, P, i); hid[i] = v.y > lo && v.y < hi && Math.abs(v.x) < .34 ? 1 : 0; }
    const I = c.geometry.index, out = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), d = I.getX(i + 2); if (!(hid[a] && hid[b] && hid[d])) out.push(a, b, d); } this.trimmed = (I.count - out.length) / 3; c.geometry.setIndex(out);
  }

  /** Sous le short court, la cuisse est un peu plus mince que le modèle, sinon elle perce le tissu quand le genou monte. */
  rentrerCuisses(c, bas, haut) {
    const P = c.geometry.attributes.position, v = V(), J = this.info.joints, W = [], lire = i => c.getVertexPosition(i, v).applyMatrix4(c.matrixWorld).clone(); for (let i = 0; i < P.count; i++) W.push(lire(i));
    // les positions du fichier sont compressées : on retrouve l'échelle et le décalage de chaque axe
    const ech = ['x', 'z'].map(a => { const g = a === 'x' ? i => P.getX(i) : i => P.getZ(i); let m = 0, M = 0; for (let i = 0; i < P.count; i++) { if (W[i][a] < W[m][a]) m = i; if (W[i][a] > W[M][a]) M = i; } const k = (g(M) - g(m)) / (W[M][a] - W[m][a]); return [k, g(m) - W[m][a] * k]; });
    for (const s of S2) { const h = J['upperleg01.' + s][0], k = J['lowerleg01.' + s][0], g = s === 'L' ? 1 : -1; for (let i = 0; i < P.count; i++) { const w = W[i]; if (w.x * g < .015 || Math.abs(w.x) > .34 || w.y < bas || w.y > haut) continue; const u = (w.y - k[1]) / (h[1] - k[1]), ax = k[0] + (h[0] - k[0]) * u, az = k[2] + (h[2] - k[2]) * u, r = THREE.MathUtils.smoothstep(w.y, bas + .015, bas + .075) * .17; P.setX(i, (w.x + (ax - w.x) * r) * ech[0][0] + ech[0][1]); P.setZ(i, (w.z + (az - w.z) * r) * ech[1][0] + ech[1][1]); } }
    P.needsUpdate = true;
  }

  initRig() {
    const nm = n => n.replace(/[.\s]/g, ''), J = this.info.joints; this.J = {}; this.order = Object.keys(J); this.par = this.info.parent;
    this.group.updateMatrixWorld(true); const inv = this.group.matrixWorld.clone().invert();
    this.b = {};
    for (const k of this.order) {
      const bone = this.bones[k] || this.bones[nm(k)]; if (!bone) throw new Error('os absent : ' + k);
      const m = inv.clone().multiply(bone.matrixWorld), p = V(), q = Q(), s = V(); m.decompose(p, q, s);
      this.b[k] = { bone, rp: p, rq: q, D: Q(), p: p.clone(), par: this.par[k] }; this.J[k] = p;
    }
    const J2 = k => this.b[k].rp; this.arm = {}; this.leg = {};
    for (const s of S2) {
      const sh = J2('upperarm01.' + s), el = J2('lowerarm01.' + s), wr = J2('wrist.' + s), u = el.clone().sub(sh), f = wr.clone().sub(el);
      this.arm[s] = { u, f, L1: u.length(), L2: f.length(), hinge: u.clone().cross(f).normalize(), un: u.clone().normalize(), fn: f.clone().normalize(), back: V(...this.info.back[s]), sg: s === 'L' ? 1 : -1 };
      const hp = J2('upperleg01.' + s), kn = J2('lowerleg01.' + s), an = J2('foot.' + s), t = kn.clone().sub(hp), c = an.clone().sub(kn);
      this.leg[s] = { t, c, L1: t.length(), L2: c.length(), hinge: t.clone().cross(c).normalize(), tn: t.clone().normalize(), ankle: an.y, sg: s === 'L' ? 1 : -1 };
    }
    this.H = J2('root').y; this.reach = this.arm.L.L1 + this.arm.L.L2;
    this.pose = this.newPose(); this.blink = 0; this.lookAt = null; this.swayV = V(); this.sway = V(); this.lastHip = V();
  }
  newPose() {
    const p = { hips: V(0, this.H - .06, 0), hipsQ: Q(), chestQ: Q(), headQ: Q(), jaw: 0, shrug: { L: V(), R: V() }, hand: {}, pole: {}, roll: { L: 0, R: 0 }, foot: {}, footYaw: { L: 0, R: 0 }, heel: { L: 0, R: 0 }, knee: { L: V(0, 0, 1), R: V(0, 0, 1) }, libre: { L: 0, R: 0 }, back: { L: V(0, 1, 0), R: V(0, 1, 0) }, footQ: { L: Q(), R: Q() } };
    for (const s of S2) { const sg = s === 'L' ? 1 : -1; p.hand[s] = V(sg * .15, this.H + .45, .3); p.pole[s] = V(sg * .4, -1, .1); p.foot[s] = V(sg * .18, this.leg[s].ankle, 0); }
    return p;
  }
  /** Position courante d'un os, repère du boxeur. */
  at(k) { return this.b[k].p; }
  world(k, out = V()) { return out.copy(this.b[k].p).applyMatrix4(this.group.matrixWorld); }
  /** Centre du gant, repère monde. */
  glove(s, out = V()) { const w = this.b['wrist.' + s]; return out.copy(this.arm[s].fn).applyQuaternion(w.D).multiplyScalar(.115).add(w.p).applyMatrix4(this.group.matrixWorld); }
  headCenter(out = V()) { const h = this.b.head; return out.set(0, .075, .045).applyQuaternion(h.D).add(h.p).applyMatrix4(this.group.matrixWorld); }

  place(k) { const b = this.b[k], P = this.b[b.par]; b.p.copy(b.rp).sub(P.rp).applyQuaternion(P.D).add(P.p); return b; }

  solve(dt = .016) {
    this.suit = 1 - Math.exp(-26 * dt);
    const p = this.pose, b = this.b, root = b.root; root.p.copy(p.hips); root.D.copy(p.hipsQ);
    [['spine05', .12], ['spine04', .34], ['spine03', .56], ['spine02', .8], ['spine01', 1]].forEach(([k, w]) => this.place(k).D.slerpQuaternions(p.hipsQ, p.chestQ, w));
    [['neck01', .38], ['neck02', .72], ['head', 1]].forEach(([k, w]) => this.place(k).D.slerpQuaternions(p.chestQ, p.headQ, w));
    this.place('jaw').D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, p.jaw));
    for (const s of S2) this.solveArm(s, p), this.solveLeg(s, p), this.solveEye(s, p);
    for (const k of this.order) { const x = b[k]; if (!x.par) { x.bone.quaternion.copy(x.D).multiply(x.rq); x.bone.position.copy(x.p); if (x.bone.parent !== this.group) this.toParent(x); } else { const P = b[x.par]; x.bone.quaternion.copy(_q.copy(P.D).multiply(P.rq).invert()).multiply(_q2.copy(x.D).multiply(x.rq)); } }
    // le short suit le bassin avec retard
    if (dt > 0) { const acc = _a.copy(root.p).sub(this.lastHip).divideScalar(Math.max(dt, .008)); this.lastHip.copy(root.p); acc.clampLength(0, 2.5); this.swayV.addScaledVector(_b.copy(acc).multiplyScalar(-.05).sub(this.sway), 140 * dt).multiplyScalar(Math.exp(-7 * dt)); this.sway.addScaledVector(this.swayV, dt).clampLength(0, .07); this.u.uSway.value.copy(this.sway); }
    this.u.uTime.value += dt;
  }
  toParent(x) { // l'os racine peut avoir des parents intermédiaires neutres (armature)
    if (!x.off) { x.bone.parent.updateWorldMatrix(true, false); x.off = this.group.matrixWorld.clone().invert().multiply(x.bone.parent.matrixWorld).invert(); }
    _m.compose(x.p, _q.copy(x.D).multiply(x.rq), _a.set(1, 1, 1)).premultiply(x.off).decompose(x.bone.position, x.bone.quaternion, _b);
  }
  solveArm(s, p) {
    const A = this.arm[s], b = this.b, C = this.place('clavicle.' + s), chest = p.chestQ, sg = A.sg;
    // l'épaule avance et monte avec la main
    const sh0 = _e.copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(chest).add(b.spine01.p), T = p.hand[s], loc = V().copy(T).sub(sh0).applyQuaternion(_q.copy(chest).invert());
    const ext = clamp(loc.length() / this.reach, 0, 1.15), fw = Math.max(0, loc.z / this.reach), upv = clamp(loc.y / this.reach + .1, 0, 1);
    const cdir = V().copy(b['upperarm01.' + s].rp).sub(b['clavicle.' + s].rp), len = cdir.length(), cn = cdir.clone().normalize();
    const aim = cdir.clone().add(_a.set(-sg * .02 * fw * ext, .055 * upv * upv + .012 * fw, .062 * fw * ext * ext)).add(p.shrug[s]).setLength(len).normalize();
    C.D.copy(chest).multiply(_q.setFromUnitVectors(cn, aim));
    const H = this.place('shoulder01.' + s), U1 = b['upperarm01.' + s]; H.D.copy(C.D); this.place('upperarm01.' + s);
    // deux os
    const S = U1.p, d = V().copy(T).sub(S); let D = clamp(d.length(), Math.abs(A.L1 - A.L2) + .06, (A.L1 + A.L2) * .995); d.normalize();
    const pole = V().copy(p.pole[s]).addScaledVector(d, -p.pole[s].dot(d)); if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0); pole.normalize();
    const ca = clamp((A.L1 * A.L1 + D * D - A.L2 * A.L2) / (2 * A.L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const u = d.clone().multiplyScalar(ca).addScaledVector(pole, sa), f = d.clone().multiplyScalar(D).addScaledVector(u, -A.L1).normalize();
    const hinge = V().crossVectors(u, f); if (hinge.lengthSq() < 1e-4) hinge.crossVectors(d, pole).negate(); hinge.normalize();
    const qr = basis(Q(), A.un, A.hinge), qu = basis(Q(), u, hinge).multiply(qr.invert()), qf = basis(Q(), f, hinge).multiply(basis(Q(), A.fn, A.hinge).invert());
    const rel = Q().copy(C.D).invert().multiply(qu), sw = Q(), tw = Q(); swingTwist(rel, A.un, sw, tw); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    H.D.copy(C.D).multiply(_q.slerpQuaternions(ID, sw, .30)); this.place('upperarm01.' + s).D.copy(C.D).multiply(sw).multiply(_q.slerpQuaternions(ID, tw, .45)); this.place('upperarm02.' + s).D.copy(qu);
    // poignet : le dos du gant vise p.back
    const F1 = this.place('lowerarm01.' + s), bk = _a.copy(A.back).applyQuaternion(qf), want = _b.copy(p.back?.[s] || UP).addScaledVector(f, -(p.back?.[s] || UP).dot(f)); let r = 0;
    if (want.lengthSq() > .01) { want.normalize(); bk.addScaledVector(f, -bk.dot(f)).normalize(); r = Math.atan2(_c.crossVectors(bk, want).dot(f), bk.dot(want)); }
    r = clamp(r, -1.75, 1.75); const S_ = this['r' + s] = this['r' + s] === undefined ? r : lerp(this['r' + s], r, this.suit);
    F1.D.copy(_q.setFromAxisAngle(f, S_ * .25)).multiply(qf); this.place('lowerarm02.' + s).D.copy(_q.setFromAxisAngle(f, S_ * .65)).multiply(qf); this.place('wrist.' + s).D.copy(_q.setFromAxisAngle(f, S_)).multiply(qf);
  }
  solveLeg(s, p) {
    const A = this.leg[s], b = this.b, h = this.place('upperleg01.' + s), T = p.foot[s], d = V().copy(T).sub(h.p), D = clamp(d.length(), .25, (A.L1 + A.L2) * .998); d.normalize();
    const pole = V().copy(p.knee[s]).addScaledVector(d, -p.knee[s].dot(d)).normalize(), ca = clamp((A.L1 * A.L1 + D * D - A.L2 * A.L2) / (2 * A.L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const t = d.clone().multiplyScalar(ca).addScaledVector(pole, sa), c = d.clone().multiplyScalar(D).addScaledVector(t, -A.L1).normalize(), hinge = V().crossVectors(t, c); if (hinge.lengthSq() < 1e-4) hinge.crossVectors(d, pole).negate(); hinge.normalize();
    const qt = basis(Q(), t, hinge).multiply(basis(Q(), A.tn, A.hinge).invert()), qc = basis(Q(), c, hinge).multiply(basis(Q(), _d.copy(A.c).normalize().clone(), A.hinge).invert());
    const rel = Q().copy(b.root.D).invert().multiply(qt), sw = Q(), tw = Q(); swingTwist(rel, A.tn, sw, tw); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    h.D.copy(b.root.D).multiply(sw).multiply(_q.slerpQuaternions(ID, tw, .4)); this.place('upperleg02.' + s).D.copy(qt); this.place('lowerleg01.' + s).D.copy(qc);
    const yq = Q().setFromAxisAngle(UP, p.footYaw[s]), F = this.place('lowerleg02.' + s); F.D.copy(qc);
    const flat = p.footQ?.[s] || yq, FT = this.place('foot.' + s).D.copy(flat).multiply(_q.setFromAxisAngle(RIGHT, p.heel[s])), TO = this.place('toe1-1.' + s).D; TO.copy(flat).multiply(_q.setFromAxisAngle(RIGHT, p.heel[s] * .15)); const li = clamp(p.libre?.[s] || 0, 0, 1); // pied en l'air : il suit le tibia, pointe tendue
    if (li > 0) { const pt = Q().copy(qc).multiply(_q.setFromAxisAngle(RIGHT, .62)); FT.slerp(pt, li); TO.slerp(pt.multiply(_q.setFromAxisAngle(RIGHT, .18)), li); }
  }
  solveEye(s, p) {
    const e = this.place('eye.' + s); e.D.copy(p.headQ);
    if (this.lookAt) { const l = this.group.worldToLocal(_a.copy(this.lookAt)).sub(e.p).applyQuaternion(_q.copy(p.headQ).invert()).normalize(); const y = clamp(Math.atan2(l.x, l.z), -.5, .5), x = clamp(-Math.asin(clamp(l.y, -1, 1)), -.35, .35); e.D.multiply(_q.setFromEuler(new THREE.Euler(x, y, 0, 'YXZ'))); }
    this.place('orbicularis03.' + s).D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, this.blink * .62)); this.place('orbicularis04.' + s).D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, -this.blink * .16));
  }
}
