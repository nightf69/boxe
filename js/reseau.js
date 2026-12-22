// Petit réseau de reconnaissance des coups (84 entrées, 40 et 20 neurones, 5 réponses). Entraîné par outils/gestes/.
export const CLASSES = ['rien', 'droit-tete', 'droit-corps', 'crochet', 'uppercut'];
class Un {
  constructor(j) { this.mu = Float32Array.from(j.mu); this.sd = Float32Array.from(j.sd); this.c = j.couches.map(k => ({ w: Float32Array.from(k.w), b: Float32Array.from(k.b), a: k.n[0], z: k.n[1], o: new Float32Array(k.n[1]) })); this.x = new Float32Array(j.mu.length); }
  lire(v) { let x = this.x; for (let i = 0; i < x.length; i++) x[i] = Math.max(-6, Math.min(6, (v[i] - this.mu[i]) / this.sd[i])); this.c.forEach((k, n) => { const fin = n === this.c.length - 1; for (let j = 0; j < k.z; j++) { let s = k.b[j]; for (let i = 0; i < k.a; i++) s += x[i] * k.w[i * k.z + j]; k.o[j] = fin ? s : Math.tanh(s); } x = k.o; }); let m = -1e9, t = 0; for (const a of x) m = Math.max(m, a); const p = Array.from(x, a => Math.exp(a - m)); for (const a of p) t += a; return p.map(a => a / t); }
}
/** Trois réseaux entraînés séparément ; on fait la moyenne de leurs réponses. */
export class Reseau {
  constructor(j) { this.r = (Array.isArray(j) ? j : [j]).map(k => new Un(k)); }
  static async charger(url) { return new Reseau(await (await fetch(url)).json()); }
  lire(v) { const p = [0, 0, 0, 0, 0]; for (const r of this.r) r.lire(v).forEach((x, i) => p[i] += x / this.r.length); return p; }
}
