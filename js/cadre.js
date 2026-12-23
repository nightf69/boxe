// La caméra de jeu : derrière le joueur pendant l'échange, plans de réalisation autour.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

export class Cadre {
  constructor(cam, C) { this.cam = cam; this.C = C; this.p = V(0, 1.8, 3); this.c = V(0, 1.3, 0); this.f = 42; this.t = 0; this.mode = 'titre'; this.va = 0; }
  aller(m, sec = false) { if (this.mode === m) return; this.mode = m; this.t = 0; this.sec = sec; this.cote = Math.random() < .5 ? -1 : 1; }
  update(dt) {
    this.t += dt; const C = this.C, P = C.P, R = C.R, t = this.t, m = this.mode, face = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), droite = V(-face.z, 0, face.x), mil = P.pos.clone().add(R.pos).multiplyScalar(.5); let p, c, f = 42, k = 6;
    if (m === 'jeu') { // derrière l'épaule droite
      const hp = P.f.headCenter(V()), ar = V().copy(P.pos).addScaledVector(face, -1.30 - .10 * Math.max(0, C.d - 1.36)), lx = (hp.x - P.pos.x) * droite.x + (hp.z - P.pos.z) * droite.z; const pres = clamp((1.75 - C.d) / .4, 0, 1); p = ar.addScaledVector(droite, .92 + .16 * pres + lx * .35).setY(1.84 + (hp.y - 1.62) * .45); c = R.pos.clone().addScaledVector(droite, -.20 + lx * .12).setY(1.34); f = 40; k = 7;
      if (C.sport === 'kick') { this.pied = lerp(this.pied || 0, P.p && P.p.T.jambe || P.p && P.p.T.tour || R.p && R.p.T.jambe ? 1 : 0, 1 - Math.exp(-5 * dt)); p.addScaledVector(face, -.62 - .16 * this.pied).addScaledVector(droite, .42 + .14 * this.pied).setY(p.y - .14 - .06 * this.pied); c.addScaledVector(face, -.38).setY(1.08 - .05 * this.pied); f = 42; } // plus loin et de trois quarts : on voit les jambes
      this.haut = lerp(this.haut || 0, P.p && P.p.T.saut || R.p && R.p.T.saut ? 1 : 0, 1 - Math.exp(-6 * dt)); p.addScaledVector(face, -.55 * this.haut); p.y += .05 * this.haut; c.y += .30 * this.haut; // un saut : on recule et on lève l'image
      const co = P.p ? P.p.k : 0, en = R.p ? R.p.k : 0; f -= co * 1.6; p.addScaledVector(face, co * .07 - en * .05); }
    else if (m === 'profil') { p = mil.clone().addScaledVector(droite, 2.75 * this.cote).addScaledVector(face, -.35).setY(1.30); c = mil.clone().setY(1.22); f = 40; k = 9; }
    else if (m === 'sol') { const B = C.corps || R, o = V(Math.sin(B.yaw), 0, Math.cos(B.yaw)), d = V(-o.z, 0, o.x).multiplyScalar(this.cote); const q = B.pos.clone().addScaledVector(o, -.55); const a = t * .10; p = q.clone().add(d.clone().multiplyScalar(2.0).applyAxisAngle(UP, a)).addScaledVector(o, .9).setY(.62 + t * .03); c = q.clone().setY(.42); f = 44; k = t < .1 ? 60 : 5; }
    else if (m === 'joueurSol') { const o = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)); p = P.pos.clone().addScaledVector(o, -1.55).setY(.42 + .02 * Math.sin(t)); p.addScaledVector(droite, .55); c = R.pos.clone().setY(.95); f = 50; k = 4; }
    else if (m === 'victoire') { const B = C.verdict?.gagne === 'adversaire' ? R : P, o = V(Math.sin(B.yaw), 0, Math.cos(B.yaw)), a = -.5 + t * .10; p = B.pos.clone().add(o.applyAxisAngle(UP, a).multiplyScalar(2.15)).setY(1.42); c = B.pos.clone().setY(1.52); f = 40; k = 3; }
    else if (m === 'presentation') { const a = lerp(1.25, .25, clamp(t / 3.3, 0, 1)); p = mil.clone().add(face.clone().negate().applyAxisAngle(UP, -a).multiplyScalar(lerp(3.5, 2.5, clamp(t / 3.3, 0, 1)))).setY(lerp(1.05, 1.7, clamp(t / 3.3, 0, 1))); c = mil.clone().setY(1.30); f = 42; k = 20; }
    else if (m === 'repos') { const a = t * .12 + 1.1; p = mil.clone().add(V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(4.3)).setY(2.5); c = mil.clone().setY(.95); f = 40; k = 2.4; }
    else if (m === 'calibrage') { p = P.pos.clone().addScaledVector(face, -2.25).addScaledVector(droite, .55).setY(1.72); c = P.pos.clone().addScaledVector(face, 1).addScaledVector(droite, .30).setY(1.12); f = 44; k = 4; }
    else { const a = Math.sin(t * .09) * .55 + .78; const e = V(Math.sin(a + 1.2), 0, Math.cos(a + 1.2)), g = V(-e.z, 0, e.x).multiplyScalar(-1); p = mil.clone().addScaledVector(e, 3.5).setY(1.36); c = mil.clone().addScaledVector(g, -1.12 * Math.min(1, this.cam.aspect / 1.6)).setY(1.24); f = 40; k = 3; }
    const as = this.cam.aspect; if (as < 1.3) f = Math.min(78, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.3 / as) * 180 / Math.PI); // écran étroit : on élargit
    if (this.sec) { this.sec = false; this.p.copy(p); this.c.copy(c); this.f = f; } const e = 1 - Math.exp(-k * dt); this.p.lerp(p, e); this.c.lerp(c, e); this.f = lerp(this.f, f, 1 - Math.exp(-6 * dt)); const cam = this.cam;
    const lim = 5.0; this.p.x = clamp(this.p.x, -lim, lim); this.p.z = clamp(this.p.z, -lim, lim); cam.position.copy(this.p); cam.lookAt(this.c); if (Math.abs(cam.fov - this.f) > .01) { cam.fov = this.f; cam.updateProjectionMatrix(); }
  }
}
