// Musique, public et coups : des enregistrements CC0 (sons/SOURCES.md). Les souffles et les bips sont calculés ici.
// Si un fichier manque, le son calculé prend sa place.
const DOSSIER = new URL('../sons/', import.meta.url), VARIANTES = { tete: 4, lourd: 4, corps: 3, garde: 3, clameur: 2, oh: 2, ovation: 0, chute: 0, cloche: 0, foule: 0 };
const BOUCLES = { round1: 40, round2: 113.66893, round3: 115.5, accueil: 125.5, foule: 24 }, ROUNDS = ['round1', 'round2', 'round3'];
const G = { maitre: .95, musique: .40, public: .30 };
export class Son {
  constructor() { this.muet = false; this.sansMusique = false; this.decalage = 0; this.t = {}; this.piste = null; this.voulue = null; this.estSourd = false; this.dernier = {}; this.ohT = 0; }
  /** À appeler depuis un geste : le navigateur l'exige. */
  demarrer() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } // iPhone, iPad : le son sort même avec le bouton silence
    const c = this.c = new C(), gain = v => { const g = c.createGain(); g.gain.value = v; return g; }; this.g = gain(this.muet ? 0 : G.maitre); const k = c.createDynamicsCompressor(); k.threshold.value = -9; k.knee.value = 6; k.ratio.value = 10; k.attack.value = .002; k.release.value = .16; this.g.connect(k).connect(c.destination);
    const n = c.sampleRate * 2, b = this.bruit = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // réverbération de salle
    const L = c.sampleRate * 1.9, ir = c.createBuffer(2, L, c.sampleRate); for (let h = 0; h < 2; h++) { const x = ir.getChannelData(h); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < 900 ? i / 900 : 1); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = gain(.22); this.rev.connect(rg).connect(this.g);
    this.mus = gain(this.sansMusique ? 0 : G.musique); this.filtre = c.createBiquadFilter(); this.filtre.type = 'lowpass'; this.filtre.frequency.value = this.estSourd ? 420 : 19000; this.filtre.Q.value = .5; this.filtre.connect(this.mus).connect(this.g); this.pub = gain(.0001); this.pub.connect(this.g);
    this.charger();
  }
  async lire(nom) { const r = await fetch(new URL(nom + '.mp3', DOSSIER)); if (!r.ok) throw new Error(nom + ' ' + r.status); return this.c.decodeAudioData(await r.arrayBuffer()); }
  /** Les bruitages d'abord, puis le public ; la musique arrive à part. */
  async charger() {
    if (this.voulue) this.musique(this.voulue, true);
    await Promise.all(Object.entries(VARIANTES).flatMap(([n, v]) => (v ? Array.from({ length: v }, (_, i) => n + (i + 1)) : [n]).map(async nom => {
      try { const b = await this.lire(nom), x = b.getChannelData(0); let i = 0; while (i < x.length && Math.abs(x[i]) < .015) i++; (this.t[n] ||= []).push({ b, d: Math.max(0, i / b.sampleRate - .002) }); if (nom === 'foule') this.nappe(b); } catch (e) { console.warn('Son absent :', e.message); }
    }))); if (!this.t.foule) this.salle();
  }
  boucler(b, nom, vers) { const s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .125; s.loopEnd = .125 + BOUCLES[nom]; s.connect(vers); return s; }
  nappe(b) { const s = this.boucler(b, 'foule', this.pub); s.start(0, .2 + Math.random() * 20); }
  /** Joue un enregistrement, jamais deux fois de suite le même. Rend faux s'il n'est pas chargé. */
  jouer(nom, vol = 1, vit = 1, rev = 0, quand = 0) {
    if (!this.ok()) return true; const l = this.t[nom]; if (!l?.length) return false; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === this.dernier[nom]) i = (i + 1) % l.length; this.dernier[nom] = i;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = l[i].b; s.playbackRate.value = vit; g.gain.value = vol; s.connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(quand || c.currentTime, l[i].d); return true;
  }
  /** Passe à une musique en fondu. nom : 'accueil', ou le numéro du round. */
  async musique(nom, force) {
    this.voulue = nom; if (!this.c) return; const n = typeof nom === 'number' ? ROUNDS[(nom - 1 + this.decalage) % ROUNDS.length] : nom; if (this.piste?.n === n && !force) { this.enCours = null; return; } if (this.enCours === n) return; this.enCours = n;
    try {
      const b = await this.lire(n); if (this.enCours !== n) return; const c = this.c, t = c.currentTime, g = c.createGain(), s = this.boucler(b, n, g), a = this.piste; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (a ? .5 : .06)); g.connect(this.filtre); s.start(t, .25); this.piste = { n, s, g };
      if (a) { a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(0, t, .22); a.s.stop(t + 1.5); }
    } catch (e) { console.warn('Musique absente :', e.message); } if (this.enCours === n) this.enCours = null;
  }
  /** Musique derrière une porte : présentation, compte de l'arbitre, repos. */
  sourd(oui) { this.estSourd = oui; if (!this.c) return; const t = this.c.currentTime; this.filtre.frequency.cancelScheduledValues(t); this.filtre.frequency.setTargetAtTime(oui ? 420 : 19000, t, oui ? .10 : .05); }
  couper(oui) { this.muet = oui; if (this.g) this.g.gain.setTargetAtTime(oui ? 0 : G.maitre, this.c.currentTime, .02); }
  couperMusique(oui) { this.sansMusique = oui; if (this.mus) this.mus.gain.setTargetAtTime(oui ? 0 : G.musique, this.c.currentTime, .05); }
  changerMusique() { this.decalage = (this.decalage + 1) % ROUNDS.length; if (typeof this.voulue === 'number') this.musique(this.voulue); }
  salle() { // secours : rumeur calculée, plusieurs bandes de bruit qui ondulent
    const c = this.c; this.cri = c.createGain(); this.cri.gain.value = 0; this.cri.connect(this.g); this.cri.connect(this.rev);
    for (const [f, q, g, v] of [[260, .8, .9, .11], [520, 1.1, .7, .17], [950, 1.4, .35, .23]]) { const s = c.createBufferSource(); s.buffer = this.bruit; s.loop = true; s.playbackRate.value = .8 + Math.random() * .3; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = v; og.gain.value = g * .35; o.connect(og).connect(a.gain); o.start(); s.connect(b).connect(a); a.connect(this.pub); s.start(Math.random()); }
    for (const [f, q, g] of [[720, 3, .8], [1150, 4, .6], [1700, 5, .3]]) { const s = c.createBufferSource(); s.buffer = this.bruit; s.loop = true; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(this.cri); s.start(Math.random()); }
  }
  ambiance(k) { if (this.c) this.pub.gain.setTargetAtTime(G.public * (.45 + .75 * Math.min(1.4, k)), this.c.currentTime, .4); }
  /** Réaction du public : de .4 (murmure d'approbation) à 1 (ovation). */
  foule(k) { if (k >= 1 ? this.jouer('ovation', .62) : this.jouer('clameur', .62 * k + .1, .95 + Math.random() * .1)) return; if (!this.cri) return; const t = this.c.currentTime, g = this.cri.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.42 * k, t, .12); g.setTargetAtTime(0, t + .5 + k * .9, .7); }
  oh(v) { const t = this.c?.currentTime || 0; if (t < this.ohT) return; this.ohT = t + 2.2; this.jouer('oh', v, .96 + Math.random() * .1); }
  /** Quelqu'un va au tapis. */
  tombe(joueur) { this.ohT = 0; this.oh(.75); if (!joueur) { if (!this.jouer('ovation', .66, 1, 0, this.c && this.c.currentTime + .5)) this.foule(1); } }
  /** Bruit filtré avec enveloppe. */
  souffler(t, d, f0, f1, vol, type = 'bandpass', q = 1, rev = 0) { vol *= 1.5; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bruit; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(t, Math.random()); s.stop(t + d + .05); }
  ton(t, d, f0, f1, vol, type = 'sine', rev = 0) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } o.start(t); o.stop(t + d + .05); }
  ok() { return this.c && !this.muet; }
  /** Pied ou bras lancé en arc : souffle plus grave et plus long. */
  fouet(k) { if (this.ok()) this.souffler(this.c.currentTime + .05, .24, 260, 1500, .42 * k, 'bandpass', 1.1, .2); }
  /** Geyser : l'eau gronde sous le tapis, puis jaillit. d : temps avant le départ. */
  jet(d) { if (!this.ok()) return; const t = this.c.currentTime; this.souffler(t, d + .06, 90, 240, .30, 'lowpass', 1.2, .2); this.souffler(t + d + .04, .50, 420, 3400, .46, 'bandpass', .8, .4); this.souffler(t + d + .06, .70, 5200, 1500, .16, 'highpass', .6, .4); }
  /** Tibia contre tibia : sec et mat. */
  tibia() { if (!this.ok()) return; const t = this.c.currentTime; this.jouer('garde', .8, .72, .25); this.ton(t, .07, 320, 130, .35, 'triangle', .3); this.souffler(t, .03, 3200, 1200, .3, 'bandpass', 1.4, .3); }
  coup(k, zone) { if (!this.ok()) return; if (zone === 'jambe') { this.jouer('corps', Math.min(1.1, .8 + k * .3), 1.22 + Math.random() * .1, .3); this.souffler(this.c.currentTime, .05, 4200, 1300, .45, 'highpass', .8, .5); return; } const lourd = zone !== 'corps' && k > .8, v = Math.min(1.05, .62 + k * .35); if (k > .9) this.oh(.22 + .2 * Math.min(1.3, k)); if (this.jouer(zone === 'corps' ? 'corps' : lourd ? 'lourd' : 'tete', v, (lourd ? 1 : 1.03) + (Math.random() - .5) * .12, .35)) return; const t = this.c.currentTime; this.ton(t, .16 + k * .08, zone === 'corps' ? 120 : 165, 42, .55 + k * .3, 'sine', .5); this.souffler(t, .07, 2600, 700, .42 + k * .3, 'lowpass', .7, .7); this.souffler(t + .004, .035, 5200, 2600, .20 * k, 'highpass', .7, .4); if (k > .8) this.ton(t + .01, .3, 70, 34, .5, 'sine', .6); }
  bloc(k) { if (!this.ok() || this.jouer('garde', Math.min(.85, .45 + k * .25), 1 + (Math.random() - .5) * .16, .2)) return; const t = this.c.currentTime; this.ton(t, .10, 210, 90, .3 + k * .1, 'triangle', .3); this.souffler(t, .06, 1300, 420, .34, 'lowpass', .8, .3); }
  gros() { if (!this.ok() || this.jouer('lourd', 1.15, .8, .9)) return; const t = this.c.currentTime; this.ton(t, .9, 95, 26, .9, 'sine', 1); this.souffler(t, .5, 900, 120, .5, 'lowpass', .7, 1); }
  sol() { if (!this.ok() || this.jouer('chute', 1, 1, .3)) return; const t = this.c.currentTime; this.ton(t, .5, 78, 30, .95, 'sine', .8); this.souffler(t, .22, 520, 120, .6, 'lowpass', .7, .7); this.souffler(t + .09, .18, 380, 110, .35, 'lowpass', .7, .5); }
  vent() { if (this.ok()) this.souffler(this.c.currentTime, .20, 700, 2100, .36, 'bandpass', 1.6, .2); }
  souffle(k) { if (this.ok()) this.souffler(this.c.currentTime, .11, 900, 1700, .20 * k, 'bandpass', 1.4); }
  elan(d) { if (this.ok()) this.souffler(this.c.currentTime + d * .7, .16, 420, 1100, .24, 'bandpass', 1.4); }
  cloche(n) { if (!this.ok()) return; if (this.t.cloche) { for (let i = 0; i < n; i++) this.jouer('cloche', .7, 1, 0, this.c.currentTime + i * .36); return; } for (let i = 0; i < n; i++) { const t = this.c.currentTime + i * .34; for (const [f, v, d] of [[784, .30, 1.8], [1568, .16, 1.2], [2098, .13, .9], [3150, .08, .5], [4240, .05, .3]]) this.ton(t, d, f, f * .998, v, 'sine', .7); this.souffler(t, .03, 5000, 2500, .3, 'highpass', .7, .5); } }
  claquoir() { if (this.ok()) for (let i = 0; i < 2; i++) this.souffler(this.c.currentTime + i * .13, .05, 2400, 1500, .5, 'bandpass', 2.5, .6); }
  compte(n) { if (this.ok()) { const t = this.c.currentTime; this.ton(t, .22, 330 + n * 12, 300 + n * 12, .22, 'triangle', .6); this.souffler(t, .05, 1800, 900, .25, 'bandpass', 1.5, .5); } }
  valider() { if (this.ok()) { const t = this.c.currentTime; this.ton(t, .12, 520, 520, .16, 'triangle', .3); this.ton(t + .09, .2, 780, 780, .16, 'triangle', .4); } }
}
