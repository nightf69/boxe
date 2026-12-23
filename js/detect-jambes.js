// Lecture des jambes et du tour sur soi. Unités : longueurs de torse, mesurées depuis la position de repos du joueur.
// Réglé et vérifié avec outils/gestes/seances-jambes.js puis juger-jambes.mjs.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), autour = a => Math.atan2(Math.sin(a), Math.cos(a));
const COTES = { L: [25, 27], R: [26, 28] };
export class Jambes {
  /** on({ side, type, force }) : low, middle, high, genou, retourne. */
  constructor(on) { this.on = on; this.S = { depart: .20, genou: .45, genouLat: .35, middle: 1.12, high: .60, tour: 2.15 }; this.vider(); }
  vider() { this.r = null; this.U = 0; this.m = { L: null, R: null }; this.der = -9; this.leve = 0; this.pied = 0; this.sol = 0; this.envol = 0; this.sautT = -9; this.tourT = -9; this.tour = 0; this.yaw = null; this.dos = 0; this.vues = 0; this.larg = 0; this.base = 0; this.av = null; }
  /** Vrai quand les bras ne doivent pas être lus comme des coups de poing. */
  occupe(t) { return !!(this.m.L || this.m.R) && (this.sol > .16 || this.pied > .40) || t - this.der < .38 || t - this.tourT < .75 || Math.abs(this.tour) > 1.35 || (this.larg < .46 && Math.abs(this.tour - this.base) > .6); }
  lire(lm, wl, asp, t) {
    const q = i => [lm[i].x * asp, -lm[i].y], vis = i => lm[i] ? lm[i].visibility ?? 1 : 0, eg = q(11), ed = q(12), hg = q(23), hd = q(24), mx = (hg[0] + hd[0]) / 2, my = (hg[1] + hd[1]) / 2, tor = Math.hypot((eg[0] + ed[0]) / 2 - mx, (eg[1] + ed[1]) / 2 - my);
    const dt = this.av ? t - this.av.t : 0; if (this.av && (dt > .4 || dt <= 0)) this.vider(); const pas = clamp(dt || .033, .008, .12); if (!this.U) this.U = tor; this.U += (Math.max(tor, this.U * .8) - this.U) * (1 - Math.exp(-pas * .8)); const U = this.U || .2;
    this.pivot(eg, ed, wl, U, pas, t);
    const pieds = Math.min(vis(27), vis(28)), dans = lm[27] && lm[28] && Math.max(lm[27].y, lm[28].y) < 1.02; this.vues += ((pieds > .5 && dans && Math.min(vis(25), vis(26)) > .5 ? 1 : 0) - this.vues) * (1 - Math.exp(-pas * 5));
    const c = { t, my, mx }; if (!lm[25] || !lm[26] || !lm[27] || !lm[28] || Math.min(vis(25), vis(26)) < .3) { this.av = c; this.leve = 0; return; }
    for (const s of ['L', 'R']) { const k = q(COTES[s][0]), a = q(COTES[s][1]); c[s] = { kx: k[0], ky: k[1], ax: a[0], ay: a[1] }; }
    if (!this.r) { this.r = { my, L: { ...c.L, hx: mx }, R: { ...c.R, hx: mx } }; this.av = c; return; }
    let haut = 0, pied = 0, sol = 0; const e = {}; for (const s of ['L', 'R']) { const p = c[s], r = this.r[s], v = this.av[s] || p, d = e[s] = { dk: (p.ky - r.ky) / U, da: (p.ay - r.ay) / U, lat: Math.abs((p.ax - mx) - (r.ax - r.hx)) / U, tib: (p.ky - p.ay) / U, ah: (p.ay - my) / U, v: Math.hypot(p.ax - v.ax, p.ay - v.ay, p.kx - v.kx, p.ky - v.ky) / U / pas }; haut = Math.max(haut, Math.min(d.dk * 1.4, d.dk + .1)); pied = Math.max(pied, d.dk, d.da); sol = Math.max(sol, d.da); }
    // les deux pieds montent ensemble : c'est un saut, pas un coup de pied
    this.envol = Math.min(e.L.da, e.R.da); if (this.envol > .10 && this.envol > .42 * sol) { this.sautT = t; this.m.L = this.m.R = null; }
    this.leve = t - this.sautT < .35 ? 0 : haut; this.pied = pied; this.sol = sol; this.e = e;
    // position de repos : elle suit le joueur quand ses deux pieds sont posés
    const calme = Math.max(e.L.v, e.R.v) < 1.6 && !this.m.L && !this.m.R; for (const s of ['L', 'R']) { const r = this.r[s], p = c[s], k = 1 - Math.exp(-pas * (calme ? 5 : e[s].dk < .12 && e[s].da < .12 ? 1.2 : .25)); r.kx += (p.kx - r.kx) * k; r.ky += (p.ky - r.ky) * k; r.ax += (p.ax - r.ax) * k; r.ay += (p.ay - r.ay) * k; r.hx += (mx - r.hx) * k; }
    this.av = c; const tourne = Math.abs(this.tour) > 1.35 || t - this.tourT < .75;
    for (const s of ['L', 'R']) {
      const d = e[s], S = this.S; let m = this.m[s]; if (tourne || t - this.sautT < .35) { this.m[s] = null; continue; }
      if (!m) { if (t - this.der < .30 || this.m[s === 'L' ? 'R' : 'L'] || Math.max(d.dk, d.da) < S.depart || d.v < .9) continue; m = this.m[s] = { t, dk: 0, da: 0, lat: 0, ah: -9, tib: 9, M: 0, v: 0, tp: t, dit: false }; }
      m.dk = Math.max(m.dk, d.dk); m.lat = Math.max(m.lat, d.lat); m.v = Math.max(m.v, d.v); if (d.da > m.da) { m.da = d.da; m.ah = d.ah; m.tib = d.tib; } const M = d.dk + d.da + d.lat; if (M > m.M + .03) { m.M = M; m.tp = t; }
      if (!m.dit && ((t > m.tp && t - m.t > .05) || t - m.t > .26)) { const type = this.nommer(m); if (type) { m.dit = true; this.der = t; this.on({ side: s, type, force: clamp(.72 + m.v * .035, .75, 1.35) }); } else if (t - m.t > .5) this.m[s] = null; }
      if (Math.max(d.dk, d.da) < .16 || t - m.t > 1.6) this.m[s] = null;
    }
  }
  nommer(m) { const S = this.S; if (m.da > S.middle && m.tib < .34) return m.ah > S.high ? 'high' : 'middle'; if (m.dk > S.genou + S.genouLat * m.lat) return 'genou'; if (m.dk > .12 && m.dk + m.lat * .25 > .29 && m.lat > .34 && m.v > 2.2) return 'low'; return null; }
  /** Tour complet : les épaules se croisent dans l'image et l'angle du buste continue dans le même sens. */
  pivot(eg, ed, wl, U, dt, t) {
    const l = this.larg = (eg[0] - ed[0]) / U, y = Math.atan2(wl[11].z - wl[12].z, wl[11].x - wl[12].x); if (this.yaw === null) { this.yaw = y; this.base = this.tour = y; }
    const face = l > .35 && Math.abs(y) < 1.1; this.tour += autour(y - this.yaw); this.yaw = y; this.base += clamp((this.tour - this.base) * (1 - Math.exp(-dt * 1.2)), -.03, .03); if (face) { if (Math.abs(this.tour) > 4) this.tour -= Math.sign(this.tour) * Math.PI * 2; this.tour += (y - this.tour) * (1 - Math.exp(-dt * 9)); this.arme = true; }
    this.dos = l < -.12 ? this.dos + 1 : 0; if (this.arme && this.dos >= 1 && Math.abs(this.tour) > this.S.tour && t - this.tourT > 1 && t - this.der > .7 && !(this.leve > .5)) { this.arme = false; this.tourT = t; this.on({ side: this.tour > 0 ? 'L' : 'R', type: 'retourne', force: 1 }); }
  }
}
