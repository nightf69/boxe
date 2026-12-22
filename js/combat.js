// Le combat : règles, adversaire, coups reçus et donnés, rounds, comptes et décision.
import * as THREE from 'three';
import { TYPES } from './anim.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), autre = s => s === 'L' ? 'R' : 'L';

// tele : temps d'annonce du coup adverse. coupe : chance qu'un coup net arrête celui qu'il prépare. garde : chance qu'il se couvre quand on frappe. degats : multiplicateur de ses coups.
export const NIVEAUX = {
  facile: { nom: 'Facile', tele: .62, suite: .46, attente: [1.5, 2.9], garde: .22, esquive: .03, degats: .50, vie: 240, coupe: .8, leve: .50, combos: 1 },
  normal: { nom: 'Normal', tele: .50, suite: .37, attente: [1.0, 2.2], garde: .38, esquive: .09, degats: .75, vie: 380, coupe: .5, leve: .72, combos: 2 },
  difficile: { nom: 'Difficile', tele: .41, suite: .30, attente: [.65, 1.6], garde: .54, esquive: .17, degats: 1.05, vie: 500, coupe: .3, leve: .85, combos: 3 },
};
export const REGLES = { rounds: 3, duree: 90, repos: 12, compte: 10 };

const COMBOS = [
  [['L', 'jab', 'tete']], [['L', 'jab', 'tete']], [['R', 'direct', 'tete']], [['L', 'crochet', 'tete']], [['L', 'jab', 'corps']], [['R', 'crochet', 'tete']],
  [['L', 'jab', 'tete'], ['R', 'direct', 'tete']], [['L', 'jab', 'tete'], ['L', 'jab', 'tete']], [['L', 'jab', 'corps'], ['R', 'crochet', 'tete']], [['R', 'uppercut', 'tete']],
  [['L', 'jab', 'tete'], ['R', 'direct', 'tete'], ['L', 'crochet', 'tete']], [['L', 'crochet', 'corps'], ['L', 'crochet', 'tete']], [['R', 'uppercut', 'tete'], ['L', 'crochet', 'tete']],
];
const LIMITE = [6, 10, 13]; // nombre de combinaisons ouvertes selon le niveau

const compteur = () => ({ lances: 0, touches: 0, bloques: 0, evites: 0, force: 0, chutes: 0, coups: { jab: 0, direct: 0, crochet: 0, uppercut: 0 } });

export class Combat {
  /** io : { son, ecran(evt, data) } ; l'écran affiche, le combat ne connaît pas la page. */
  constructor(arena, P, R, io) {
    this.A = arena; this.P = P; this.R = R; this.io = io; this.lent = 1; this.gel = 0; this.niveau = NIVEAUX.normal; this.centre = V(); this.angle = 0; this.va = 0; this.d = 1.36; this.dT = 1.36;
    this.entree = { garde: 0, x: 0, bas: 0, filme: false }; P.onThud = () => this.chuteAuSol(P); R.onThud = () => this.chuteAuSol(R); this.mode = 'attente'; this.t = 0; this.placer(0); this.reset();
  }
  reset() {
    const n = this.niveau; this.j = { vie: 100, max: 100, souffle: 100, chutes: 0, round: 0, st: compteur(), total: compteur() }; this.a = { vie: n.vie, max: n.vie, souffle: 100, chutes: 0, round: 0, st: compteur(), total: compteur() };
    this.round = 0; this.points = []; this.sueur = .15; this.ia = { attente: 2, file: [], ouvert: 0, couvre: 0, alerte: 0 }; this.recents = []; this.suite = null;
    for (const [f, s] of [[this.P.f, .2], [this.R.f, .3]]) { f.u.uSweat.value = s; f.u.uBruise.value = 0; }
  }

  // ---------------------------------------------------------------- déroulé
  lancer(niveau) { this.niveau = NIVEAUX[niveau] || NIVEAUX.normal; this.reset(); this.P.setState('garde'); this.R.setState('garde'); this.d = 2.3; this.passer('presentation'); this.io.ecran('presentation', { niveau: this.niveau.nom }); this.A.excite = 1; }
  passer(m) { this.mode = m; this.t = 0; this.pas = -1; }
  debutRound() { this.round++; this.temps = REGLES.duree; this.j.st = compteur(); this.a.st = compteur(); this.P.setState('garde'); this.R.setState('garde'); this.dT = 1.36; this.ia.attente = rnd(1.4, 2.2); this.ia.file = []; this.passer('round'); this.io.son?.cloche(1); this.A.excite = .9; this.io.ecran('round', { n: this.round }); }
  finRound() {
    this.io.son?.cloche(3); const s = this.j.st, o = this.a.st, da = s.force - o.force; let pj = 10, pa = 10; if (Math.abs(da) > 4) da > 0 ? pa-- : pj--; else if (s.touches < o.touches) pj--; else if (s.touches > o.touches) pa--; pj -= s.chutes; pa -= o.chutes; this.points.push([Math.max(6, pj), Math.max(6, pa)]);
    for (const k of ['j', 'a']) { const x = this[k]; for (const c of ['lances', 'touches', 'bloques', 'evites', 'force', 'chutes']) x.total[c] += x.st[c]; for (const c in x.st.coups) x.total.coups[c] += x.st.coups[c]; }
    this.P.setState('repos'); this.R.setState('repos'); this.annuler(); this.A.excite = .8;
    if (this.round >= REGLES.rounds) { const [x, y] = this.points.reduce((u, v) => [u[0] + v[0], u[1] + v[1]], [0, 0]); this.passer('decision'); this.verdict = { type: 'points', gagne: x > y ? 'joueur' : x < y ? 'adversaire' : 'nul', j: x, a: y }; this.io.ecran('decision', this.verdict); }
    else { this.passer('repos'); this.io.ecran('repos', { n: this.round, j: s, a: o, points: this.points }); }
  }
  annuler() { this.ia.file = []; this.P.p = null; this.R.p = null; this.P.coverT = 0; this.R.coverT = 0; this.R.slipT.set(0, 0, 0); }
  fin(verdict) {
    this.verdict = verdict; this.passer('fin'); const g = verdict.gagne; this.annuler();
    if (g === 'joueur') { this.P.setState('victoire'); if (this.R.state !== 'chute') this.R.setState('repos'); } else if (g === 'adversaire') { this.R.setState('victoire'); if (this.P.state !== 'chute') this.P.setState('repos'); } else { this.P.setState('repos'); this.R.setState('repos'); }
    this.A.excite = 1.6; this.io.son?.foule(1); if (verdict.type !== 'points' && this.round > this.points.length) for (const k of ['j', 'a']) { const x = this[k]; for (const c of ['lances', 'touches', 'bloques', 'evites', 'force', 'chutes']) x.total[c] += x.st[c]; for (const c in x.st.coups) x.total.coups[c] += x.st.coups[c]; }
    this.io.ecran('fin', { ...verdict, joueur: this.j, adversaire: this.a, points: this.points, round: this.round, temps: REGLES.duree - this.temps });
  }

  // ---------------------------------------------------------------- coups du joueur
  frapper(side, type, zone = 'tete', force = 1, rapide = true) {
    if (this.mode === 'compte' && this.tombe === this.j) { this.effort = (this.effort || 0) + 1; this.io.ecran('effort', { n: this.effort, but: this.but }); return true; }
    if (this.mode !== 'round') return false; const P = this.P, j = this.j; if (P.p && (P.p.t < P.p.wind + P.p.T.strike || (P.p.side === side && P.p.t < P.p.wind + P.p.T.strike + P.p.T.hold + P.p.T.rec * .35))) { this.suite = { c: [side, type, zone, force, rapide], t: this.T }; return false; } this.suite = null; // un coup lancé trop tôt attend la fin du précédent
    j.st.lances++; j.st.coups[type]++; j.souffle = Math.max(0, j.souffle - (type === 'jab' ? 4 : 6.5)); const usure = lerp(.4, 1, clamp(j.souffle / 45, 0, 1)); this.recents.push(this.T);
    P.punch(side, type, zone, { power: force * usure, quick: rapide, onContact: p => this.contactJoueur(p) }); this.io.son?.souffle(.5); this.reagir(side, type, zone); return true;
  }
  /** L'adversaire voit partir le coup : il se couvre, esquive, ou encaisse. */
  reagir(side, type, zone) {
    const n = this.niveau, ia = this.ia, occupe = this.R.busy() || ia.ouvert > 0, rythme = this.recents.filter(t => this.T - t < 2.2).length; if (occupe) return; const lecture = clamp((rythme - 3) * .09, 0, .40), u = Math.random();
    if (zone === 'tete' && u < n.esquive) { const s = side === 'L' ? -1 : 1; this.R.slipT.set(type === 'crochet' ? 0 : s * .24, type === 'crochet' ? .24 : .05, 0); ia.esquive = .34; }
    else if (u < n.esquive + n.garde + lecture) { ia.couvre = rnd(.45, .9); this.R.coverT = 1; }
  }
  contactJoueur(p) {
    const R = this.R, a = this.a, j = this.j, T = p.T, pos = this.P.f.glove(p.side), dir = V(p.side === 'L' ? -.35 : .35, p.type === 'uppercut' ? .9 : 0, -1); if (p.type === 'crochet') dir.set(p.side === 'L' ? -1 : 1, 0, -.35);
    if (R.state !== 'garde' || this.mode !== 'round') return; if (this.ia.esquive > 0 && p.zone === 'tete') { a.st.evites++; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquivé', c: 'froid' }); this.contre(.5); return; }
    const couvert = p.zone === 'tete' ? this.ia.couvre > 0 && R.cover > .35 : false, ouvert = this.ia.ouvert > 0; let f = T.dg * p.power * (p.zone === 'corps' ? .85 : 1); if (ouvert) f *= 1.65; if (couvert) f *= p.type === 'uppercut' ? .45 : .16;
    const monde = dir.clone().applyAxisAngle(V(0, 1, 0), this.P.yaw + Math.PI), loc = monde.clone().applyAxisAngle(V(0, 1, 0), -R.yaw), k = clamp(f / 10, .25, 1.6);
    if (couvert) { a.st.bloques++; R.blockHit(loc, k * 2 + .4); this.io.son?.bloc(k + .3); this.A.impact(pos, .25, true); this.A.shake = Math.max(this.A.shake, .18); this.io.ecran('texte', { t: 'Bloqué', c: 'froid' }); }
    else { j.st.touches++; j.st.force += f; R.react(loc, k * (ouvert ? 1.2 : 1), p.zone); this.io.son?.coup(k, p.zone); this.A.impact(pos, k * .7, false); this.A.burst(pos, monde, Math.round(8 + k * 22), 2.4 + k * 1.6, .010); this.A.shake = Math.max(this.A.shake, .25 + k * .55); this.gel = .035 + .05 * k; this.A.excite = Math.min(1.3, this.A.excite + k * .16);
      if (p.zone === 'corps') a.souffle = Math.max(0, a.souffle - 9 * k); if (ouvert) { this.io.ecran('texte', { t: 'Contre', c: 'or' }); this.io.son?.foule(.5); } else if (k > .95) this.io.ecran('texte', { t: { jab: 'Bien touché', direct: 'Direct !', crochet: 'Crochet !', uppercut: 'Uppercut !' }[p.type], c: 'chaud' }); if (k > .6 && Math.random() < this.niveau.coupe) { this.ia.file = []; if (R.p && R.p.t < R.p.wind * .7) R.p = null; } }
    a.vie -= f; this.io.ecran('vie', {}); if (a.vie <= 0) this.tomber(a, R, loc);
  }

  // ---------------------------------------------------------------- coups de l'adversaire
  contre(d) { this.contreT = d; }
  attaquer() {
    const n = this.niveau, c = COMBOS.slice(0, LIMITE[n.combos - 1]), choix = pick(c); this.ia.file = choix.map((x, i) => ({ side: x[0], type: x[1], zone: x[2], tele: (i ? n.suite : n.tele) * rnd(.92, 1.12) })); if (this.a.souffle < 25) this.ia.file.length = 1;
  }
  coupSuivant() {
    const x = this.ia.file.shift(); if (!x) return; this.a.st.lances++; this.a.st.coups[x.type]++; this.a.souffle = Math.max(0, this.a.souffle - 5); this.ia.couvre = 0; this.R.coverT = .1;
    this.R.punch(x.side, x.type, x.zone, { tele: x.tele, lock: true, onContact: p => this.contactAdverse(p) }); this.io.son?.elan(x.tele);
  }
  contactAdverse(p) {
    const P = this.P, j = this.j, a = this.a, E = this.entree; if (this.mode !== 'round' || P.state !== 'garde') return; const g = p.side === 'L' ? 1 : -1, pos = this.R.f.glove(p.side), dernier = !this.ia.file.length;
    // esquive : de côté contre les coups droits et l'uppercut, en bas contre tout sauf l'uppercut
    const cote = Math.abs(E.x) > .5, bas = E.bas > .45, evite = p.zone === 'tete' ? (p.type === 'uppercut' ? cote : p.type === 'crochet' ? bas || (cote && this.niveau.combos === 1) : cote || bas) : cote && p.type !== 'crochet';
    if (evite) { j.st.evites++; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquive !', c: 'froid' }); this.ia.ouvert = dernier ? .95 : .3; this.A.excite = Math.min(1.2, this.A.excite + .15); return; }
    const garde = E.garde > .5 && !(P.p && P.p.k > .3); let f = p.T.dg * this.niveau.degats * rnd(.9, 1.15) * (this.a.souffle < 25 ? .75 : 1); const dir = p.type === 'crochet' ? V(p.side === 'L' ? -1 : 1, 0, -.35) : V(g * -.3, p.type === 'uppercut' ? .9 : 0, -1);
    const monde = dir.clone().applyAxisAngle(V(0, 1, 0), this.R.yaw + Math.PI), loc = monde.clone().applyAxisAngle(V(0, 1, 0), -P.yaw), k0 = clamp(f / 10, .25, 1.5);
    if (garde) { f *= p.zone === 'corps' ? .45 : .14; j.st.bloques++; P.blockHit(loc, k0 * 1.6); this.io.son?.bloc(k0); this.A.impact(pos, .25, true); this.A.shake = Math.max(this.A.shake, .3); this.io.ecran('texte', { t: 'Paré', c: 'froid' }); if (dernier) this.ia.ouvert = .5; j.souffle = Math.max(0, j.souffle - 3); }
    else { a.st.touches++; a.st.force += f; P.react(loc, k0, p.zone); this.io.son?.coup(k0, p.zone); this.A.impact(pos, k0 * .6, false); this.A.burst(pos, monde, Math.round(8 + k0 * 16), 2.4, .010); this.A.shake = Math.max(this.A.shake, .45 + k0 * .7); this.gel = .03 + .045 * k0; this.douleur = Math.min(1, (this.douleur || 0) + .35 + k0 * .4); this.A.excite = Math.min(1.2, this.A.excite + k0 * .1); this.io.ecran('touche', { k: k0 }); if (dernier) this.ia.ouvert = .25; }
    j.vie -= f; this.io.ecran('vie', {}); if (j.vie <= 0) this.tomber(j, P, loc);
  }

  // ---------------------------------------------------------------- chutes
  tomber(x, B, loc) {
    x.vie = 0; x.chutes++; x.st.chutes++; this.annuler(); B.setState('chute'); this.tombe = x; this.corps = B; this.lent = .22; this.lentT = 1.15; this.effort = 0; this.but = 10 + x.chutes * 6; this.compte = 0; this.passer('compte'); this.A.excite = 1.6; this.io.son?.gros(); this.io.son?.tombe(x === this.j); this.io.ecran('chute', { joueur: x === this.j, but: this.but });
    const n = this.niveau; this.leve = x === this.a ? (x.chutes >= 3 ? 0 : Math.random() < n.leve - (x.chutes - 1) * .22 ? rnd(6, 8.6) : 0) : 0; this.dT = 1.9;
  }
  chuteAuSol(B) { this.io.son?.sol(); this.A.shake = 1; this.A.burst(B.f.world('spine03').setY(.05), V(0, 1, 0), 26, 1.6, .012); }
  releverLe() { const x = this.tombe, B = this.corps; x.vie = Math.max(25, x.max * (.52 - x.chutes * .10)); x.souffle = 70; B.setState('releve'); this.io.ecran('releve', { joueur: x === this.j }); this.A.excite = 1.1; this.io.son?.foule(.6); this.passer('reprise'); this.io.ecran('vie', {}); }

  // ---------------------------------------------------------------- boucle
  placer(dt) {
    const E = this.entree; this.d = lerp(this.d, this.dT, 1 - Math.exp(-2.6 * dt)); this.va = lerp(this.va, this.vaT || 0, 1 - Math.exp(-2 * dt)); this.angle += this.va * dt; const s = Math.sin(this.angle), c = Math.cos(this.angle), P = this.P, R = this.R;
    P.pos.set(this.centre.x + s * this.d / 2, 0, this.centre.z + c * this.d / 2); R.pos.set(this.centre.x - s * this.d / 2, 0, this.centre.z - c * this.d / 2); P.yaw = this.angle + Math.PI; R.yaw = this.angle;
  }
  /** dt : temps réel. Renvoie le temps de jeu écoulé (ralenti, arrêt sur impact). */
  update(dtR) {
    let dt = dtR; if (this.gel > 0) { this.gel -= dtR; dt *= .06; } if (this.lentT > 0) { this.lentT -= dtR; dt *= this.lent; } this.T = (this.T || 0) + dt; this.t += dt; const j = this.j, a = this.a, ia = this.ia, R = this.R, P = this.P, E = this.entree, n = this.niveau;
    this.douleur = Math.max(0, (this.douleur || 0) - dtR * 1.7); const g = this.A.grade?.uniforms; if (g) { g.hurt.value = Math.min(1, this.douleur + (this.mode === 'round' && j.vie < 25 ? .22 + .12 * Math.sin(this.T * 5) : 0)); g.rb.value = Math.max(0, this.douleur - .5) * 1.4; g.ko.value = lerp(g.ko.value, this.mode === 'compte' && this.tombe === j ? .8 : 0, 1 - Math.exp(-3 * dtR)); }
    P.coverT = this.mode === 'round' ? (E.filme ? 0 : E.garde) : 0; if (!E.filme) P.slipT.set(E.x * .26, E.bas * .30, 0); P.fatigue = 1 - j.souffle / 100; R.fatigue = 1 - a.souffle / 100;
    if (this.mode === 'round') {
      if (this.suite) { const s = this.suite; if (this.T - s.t > .30) this.suite = null; else if (!this.P.p || this.P.p.t >= this.P.p.wind + this.P.p.T.strike) this.frapper(...s.c); }
      this.temps -= dt; j.souffle = Math.min(100, j.souffle + 9 * dt); a.souffle = Math.min(100, a.souffle + 7 * dt); this.recents = this.recents.filter(t => this.T - t < 3);
      this.vaT = Math.sin(this.T * .23) * .16 + Math.sin(this.T * .61 + 1) * .10; this.centre.x = Math.sin(this.T * .11) * .5; this.centre.z = Math.sin(this.T * .083 + 1) * .5; if (!R.busy()) this.dT = 1.40 + Math.max(0, Math.sin(this.T * .9)) * .10; else this.dT = 1.36;
      ia.ouvert = Math.max(0, ia.ouvert - dt); ia.esquive = Math.max(0, (ia.esquive || 0) - dt); if (!ia.esquive) R.slipT.set(0, 0, 0); ia.couvre = Math.max(0, ia.couvre - dt); if (!ia.couvre) R.coverT = a.vie < a.max * .25 ? .45 : .12;
      if (!R.busy()) { if (ia.file.length) this.coupSuivant(); else { ia.attente -= dt; if (this.contreT > 0) { this.contreT = 0; if (Math.random() < .5) ia.attente = 0; } if (ia.attente <= 0) { this.attaquer(); ia.attente = rnd(...n.attente) * (a.souffle < 25 ? 1.5 : 1) * (a.vie < a.max * .3 ? 1.15 : 1); } } }
      this.sueur = Math.min(1, this.sueur + dt * .0045); P.f.u.uSweat.value = Math.min(1, .2 + this.sueur * .9); R.f.u.uSweat.value = Math.min(1, .3 + this.sueur * .9); R.f.u.uBruise.value = lerp(R.f.u.uBruise.value, clamp((1 - a.vie / a.max) * .8 + a.chutes * .3, 0, 1), dt); P.f.u.uBruise.value = lerp(P.f.u.uBruise.value, clamp((1 - j.vie / j.max) * .8 + j.chutes * .3, 0, 1), dt);
      if (this.temps <= 10 && Math.ceil(this.temps) !== this._bip) { this._bip = Math.ceil(this.temps); if (this._bip === 10) this.io.son?.claquoir(); } if (this.temps <= 0) { this.temps = 0; this.finRound(); }
    } else if (this.mode === 'presentation') { this.dT = 1.9; this.vaT = 0; if (this.t > 3.4) this.debutRound(); }
    else if (this.mode === 'repos') { this.dT = 2.6; this.vaT = 0; j.vie = Math.min(j.max, j.vie + j.max * .014 * dt); a.vie = Math.min(a.max, a.vie + a.max * .012 * dt); j.souffle = Math.min(100, j.souffle + 12 * dt); a.souffle = Math.min(100, a.souffle + 12 * dt); const s = Math.ceil(REGLES.repos - this.t); if (s !== this.pas) { this.pas = s; this.io.ecran('attente', { s: Math.max(0, s) }); } if (this.t > REGLES.repos - 1.2) this.dT = 1.6; if (this.t >= REGLES.repos) this.debutRound(); }
    else if (this.mode === 'compte') {
      const s = Math.floor((this.t - 1.1) / 1.0); if (s > this.compte && s <= REGLES.compte) { this.compte = s; this.io.ecran('compte', { s, joueur: this.tombe === j }); this.io.son?.compte(s); }
      if (this.tombe === j) { if (j.chutes >= 3) { if (this.t > 2.6) return this.fin({ type: 'arret', gagne: 'adversaire' }), dt; } else if (this.effort >= this.but && this.compte >= 2) this.releverLe(); } else if (this.leve && this.compte >= this.leve) this.releverLe(); else if (a.chutes >= 3 && this.t > 2.8) return this.fin({ type: 'arret', gagne: 'joueur' }), dt;
      if (this.mode === 'compte' && this.t > REGLES.compte + 2) this.fin({ type: 'ko', gagne: this.tombe === j ? 'adversaire' : 'joueur' });
    } else if (this.mode === 'reprise') { if (this.t > 3.1) { this.passer('round'); this.ia.attente = 1.2; this.dT = 1.36; this.io.son?.claquoir(); this.io.ecran('reprise', {}); } }
    else if (this.mode === 'decision') { this.dT = 1.7; if (this.t > 3.6) this.fin(this.verdict); }
    this.placer(dt); return dt;
  }
}
