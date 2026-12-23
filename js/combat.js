// Le combat : règles, adversaire, coups reçus et donnés, rounds, comptes et décision.
import * as THREE from 'three';
import { ZONES } from './anim.js';
import { soulever } from './geyser.js';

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
  [['L', 'jab', 'tete'], ['R', 'direct', 'tete'], ['L', 'crochet', 'tete']], [['L', 'crochet', 'corps'], ['L', 'crochet', 'tete']], [['R', 'uppercut', 'tete'], ['L', 'crochet', 'tete']], [['R', 'geyser']],
];
// En kickboxing : jambes, genoux et poing retourné. Le combat reste debout.
const COMBOS_KICK = [
  [['L', 'jab', 'tete']], [['R', 'low']], [['R', 'direct', 'tete']], [['L', 'crochet', 'tete']], [['R', 'middle']], [['R', 'genou']], [['L', 'jab', 'tete'], ['R', 'low']],
  [['L', 'jab', 'tete'], ['R', 'direct', 'tete']], [['L', 'crochet', 'tete'], ['R', 'low']], [['R', 'retourne']], [['R', 'low'], ['R', 'direct', 'tete']], [['R', 'direct', 'tete'], ['L', 'middle']], [['L', 'crochet', 'corps'], ['R', 'genou']],
  [['R', 'high']], [['L', 'jab', 'tete'], ['R', 'direct', 'tete'], ['L', 'low']], [['L', 'jab', 'tete'], ['R', 'retourne']], [['R', 'direct', 'tete'], ['L', 'crochet', 'tete'], ['R', 'low']], [['L', 'jab', 'tete'], ['R', 'high']], [['R', 'uppercut', 'tete'], ['L', 'genou']], [['R', 'geyser']],
];
const LIMITE_KICK = [7, 13, 20];
export const COUT = { jab: 4, low: 7, middle: 8.5, high: 10, genou: 8, retourne: 9.5, geyser: 14 };
// distance que chaque coup demande, et ce qui en passe à travers la garde du joueur
export const DISTANCE = { low: 1.44, middle: 1.44, high: 1.42, genou: 1.18, retourne: 1.36, geyser: 1.24 };
export const GARDE = { middle: .34, genou: .48, high: .24, retourne: .22, geyser: .30 };
export const NOMS = { jab: 'Jab', direct: 'Direct', crochet: 'Crochet', uppercut: 'Uppercut', low: 'Low kick', middle: 'Middle kick', high: 'High kick', genou: 'Genou', retourne: 'Poing retourné', geyser: 'Geyser' };
const LIMITE = [6, 10, 14]; // nombre de combinaisons ouvertes selon le niveau

export const compteur = () => ({ lances: 0, touches: 0, bloques: 0, evites: 0, force: 0, chutes: 0, coups: Object.fromEntries(Object.keys(NOMS).map(k => [k, 0])) });

/** Sens du coup dans le repère de celui qui frappe, vu de face. */
function direction(p) {
  const g = p.side === 'L' ? -1 : 1; if (p.type === 'crochet' || p.type === 'middle' || p.type === 'high') return V(g, 0, -.35); if (p.type === 'low') return V(g, -.1, -.3); if (p.type === 'genou') return V(0, .5, -1); if (p.type === 'retourne') return V(-g, 0, -.45); if (p.type === 'geyser') return V(g * .15, 1.9, -.5);
  return V(g * .35, p.type === 'uppercut' ? .9 : 0, -1);
}

export class Combat {
  /** io : { son, ecran(evt, data) } ; l'écran affiche, le combat ne connaît pas la page. */
  constructor(arena, P, R, io) {
    this.A = arena; this.P = P; this.R = R; this.io = io; this.lent = 1; this.gel = 0; this.niveau = NIVEAUX.normal; this.centre = V(); this.angle = 0; this.va = 0; this.d = 1.36; this.dT = 1.36;
    this.sport = 'kick'; this.vitesse = 1; this.memoire = .30; this.boiteux = 'Il boite'; this.entree = { garde: 0, x: 0, bas: 0, tibia: 0, filme: false }; this.prendre(); this.mode = 'attente'; this.t = 0; this.placer(0); this.reset();
  }
  /** Les deux boxeurs obéissent à ce combat : il y en a un pour le solo, un pour le jeu à deux. */
  prendre() { this.P.onThud = () => this.chuteAuSol(this.P); this.R.onThud = () => this.chuteAuSol(this.R); }
  reset() {
    const n = this.niveau; this.j = { vie: 100, max: 100, souffle: 100, chutes: 0, jambe: 0, round: 0, st: compteur(), total: compteur() }; this.a = { vie: n.vie, max: n.vie, souffle: 100, chutes: 0, jambe: 0, round: 0, st: compteur(), total: compteur() };
    this.round = 0; this.points = []; this.sueur = .15; this.ia = { attente: 2, file: [], ouvert: 0, couvre: 0, alerte: 0 }; this.recents = []; this.suite = null;
    for (const [f, s] of [[this.P.f, .2], [this.R.f, .3]]) { f.u.uSweat.value = s; f.u.uBruise.value = 0; }
  }

  // ---------------------------------------------------------------- déroulé
  /** 'kick' ou 'boxe'. */
  choisir(sport) { this.sport = sport; this.P.pieds = this.R.pieds = sport === 'kick'; }
  lancer(niveau) { this.niveau = NIVEAUX[niveau] || NIVEAUX.normal; this.reset(); this.P.setState('garde'); this.R.setState('garde'); this.d = 2.3; this.passer('presentation'); this.io.ecran('presentation', { niveau: this.niveau.nom }); this.A.excite = 1; }
  passer(m) { this.mode = m; this.t = 0; this.pas = -1; }
  debutRound() { this.round++; this.temps = REGLES.duree; this.j.st = compteur(); this.a.st = compteur(); this.P.setState('garde'); this.R.setState('garde'); this.dT = 1.36; this.ia.attente = rnd(1.4, 2.2); this.ia.file = []; this.passer('round'); this.io.son?.cloche(1); this.A.excite = .9; this.io.ecran('round', { n: this.round }); }
  finRound() { this.clore(this.juger()); }
  /** Note du round, sur dix : [joueur, adversaire]. */
  juger() { const s = this.j.st, o = this.a.st, da = s.force - o.force; let pj = 10, pa = 10; if (Math.abs(da) > 4) da > 0 ? pa-- : pj--; else if (s.touches < o.touches) pj--; else if (s.touches > o.touches) pa--; pj -= s.chutes; pa -= o.chutes; return [Math.max(6, pj), Math.max(6, pa)]; }
  additionner() { for (const k of ['j', 'a']) { const x = this[k]; for (const c of ['lances', 'touches', 'bloques', 'evites', 'force', 'chutes']) x.total[c] += x.st[c]; for (const c in x.st.coups) x.total.coups[c] += x.st.coups[c]; } }
  clore(note) {
    this.io.son?.cloche(3); this.points.push(note); this.additionner();
    this.P.setState('repos'); this.R.setState('repos'); this.annuler(); this.A.excite = .8;
    if (this.round >= REGLES.rounds) { const [x, y] = this.points.reduce((u, v) => [u[0] + v[0], u[1] + v[1]], [0, 0]); this.passer('decision'); this.verdict = { type: 'points', gagne: x > y ? 'joueur' : x < y ? 'adversaire' : 'nul', j: x, a: y }; this.io.ecran('decision', this.verdict); }
    else { this.passer('repos'); this.io.ecran('repos', { n: this.round, j: this.j.st, a: this.a.st, points: this.points }); }
  }
  annuler() { this.ia.file = []; this.P.couper(); this.R.couper(); this.P.tibT = this.R.tibT = 0; this.suite = null; this.P.coverT = 0; this.R.coverT = 0; this.R.slipT.set(0, 0, 0); }
  fin(verdict) {
    this.verdict = verdict; this.passer('fin'); const g = verdict.gagne; this.annuler();
    if (g === 'joueur') { this.P.setState('victoire'); if (this.R.state !== 'chute') this.R.setState('repos'); } else if (g === 'adversaire') { this.R.setState('victoire'); if (this.P.state !== 'chute') this.P.setState('repos'); } else { this.P.setState('repos'); this.R.setState('repos'); }
    this.A.excite = 1.6; this.io.son?.foule(1); if (verdict.type !== 'points' && this.round > this.points.length) this.additionner();
    this.io.ecran('fin', { ...verdict, joueur: this.j, adversaire: this.a, points: this.points, round: this.round, temps: REGLES.duree - this.temps });
  }

  // ---------------------------------------------------------------- coups du joueur
  frapper(side, type, zone = 'tete', force = 1, rapide = true) {
    if (this.mode === 'compte' && this.tombe === this.j) { this.effort = (this.effort || 0) + 1; this.io.ecran('effort', { n: this.effort, but: this.but }); return true; }
    if (this.mode !== 'round') return false; const P = this.P; zone = ZONES[type] || zone;
    // lever le genou pendant que son low kick arrive : c'est la parade du tibia
    const lui = this.R.p; if (type === 'genou' && lui && lui.type === 'low' && !lui.done) { this.leveT = .55; return true; }
    if (P.tour && !P.p) { this.suite = { c: [side, type, zone, force, rapide], t: this.T }; return false; } if (P.p && (P.p.T.tour || P.p.T.saut || P.p.t < P.p.wind + P.p.T.strike || (P.p.side === side && P.p.t < P.p.wind + P.p.T.strike + P.p.T.hold + P.p.T.rec * .35))) { this.suite = { c: [side, type, zone, force, rapide], t: this.T }; return false; } this.suite = null; // un coup lancé trop tôt attend la fin du précédent
    this.porter(side, type, zone, force, rapide); return true;
  }
  /** Compte le coup, prend le souffle et rend la puissance qui reste. */
  depenser(type, force) { const j = this.j; j.st.lances++; j.st.coups[type]++; j.souffle = Math.max(0, j.souffle - (COUT[type] || 6.5)); return force * (lerp(.4, 1, clamp(j.souffle / 45, 0, 1)) * (this.P.TJ(type) ? 1 - j.jambe * .003 : 1)); }
  bruitElan(type) { const son = this.io.son; son?.souffle(.5); if (this.P.TJ(type) || type === 'retourne') son?.fouet(type === 'low' ? .7 : 1); if (type === 'geyser') son?.jet(this.P.p.wind); }
  porter(side, type, zone, force, rapide) {
    const power = this.depenser(type, force); this.recents.push(this.T);
    this.P.punch(side, type, zone, { power, quick: rapide, onContact: p => this.contactJoueur(p) }); if (DISTANCE[type]) this.dVise = { d: DISTANCE[type], t: .55 }; this.bruitElan(type); this.reagir(side, type, zone);
  }
  /** L'adversaire voit partir le coup : il se couvre, esquive, ou encaisse. */
  reagir(side, type, zone) {
    const n = this.niveau, ia = this.ia, occupe = this.R.busy() || ia.ouvert > 0, rythme = this.recents.filter(t => this.T - t < 2.2).length; if (occupe) return; const lecture = clamp((rythme - 3) * .09, 0, .40), u = Math.random();
    if (type === 'low') { if (u < n.garde * .75 + lecture) ia.tibia = .5; return; } // il lève le tibia
    if (type === 'genou' && u < n.garde * .8) { ia.couvre = .5; this.R.coverT = 1; return; }
    if (zone === 'tete' && u < n.esquive) { const s = side === 'L' ? -1 : 1; const b = type === 'crochet' || type === 'high' || type === 'retourne'; this.R.slipT.set(b ? 0 : s * .24, b ? .27 : .05, 0); ia.esquive = type === 'retourne' || type === 'high' ? .55 : .34; }
    else if (u < n.esquive + n.garde + lecture) { ia.couvre = rnd(.45, .9); this.R.coverT = 1; }
  }
  // ---- ce qu'on voit et ce qu'on entend quand un coup arrive
  /** Sens du coup : dans le ring, puis vu par celui qui le reçoit. */
  sens(p, de, vers) { const monde = direction(p).applyAxisAngle(V(0, 1, 0), de.yaw + Math.PI); return { monde, loc: monde.clone().applyAxisAngle(V(0, 1, 0), -vers.yaw) }; }
  secouer(k) { this.A.shake = Math.max(this.A.shake, k); }
  effetTibia(B, pos, k, t) { B.blockHit(V(0, 0, -1), .5); this.io.son?.tibia(); this.A.impact(pos, k, true); this.secouer(.3); this.io.ecran('texte', { t, c: 'froid' }); }
  effetBloque(pos, loc, k) { this.R.blockHit(loc, k * 2 + .4); this.io.son?.bloc(k + .3); this.A.impact(pos, .25, true); this.secouer(.18); this.io.ecran('texte', { t: 'Bloqué', c: 'froid' }); }
  effetPare(pos, loc, k) { this.P.blockHit(loc, k * 1.6); this.io.son?.bloc(k); this.A.impact(pos, .25, true); this.secouer(.3); this.io.ecran('texte', { t: 'Paré', c: 'froid' }); }
  effetDonne(p, pos, { monde, loc }, k, ouvert) {
    this.R.react(loc, k * (ouvert ? 1.2 : 1), p.zone); this.io.son?.coup(k, p.zone); if (p.type === 'geyser') soulever(this.R, 1.9); this.A.impact(pos, k * .7, false); this.A.burst(pos, monde, Math.round(8 + k * 22), 2.4 + k * 1.6, .010); this.secouer(.25 + k * .55); this.gel = .05 + .05 * k; this.A.excite = Math.min(1.3, this.A.excite + k * .16);
    if (ouvert) { this.io.ecran('texte', { t: 'Contre', c: 'or' }); this.io.son?.foule(.5); } else if (k > .95 || p.type === 'low') this.io.ecran('texte', { t: p.type === 'jab' ? 'Bien touché' : p.type === 'low' && this.a.jambe > 60 ? this.boiteux : NOMS[p.type] + ' !', c: 'chaud' });
  }
  effetRecu(p, pos, { monde, loc }, k) {
    this.P.react(loc, k, p.zone); this.io.son?.coup(k, p.zone); if (p.type === 'geyser') soulever(this.P, 1.4); this.A.impact(pos, k * .6, false); this.A.burst(pos, monde, Math.round(8 + k * 16), 2.4, .010); this.secouer(.45 + k * .7); this.gel = .045 + .045 * k; this.douleur = Math.min(1, (this.douleur || 0) + .35 + k * .4); this.A.excite = Math.min(1.2, this.A.excite + k * .1); this.io.ecran('touche', { k });
  }
  contactJoueur(p) {
    const R = this.R, a = this.a, j = this.j, T = p.T, pos = this.P.impact(p);
    if (R.state !== 'garde' || this.mode !== 'round') return; if (this.ia.esquive > 0 && p.zone === 'tete') { a.st.evites++; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquivé', c: 'froid' }); this.contre(.5); if (p.type === 'geyser') this.ia.attente = Math.min(this.ia.attente, .15); return; }
    if (p.type === 'low' && this.ia.tibia > 0) { a.st.bloques++; j.jambe = Math.min(100, j.jambe + 5); this.effetTibia(R, pos, .25, 'Bloqué du tibia'); return; }
    const couvert = p.zone === 'tete' || p.type === 'middle' || p.type === 'genou' ? this.ia.couvre > 0 && R.cover > .35 : false, ouvert = this.ia.ouvert > 0; let f = T.dg * p.power * (p.zone === 'corps' ? .85 : 1); if (ouvert) f *= 1.65; if (couvert) f *= p.type === 'uppercut' || p.type === 'genou' ? .45 : p.type === 'geyser' ? .30 : p.type === 'middle' ? .38 : .16;
    const s = this.sens(p, this.P, R), k = clamp(f / 10, .25, 1.6);
    if (couvert) { a.st.bloques++; this.effetBloque(pos, s.loc, k); }
    else { j.st.touches++; j.st.force += f; if (p.zone === 'jambe') a.jambe = Math.min(100, a.jambe + 13 * p.power); if (p.zone === 'corps') a.souffle = Math.max(0, a.souffle - 9 * k); this.effetDonne(p, pos, s, k, ouvert); if (k > .6 && Math.random() < this.niveau.coupe) { this.ia.file = []; if (R.p && R.p.t < R.p.wind * .7) R.couper(); } }
    a.vie -= f; this.io.ecran('vie', {}); if (a.vie <= 0) this.tomber(a, R, s.loc);
  }

  // ---------------------------------------------------------------- coups de l'adversaire
  contre(d) { this.contreT = d; }
  attaquer() {
    const n = this.niveau, K = this.sport === 'kick', c = (K ? COMBOS_KICK : COMBOS).slice(0, (K ? LIMITE_KICK : LIMITE)[n.combos - 1]), lent = 1 + this.a.jambe * .003, choix = pick(c); this.ia.file = choix.map((x, i) => ({ side: x[0], type: x[1], zone: ZONES[x[1]] || x[2], tele: (i ? n.suite : n.tele) * rnd(.92, 1.12) * (ZONES[x[1]] ? 1.06 * lent : 1) })); if (this.a.souffle < 25) this.ia.file.length = 1;
  }
  coupSuivant() {
    const x = this.ia.file.shift(); if (!x) return; this.a.st.lances++; this.a.st.coups[x.type]++; this.a.souffle = Math.max(0, this.a.souffle - (ZONES[x.type] ? 7 : 5)); this.dVise = DISTANCE[x.type] ? { d: DISTANCE[x.type], t: x.tele + .5 } : null; this.leveT = 0; this.ia.couvre = 0; this.R.coverT = .1;
    this.R.punch(x.side, x.type, x.zone, { tele: x.tele, lock: true, onContact: p => this.contactAdverse(p) }); this.io.son?.elan(x.tele); if (x.type === 'geyser') this.io.son?.jet(x.tele); if (ZONES[x.type]) this.io.ecran('annonce', { type: x.type });
  }
  /** Esquive : de côté contre les coups droits et l'uppercut, en bas contre tout sauf l'uppercut. */
  evite(p) {
    const E = this.entree, cote = Math.abs(E.x) > .5, bas = E.bas > .45; if (p.type === 'high' || p.type === 'retourne') return bas; if (p.type === 'low' || p.type === 'genou') return false;
    return p.zone === 'tete' ? (p.type === 'uppercut' || p.type === 'geyser' ? cote : p.type === 'crochet' ? bas || (cote && this.niveau.combos === 1) : cote || bas) : cote && p.type !== 'crochet' && p.type !== 'middle';
  }
  contactAdverse(p) {
    const P = this.P, j = this.j, a = this.a, E = this.entree; if (this.mode !== 'round' || P.state !== 'garde') return; const pos = this.R.impact(p), dernier = !this.ia.file.length;
    if (p.type === 'low' && (E.tibia > .5 || this.leveT > 0)) { j.st.bloques++; a.jambe = Math.min(100, a.jambe + 9); this.effetTibia(P, pos, .3, 'Paré du tibia'); if (dernier) this.ia.ouvert = .95; return; }
    if (this.evite(p)) { j.st.evites++; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquive !', c: 'froid' }); this.ia.ouvert = p.type === 'geyser' ? 1.35 : dernier ? .95 : .3; this.A.excite = Math.min(1.2, this.A.excite + .15); return; }
    const garde = p.type !== 'low' && E.garde > .5 && !(P.p && P.p.k > .3); let f = p.T.dg * this.niveau.degats * rnd(.9, 1.15) * (this.a.souffle < 25 ? .75 : 1);
    const s = this.sens(p, this.R, P), k0 = clamp(f / 10, .25, 1.5);
    if (garde) { f *= GARDE[p.type] || (p.zone === 'corps' ? .45 : .14); j.st.bloques++; this.effetPare(pos, s.loc, k0); if (dernier) this.ia.ouvert = .5; j.souffle = Math.max(0, j.souffle - 3); }
    else { if (p.zone === 'jambe') j.jambe = Math.min(100, j.jambe + 12 * this.niveau.degats); a.st.touches++; a.st.force += f; this.effetRecu(p, pos, s, k0); if (dernier) this.ia.ouvert = .25; }
    if (P.p && !garde && k0 > .5 && P.p.phase === 0) P.couper(); j.vie -= f; this.io.ecran('vie', {}); if (j.vie <= 0) this.tomber(j, P, s.loc);
  }

  // ---------------------------------------------------------------- chutes
  tomber(x, B, loc) {
    x.vie = 0; x.chutes++; x.st.chutes++; this.annuler(); B.setState('chute'); this.tombe = x; this.corps = B; this.lent = .22; this.lentT = 1.15; this.effort = 0; this.but = 10 + x.chutes * 6; this.compte = 0; this.passer('compte'); this.A.excite = 1.6; this.io.son?.gros(); this.io.son?.tombe(x === this.j); this.io.ecran('chute', { joueur: x === this.j, but: this.but });
    const n = this.niveau; this.leve = x === this.a ? (x.chutes >= 3 ? 0 : Math.random() < n.leve - (x.chutes - 1) * .22 ? rnd(6, 8.6) : 0) : 0; this.dT = 1.9;
  }
  chuteAuSol(B) { this.io.son?.sol(); this.A.shake = 1; this.A.burst(B.f.world('spine03').setY(.05), V(0, 1, 0), 26, 1.6, .012); }
  releverLe() { const x = this.tombe, B = this.corps; x.vie = Math.max(25, x.max * (.52 - x.chutes * .10)); x.souffle = 70; x.jambe *= .5; B.setState('releve'); this.io.ecran('releve', { joueur: x === this.j }); this.A.excite = 1.1; this.io.son?.foule(.6); this.passer('reprise'); this.io.ecran('vie', {}); }

  // ---------------------------------------------------------------- boucle
  placer(dt) {
    const E = this.entree; this.vd = this.vd || 0; { const w = this.dVise ? 7.5 : 4.2, e = Math.exp(-w * dt), x = this.d - this.dT, t = (this.vd + w * x) * dt; this.vd = (this.vd - w * t) * e; this.d = this.dT + (x + t) * e; } this.va = lerp(this.va, this.vaT || 0, 1 - Math.exp(-2 * dt)); this.angle += this.va * dt; const s = Math.sin(this.angle), c = Math.cos(this.angle), P = this.P, R = this.R;
    P.pos.set(this.centre.x + s * this.d / 2, 0, this.centre.z + c * this.d / 2); R.pos.set(this.centre.x - s * this.d / 2, 0, this.centre.z - c * this.d / 2); P.yaw = this.angle + Math.PI; R.yaw = this.angle;
  }
  /** Temps de jeu écoulé pour dtR secondes réelles : l'arrêt sur impact le ralentit puis le relâche en douceur, sans image figée. */
  ecouler(dtR) { let dt = dtR; this.gel = Math.max(0, this.gel - dtR); this.vitesse = lerp(this.vitesse, this.gel > 0 ? .10 : 1, 1 - Math.exp(-(this.gel > 0 ? 70 : 24) * dtR)); dt *= this.vitesse; if (this.lentT > 0) { this.lentT -= dtR; dt *= this.lent; } this.T = (this.T || 0) + dt; this.t += dt; return dt; }
  /** Teinte de l'image : coups reçus, danger, joueur au tapis. */
  teinter(dtR) { const j = this.j; this.douleur = Math.max(0, (this.douleur || 0) - dtR * 1.7); const g = this.A.grade?.uniforms; if (g) { g.hurt.value = Math.min(1, this.douleur + (this.mode === 'round' && j.vie < j.max * .25 ? .22 + .12 * Math.sin(this.T * 5) : 0)); g.rb.value = Math.max(0, this.douleur - .5) * 1.4; g.ko.value = lerp(g.ko.value, this.mode === 'compte' && this.tombe === j ? .8 : 0, 1 - Math.exp(-3 * dtR)); } }
  /** Garde, esquives et parade du joueur ; fatigue et jambe des deux. */
  tenir(dt) { const { j, a, R, P } = this, E = this.entree; P.coverT = this.mode === 'round' ? (E.filme ? 0 : E.garde) : 0; if (!E.filme) P.slipT.set(E.x * .26, E.bas * .30, 0); P.tibT = this.mode === 'round' && (E.tibia > .5 || this.leveT > 0) ? 1 : 0; this.leveT = Math.max(0, (this.leveT || 0) - dt); for (const [B, x] of [[P, j], [R, a]]) B.boite = clamp((x.jambe - 35) / 50, 0, 1); P.fatigue = 1 - j.souffle / 100; R.fatigue = 1 - a.souffle / 100; }
  /** Le coup gardé en mémoire part dès que le précédent le permet. */
  enchainer() { const s = this.suite, p = this.P.p; if (!s) return; if (this.T - s.t > this.memoire) this.suite = null; else if (!p ? !this.P.tour : !p.T.tour && !p.T.saut && p.t >= p.wind + p.T.strike) this.frapper(...s.c); }
  /** Les deux boxeurs tournent dans le ring et règlent leur distance. */
  marcher(dt) { this.vaT = Math.sin(this.T * .23) * .16 + Math.sin(this.T * .61 + 1) * .10; this.centre.x = Math.sin(this.T * .11) * .5; this.centre.z = Math.sin(this.T * .083 + 1) * .5; if (!this.R.busy()) this.dT = 1.40 + Math.max(0, Math.sin(this.T * .9)) * .10; else this.dT = 1.36; if (this.dVise) { this.dVise.t -= dt; if (this.dVise.t > 0) this.dT = this.dVise.d; else this.dVise = null; } }
  /** Sueur et coups visibles sur la peau. */
  marquer(dt) { this.sueur = Math.min(1, this.sueur + dt * .0045); for (const [B, x, s] of [[this.P, this.j, .2], [this.R, this.a, .3]]) { const u = B.f.u; u.uSweat.value = Math.min(1, s + this.sueur * .9); u.uBruise.value = lerp(u.uBruise.value, clamp((1 - x.vie / x.max) * .8 + x.chutes * .3, 0, 1), dt); } }
  claquer() { if (this.temps <= 10 && Math.ceil(this.temps) !== this._bip) { this._bip = Math.ceil(this.temps); if (this._bip === 10) this.io.son?.claquoir(); } }
  attendre() { const s = Math.ceil(REGLES.repos - this.t); if (s !== this.pas) { this.pas = s; this.io.ecran('attente', { s: Math.max(0, s) }); } this.dT = this.t > REGLES.repos - 1.2 ? 1.6 : 2.6; this.vaT = 0; }
  compter() { const s = Math.floor((this.t - 1.1) / 1.0); if (s > this.compte && s <= REGLES.compte) { this.compte = s; this.io.ecran('compte', { s, joueur: this.tombe === this.j }); this.io.son?.compte(s); } }
  reprendre() { this.passer('round'); this.ia.attente = 1.2; this.dT = 1.36; this.io.son?.claquoir(); this.io.ecran('reprise', {}); }
  /** Ce que fait l'adversaire pendant le round. */
  penser(dt) {
    const a = this.a, ia = this.ia, R = this.R, n = this.niveau; ia.ouvert = Math.max(0, ia.ouvert - dt); ia.esquive = Math.max(0, (ia.esquive || 0) - dt); ia.tibia = Math.max(0, (ia.tibia || 0) - dt); R.tibT = ia.tibia > 0 ? 1 : 0; if (!ia.esquive) R.slipT.set(0, 0, 0); ia.couvre = Math.max(0, ia.couvre - dt); if (!ia.couvre) R.coverT = a.vie < a.max * .25 ? .45 : .12;
    if (R.busy()) return; if (ia.file.length) return this.coupSuivant(); ia.attente -= dt; if (this.contreT > 0) { this.contreT = 0; if (Math.random() < .5) ia.attente = 0; } if (ia.attente <= 0) { this.attaquer(); ia.attente = rnd(...n.attente) * (a.souffle < 25 ? 1.5 : 1) * (a.vie < a.max * .3 ? 1.15 : 1) * (1 + a.jambe * .004); }
  }

  /** dt : temps réel. Renvoie le temps de jeu écoulé (ralenti, arrêt sur impact). */
  update(dtR) {
    const dt = this.ecouler(dtR), j = this.j, a = this.a; this.teinter(dtR); this.tenir(dt);
    if (this.mode === 'round') {
      this.enchainer(); this.temps -= dt; j.jambe = Math.max(0, j.jambe - 1.1 * dt); a.jambe = Math.max(0, a.jambe - 1.1 * dt); j.souffle = Math.min(100, j.souffle + (9 - j.jambe * .035) * dt); a.souffle = Math.min(100, a.souffle + 7 * dt); this.recents = this.recents.filter(t => this.T - t < 3);
      this.marcher(dt); this.penser(dt); this.marquer(dt); this.claquer(); if (this.temps <= 0) { this.temps = 0; this.finRound(); }
    } else if (this.mode === 'presentation') { this.dT = 1.9; this.vaT = 0; if (this.t > 3.4) this.debutRound(); }
    else if (this.mode === 'repos') { j.vie = Math.min(j.max, j.vie + j.max * .014 * dt); a.vie = Math.min(a.max, a.vie + a.max * .012 * dt); j.souffle = Math.min(100, j.souffle + 12 * dt); a.souffle = Math.min(100, a.souffle + 12 * dt); j.jambe = Math.max(0, j.jambe - 4 * dt); a.jambe = Math.max(0, a.jambe - 4 * dt); this.attendre(); if (this.t >= REGLES.repos) this.debutRound(); }
    else if (this.mode === 'compte') {
      this.compter();
      if (this.tombe === j) { if (j.chutes >= 3) { if (this.t > 2.6) return this.fin({ type: 'arret', gagne: 'adversaire' }), dt; } else if (this.effort >= this.but && this.compte >= 2) this.releverLe(); } else if (this.leve && this.compte >= this.leve) this.releverLe(); else if (a.chutes >= 3 && this.t > 2.8) return this.fin({ type: 'arret', gagne: 'joueur' }), dt;
      if (this.mode === 'compte' && this.t > REGLES.compte + 2) this.fin({ type: 'ko', gagne: this.tombe === j ? 'adversaire' : 'joueur' });
    } else if (this.mode === 'reprise') { if (this.t > 3.1) this.reprendre(); }
    else if (this.mode === 'decision') { this.dT = 1.7; if (this.t > 3.6) this.fin(this.verdict); }
    this.placer(dt); return dt;
  }
}
