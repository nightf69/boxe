// Liaison directe entre les deux écrans d'un combat à deux. Aucun serveur ne voit le combat passer, sauf si un relais est nécessaire.
// Deux canaux : l'un sûr et dans l'ordre pour les évènements (coups, bilans, rounds), l'autre rapide et sans reprise pour les postures.
import { conf, nouveauCode, texteErreur } from './lien.js';
const PRE = 'boxe-duel-', S2 = ['L', 'R'], AXES = ['x', 'y', 'z'], CORPS = ['x', 'duck', 'pitch', 'yaw', 'roll', 'hp', 'hy', 'hr'], ETAT = ['n', 'vie', 'souffle', 'jambe', 'x', 'bas', 'garde', 'tibia', 'temps', 'filme'];
/** À changer dès qu'un message change de sens : deux pages de versions différentes refusent de jouer ensemble. */
export const VERSION = 1;
const maintenant = () => performance.now();
// relais publics de PeerJS : ils ne servent que si les deux box refusent la liaison directe
const RELAIS = { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' };
const reglages = () => { const o = conf(); if (o.config.iceServers.length) o.config.iceServers.push(RELAIS); return o; };

/** Posture : jauges, gestes, puis le corps filmé s'il y en a un. */
export function coderPosture(o) {
  const a = new Float32Array(ETAT.length + CORPS.length + 18), T = o.track; ETAT.forEach((k, i) => a[i] = o[k]); if (!T) return a.buffer; let i = ETAT.length; for (const k of CORPS) a[i++] = T[k];
  for (const s of S2) { const b = T.arm[s]; a[i++] = b ? 1 : 0; for (const k of ['u', 'f']) for (const c of AXES) a[i++] = b ? b[k][c] : 0; a[i++] = b ? b.ext : 0; a[i++] = b ? b.w : 0; } return a.buffer;
}
export function lirePosture(b) {
  const a = new Float32Array(b), o = {}; if (a.length !== ETAT.length + CORPS.length + 18 || !a.every(Number.isFinite)) return null; ETAT.forEach((k, i) => o[k] = a[i]); if (!o.filme) return { ...o, track: null }; let i = ETAT.length; const T = o.track = { ok: true, arm: {} }; for (const k of CORPS) T[k] = a[i++];
  for (const s of S2) { const la = a[i++], v = {}; for (const k of ['u', 'f']) { v[k] = {}; for (const c of AXES) v[k][c] = a[i++]; } v.ext = a[i++]; v.w = a[i++]; T.arm[s] = la ? v : null; } return o;
}

export class LienDuel {
  /** on(evt, data) : 'ouvert' code, 'relie', 'message' objet, 'posture' objet, 'perdu', 'erreur' (texte, type). */
  constructor(on) { this.on = on; this.hote = false; this.code = ''; this.c = this.p = this.f = null; this.recu = 0; this.mesures = []; this.rtt = 60; }
  get relie() { return !!this.c?.open; }
  /** Secondes écoulées depuis la dernière nouvelle de l'autre écran. */
  get silence() { return (maintenant() - this.recu) / 1000; }

  /** Crée le combat et attend quelqu'un. */
  ouvrir(code = nouveauCode()) {
    this.hote = true; this.code = code; const p = this.p = new window.Peer(PRE + code, reglages());
    p.on('open', () => this.on('ouvert', this.code)); p.on('connection', c => this.brancher(c));
    p.on('error', e => { if (e.type === 'unavailable-id') { p.destroy(); this.ouvrir(); } else if (!this.relie) this.on('erreur', texteErreur(e), e.type); });
    p.on('disconnected', () => setTimeout(() => { if (!p.destroyed && this.p === p) try { p.reconnect(); } catch { } }, 1500));
  }
  /** Rejoint un combat déjà créé. */
  rejoindre(code) {
    this.hote = false; this.code = code; const p = this.p = new window.Peer(reglages()), rate = (t, type) => { if (this.p !== p || this.relie) return; this.fermer(); this.on('erreur', t, type); };
    p.on('open', () => { if (this.c || this.p !== p) return; this.brancher(p.connect(PRE + code, { reliable: true, serialization: 'json' }), () => rate('Les deux réseaux refusent la liaison directe.', 'reseau')); this.delai = setTimeout(() => rate('L’autre écran ne répond pas.', 'delai'), 25000); });
    p.on('error', e => rate(texteErreur(e), e.type));
  }
  brancher(c, echec) {
    c.on('open', () => {
      if (this.plein || (this.c && this.c !== c && this.c.open && this.silence < 3)) { c.send({ e: 'complet' }); setTimeout(() => c.close(), 500); return; } // un combat, deux personnes
      const vieux = this.c; this.c = c; vieux?.close(); clearTimeout(this.delai); this.recu = maintenant(); this.mesures = [];
      const f = this.f = c.peerConnection.createDataChannel('postures', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); f.binaryType = 'arraybuffer'; f.onmessage = e => { if (this.c === c) this.rapide(e.data); };
      clearInterval(this.pouls); this.pouls = setInterval(() => { if (this.f?.readyState === 'open') this.f.send('p' + maintenant()); }, 400); this.on('relie');
    });
    c.on('data', m => { if (this.c !== c || !m || typeof m.e !== 'string') return; this.recu = maintenant(); this.on('message', m); });
    c.on('close', () => { if (this.c !== c) return echec?.(); this.c = this.f = null; clearInterval(this.pouls); this.on('perdu'); }); c.on('error', () => { if (this.c !== c) echec?.(); });
  }
  rapide(d) {
    this.recu = maintenant(); if (typeof d !== 'string') { const o = lirePosture(d); if (o) this.on('posture', o); return; } if (d[0] === 'p') { if (this.f?.readyState === 'open') this.f.send('q' + d.slice(1)); return; }
    const m = maintenant() - +d.slice(1); if (!(m >= 0)) return; this.mesures.push(m); if (this.mesures.length > 9) this.mesures.shift(); this.rtt = [...this.mesures].sort((a, b) => a - b)[this.mesures.length >> 1]; // la médiane ignore les à-coups
  }
  dire(m) { if (this.relie) this.c.send(m); }
  /** Une posture perdue ne se renvoie pas : la suivante est déjà plus juste. */
  montrer(o) { if (this.f?.readyState === 'open' && this.f.bufferedAmount < 4000) this.f.send(coderPosture(o)); }
  couper() { this.c?.close(); }
  fermer() { clearInterval(this.pouls); clearTimeout(this.delai); const p = this.p; this.p = this.c = this.f = null; p?.destroy(); }
}
