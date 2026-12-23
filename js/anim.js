// Gestes du boxeur. Repère local : il regarde vers +Z, sa gauche est en +X.
import * as THREE from 'three';
import { euler, S2 } from './fighter.js';
import { V, ss, sgn, other, Spring3, Suiveur, Raccord } from './outils-anim.js';
import { Appuis, parer, coupDeJambe, retourner } from './jambes.js';
import { jaillir, voler, pendre } from './geyser.js';
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const TYPES = { // durées en secondes ; dg = dégâts de base
  jab: { wind: .05, strike: .10, hold: .035, rec: .20, yaw: .34, step: .10, dg: 5 }, direct: { wind: .07, strike: .12, hold: .045, rec: .27, yaw: .95, step: .13, dg: 9 },
  crochet: { wind: .08, strike: .13, hold: .04, rec: .27, yaw: 1.0, step: .09, dg: 10 }, uppercut: { wind: .09, strike: .13, hold: .05, rec: .29, yaw: .72, step: .10, dg: 11 },
  low: { wind: .10, strike: .19, hold: .05, rec: .40, dg: 9, jambe: true }, middle: { wind: .11, strike: .21, hold: .05, rec: .43, dg: 12, jambe: true }, high: { wind: .12, strike: .23, hold: .05, rec: .47, dg: 16, jambe: true },
  genou: { wind: .10, strike: .19, hold: .06, rec: .38, dg: 13, jambe: true }, retourne: { wind: .13, strike: .33, hold: .05, rec: .36, dg: 15, tour: true },
  geyser: { wind: .16, strike: .21, hold: .22, rec: .50, dg: 20, saut: true } };
export const ZONES = { low: 'jambe', middle: 'corps', high: 'tete', genou: 'corps', retourne: 'tete', geyser: 'tete' };

export class Boxer {
  constructor(f, opt = {}) {
    this.f = f; this.lead = 'L'; this.t = Math.random() * 9; this.pos = V(); this.yaw = 0; this.opp = null; this.isPlayer = !!opt.player; this.bounce = opt.player ? .5 : 1;
    this.pieds = false; this.head = new Spring3(180, 16); this.chest = new Spring3(130, 14); this.kick = new Spring3(85, 14); this.jambes = { L: new Spring3(120, 15), R: new Spring3(120, 15) }; this.tib = new Suiveur(20); this.tibT = 0; this.boite = 0; this.appuis = new Appuis(); this.raccord = new Raccord(); this.tour = 0; this.air = 0; this.airV = 0; this.dec = V(); this.reste = 0; this.decR = V(); this.velM = V(); this.cov = new Suiveur(22); this.slX = new Suiveur(19); this.slY = new Suiveur(19); this.lis = {}; this.cover = 0; this.coverT = 0; this.slip = V(); this.slipT = V(); this.p = null; this.state = 'garde'; this.st = 0; this.track = null; this.tw = 0; this.fatigue = 0; this.blinkT = 1; this.swell = 0; this.vel = V(); this.last = V(); this.jaw = 0;
    this.eyeY = f.info.eye[1] - .075; this.A = this.blank(); this.B = this.blank(); this.dance = 0;
  }
  blank() { return this.f.newPose(); }
  copyPose(o, a) { this.mixPose(o, a, a, 0); }
  mixPose(o, a, b, k) {
    o.hips.lerpVectors(a.hips, b.hips, k); for (const q of ['hipsQ', 'chestQ', 'headQ']) o[q].slerpQuaternions(a[q], b[q], k); o.jaw = lerp(a.jaw, b.jaw, k); o.back = o.back || { L: V(), R: V() }; o.footQ = o.footQ || { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
    for (const s of S2) { for (const v of ['hand', 'pole', 'foot', 'knee', 'back', 'shrug']) o[v][s].lerpVectors(a[v][s], b[v][s], k); o.footQ[s].slerpQuaternions(a.footQ[s], b.footQ[s], k); o.heel[s] = lerp(a.heel[s], b.heel[s], k); o.libre[s] = lerp(a.libre[s], b.libre[s], k); }
  }

  /** Garde : c'est la pose de base, tout le reste s'y ajoute. */
  stance(o) {
    const f = this.f, t = this.t, L = this.lead, R = other(L), g = sgn(L), H = f.H, bob = Math.sin(t * 5.2) * .5 + .5, br = Math.sin(t * (2.2 + this.fatigue * 1.6)), B = this.bounce, an = f.leg.L.ankle;
    const yaw = -g * .46, sx = Math.sin(t * 1.3) * .022 * B, dn = (this.isPlayer ? .075 : this.pieds ? .115 : .155) + this.fatigue * .02 + this.cover * .02 + this.boite * .025;
    o.hips.set(sx - g * .01, H - dn + bob * .016 * B, -.02 + Math.sin(t * 1.9) * .012 * B); o.hipsQ.copy(euler(.05, yaw * .9, sx * .5));
    o.chestQ.copy(euler((this.isPlayer ? .17 : .25) + br * .012 + this.fatigue * .07 + this.cover * .10, yaw + Math.sin(t * 1.3 + .6) * .035 * B, -sx * .8)); o.headQ.copy(euler(.17 + this.cover * .20 + br * .01, yaw * .16, Math.sin(t * 1.1) * .03 * B)); o.jaw = .015 + this.fatigue * .05 * (br * .5 + .5) + this.jaw;
    const y = this.eyeY - .02 * bob - (this.isPlayer ? 0 : .085), c = this.cover, low = this.fatigue * .05;
    o.hand[L].set(g * lerp(.175, .085, c), y - .185 - low + br * .006 + c * .10, lerp(.335, .215, c) + Math.sin(t * 2.6) * .014 * B); o.hand[R].set(-g * lerp(.150, .080, c), y - .190 - low - br * .005 + c * .11, lerp(.235, .205, c) + Math.sin(t * 2.6 + 1.7) * .012 * B);
    o.pole[L].set(g * .34, -1, -.12); o.pole[R].set(-g * .38, -1, -.10); o.back = o.back || { L: V(), R: V() }; o.back[L].set(g * .92, .1, .42); o.back[R].set(-g * .90, .1, .45);
    for (const s of S2) o.shrug[s].set(0, .012 + .004 * br + c * .012, .012);
    o.footQ = o.footQ || { L: new THREE.Quaternion(), R: new THREE.Quaternion() }; const m = this.pieds ? .015 : 0; // en kickboxing la garde est un peu plus haute et le talon avant plus léger
    o.foot[L].set(g * (.135 + m), an, .235 - m); o.foot[R].set(-g * (.165 + m), an + .035, -.225); o.footQ[L].copy(euler(0, -g * .28, 0)); o.footQ[R].copy(euler(0, -g * .86, 0)); o.heel[L] = .03 + (this.pieds ? .06 * (1 - bob) : 0); o.heel[R] = .30 + .05 * bob; o.knee[L].set(-g * .22, .1, 1); o.knee[R].set(-g * .62, .1, .8); o.libre.L = o.libre.R = 0;
    if (this.boite > .02) { const z = this.boite * (.6 + .4 * Math.sin(t * 2.1)); o.hips.x -= g * .035 * z; o.hips.z -= .03 * z; o.hipsQ.multiply(euler(0, 0, g * .05 * z)); o.heel[L] += .14 * z; } // jambe avant touchée : il la soulage
    return o;
  }
  // ---- poses au sol
  buckle(o) { this.stance(o); const H = this.f.H; o.hips.set(.03, H - .20, -.10); o.chestQ.copy(euler(-.12, -.25, .12)); o.headQ.copy(euler(-.55, .1, .25)); for (const s of S2) { o.hand[s].set(sgn(s) * .30, H - .02, .16); o.pole[s].set(sgn(s) * .6, -.3, -1); o.back[s].set(sgn(s), 0, .2); } o.jaw = .22; return o; }
  lying(o) { this.stance(o); o.hips.set(0, .022, -.52); o.hipsQ.copy(euler(-1.50, .05, 0)); o.chestQ.copy(euler(-1.53, .10, .05)); o.headQ.copy(euler(-1.64, .42, 0)); const h = [[.68, .062, -1.02], [-.62, .062, -.74]]; S2.forEach((s, i) => { const g = sgn(s); o.hand[s].set(...h[i]); o.pole[s].set(g, .05, .2); o.back[s].set(0, 1, 0); o.shrug[s].set(0, 0, -.01); o.foot[s].set(g * .20, .075, i ? .28 : .20); o.footQ[s].copy(euler(i ? -1.05 : -.25, g * .35, 0)); o.heel[s] = 0; o.knee[s].set(g * .5, 1, .1); }); o.foot.L.y = this.f.leg.L.ankle; o.footQ.L.copy(euler(0, .3, 0)); o.jaw = .20; return o; }
  sit(o) { this.lying(o); o.hips.set(0, -.015, -.46); o.hipsQ.copy(euler(-.75, 0, 0)); o.chestQ.copy(euler(-.22, .1, 0)); o.headQ.copy(euler(.30, .1, .1)); S2.forEach((s, i) => { const g = sgn(s); o.hand[s].set(g * .36, .11, -.62); o.pole[s].set(g, .3, -.6); o.back[s].set(0, .4, 1); o.foot[s].set(g * .18, this.f.leg.L.ankle, .02 + i * .12); o.footQ[s].copy(euler(0, g * .2, 0)); o.knee[s].set(g * .3, 1, .5); }); o.jaw = .1; return o; }
  squat(o) { this.stance(o); o.hips.set(.02, .40, -.16); o.hipsQ.copy(euler(.55, -.3, 0)); o.chestQ.copy(euler(.85, -.2, 0)); o.headQ.copy(euler(.35, -.05, 0)); S2.forEach(s => { const g = sgn(s); o.hand[s].set(g * .24, .20, .36); o.pole[s].set(g, .1, -.4); o.back[s].set(g * .3, 0, 1); o.knee[s].set(g * .45, .2, 1); }); return o; }
  raise(o) { this.stance(o); const H = this.f.H, w = Math.sin(this.t * 5) * .04; o.hips.y = H - .02; o.chestQ.copy(euler(-.10, -.12, w * .5)); o.headQ.copy(euler(-.22, 0, w)); for (const s of S2) { const g = sgn(s); o.hand[s].set(g * (.34 + w), this.eyeY + .40 + w * g, .06); o.pole[s].set(g, .15, .1); o.back[s].set(g * .2, 0, -1); o.shrug[s].set(0, .03, 0); } o.jaw = .16; return o; }
  hang(o) { this.stance(o); const H = this.f.H; for (const s of S2) { const g = sgn(s); o.hand[s].set(g * .30, H + .06, .16); o.pole[s].set(g * .8, -.3, -1); o.back[s].set(g, 0, .3); } o.headQ.copy(euler(.05, 0, 0)); o.chestQ.copy(euler(.06, -.15, 0)); return o; }

  setState(s) { if (this.state === s) return; this.prev = this.blank(); this.copyPose(this.prev, this.f.pose); this.state = s; this.st = 0; this.p = null; this.thud = false; this.raccord.couper(11); }
  /** Coupe le geste en cours. Le raccord ramène le corps en garde sans saut. */
  couper() { if (this.p) { this.p = null; this.raccord.couper(); } }

  /** Lance un coup. zone : tete | corps. tele = durée d'annonce (adversaire). */
  punch(side, type, zone, { tele = 0, power = 1, onContact = null, quick = false, lock = false } = {}) {
    const M = TYPES[type], T = !quick ? M : M.jambe ? { ...M, wind: .035, strike: M.strike * .78 } : M.tour ? { ...M, wind: .10, strike: .27 } : M.saut ? { ...M, wind: .09 } : { ...M, wind: .012, strike: .105 }, from = this.p && this.p.side === side ? this.p.cur?.clone() : null;
    if (this.tour) { this.reste = Math.atan2(Math.sin(this.tour + this.reste), Math.cos(this.tour + this.reste)); this.decR.add(this.dec); this.tour = 0; this.dec.set(0, 0, 0); } // un tour pas tout à fait fini se termine pendant le coup suivant
    if (this.p || M.tour || M.saut || this.reste) this.raccord.couper(); // enchaînement : l'autre bras revient sans saut
    this.p = { side, type, zone, T, tele, power, onContact, lock, t: 0, from: M.jambe || M.tour || M.saut ? null : from, cur: null, done: false, phase: 0, wind: tele ? tele : T.wind, k: 0 }; return this.p;
  }
  /** Vrai si ce coup se donne avec la jambe. */
  TJ(type) { return !!TYPES[type].jambe; }
  busy() { return !!this.p && this.p.t < this.p.wind + this.p.T.strike + this.p.T.hold + this.p.T.rec * .7; }
  /** Point visé, repère local, ramené au poignet. */
  aim(zone, side, type) {
    const g = sgn(side), o = this.opp, w = V(); if (!o) return V(-g * .02, this.eyeY - .06, .8);
    if (type === 'low') { const c = o.lead, a = o.f.world('upperleg02.' + c, V()), b = o.f.world('lowerleg01.' + c, w); w.lerp(a, .36); const l = this.f.group.worldToLocal(w); l.x += g * .075; l.z -= .05; return l; }
    if (type === 'middle') { const l = this.f.group.worldToLocal(o.f.world('spine03', w)); return l.add(V(g * .17, -.02, -.02)); }
    if (type === 'genou') { const l = this.f.group.worldToLocal(o.f.world('spine04', w)); return l.add(V(g * .03, .0, -.185)); }
    if (type === 'high') { const l = this.f.group.worldToLocal(o.f.headCenter(w)); if (o.cover > .5) l.x += g * .10; return l.add(V(g * .10, -.04, -.02)); }
    if (type === 'retourne') { const l = this.f.group.worldToLocal(o.f.headCenter(w)); const d = V(l.x, 0, l.z).normalize(); return l.addScaledVector(d, -.17).add(V(0, -.11, .05)); }
    if (type === 'geyser') { const l = this.f.group.worldToLocal(o.f.headCenter(w)); return l.add(V(g * .02, -.17, -.13)); }
    if (zone === 'tete') { o.f.headCenter(w); w.y -= .015; } else { o.f.world('spine02', w); w.y -= .015; }
    const l = this.f.group.worldToLocal(w), side_ = type === 'crochet' ? 1 : 0, up = type === 'uppercut' ? 1 : 0;
    if (zone === 'tete') { if (side_) l.add(V(g * (side === this.lead ? .14 : .21), -.05, -.10)); else if (up) l.add(V(g * .03, -.23, -.12)); else l.add(V(0, -.03, 0)); } else { if (side_) l.add(V(g * .27, -.02, -.10)); else if (up) l.add(V(g * .06, -.16, -.20)); else l.add(V(g * .03, -.02, -.06)); }
    if (o.cover > .5 && zone === 'tete') l.z -= .11; return l;
  }
  /** Épaule dans la pose en cours de calcul. */
  shoulderOf(o, s) {
    const b = this.f.b, up = V().copy(b.spine01.rp).sub(b.root.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.hipsQ, o.chestQ, .6)).add(o.hips);
    return V().copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(o.chestQ).add(up);
  }
  applyPunch(o, dt) {
    const p = this.p; if (!p) return; const T = p.T, s = p.side, g = sgn(s), O = other(s), lead = s === this.lead; p.t += dt; const G = o.hand[s].clone(), t = p.t; let wind = 0, k = 0, kb = 0, rec = 0, u = 0, suivi = 0, prise = 0;
    if (!p.base && !T.jambe && !T.saut) p.base = p.from || G.clone();
    // k : la main ou le pied ; kb : les hanches et le buste, qui partent avant et reviennent après
    if (t < p.wind) { u = t / p.wind; wind = p.tele ? ss(0, .75, u) : ss(0, 1, u); p.phase = 0; prise = wind * .7; }
    else if (t < p.wind + T.strike) { u = (t - p.wind) / T.strike; k = Math.pow(u, T.jambe ? 1.35 : 1.55); kb = T.jambe ? ss(-.15, 1, u) * u ** .3 : lerp(ss(-.12, 1, u) * Math.min(1, u * 8), u, .3); wind = 1 - ss(0, .75, u); p.phase = 1; prise = .7 + .3 * u; }
    else if (t < p.wind + T.strike + T.hold) { u = (t - p.wind - T.strike) / T.hold; k = 1; kb = 1 + .05 * Math.sin(u * Math.PI / 2); suivi = Math.sin(u * Math.PI / 2); p.phase = 2; prise = 1; }
    else { u = (t - p.wind - T.strike - T.hold) / T.rec; if (u >= 1) { if (T.tour) { this.tour = 0; this.dec.set(0, 0, 0); this.placer(); } this.p = null; return; } rec = 1; p.phase = 3; k = 1 - ss(-.06, T.jambe ? 1 : .88, u) * (1 + .0) ; if (u < 1e-3) k = 1; kb = 1.05 * (1 - ss(0, 1, u)); suivi = 1 - ss(0, .5, u); prise = 1 - ss(0, .45, u); }
    if (T.jambe || T.tour || T.saut) {
      if (!p.done && (p.k > .985 || t >= p.wind + T.strike + T.hold)) { p.done = true; p.onContact && p.onContact(p); if (this.p !== p) return; }
      const h = { dt, k, kb, wind, rec, u, suivi, prise }; (T.tour ? retourner : T.saut ? jaillir : coupDeJambe)(this, o, p, h); p.k = k; return;
    }
    if (k > 0 && !rec && (!p.lock || !p.aim)) p.aim = this.aim(p.zone, s, p.type);
    if (!p.done && (p.k > .985 || t >= p.wind + T.strike + T.hold)) { // la pose affichée est arrivée au bout
      p.done = true; p.onContact && p.onContact(p); }
    const X = p.aim || this.aim(p.zone, s, p.type), wm = p.tele ? 1 : .45, hook = p.type === 'crochet', upc = p.type === 'uppercut', low = p.zone === 'corps' ? 1 : 0;
    // le corps d'abord : rotation, appuis, puis l'avance nécessaire pour toucher avec la bonne allonge
    const yaw = -g * T.yaw * (hook && lead ? .66 : 1) * kb + g * (hook ? .42 : upc ? .30 : lead ? .16 : .24) * wind * (p.tele ? 1 : .5);
    o.hipsQ.premultiply(euler(0, yaw * .62, 0)); o.chestQ.premultiply(euler(0, yaw, 0)); o.chestQ.multiply(euler(kb * (upc ? -.10 : .10) + low * kb * .26 + wind * (upc ? .16 : .05), 0, -g * kb * (hook ? .16 : .07) + g * wind * .07)); o.headQ.multiply(euler(kb * .05, -g * kb * .05, g * kb * .10));
    o.hips.add(V(-g * kb * .035 + g * wind * .03, -(upc ? .075 * wind - .035 * kb : .022 * kb + .02 * wind) - low * (.11 * Math.max(kb, wind * .6)), -wind * .035));
    const sh = this.shoulderOf(o, s).add(V(0, .02, .05 * k)), straight = !hook && !upc, R = this.f.reach, L = R * (hook ? .80 : upc ? .76 : .97) + (straight ? .24 : 0), lat = Math.hypot(X.x - sh.x, X.y - sh.y), adv = clamp(X.z - sh.z - Math.sqrt(Math.max(.01, L * L - lat * lat)), -.10, .46);
    // coup droit : le poignet reste sur la ligne épaule-cible, le gant arrive dans l'axe
    const A = straight ? V().copy(sh).setZ(sh.z + adv).sub(X).setLength(.24).add(X) : X;
    o.hips.z += adv * kb; o.hand[O].z += adv * k * .9; o.foot[this.lead].z += Math.max(0, adv) * k * .95; o.foot[other(this.lead)].z += Math.max(0, adv) * k * .45; o.foot[this.lead].y += Math.sin(Math.PI * Math.min(1, k)) * Math.min(.03, Math.abs(adv) * .12);
    if (!lead) { o.footQ[s].premultiply(euler(0, (g > 0 ? -1 : 1) * kb * .62, 0)); o.heel[s] += kb * .38; o.foot[s].y += kb * .035; }
    // trajectoire du poing
    const W = G.clone().add(hook ? V(g * .13, -.05, -.07) : upc ? V(g * .05, -.27, -.06) : V(g * .02, -.015, -.10)), st = (rec ? G : p.base.clone().lerp(W, wm)), C = hook ? V(g * .56, A.y - .01, Math.max(.24, A.z * .62)) : upc ? V(g * .15, this.f.H + .10, A.z * .72) : st.clone().lerp(A, .5).add(V(g * .015, .012, 0));
    const c = clamp(k, 0, 1), a = (1 - c) * (1 - c), b = 2 * c * (1 - c), d = c * c, H = V().addScaledVector(st, a).addScaledVector(rec && !hook ? st.clone().lerp(A, .5) : C, b).addScaledVector(A, d); if (p.phase === 0) H.copy(p.base).lerp(W, wind * wm);
    o.hand[s].copy(H); p.cur = H.clone(); p.k = k;
    const mix = Math.max(k, wind * .4); if (hook) { o.pole[s].lerp(V(g, .10, -.45), Math.max(k, wind * .8)); o.back[s].lerp(V(g * .25, .9, .35), mix); } else if (upc) { o.pole[s].lerp(V(g * .35, -1, -.5), mix); o.back[s].lerp(V(g * .1, 0, 1), mix); } else { o.pole[s].lerp(V(g * .55, -.75, 0), k); o.back[s].lerp(V(-g * .12, 1, 0), ss(.15, .85, k)); }
    o.shrug[s].add(V(0, .010 * k, .022 * k)); o.hand[O].y += k * .012; o.hand[O].z -= k * .03;
  }

  /** Encaisse. dir : direction du coup en local (x, y, z). */
  react(dir, power, zone) {
    if (zone === 'jambe') { const s = this.lead; this.jambes[s].push(V(dir.x * 2.6, .9, dir.z * .8 - .5).multiplyScalar(power)); this.kick.push(V(dir.x * .30, -.95, -.15).multiplyScalar(power)); this.chest.push(V(1.5, dir.x * 1.2, dir.x * 2.2).multiplyScalar(power)); this.head.push(V(1.6, 0, dir.x * 1.2).multiplyScalar(power)); return; }
    if (zone === 'tete') { this.head.push(V(dir.z * -7.5 - dir.y * 5, dir.x * 11, -dir.x * 5).multiplyScalar(power)); this.chest.push(V(dir.z * -2.6, dir.x * 3.6, -dir.x * 1.6).multiplyScalar(power)); this.jaw = Math.min(.22, .10 * power); }
    else { this.chest.push(V(4.2 - dir.z * -.4, dir.x * 2.4, -dir.x * 2.2).multiplyScalar(power)); this.head.push(V(3.2, 0, 0).multiplyScalar(power)); this.kick.push(V(0, -.55, 0).multiplyScalar(power)); }
    this.kick.push(V(dir.x * .35, 0, dir.z * .75).multiplyScalar(power));
  }
  blockHit(dir, power) { this.chest.push(V(-1.2, dir.x * 1.8, 0).multiplyScalar(power)); this.head.push(V(-1.3, dir.x * 1.2, 0).multiplyScalar(power)); this.kick.push(V(0, 0, dir.z * .5).multiplyScalar(power)); }

  /** Pose le boxeur dans le ring, avec le tour sur lui-même du poing retourné. */
  placer() { const m = this.f.group; m.position.copy(this.pos).add(this.dec).add(this.decR); m.position.y += this.air; m.rotation.y = this.yaw + this.tour + this.reste; m.updateMatrixWorld(true); }
  /** Endroit de l'impact, repère monde. */
  impact(p) { const f = this.f; if (p.type === 'genou') return f.world('lowerleg01.' + p.side); if (p.T.jambe) return f.world('lowerleg01.' + p.side).lerp(f.world('foot.' + p.side), .62); return f.glove(p.side); }

  update(dt) {
    this.t += dt; this.st += dt; const f = this.f, o = f.pose; this.cover = this.cov.va(this.coverT, dt); this.slip.set(this.slX.va(this.slipT.x, dt), this.slY.va(this.slipT.y, dt), 0); this.jaw = damp(this.jaw, 0, 5, dt); this.tib.va(this.state === 'garde' && !(this.p && this.p.T.jambe) ? this.tibT : 0, dt);
    if (dt > 0) { this.velM.lerp(V().copy(this.pos).sub(this.last).divideScalar(Math.max(dt, .001)).clampLength(0, 2), 1 - Math.exp(-9 * dt)); this.last.copy(this.pos); }
    // tour interrompu : il finit sa rotation au lieu de revenir d'un coup
    if (this.tour && !(this.p && this.p.T.tour)) { const but = Math.sign(this.tour) * Math.PI * 2, r = 1 - Math.exp(-9 * dt); this.tour += (but - this.tour) * r; this.dec.multiplyScalar(1 - r); if (Math.abs(but - this.tour) < .015) { this.tour = 0; this.dec.set(0, 0, 0); } }
    if (this.reste) { const e = Math.exp(-11 * dt); this.reste *= e; this.decR.multiplyScalar(e); if (Math.abs(this.reste) < .004) { this.reste = 0; this.decR.set(0, 0, 0); } }
    voler(this, dt); this.placer();
    const A = this.A, B = this.B, st = this.st;
    if (this.state === 'garde') { this.stance(A); if (this.tour || (this.p && this.p.T.tour)) this.appuis.p = {}; else this.appuis.poser(this, A, dt); this.applyTrack(A, dt); this.applySlip(A); parer(this, A, this.tib.x); this.applyPunch(A, dt); pendre(this, A); this.applySprings(A, dt); this.raccord.appliquer(A, dt); this.mixPose(o, A, A, 0); }
    else if (this.state === 'chute') {
      if (st < .24) this.mixPose(o, this.prev, this.buckle(A), ss(0, .24, st)); else { const u = clamp((st - .24) / .62, 0, 1), k = Math.pow(u, 2.1); this.mixPose(o, this.buckle(A), this.lying(B), k); o.hips.y = lerp(A.hips.y, B.hips.y, Math.pow(u, 2.6)); if (u >= 1) { if (!this.thud) { this.thud = true; this.onThud && this.onThud(); } const b = st - .86, w = Math.exp(-b * 7) * Math.sin(b * 17); o.hips.y += Math.abs(w) * .05; o.chestQ.multiply(euler(w * .10, 0, 0)); o.headQ.multiply(euler(w * -.35, 0, 0)); for (const s of S2) o.hand[s].y += Math.abs(w) * .10; } }
      this.blinkF = st > .7 ? 1 : .4;
    }
    else if (this.state === 'releve') { const K = [[0, null], [.75, this.sit], [1.5, this.squat], [2.3, this.stance]]; let i = K.findIndex(k => k[0] > st); if (i < 0) { this.setState('garde'); this.stance(A); this.mixPose(o, A, A, 0); } else { const a = i === 1 ? this.prev : K[i - 1][1].call(this, A), b = K[i][1].call(this, B); this.mixPose(o, a, b, ss(K[i - 1][0], K[i][0], st)); } this.blinkF = st < .4 ? .8 : 0; }
    else { const P = this.state === 'victoire' ? this.raise(A) : this.hang(A); if (this.isPlayer && this.track && this.state === 'victoire') this.applyTrack(A, dt); this.applySprings(A, dt); this.mixPose(o, this.prev, A, ss(0, .7, st)); if (st > .7) this.mixPose(o, A, A, 0); }
    // clignements
    if (this.state !== 'chute' && this.state !== 'releve') this.blinkF = 0; this.blinkT -= dt; if (this.blinkT < -.13) this.blinkT = 1.4 + Math.random() * 3.6; f.blink = Math.max(this.blinkF || 0, this.blinkT < 0 ? Math.sin(-this.blinkT / .13 * Math.PI) : 0, clamp(this.head.v.length() * .035, 0, .8));
    if (this.state !== 'garde') this.raccord.noter(o, dt); this.placer(); if (this.opp) f.lookAt = this.opp.f.headCenter(this._la || (this._la = V())); f.solve(dt);
  }
  applySlip(o) { const s = this.slip; if (this.track && this.tw > .5) return; o.hips.x += s.x * .55; o.hips.y -= s.y; o.chestQ.premultiply(euler(s.y * .55, 0, -s.x * .95)); o.headQ.premultiply(euler(s.y * .15, 0, -s.x * .55)); for (const k of S2) { o.hand[k].x += s.x * 1.02; o.hand[k].y -= s.y * 1.12 + Math.abs(s.x) * .12; o.hand[k].z += s.y * .12; } }
  applySprings(o, dt) { const h = this.head.step(dt), c = this.chest.step(dt), k = this.kick.step(dt); o.chestQ.premultiply(euler(clamp(c.x, -.6, .7), clamp(c.y, -.8, .8), clamp(c.z, -.5, .5))); o.headQ.premultiply(euler(clamp(c.x * .5 + h.x, -.85, .7), clamp(c.y * .5 + h.y, -1.1, 1.1), clamp(c.z * .4 + h.z, -.6, .6))); o.hips.add(V(k.x, Math.min(0, k.y), k.z)); const m = V(c.y * .16 + k.x, -Math.abs(c.x) * .10 + k.y, -Math.abs(c.x) * .06 + k.z); for (const s of S2) { o.hand[s].add(m); const j = this.jambes[s].step(dt); o.foot[s].x += j.x; o.foot[s].z += j.z; o.foot[s].y = Math.max(this.f.leg[s].ankle, o.foot[s].y + Math.max(0, j.y)); } }

  /** Gestes filmés : remplace bras, buste et tête par ceux du joueur. */
  applyTrack(o, dt) {
    const brut = this.track, propre = this.p && (this.p.T.jambe || this.p.T.tour || this.p.T.saut), oui = brut && brut.ok && !propre; this.tw = damp(this.tw, oui ? 1 : 0, oui ? 9 : propre ? 16 : 4, dt); if (!brut) { this.lis = {}; return; } const T = this.lisser(brut, dt); if (this.tw < .01) return; const w = this.tw, f = this.f;
    o.hips.x = lerp(o.hips.x, T.x * .55, w); o.hips.y -= T.duck * w; const cq = euler(clamp(T.pitch + .06, -.35, .95) + T.duck * .4, clamp(T.yaw, -1.35, 1.35), clamp(T.roll, -.6, .6)); o.chestQ.slerp(cq, w); o.hipsQ.slerp(euler(T.duck * .35, clamp(T.yaw, -1.2, 1.2) * .6 - sgn(this.lead) * .16, 0), w); o.headQ.slerp(euler(clamp(T.hp, -.5, .6), clamp(T.hy, -.9, .9), clamp(T.hr, -.6, .6)), w);
    // la main du joueur, reportée aux longueurs de bras du personnage
    const b = f.b, up = V().copy(b.spine01.rp).sub(b.root.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.hipsQ, o.chestQ, .6)).add(o.hips);
    for (const s of S2) { const a = T.arm[s]; if (!a) continue; const m = w * a.w, sh = V().copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(o.chestQ).add(up), A = f.arm[s], el = sh.clone().addScaledVector(a.u, A.L1), wr = el.clone().addScaledVector(a.f, A.L2); this.clear(wr, o, up); o.hand[s].lerp(wr, m); o.pole[s].lerp(el.clone().sub(sh).addScaledVector(V(sgn(s) * .12, -.25, 0), .4), m); const ex = clamp((a.ext - .62) / .3, 0, 1); o.back[s].lerp(V(sgn(s) * (1 - ex * 1.1), ex, .35 * (1 - ex)), m); }
  }
  /** La caméra donne 20 à 30 poses par seconde, l'écran en montre 60 : on relie les points au lieu de sauter de l'un à l'autre. */
  lisser(T, dt) {
    const L = this.lis, f = (k, x, w = 34) => (L[k] || (L[k] = new Suiveur(w, x))).va(x, dt), o = { arm: { L: null, R: null } }; for (const k of ['x', 'duck', 'pitch', 'yaw', 'roll', 'hp', 'hy', 'hr']) o[k] = f(k, T[k], 26);
    for (const s of S2) { const a = T.arm[s]; if (!a) continue; const v = k => V(f(s + k + 'x', a[k].x), f(s + k + 'y', a[k].y), f(s + k + 'z', a[k].z)).normalize(); o.arm[s] = { u: v('u'), f: v('f'), ext: f(s + 'e', a.ext), w: f(s + 'w', a.w, 14) }; } return o;
  }
  clear(p, o, up) { // le gant ne traverse ni la tête ni le torse
    const hd = V(0, this.f.info.eye[1] - .03, 0); hd.x = up.x + (o.chestQ.y * 0); const h = V(0, .28, .05).applyQuaternion(o.chestQ).add(up); const d = p.clone().sub(h), r = .205; if (d.lengthSq() < r * r) { if (d.z < .02) d.z = .02; d.setLength(r); p.copy(h).add(d); }
    const c = V(0, .02, -.01).applyQuaternion(o.chestQ).add(up), e = p.clone().sub(c); e.y *= .55; const R = .235; if (e.lengthSq() < R * R) { if (e.z < .05) e.z = .05; e.setLength(R); e.y /= .55; p.copy(c).add(e); }
  }
}
