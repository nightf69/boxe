// Le Geyser : accroupi profond, détente des deux jambes, et un uppercut qui monte avec tout le corps.
// Repère local du boxeur : il regarde vers +Z, sa gauche est en +X.
import * as THREE from 'three';
import { euler, S2 } from './fighter.js';
import { ss, sgn, other, V } from './outils-anim.js';
const clamp = THREE.MathUtils.clamp, G = 9.8;
export const DETENTE = 2.75; // vitesse de départ en m/s : les pieds montent à près de 40 cm

/** Quitte le tapis. */
export function decoller(B, v) { B.airV = Math.max(B.airV, v); }
/** Encaisse le coup : tête et buste partent en arrière, les pieds quittent le sol. */
export function soulever(B, v) { decoller(B, v); B.head.push(V(-9, 0, 0)); B.chest.push(V(-4.5, 0, 0)); B.kick.push(V(0, 0, -.8)); }
/** Hauteur au-dessus du tapis. À la réception, les jambes amortissent. */
export function voler(B, dt) {
  if (B.air <= 0 && B.airV <= 0) return; B.airV -= G * dt; B.air += B.airV * dt;
  if (B.air <= 0) { B.kick.push(V(0, clamp(B.airV, -3, 0) * .62, 0)); B.air = B.airV = 0; }
}
/** Jambes de celui qui est soulevé par le coup : elles pendent, pointes vers le bas. */
export function pendre(B, o) {
  if (B.air <= 0 || (B.p && B.p.T.saut)) return; const w = ss(0, .10, B.air); for (const s of S2) { o.libre[s] = Math.max(o.libre[s], .8 * w); o.foot[s].x *= 1 - .25 * w; o.hand[s].x += sgn(s) * .10 * w; o.hand[s].y -= .06 * w; } o.hips.y += .05 * w; o.chestQ.premultiply(euler(-.16 * w, 0, 0));
}

export function jaillir(B, o, p, h) {
  const s = p.side, g = sgn(s), O = other(s), { k, kb, wind, rec, u } = h, garde = o.hand[s].clone(), H = B.f.H; if (!p.base) p.base = garde.clone();
  if (p.phase === 1 && u > .60 && !p.parti) { p.parti = true; decoller(B, DETENTE); }
  const vol = p.parti ? ss(0, .22, B.air) : 0, plie = p.phase === 0 ? wind : p.phase === 1 ? 1 - ss(0, .42, u) : 0, tendu = p.phase === 0 ? 0 : p.phase === 1 ? ss(.05, .6, u) : p.phase === 2 ? 1 : 1 - ss(0, .55, u), haut = p.phase === 2 ? 1 - (1 - u) * (1 - u) : rec ? 1 - ss(0, .75, u) : 0;

  // le corps : il s'enroule vers le bras qui frappe, puis se déroule et se cambre
  const tour = g * .42 * plie - g * .62 * tendu; o.hips.y += -.27 * plie + .075 * tendu; o.hips.z += -.05 * plie + .02 * tendu; o.hips.x += g * .035 * plie;
  o.hipsQ.premultiply(euler(0, tour * .6, 0)); o.hipsQ.multiply(euler(.20 * plie - .10 * tendu, 0, 0)); o.chestQ.premultiply(euler(0, tour, 0)); o.chestQ.multiply(euler(.38 * plie - .34 * tendu, 0, g * .16 * plie + g * .10 * tendu)); o.headQ.multiply(euler(-.10 * plie - .30 * tendu, 0, 0));
  // les jambes : appuis à plat, talons qui montent, puis les deux pieds repliés derrière
  for (const q of S2) { const e = sgn(q); o.heel[q] += .22 * plie + .45 * ss(0, .3, p.phase === 1 ? u : 0) * (1 - vol); o.knee[q].lerp(V(e * .34, .1, 1), Math.max(plie, vol) * .8); o.libre[q] = Math.max(o.libre[q], vol); o.foot[q].lerp(V(e * .125, B.f.leg[q].ankle + (q === s ? .20 : .27), q === s ? -.20 : -.31), vol); }

  // le poing : bas près de la hanche, sous le menton au contact, puis au-dessus de la tête
  if (!rec && (!p.lock || !p.aimM || (p.phase < 2 && k < .5))) p.aimM = B.f.group.localToWorld(B.aim(p.zone, s, p.type)); const X = B.f.group.worldToLocal(p.aimM.clone());
  const sh = B.shoulderOf(o, s), L = B.f.reach * .60, lat = Math.hypot(X.x - sh.x, X.y - sh.y), adv = clamp(X.z - sh.z - Math.sqrt(Math.max(.01, L * L - lat * lat)), -.08, .60) * kb; o.hips.z += adv; o.hand[O].z += adv; for (const q of S2) o.foot[q].z += adv * .8;
  const bas = V(g * .25, H - .20, .10 + adv), but = V(g * .10, B.eyeY + .50, .20 + adv), ctl = V(g * .15, H + .02, X.z * .98);
  if (p.phase === 0) o.hand[s].copy(p.base).lerp(bas, wind); else if (p.phase === 1) o.hand[s].copy(bas).multiplyScalar((1 - k) * (1 - k)).addScaledVector(ctl, 2 * k * (1 - k)).addScaledVector(X, k * k); else if (p.phase === 2) o.hand[s].copy(X).lerp(but, haut); else o.hand[s].lerp(but, haut);
  const m = p.phase === 0 ? wind : rec ? haut : 1; o.pole[s].lerp(V(g * .45, -1, -.45), m); o.back[s].lerp(V(g * .1, 0, 1), m); o.shrug[s].add(V(0, .035 * haut, .01 * k)); o.hand[O].y += .02 * tendu - .33 * plie; o.hand[O].z += .10 * plie; o.hand[O].z -= .03 * tendu; o.jaw += .10 * tendu;
}
