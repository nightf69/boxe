// Petites fonctions partagées par les mouvements : courbes, ressorts et raccords.
import * as THREE from 'three';
import { S2 } from './fighter.js';
const clamp = THREE.MathUtils.clamp;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const sgn = s => s === 'L' ? 1 : -1, other = s => s === 'L' ? 'R' : 'L';

/** Ressort qui rejoint sa cible sans la dépasser et part sans à-coup. w : vivacité. */
export class Suiveur {
  constructor(w, x = 0) { this.w = w; this.x = x; this.v = 0; }
  va(cible, dt) { const w = this.w, e = Math.exp(-w * dt), d = this.x - cible, t = (this.v + w * d) * dt; this.v = (this.v - w * t) * e; this.x = cible + (d + t) * e; return this.x; }
}
/** Ressort d'impact : on le pousse, il revient. */
export class Spring3 {
  constructor(k, c) { this.k = k; this.c = c; this.x = V(); this.v = V(); }
  push(a) { this.v.add(a); }
  step(dt) { const n = Math.max(1, Math.ceil(dt / .006)), h = dt / n; for (let i = 0; i < n; i++) { this.v.addScaledVector(this.x, -this.k * h).multiplyScalar(Math.exp(-this.c * h)); this.x.addScaledVector(this.v, h); } return this.x; }
}

const VEC = ['hand', 'pole', 'back', 'shrug', 'foot', 'knee'], ROT = ['hipsQ', 'chestQ', 'headQ'], _q = new THREE.Quaternion();
const versVec = (q, out) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z); if (l < 1e-6) return out.set(0, 0, 0); return out.set(q.x, q.y, q.z).multiplyScalar(s * 2 * Math.atan2(l, q.w * s) / l); };
const versQuat = (v, out) => { const a = v.length(); if (a < 1e-6) return out.identity(); const k = Math.sin(a / 2) / a; return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2)); };
/**
 * Raccord sans saut. Quand un mouvement est coupé, l'écart entre la pose affichée et la nouvelle est gardé,
 * avec sa vitesse, puis s'éteint en un dixième de seconde environ.
 */
export class Raccord {
  constructor(w = 22) { this.w = w; this.ch = null; this.demande = false; this.t = 9; }
  canaux(o) { const c = [o.hips]; for (const k of VEC) for (const s of S2) c.push(o[k][s]); return { v: c, q: [...ROT.map(k => o[k]), o.footQ.L, o.footQ.R], n: [[o.heel, 'L'], [o.heel, 'R'], [o.libre, 'L'], [o.libre, 'R']] }; }
  couper(w = 22) { if (!this.demande || w < this.w) this.w = w; this.demande = true; }
  /** Garde la trace de la pose affichée quand un autre mouvement tient le corps. */
  noter(o, dt) { const d = this.demande, w = this.w; this.demande = false; this.t = 9; this.appliquer(o, dt); this.demande = d; this.w = w; }
  appliquer(o, dt) {
    const c = this.canaux(o), w = this.w, D = Math.max(dt, .004);
    if (!this.der) { this.der = { v: c.v.map(x => x.clone()), q: c.q.map(x => x.clone()), n: c.n.map(([a, k]) => a[k]) }; this.vv = c.v.map(() => V()); this.vq = c.q.map(() => V()); this.x0 = c.v.map(() => V()); this.v0 = c.v.map(() => V()); this.r0 = c.q.map(() => V()); this.w0 = c.q.map(() => V()); this.n0 = c.n.map(() => 0); this.t = 9; return; }
    if (this.demande && dt > 0) { // écart et vitesse au moment de la coupure
      this.demande = false; this.t = 0;
      c.v.forEach((x, i) => { this.x0[i].copy(this.der.v[i]).sub(x); this.v0[i].copy(this.vv[i]).clampLength(0, 5).addScaledVector(this.x0[i], w); });
      c.q.forEach((x, i) => { versVec(_q.copy(x).invert().premultiply(this.der.q[i]), this.r0[i]); this.w0[i].copy(this.vq[i]).clampLength(0, 9).addScaledVector(this.r0[i], w); });
      c.n.forEach(([a, k], i) => this.n0[i] = this.der.n[i] - a[k]);
    }
    if (this.t < .6) { this.t += dt; const t = this.t, e = Math.exp(-w * t), a = e, b = t * e; c.v.forEach((x, i) => x.addScaledVector(this.x0[i], a).addScaledVector(this.v0[i], b)); c.q.forEach((x, i) => { x.premultiply(versQuat(V().addScaledVector(this.r0[i], a).addScaledVector(this.w0[i], b), _q)); }); c.n.forEach(([o2, k], i) => o2[k] += this.n0[i] * (1 + w * t) * e); }
    if (dt > 0) { c.v.forEach((x, i) => { this.vv[i].copy(x).sub(this.der.v[i]).divideScalar(D); this.der.v[i].copy(x); }); c.q.forEach((x, i) => { versVec(_q.copy(this.der.q[i]).invert().premultiply(x), this.vq[i]).divideScalar(D); this.der.q[i].copy(x); }); c.n.forEach(([a, k], i) => this.der.n[i] = a[k]); }
  }
}
