// Le salon : inviter quelqu'un, le rejoindre, attendre que les deux soient prêts. Il relie la liaison, le combat à deux et la page.
import { LienDuel, VERSION } from './lien-duel.js';
import { Duel } from './duel.js';
const $ = id => document.getElementById(id), net = (t, n = 14) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
export const lireCode = t => { const c = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 5 ? c : ''; };

export class Salon {
  /**
   * io : { ecran(nom), visible(nom), sport(), garde(), nom(), jouer(mode), combat(duel ou null), changerSport(sport, code), pause(oui), alerte(texte), erreur(titre, texte, encore), valider(), revanche(nom) }
   * scene : { A, P, R, io }, de quoi créer le combat.
   */
  constructor(io, scene) {
    this.io = io; this.scene = scene; this.lien = this.duel = this.lui = null; this.invite = ''; this.mode = ''; this.chaud = this.moi = false; this.coupure = false; this.avis = '';
    $('s-copier').onclick = async () => { try { await navigator.clipboard.writeText(this.adresse()); $('s-copier').textContent = 'Lien copié'; } catch { getSelection().selectAllChildren($('s-lien')); $('s-copier').textContent = 'Copie le lien affiché'; } setTimeout(() => { $('s-copier').textContent = 'Copier le lien'; }, 2500); };
    $('s-partager').hidden = !navigator.share; $('s-partager').onclick = () => navigator.share({ title: 'Combat à deux', text: 'Je t’attends sur le ring.', url: this.adresse() }).catch(() => { });
    $('s-rejoindre').onsubmit = e => { e.preventDefault(); const c = lireCode($('s-saisie').value); if (!c) { this.dire('Le code compte cinq caractères.'); return; } if (c === this.lien?.code) { this.dire('C’est ton propre code : donne-le à l’autre personne.'); return; } this.invite = c; this.relier(); };
    setInterval(() => this.surveiller(), 500); addEventListener('pagehide', () => this.lien?.dire({ e: 'quitte' }));
  }
  /** Un combat à deux est-il ouvert, relié ou en attente ? */
  get actif() { return !!this.lien || !!this.mode; }
  adresse() { const u = new URL(location.pathname, location.href), r = new URLSearchParams(location.search).get('relais'); u.searchParams.set('duel', this.lien?.code || ''); u.searchParams.set('sport', this.io.sport()); if (r) u.searchParams.set('relais', r); return u.href; }

  // ---------------------------------------------------------------- ouverture
  /** mode : 'pc', 'telephone' ou 'clavier', lancé une fois les deux écrans reliés. */
  ouvrir(mode) { this.mode = mode; this.avis = ''; this.io.ecran('salon'); if (this.lien?.relie && this.lui) this.suite(); else this.relier(); }
  relier() {
    this.lien?.fermer(); this.lui = null; const l = this.lien = new LienDuel((e, d, type) => { if (this.lien === l) this.recevoir(e, d, type); }); if (!window.Peer) return this.refuser('La liaison ne démarre pas', 'Un fichier du jeu manque. Recharge la page.');
    if (this.invite) l.rejoindre(this.invite); else l.ouvrir(); this.afficher(); this.dire(this.invite ? `Connexion au combat ${this.invite}` : 'Ouverture du combat');
  }
  recevoir(e, d, type) {
    const io = this.io;
    if (e === 'ouvert') { this.afficher(); this.dire('J’attends ton adversaire'); }
    else if (e === 'relie') this.lien.dire({ e: 'salut', v: VERSION, sport: io.sport(), nom: net(io.nom()), garde: io.garde() });
    else if (e === 'message') this.message(d);
    else if (e === 'posture') this.duel?.posture(d);
    else if (e === 'perdu') this.depart(this.lui ? `${this.nom} n’est plus là.` : '');
    else if (e === 'erreur') { if (this.lien.hote) { this.dire(d + ' Vérifie la connexion, puis reviens à l’accueil et recommence.'); return; } const c = this.invite; this.refuser('Pas de liaison', d + (type === 'peer-unavailable' ? ` Vérifie le code ${c}, et que l’autre personne a gardé la page ouverte.` : type === 'reseau' || type === 'delai' ? ' Essayez depuis un autre réseau, par exemple le partage de connexion d’un téléphone.' : '')); }
  }
  message(m) {
    const io = this.io;
    switch (m.e) {
      case 'salut': {
        if (m.v !== VERSION) return this.refuser('Vos deux jeux n’ont pas la même version', 'Rechargez la page tous les deux, puis recommencez.');
        if (m.sport !== io.sport()) { if (!this.lien.hote) io.changerSport(m.sport === 'boxe' ? 'boxe' : 'kick', this.invite); return; } // le créateur du combat choisit la discipline
        this.lui = { nom: net(m.nom), garde: m.garde === 'R' ? 'R' : 'L', pret: false }; const s = this.scene, d = this.duel = new Duel(s.A, s.P, s.R, s.io, this.lien); d.nom = this.nom; d.choisir(io.sport()); s.R.lead = this.lui.garde; io.combat(d); io.valider(); this.suite(); break;
      }
      case 'complet': this.refuser('Ce combat est complet', 'Deux personnes s’y trouvent déjà. Demande un autre lien, ou crée ton combat.'); break;
      case 'pret': if (this.lui) { this.lui.pret = true; if (io.visible('fin')) io.revanche(this.nom); this.afficher(); this.verifier(); } break;
      case 'pause': if (this.duel) { if (!m.oui && document.hidden) this.lien.dire({ e: 'pause', oui: true }); else io.pause(!!m.oui); } break;
      case 'quitte': this.depart(`${this.nom} a quitté le combat.`); break;
      case 'presentation': this.moi = false; if (this.lui) this.lui.pret = false; // puis le combat démarre
      default: this.duel?.message(m);
    }
  }
  get nom() { return this.lui?.nom || 'Ton adversaire'; }

  // ---------------------------------------------------------------- prêts ?
  /** Les deux écrans se parlent : place à l'échauffement, sauf s'il est déjà fait. */
  suite() { if (this.chaud) this.pret(); else if (this.io.visible('salon')) { this.afficher(); this.io.jouer(this.mode); } }
  pret() {
    this.chaud = true; this.io.ecran('salon'); if (!this.lui) { if (!this.lien?.relie && (this.invite || !this.lien)) this.relier(); else this.afficher(); return; }
    this.moi = true; this.revanche = this.duel.mode === 'fin'; this.lien.dire({ e: 'pret' }); this.afficher(); this.verifier();
  }
  verifier() { if (!this.moi || !this.lui?.pret || !this.lien.hote) return; this.moi = this.lui.pret = false; this.duel.decider('presentation'); }

  // ---------------------------------------------------------------- départs
  /** L'autre est parti. Le créateur garde le combat ouvert, l'invité peut revenir par le même code. */
  depart(texte) {
    if (!this.duel && !this.lui) { if (!this.lien?.hote) this.refuser('La liaison est coupée', 'L’autre écran s’est déconnecté.'); return; } const hote = this.lien.hote; this.lui = this.duel = null; this.moi = this.coupure = false; if (hote) this.lien.couper(); this.io.alerte(''); this.io.combat(null);
    if (!hote) return this.refuser('Le combat est interrompu', texte + ' Tu peux réessayer avec le même code.'); if (this.io.visible('calibrage') || this.io.visible('telephone')) return; this.avis = texte; this.io.ecran('salon'); this.afficher(); this.dire('Le même lien marche encore, j’attends');
  }
  refuser(titre, texte) { this.lien?.fermer(); this.lien = null; this.lui = null; if (this.duel) { this.duel = null; this.io.combat(null); } this.io.erreur(titre, texte, () => this.ouvrir(this.mode)); }
  quitter() { this.lien?.dire({ e: 'quitte' }); const l = this.lien; if (l) l.plein = true; setTimeout(() => l?.fermer(), 200); // le temps que l'adieu parte
    this.lien = this.lui = null; this.mode = this.invite = this.avis = ''; this.chaud = this.moi = this.coupure = false; if (this.duel) { this.duel = null; this.io.combat(null); } }
  /** Plus de nouvelles : on fige le combat, puis on abandonne après douze secondes. */
  surveiller() {
    if (!this.duel) return; const t = this.lien.silence, c = t > 3.5; if (c !== this.coupure) { this.coupure = c; this.io.alerte(c ? `Je n’entends plus ${this.lui?.nom || 'ton adversaire'}. J’attends.` : ''); } if (t > 12) this.depart(`${this.nom} ne répond plus.`); else if (this.io.visible('salon')) this.delai();
  }

  // ---------------------------------------------------------------- affichage
  dire(t) { $('s-etat').textContent = t; }
  delai() { const m = Math.round(this.lien.rtt); $('s-delai').textContent = this.lien.mesures.length ? `Aller-retour entre vos deux écrans : ${m} ms${m > 160 ? '. C’est long : les coups arriveront en retard.' : ''}` : ''; }
  afficher() {
    const l = this.lien, lui = this.lui, invite = !!l && l.hote && !lui; $('s-invitation').hidden = $('s-rejoindre').hidden = !invite; $('s-delai').hidden = !lui; $('s-code').textContent = l?.p?.open ? l.code : '·····'; $('s-lien').textContent = l?.p?.open ? this.adresse() : '';
    $('s-titre').textContent = lui ? `On attend ${lui.nom || 'ton adversaire'}` : invite ? 'Invite ton adversaire' : 'Connexion'; $('s-texte').textContent = lui ? 'Le combat part dès que vous êtes prêts tous les deux.' : invite ? (this.avis ? this.avis + ' ' : '') + 'Envoie ce lien, ou dicte le code. L’autre personne ouvre le jeu sur son ordinateur et choisit sa caméra.' : 'Je cherche l’autre écran. Compte quelques secondes.';
    if (lui) this.dire(this.moi ? (this.revanche ? 'Revanche proposée' : `${this.nom} s’échauffe`) : lui.pret ? `${this.nom} t’attend` : 'Vous êtes reliés');
  }
}
