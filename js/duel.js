// Le combat à deux. Chaque écran fait tourner le sien : toi en bleu, l'autre en rouge.
// Celui qui reçoit un coup décide de ce qu'il devient (paré, évité, dégâts) et envoie le bilan. Sa garde compte donc telle qu'il la voit.
// Le créateur du combat tient la montre : rounds, chutes, reprises.
import * as THREE from 'three';
import { Combat, NIVEAUX, DISTANCE, GARDE, REGLES } from './combat.js';
import { TYPES, ZONES } from './anim.js';
const clamp = THREE.MathUtils.clamp, IMAGE = 1 / 30;

/** Élan de chaque coup, en secondes. Il laisse voir venir le coup, et l'aller-retour du réseau se cache dedans. */
export const ELAN = { jab: .16, direct: .20, crochet: .24, uppercut: .24, low: .26, middle: .28, high: .32, genou: .26, retourne: .22, geyser: .36 };
const VIE = 300, OUVERT = { jab: .6, geyser: 1.35 }; // OUVERT : temps pendant lequel un coup évité laisse sans garde
const ADVERSAIRE = { ...NIVEAUX.difficile, nom: '', degats: 1, vie: VIE };

export class Duel extends Combat {
  constructor(arena, P, R, io, lien) { super(arena, P, R, io); this.lien = lien; this.hote = lien.hote; this.nom = 'Adversaire'; this.niveau = ADVERSAIRE; this.memoire = .5; this.boiteux = 'Jambe touchée !'; this.lui = null; this.n = this.envoi = this.numero = 0; this.reset(); }
  reset() { super.reset(); this.j.max = this.a.max = this.j.vie = this.a.vie = VIE; this.j.ouvert = 0; this.partis = new Map(); this.apres = null; this.enChute = false; this.terres = {}; }
  annuler() { super.annuler(); this.partis?.clear(); this.R.track = null; }

  // ---------------------------------------------------------------- évènements partagés
  /** Le créateur du combat décide, les deux écrans suivent. */
  decider(e, d = {}) { this.lien.dire({ e, ...d }); this.suivre(e, d); }
  suivre(e, d) {
    switch (e) {
      case 'presentation': this.reset(); this.P.setState('garde'); this.R.setState('garde'); this.d = 2.3; this.passer('presentation'); this.io.ecran('presentation', { contre: this.nom }); this.A.excite = 1; break;
      case 'round': this.round = d.n - 1; this.debutRound(); break;
      case 'chute': { this.terres = {}; const moi = d.hote === this.hote; if (!moi) this.sauver(); this.enChute = false; this.partis.clear(); this.tomber(moi ? this.j : this.a, moi ? this.P : this.R); break; }
      case 'cloche': { let note = d.note; if (!this.hote) { this.j.st = d.lui; this.a.st = d.moi; note = [note[1], note[0]]; } this.sauver(); this.temps = 0; this.clore(note); break; }
      case 'reprise': this.reprendre(); break;
    }
  }
  message(m) {
    switch (m.e) {
      case 'coup': this.voirCoup(m); break;
      case 'bilan': this.lireBilan(m); break;
      case 'terre': if (this.hote && this.mode === 'round') this.terres.invite = { t: performance.now() - this.lien.rtt / 2, recu: performance.now() }; break;
      case 'chute': if (!this.hote) this.quandPose(() => this.suivre('chute', m)); break;
      case 'releve': if (this.mode === 'compte' && this.tombe === this.a) { this.releverLe(); this.a.vie = clamp(+m.vie || 1, 1, VIE); } break;
      case 'fin': if (this.mode === 'compte' && this.tombe === this.a) this.fin({ type: m.type === 'arret' ? 'arret' : 'ko', gagne: 'joueur' }); break;
      default: if (!this.hote) this.suivre(m.e, m);
    }
  }
  posture(o) { if (this.lui && o.n <= this.lui.n && this.lui.n - o.n < 300) return; o.recu = performance.now(); this.lui = o; }
  /** Les deux tombent presque ensemble, ou la cloche sonne : celui dont la chute arrive trop tard reste debout. */
  sauver() { if (this.enChute) { this.enChute = false; this.j.vie = VIE * .05; } }
  /** Le créateur tranche : si les deux tombent presque ensemble, c'est le premier touché qui va au tapis, quel que soit le délai du réseau. */
  arbitrer() {
    const { hote: h, invite: i } = this.terres, t = performance.now(); if (!h && !i) return; if (h && !i && t < h.t + this.lien.rtt / 2 + 40) return; // une chute plus ancienne est peut-être encore en route
    if (i && this.enAttente && t < i.recu + 250) return; this.terres = {}; this.decider('chute', { hote: !!h && (!i || h.t <= i.t) });
  }
  /** Un de mes coups a sa réponse, mais mon gant n'est pas encore arrivé. */
  get enAttente() { return [...this.partis.values()].some(c => c.bilan); }
  /** Attend que mon coup soit arrivé à l'écran avant de montrer la chute qu'il provoque. */
  quandPose(f) { this.apres = { f, t: .25 }; }

  // ---------------------------------------------------------------- mes coups
  porter(side, type, zone, force) {
    const power = this.depenser(type, force), id = ++this.numero, p = this.P.punch(side, type, zone, { power, tele: ELAN[type], lock: true, onContact: () => { const c = this.partis.get(id); if (c) { c.pos = this.P.impact(p); this.conclure(id); } } });
    p.id = id; this.partis.set(id, { p, pos: null, bilan: null, t: this.T }); this.viser(type, ELAN[type] + .4); this.bruitElan(type); this.lien.dire({ e: 'coup', id, side, type, zone, power });
  }
  viser(type, t) { if (DISTANCE[type]) this.dVise = { d: DISTANCE[type], t }; }
  lireBilan(m) {
    const R = this.R; if (m.coupe && R.p?.id === m.coupe && !R.p.done) { R.p.done = true; R.couper(); } // je l'ai touché pendant son élan : son coup ne part pas
    const c = this.partis.get(m.id); if (c) { c.bilan = m; this.conclure(m.id); }
  }
  /** Montre l'effet d'un de mes coups : il faut que mon gant soit arrivé, et que l'autre écran ait répondu. */
  conclure(id) {
    const c = this.partis.get(id), b = c.bilan; if (!b || !c.pos) return; this.partis.delete(id); if (b.r === 'rien') return; const { j, a, P, R } = this, p = c.p, pos = c.pos, f = clamp(+b.f || 0, 0, 80), s = this.sens(p, P, R), k = clamp(f / 10, .25, 1.6); a.vie = Math.min(a.vie, clamp(+b.vie || 0, 0, VIE));
    if (b.r === 'touche') { j.st.touches++; j.st.force += f; this.effetDonne(p, pos, s, k, !!b.contre); }
    else if (b.r === 'pare') { a.st.bloques++; this.effetBloque(pos, s.loc, k); }
    else if (b.r === 'tibia') { a.st.bloques++; j.jambe = Math.min(100, j.jambe + 7); j.ouvert = .95; this.effetTibia(R, pos, .25, 'Bloqué du tibia'); }
    else if (b.r === 'evite') { a.st.evites++; j.ouvert = OUVERT[p.type] || .95; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquivé', c: 'froid' }); }
    this.io.ecran('vie', {});
  }

  // ---------------------------------------------------------------- ses coups
  voirCoup(m) {
    const R = this.R, p0 = R.p; if (!Object.hasOwn(TYPES, m.type) || (m.side !== 'L' && m.side !== 'R')) return; if (p0 && !p0.done) { p0.done = true; this.contactRecu(p0); } // deux coups arrivés presque ensemble
    if (this.mode !== 'round' || R.state !== 'garde') return this.lien.dire({ e: 'bilan', id: m.id, r: 'rien' });
    // le coup est parti chez lui il y a un demi aller-retour, et mon bilan mettra autant à revenir : je raccourcis l'élan d'autant
    const tele = Math.max(.07, ELAN[m.type] - (this.lien.rtt + 15) / 1000), zone = ZONES[m.type] || (m.zone === 'corps' ? 'corps' : 'tete'); this.a.st.lances++; this.a.st.coups[m.type]++;
    R.punch(m.side, m.type, zone, { tele, power: clamp(+m.power || 0, 0, 1.5), lock: true, onContact: p => this.contactRecu(p) }).id = m.id; this.viser(m.type, tele + .5); this.io.son?.elan(tele); if (m.type === 'geyser') this.io.son?.jet(tele);
  }
  contactRecu(p) {
    const { P, j, a } = this, E = this.entree, b = { e: 'bilan', id: p.id, r: 'rien' }, repondre = () => { b.vie = j.vie; this.lien.dire(b); }; if (this.mode !== 'round' || this.enChute || P.state !== 'garde') return repondre(); const pos = this.R.impact(p);
    if (p.type === 'low' && (E.tibia > .5 || this.leveT > 0)) { b.r = 'tibia'; j.st.bloques++; this.effetTibia(P, pos, .3, 'Paré du tibia'); return repondre(); }
    if (this.evite(p)) { b.r = 'evite'; j.st.evites++; this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquive !', c: 'froid' }); this.A.excite = Math.min(1.2, this.A.excite + .15); return repondre(); }
    // la garde protège la tête : un coup de poing au corps passe dessous
    const contre = j.ouvert > 0, garde = !contre && E.garde > .5 && !(P.p && P.p.k > .3) && (p.zone === 'tete' || p.type === 'middle' || p.type === 'genou'), s = this.sens(p, this.R, P); let f = p.T.dg * p.power * (p.zone === 'corps' ? .85 : 1) * (.9 + Math.random() * .25) * (contre ? 1.65 : 1); const k = clamp(f / 10, .25, 1.5);
    if (garde) { f *= GARDE[p.type] || .14; b.r = 'pare'; j.st.bloques++; j.souffle = Math.max(0, j.souffle - 3); this.effetPare(pos, s.loc, k); }
    else {
      b.r = 'touche'; b.contre = contre; a.st.touches++; a.st.force += f; if (p.zone === 'jambe') j.jambe = Math.min(100, j.jambe + 13 * p.power); if (p.zone === 'corps') j.souffle = Math.max(0, j.souffle - 9 * k); this.effetRecu(p, pos, s, k);
      const q = P.p; if (q && k > .5 && q.phase === 0) { b.coupe = q.id; P.couper(); const c = this.partis.get(q.id); if (c) c.pos = P.impact(q); } // touché pendant mon élan : mon coup ne part pas
    }
    b.f = f; j.vie = Math.max(0, j.vie - f); this.io.ecran('vie', {}); repondre(); if (j.vie > 0) return; this.enChute = true; if (this.hote) this.terres.hote = { t: performance.now() }; else this.lien.dire({ e: 'terre' });
  }
  frapper(...c) { return this.enChute ? false : super.frapper(...c); }

  // ---------------------------------------------------------------- boucle
  /** Reproduit la posture reçue : le corps filmé, ou les touches du clavier. */
  imiter() {
    const L = this.lui, { R, a } = this; if (!L || performance.now() - L.recu > 700) { R.track = null; R.coverT = R.tibT = 0; R.slipT.set(0, 0, 0); return; } const rond = this.mode === 'round';
    R.track = this.mode === 'compte' ? null : L.track; R.coverT = rond && !L.track ? clamp(L.garde, 0, 1) : 0; if (!L.track) R.slipT.set(clamp(L.x, -1.3, 1.3) * .26, clamp(L.bas, 0, 1.3) * .30, 0); R.tibT = rond && L.tibia > .5 ? 1 : 0;
    a.souffle = clamp(L.souffle, 0, 100); a.jambe = clamp(L.jambe, 0, 100); if (!rond && !this.partis.size) a.vie = clamp(L.vie, 0, VIE); // pendant le round, la vie suit les bilans : la barre baisse quand le gant touche
    if (rond && !this.hote && this.t > .5 && !L.lu) { L.lu = true; this.temps = Math.max(0, L.temps - this.lien.rtt / 2000); }
  }
  emettre(dtR) {
    this.envoi += dtR; if (this.envoi < IMAGE) return; this.envoi = Math.min(this.envoi - IMAGE, IMAGE); const { j, P } = this, E = this.entree, track = E.filme && P.track?.ok ? P.track : null;
    this.lien.montrer({ n: ++this.n, vie: j.vie, souffle: j.souffle, jambe: j.jambe, x: E.x, bas: E.bas, garde: E.garde, tibia: E.tibia > .5 || this.leveT > 0 ? 1 : 0, temps: this.temps || 0, filme: track ? 1 : 0, track });
  }
  perdre(type) { this.lien.dire({ e: 'fin', type }); this.fin({ type, gagne: 'adversaire' }); }

  update(dtR) {
    const q = this.apres; if (q && ((q.t -= dtR) <= 0 || !this.enAttente)) { this.apres = null; q.f(); }
    const dt = this.ecouler(dtR), j = this.j; this.teinter(dtR); this.tenir(dt); this.imiter(); j.ouvert = Math.max(0, j.ouvert - dt); for (const [id, c] of this.partis) if (this.T - c.t > 3) this.partis.delete(id);
    switch (this.mode) {
      case 'round':
        this.enchainer(); this.temps = Math.max(0, this.temps - dt); j.jambe = Math.max(0, j.jambe - 1.1 * dt); j.souffle = Math.min(100, j.souffle + (9 - j.jambe * .035) * dt); this.marcher(dt); this.marquer(dt); this.claquer();
        if (this.hote) this.arbitrer(); if (this.hote && this.mode === 'round' && this.temps <= 0 && !this.terres.hote && !this.terres.invite) this.decider('cloche', { note: this.juger(), moi: j.st, lui: this.a.st }); break;
      case 'presentation': this.dT = 1.9; this.vaT = 0; if (this.hote && this.t > 3.4) this.decider('round', { n: 1 }); break;
      case 'repos': j.vie = Math.min(j.max, j.vie + j.max * .013 * dt); j.souffle = Math.min(100, j.souffle + 12 * dt); j.jambe = Math.max(0, j.jambe - 4 * dt); this.attendre(); if (this.hote && this.t >= REGLES.repos) this.decider('round', { n: this.round + 1 }); break;
      case 'compte': // c'est celui qui est au tapis qui dit s'il se relève
        this.compter(); if (this.tombe !== j) break; if (j.chutes >= 3) { if (this.t > 2.6) this.perdre('arret'); } else if (this.effort >= this.but && this.compte >= 2) { this.releverLe(); this.lien.dire({ e: 'releve', vie: j.vie }); } else if (this.t > REGLES.compte + 2) this.perdre('ko'); break;
      case 'reprise': if (this.hote && this.t > 3.1) this.decider('reprise'); break;
      case 'decision': this.dT = 1.7; if (this.t > 3.6) this.fin(this.verdict); break;
    }
    this.emettre(dtR); this.placer(dt); return dt;
  }
}
