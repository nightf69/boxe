// Tous les sons sont fabriqués ici, sans fichier audio : impacts, cloche, public, souffle.
export class Son {
  constructor() { this.muet = false; }
  /** À appeler depuis un clic : le navigateur l'exige. */
  demarrer() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.g = c.createGain(); this.g.gain.value = .8; const k = c.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 5; this.g.connect(k).connect(c.destination);
    const n = c.sampleRate * 2, b = this.bruit = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // réverbération de salle
    const L = c.sampleRate * 1.9, ir = c.createBuffer(2, L, c.sampleRate); for (let h = 0; h < 2; h++) { const x = ir.getChannelData(h); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < 900 ? i / 900 : 1); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .22; this.rev.connect(rg).connect(this.g);
    this.salle();
  }
  salle() { // rumeur continue du public, plusieurs bandes de bruit qui ondulent
    const c = this.c; this.pub = c.createGain(); this.pub.gain.value = .05; this.pub.connect(this.g); this.cri = c.createGain(); this.cri.gain.value = 0; this.cri.connect(this.g); this.cri.connect(this.rev);
    for (const [f, q, g, v] of [[260, .8, .9, .11], [520, 1.1, .7, .17], [950, 1.4, .35, .23]]) { const s = c.createBufferSource(); s.buffer = this.bruit; s.loop = true; s.playbackRate.value = .8 + Math.random() * .3; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = v; og.gain.value = g * .35; o.connect(og).connect(a.gain); o.start(); s.connect(b).connect(a); a.connect(this.pub); s.start(Math.random()); }
    for (const [f, q, g] of [[720, 3, .8], [1150, 4, .6], [1700, 5, .3]]) { const s = c.createBufferSource(); s.buffer = this.bruit; s.loop = true; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(this.cri); s.start(Math.random()); }
  }
  ambiance(k) { if (this.c) { const t = this.c.currentTime; this.pub.gain.setTargetAtTime(.10 + .20 * Math.min(1.3, k), t, .4); } }
  foule(k) { if (!this.c) return; const t = this.c.currentTime, g = this.cri.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.42 * k, t, .12); g.setTargetAtTime(0, t + .5 + k * .9, .7); }
  /** Bruit filtré avec enveloppe. */
  souffler(t, d, f0, f1, vol, type = 'bandpass', q = 1, rev = 0) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bruit; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(t, Math.random()); s.stop(t + d + .05); }
  ton(t, d, f0, f1, vol, type = 'sine', rev = 0) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } o.start(t); o.stop(t + d + .05); }
  ok() { return this.c && !this.muet; }
  coup(k, zone) { if (!this.ok()) return; const t = this.c.currentTime; this.ton(t, .16 + k * .08, zone === 'corps' ? 120 : 165, 42, .55 + k * .3, 'sine', .5); this.souffler(t, .07, 2600, 700, .42 + k * .3, 'lowpass', .7, .7); this.souffler(t + .004, .035, 5200, 2600, .20 * k, 'highpass', .7, .4); if (k > .8) this.ton(t + .01, .3, 70, 34, .5, 'sine', .6); }
  bloc(k) { if (!this.ok()) return; const t = this.c.currentTime; this.ton(t, .10, 210, 90, .3 + k * .1, 'triangle', .3); this.souffler(t, .06, 1300, 420, .34, 'lowpass', .8, .3); }
  gros() { if (!this.ok()) return; const t = this.c.currentTime; this.ton(t, .9, 95, 26, .9, 'sine', 1); this.souffler(t, .5, 900, 120, .5, 'lowpass', .7, 1); }
  sol() { if (!this.ok()) return; const t = this.c.currentTime; this.ton(t, .5, 78, 30, .95, 'sine', .8); this.souffler(t, .22, 520, 120, .6, 'lowpass', .7, .7); this.souffler(t + .09, .18, 380, 110, .35, 'lowpass', .7, .5); }
  vent() { if (this.ok()) this.souffler(this.c.currentTime, .20, 700, 2100, .36, 'bandpass', 1.6, .2); }
  souffle(k) { if (this.ok()) this.souffler(this.c.currentTime, .11, 900, 1700, .20 * k, 'bandpass', 1.4); }
  elan(d) { if (this.ok()) this.souffler(this.c.currentTime + d * .7, .16, 420, 1100, .24, 'bandpass', 1.4); }
  cloche(n) { if (!this.ok()) return; for (let i = 0; i < n; i++) { const t = this.c.currentTime + i * .34; for (const [f, v, d] of [[784, .30, 1.8], [1568, .16, 1.2], [2098, .13, .9], [3150, .08, .5], [4240, .05, .3]]) this.ton(t, d, f, f * .998, v, 'sine', .7); this.souffler(t, .03, 5000, 2500, .3, 'highpass', .7, .5); } }
  claquoir() { if (this.ok()) for (let i = 0; i < 2; i++) this.souffler(this.c.currentTime + i * .13, .05, 2400, 1500, .5, 'bandpass', 2.5, .6); }
  compte(n) { if (this.ok()) { const t = this.c.currentTime; this.ton(t, .22, 330 + n * 12, 300 + n * 12, .22, 'triangle', .6); this.souffler(t, .05, 1800, 900, .25, 'bandpass', 1.5, .5); } }
  valider() { if (this.ok()) { const t = this.c.currentTime; this.ton(t, .12, 520, 520, .16, 'triangle', .3); this.ton(t + .09, .2, 780, 780, .16, 'triangle', .4); } }
}
