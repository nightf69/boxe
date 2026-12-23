// Avant le combat : cadrage, garde, puis quelques coups pour vérifier que la caméra les lit.
const $ = id => document.getElementById(id);
const CADRE = { personne: ['Place-toi devant la caméra', 'Je dois te voir de la tête aux hanches.'], tete: ['Recule un peu', 'Ta tête sort de l’image.'], pres: ['Recule d’un pas', 'Tu es trop près pour que je voie tes bras.'], loin: ['Avance', 'Tu es trop loin, tes bras sont trop petits à l’image.'], hanches: ['Recule encore', 'Tes hanches doivent entrer dans l’image.'], jambes: ['Recule, je ne vois pas tes pieds', 'Tes deux pieds doivent entrer dans l’image. Tu peux aussi pencher la caméra vers le bas.'], bon: ['Parfait, ne bouge plus', ''] };
const COUPS = [['jab', 'Jab', 'Bras avant, tout droit vers l’écran'], ['direct', 'Direct', 'Bras arrière, tout droit vers l’écran'], ['crochet', 'Crochet', 'Coude levé, le poing traverse devant toi'], ['uppercut', 'Uppercut', 'De bas en haut, jusqu’au menton'], ['geyser', 'Geyser', 'Plie les genoux, puis saute en montant le poing']];
const PIEDS = [['jab', 'Jab', 'Bras avant, tout droit vers l’écran'], ['crochet', 'Crochet', 'Coude levé, le poing traverse devant toi'], ['low', 'Low kick', 'Le tibia arrive de côté, à hauteur de cuisse'], ['genou', 'Genou', 'Monte le genou à la taille, droit devant'], ['middle', 'Middle kick', 'Le même arc que le low kick, à hauteur de côtes'], ['retourne', 'Poing retourné', 'Un tour complet, le dos passe devant l’écran et le bras suit'], ['geyser', 'Geyser', 'Plie les genoux, puis saute en montant le poing']];
export class Echauffement {
  constructor(P, D, io) { this.P = P; this.D = D; this.io = io; this.C = io.kick ? PIEDS : COUPS; this.n = 0; this.k = 0; this.sans = 0; this.fait = {}; this.t = performance.now(); this.passable = false; $('cal-coups').replaceChildren(); $('cal-passer').hidden = true; }
  dire(e, t, a) { if (this._d === e + t + a) return; this._d = e + t + a; $('cal-etape').textContent = e; $('cal-titre').textContent = t; $('cal-aide').textContent = a; }
  afficher() { this._d = ''; this.pret = true; this.dire('Cadrage', ...CADRE.personne); }
  barre(k) { $('cal-barre').style.transform = `scaleX(${Math.min(1, k)})`; }
  suite() { this.n++; this.k = 0; this.io.valider(); this.barre(0); if (this.n === 2) this.coups(); }
  suivre(D) {
    if (!this.pret) return; const t = performance.now(), dt = Math.min(.1, (t - this.t) / 1000); this.t = t;
    if (this.n === 0) { const c = CADRE[D.cadre] || CADRE.personne; this.dire('Cadrage', ...c); this.k = D.cadre === 'bon' ? this.k + dt / 1.2 : Math.max(0, this.k - dt * 2); if (D.cadre === 'jambes' && (this.sans += dt) > 8) { this.passable = true; $('cal-passer').hidden = false; } }
    else if (this.n === 1) { this.dire('Garde', 'Monte ta garde', 'Les deux poings près du visage, les coudes bas.'); this.k = D.garde > .6 ? this.k + dt / 1.1 : Math.max(0, this.k - dt * 2); }
    if (this.n < 2) { this.barre(this.k); if (this.k >= 1) this.suite(); } else this.barre(this.C.reduce((s, c) => s + Math.min(2, this.fait[c[0]] || 0), 0) / (this.C.length * 2));
  }
  coups() {
    this.passable = true; $('cal-passer').hidden = false; const z = $('cal-coups'); z.replaceChildren(); for (const [k, n] of this.C) { const d = document.createElement('div'); d.dataset.k = k; d.append(n, document.createElement('i'), document.createElement('i')); z.append(d); } this.prochain();
  }
  prochain() { const c = this.C.find(c => (this.fait[c[0]] || 0) < 2); this.attendu = c?.[0]; if (c) this.dire('Échauffement', c[1], c[2] + '. Pour passer, lève les deux bras.'); else { this.dire('Échauffement', 'C’est bon', 'Le combat commence.'); setTimeout(() => this.io.pret(), 1300); } }
  coup(d) { if (this.n < 2) return; const k = d.type; this.fait[k] = (this.fait[k] || 0) + 1; const e = document.querySelector(`#cal-coups [data-k=${k}]`); if (e) { [...e.querySelectorAll('i')].forEach((x, i) => x.classList.toggle('ok', i < this.fait[k])); if (this.fait[k] >= 2) e.className = 'fait'; } if (this.attendu && this.fait[this.attendu] >= 2) { this.io.valider(); this.prochain(); } }
}
