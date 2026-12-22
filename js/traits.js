// Ce que le classificateur regarde : la place des bras dans l'image, mesurée en longueurs de torse,
// maintenant et dans le quart de seconde qui précède. Le bras droit est lu en miroir du gauche.
export const RETARDS = [.04, .08, .12, .18, .26], PAR_INSTANT = 14, ENTREES = PAR_INSTANT * (RETARDS.length + 1);
export class Traits {
  constructor() { this.h = []; this.u = 0; }
  vider() { this.h.length = 0; }
  /** lm : points de l'image ; asp : largeur / hauteur ; t : secondes. */
  ajouter(lm, asp, t) {
    const q = i => [lm[i].x * asp, lm[i].y], a = q(11), b = q(12), h1 = q(23), h2 = q(24), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, tor = Math.hypot(mx - (h1[0] + h2[0]) / 2, my - (h1[1] + h2[1]) / 2), lar = Math.hypot(a[0] - b[0], a[1] - b[1]), vh = Math.min(lm[23].visibility ?? 1, lm[24].visibility ?? 1);
    const u = vh > .4 ? Math.max(tor, lar * .9) : lar * 1.55, last = this.h[this.h.length - 1], dt = last ? t - last.t : 9; if (dt > .4 || dt <= 0) { this.h.length = 0; this.u = u; } else this.u += (u - this.u) * (1 - Math.exp(-dt * 3)); const U = this.u || .3;
    const n = i => { const p = q(i); return [(p[0] - mx) / U, (my - p[1]) / U]; }, G = { S: n(11), E: n(13), W: n(15), M: n(19) }, D = { S: n(12), E: n(14), W: n(16), M: n(20) }, z = n(0);
    const v = (A, B, g) => [g * A.S[0], A.S[1], g * A.E[0], A.E[1], g * A.W[0], A.W[1], g * (A.M[0] - A.W[0]), A.M[1] - A.W[1], g * B.W[0], B.W[1], g * B.E[0], B.E[1], g * z[0], z[1]];
    this.h.push({ t, L: v(G, D, 1), R: v(D, G, -1) }); while (this.h.length > 2 && t - this.h[1].t > .34) this.h.shift(); return this.h[this.h.length - 1];
  }
  /** Valeurs au temps t - d, interpolées : le résultat ne dépend pas de la cadence. */
  avant(s, d) { const h = this.h, T = h[h.length - 1].t - d; for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= T) { const a = h[i - 1], b = h[i], k = (T - a.t) / (b.t - a.t || 1); return a[s].map((x, j) => x + (b[s][j] - x) * k); } return h[0][s]; }
  vecteur(s, out = new Float32Array(ENTREES)) { const c = this.h[this.h.length - 1][s]; out.set(c, 0); RETARDS.forEach((d, i) => { const p = this.avant(s, d); for (let j = 0; j < PAR_INSTANT; j++) out[PAR_INSTANT * (i + 1) + j] = c[j] - p[j]; }); return out; }
}
