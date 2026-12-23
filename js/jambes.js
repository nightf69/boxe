// Tout ce qui se passe sous la ceinture, plus le poing retourné : appuis au sol, coups de pied, genou, parade du tibia.
// Repère local du boxeur : il regarde vers +Z, sa gauche est en +X.
import * as THREE from 'three';
import { euler, S2 } from './fighter.js';
import { ss, sgn, other, V, Suiveur } from './outils-anim.js';
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, UP = V(0, 1, 0);

const bezier = (a, b, c, k) => V().addScaledVector(a, (1 - k) * (1 - k)).addScaledVector(b, 2 * k * (1 - k)).addScaledVector(c, k * k);
/** Hanche dans la pose en cours de calcul. */
function hanche(B, o, s) { const b = B.f.b; return V().copy(b['upperleg01.' + s].rp).sub(b.root.rp).applyQuaternion(o.hipsQ).add(o.hips); }
/** Tourne le buste et emmène les mains avec lui. */
function tournerBuste(o, q) { const pv = V(o.hips.x, o.hips.y + .22, o.hips.z); o.chestQ.premultiply(q); for (const s of S2) o.hand[s].sub(pv).applyQuaternion(q).add(pv); }

// ------------------------------------------------------------------ appuis
/** Les pieds restent collés au tapis et se déplacent par pas, un à la fois. */
export class Appuis {
  constructor() { this.p = {}; }
  poser(B, o, dt) {
    const m = B.f.group, bouge = B.velM, W = {}; let pire = null, ecart = 0, enVol = false;
    for (const s of S2) {
      const w = W[s] = m.localToWorld(o.foot[s].clone()); let F = this.p[s]; if (!F || Math.hypot(F.x - w.x, F.z - w.z) > .8) F = this.p[s] = { x: w.x, z: w.z, yaw: B.yaw, u: 1 };
      if (F.u < 1) { enVol = true; continue; } const e = Math.hypot(F.x - w.x, F.z - w.z) + Math.abs(F.yaw - B.yaw) * .22; if (e > ecart) { ecart = e; pire = s; }
    }
    if (!enVol && ecart > .075 && !B.air && !(B.p && (B.p.T.jambe || B.p.T.saut)) && B.tib.x < .1) { const F = this.p[pire]; Object.assign(F, { u: 0, x0: F.x, z0: F.z, y0: F.yaw, d: clamp(.25 - ecart * .3, .15, .24), h: clamp(.02 + ecart * .16, .025, .06) }); }
    let mx = 0, mz = 0;
    for (const s of S2) {
      const F = this.p[s], w = W[s]; let leve = 0; if (F.u < 1) { F.u = Math.min(1, F.u + dt / F.d); const e = ss(0, 1, F.u); F.x = lerp(F.x0, w.x + bouge.x * .10, e); F.z = lerp(F.z0, w.z + bouge.z * .10, e); F.yaw = lerp(F.y0, B.yaw, e); leve = Math.sin(Math.PI * F.u); }
      const l = m.worldToLocal(V(F.x, w.y, F.z)); mx += l.x - o.foot[s].x; mz += l.z - o.foot[s].z; o.foot[s].x = l.x; o.foot[s].z = l.z; o.foot[s].y += leve * (F.h || 0); o.heel[s] += leve * .22; o.footQ[s].premultiply(euler(0, F.yaw - B.yaw, 0));
    }
    o.hips.x += mx * .22; o.hips.z += mz * .22; // le poids passe d'un pied à l'autre
  }
}

// ------------------------------------------------------------------ parade du tibia
export function parer(B, o, w) {
  if (w < .01) return; const s = B.lead, g = sgn(s), O = other(s); o.foot[s].lerp(V(g * .22, .45, .24), w); o.knee[s].lerp(V(g * .42, .5, 1), w); o.libre[s] = Math.max(o.libre[s], w * .85);
  o.hips.x -= g * .05 * w; o.hips.y += .015 * w; o.hipsQ.multiply(euler(-.10 * w, 0, g * .10 * w)); o.heel[O] += .10 * w; o.hand[s].y -= .05 * w; o.chestQ.premultiply(euler(.06 * w, 0, 0));
}

// ------------------------------------------------------------------ coups de pied circulaires et genou
const HAUT = { low: 0, middle: 1, high: 2 };
export function coupDeJambe(B, o, p, h) {
  const s = p.side, g = sgn(s), O = other(s), { k, kb, wind, rec } = h, H = B.f.H, J = B.f.leg[s], G = o.foot[s].clone(), base = p.base || (p.base = G.clone()), arriere = s !== B.lead, L = J.L1 + J.L2; const st = rec ? G : base;
  if (p.type === 'genou') {
    tournerBuste(o, euler(-.20 * kb + .10 * wind, -g * (arriere ? .55 : .25) * kb, 0)); o.hipsQ.premultiply(euler(0, -g * (arriere ? .75 : .35) * kb, 0)); o.hipsQ.multiply(euler(-.34 * kb, 0, 0)); o.hips.y += .055 * kb - .045 * wind; o.hips.x += -g * .02 * kb;
    if (!rec && (!p.lock || !p.aim || k < .55)) p.aim = B.aim(p.zone, s, p.type); const X = p.aim, hp = hanche(B, o, s), R = J.L1 * .985, adv = clamp(X.z - hp.z - Math.sqrt(Math.max(.04, R * R - (X.x - hp.x) ** 2 - (X.y - hp.y) ** 2)), -.05, .72);
    avancer(o, adv, kb, h, O, .82); const K = V(X.x, X.y, Math.min(X.z, hp.z + adv + R)), A = K.clone().add(V(g * .06, -.84, -.54).setLength(J.L2)), C = V(g * .16, .50, (rec ? .02 : -.10) + adv * .45);
    o.foot[s].copy(bezier(st, C, A, k)); if (!k) o.foot[s].y += wind * .03; const w = ss(0, .35, k); o.knee[s].lerp(V(-g * .06, .55, 1), w); o.libre[s] = ss(0, .28, k); o.heel[s] += wind * .25; o.heel[O] += .34 * kb;
    // les deux mains tirent la nuque vers le genou
    if (B.opp) { const c = B.f.group.worldToLocal(B.opp.f.headCenter(V())), pr = (p.pr || (p.pr = new Suiveur(24))).va(h.prise * (1 - ss(.85, 1.15, c.z)), h.dt); for (const q of S2) { const e = sgn(q), M = V(c.x + e * .125, c.y - .10 - .10 * k, c.z - .10 - .10 * k); { o.hand[q].lerp(M, pr * .92); o.pole[q].lerp(V(e * .35, -1, -.15), pr); o.back[q].lerp(V(e, .15, .1), pr); } } }
    return;
  }
  const n = HAUT[p.type], pli = [.12, .34, .66][n], tour = [1.05, 1.25, 1.42][n] * (arriere ? 1 : .60);
  o.hipsQ.premultiply(euler(0, -g * tour * kb + g * .18 * wind, 0)); o.hipsQ.premultiply(euler(-pli * .78 * kb, 0, g * (.10 + .10 * n) * kb)); const q = euler(-pli * kb + .06 * wind, 0, g * (.10 + .05 * n) * kb).multiply(euler(0, -g * tour * .62 * kb + g * .22 * wind, 0)); tournerBuste(o, q); o.headQ.premultiply(euler(-pli * .35 * kb, 0, g * .10 * kb));
  o.hips.x += -g * .055 * kb; o.hips.y += [-.035, .02, .045][n] * kb - .035 * wind;
  if (!rec && (!p.lock || !p.aim || k < .45)) p.aim = B.aim(p.zone, s, p.type); const X = p.aim, hp = hanche(B, o, s), A = X.clone().add(X.clone().sub(hp).setLength(.17)); A.x -= g * .03; const R = L * .965, adv = clamp(A.z - hp.z - Math.sqrt(Math.max(.05, R * R - (A.x - hp.x) ** 2 - (A.y - hp.y) ** 2)), -.12, .46); avancer(o, adv, kb, h, O, .85);
  const C = rec ? V(g * .34, Math.max(.36, A.y * .72), .10) : V(g * (.66 + .06 * n), lerp(base.y, A.y, .78) + .06, A.z * .34); o.foot[s].copy(bezier(st, C, A, k)); if (h.suivi) o.foot[s].x -= g * .10 * h.suivi; if (!k) o.foot[s].add(V(g * .03, .03, .03).multiplyScalar(wind));
  const w = ss(0, .30, k); o.knee[s].lerp(V(-g, [.75, .42, .30][n], .35), w); o.libre[s] = ss(0, .22, k); o.heel[s] += wind * .30; o.footQ[O].premultiply(euler(0, -g * (arriere ? 1.05 : .7) * kb, 0)); o.heel[O] += (.16 + .10 * n) * kb; o.knee[O].lerp(V(-g * .7, .1, .8), kb * .6);
  // balancier : le bras du côté qui frappe descend, l'autre garde le menton
  o.hand[s].lerp(V(g * .36, H + .10, -.10 + adv * kb), .85 * kb); o.pole[s].lerp(V(g * .6, -.1, -1), kb); o.back[s].lerp(V(g, .1, .2), kb); o.hand[O].z += .02 * kb;
}
/** Le corps avance pour toucher : le pied d'appui fait un petit pas. */
function avancer(o, adv, kb, h, O, part) { o.hips.z += adv * kb; for (const q of S2) o.hand[q].z += adv * kb; o.foot[O].z += adv * part * kb; o.foot[O].y += Math.sin(Math.PI * clamp(kb, 0, 1)) * Math.min(.035, Math.abs(adv) * .10); }

// ------------------------------------------------------------------ poing retourné
const FIN = Math.PI * 2, TOUCHE = Math.PI * 1.5 - .62; // angle du corps à l'impact : le dos est passé, le bras arrive en revers
export function retourner(B, o, p, h) {
  const s = p.side, g = sgn(s), O = other(s), { k, wind, rec, u } = h, sens = g; // droite : on tourne par la droite, dos à l'adversaire
  const a = p.phase === 0 ? .62 * wind * wind : p.phase === 1 ? lerp(.62, TOUCHE, ss(-.25, 1.08, u) / ss(-.25, 1.08, 1)) : p.phase === 2 ? TOUCHE + .12 * u : lerp(TOUCHE + .12, FIN, 1 - Math.pow(1 - u, 2.1)); B.tour = sens * a;
  const piv = o.foot[B.lead].clone().setY(0), avance = Math.sin(Math.PI * clamp(a / FIN, 0, 1)); decaler(B, piv, avance);
  // appuis : on pivote sur la pointe avant, l'autre pied passe autour
  const E = other(B.lead); o.foot[E].y += .055 * avance; o.heel[E] += .3 * avance; o.heel[B.lead] += .28 * avance; o.foot[E].x *= 1 - .25 * avance; o.hips.y -= .03 * avance; o.headQ.premultiply(euler(0, -sens * 1.12 * Math.sin(a), 0));
  const oy = sens * (.34 * wind + (p.phase ? .30 * (1 - ss(.3, 1, rec ? u : 0)) : 0)); tournerBuste(o, euler(.05 * avance, oy, 0)); if (p.phase === 0) o.hand[s].z -= .05 * wind;
  // le bras se déplie dans le dernier quart de tour
  const G = o.hand[s].clone(), sh = B.shoulderOf(o, s), X = B.aim(p.zone, s, p.type), loin = sh.clone().add(V(g * B.f.reach * .95, clamp(X.y - sh.y, -.25, .3), -.10)), pres = X.clone().sub(sh).length() < B.f.reach * 1.25 ? ss(.72, 1, k) * (rec ? 1 - ss(0, .3, u) : 1) : 0, M = loin.lerp(X, pres), e = rec ? k : Math.pow(clamp(k, 0, 1), 1.6);
  o.hand[s].copy(bezier(G, G.clone().lerp(M, .5).add(V(-g * .08, .02, .10)), M, e)); o.pole[s].lerp(V(g * .15, -.45, -1), e); o.back[s].lerp(V(0, .25, -1), ss(0, .6, e)); o.shrug[s].add(V(0, .012 * e, -.012 * e)); o.hand[O].z -= .03 * avance;
}
/** Décale le boxeur pour que le tour se fasse autour du pied avant. */
export function decaler(B, piv, avance = 0) {
  const e = B.f.group.scale.x, a = V().copy(piv).multiplyScalar(e).applyAxisAngle(UP, B.yaw), b = V().copy(piv).multiplyScalar(e).applyAxisAngle(UP, B.yaw + B.tour); B.dec.copy(a).sub(b); if (B.opp && avance) { const f = V(Math.sin(B.yaw), 0, Math.cos(B.yaw)), d = B.opp.pos.distanceTo(B.pos); B.dec.addScaledVector(f, clamp(d - 1.33, -.25, .5) * avance); } B.placer();
}
