// Caméra + lecture du corps, commun au PC et au téléphone. L'image ne quitte jamais l'appareil.
export class Camera {
  /** onPoints({wl, lm, asp, t}) à chaque image lue. */
  constructor(video, onPoints) { this.v = video; this.on = onPoints; this.libre = false; this.n = 0; this.ips = 0; this.ms = 0; this.actif = false; this._t0 = performance.now(); }
  static async liste() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { return []; } }
  async ouvrir({ id, face = 'user', portrait = false } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera-absente'); this.fermer();
    const taille = portrait ? { width: { ideal: 480 }, height: { ideal: 640 } } : { width: { ideal: 640 }, height: { ideal: 480 } }; const q = { audio: false, video: { ...taille, frameRate: { ideal: 60, min: 15 }, ...(id ? { deviceId: { exact: id } } : { facingMode: face }) } };
    try { this.flux = await navigator.mediaDevices.getUserMedia(q); } catch (e) { if (e.name === 'OverconstrainedError' || (id && e.name === 'NotFoundError')) this.flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: face } }); else throw e; }
    this.v.srcObject = this.flux; this.v.muted = true; this.v.playsInline = true; await this.v.play(); return this.flux;
  }
  async demarrer(modele) {
    if (!this.w) { this.w = new Worker(new URL('./pose-travail.js', import.meta.url)); await new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('lecture-lente')), 60000); this.w.onmessage = e => { clearTimeout(t); e.data.type === 'pret' ? (this.sorte = e.data.sorte, ok()) : ko(new Error('lecture : ' + e.data.err)); }; this.w.onerror = e => { clearTimeout(t); ko(new Error('lecture : ' + (e.message || 'fichier introuvable'))); }; this.w.postMessage({ type: 'init', modele, essais: this.essais }); }); this.w.onmessage = e => this.recu(e.data); }
    this.actif = true; this.libre = true; this.boucle();
  }
  boucle(n = this.tour = (this.tour || 0) + 1) { if (!this.actif || n !== this.tour) return; const f = () => { if (n !== this.tour) return; this.image(); this.boucle(n); }; if (this.v.requestVideoFrameCallback) this.v.requestVideoFrameCallback(f); else setTimeout(() => requestAnimationFrame(f), 8); }
  async image() {
    if (!this.libre || !this.v.videoWidth) return; this.libre = false; const t = performance.now(); this.asp = this.v.videoWidth / this.v.videoHeight; this.tEnvoi = t;
    try { const im = await createImageBitmap(this.v); this.tt = Math.max((this.tt || 0) + 1, Math.round(t)); this.w.postMessage({ type: 'image', image: im, t: this.tt }, [im]); } catch { this.libre = true; }
  }
  recu(m) { if (m.type === 'reglage') { this.sorte = m.sorte; return; } if (m.type === 'erreur') { this.libre = true; this.err = m.err; return; } if (m.type !== 'points') return; this.libre = true; this.n++; const n = performance.now(); this.ms += (m.ms - this.ms) * .1; this.lat = n - this.tEnvoi; if (n - this._t0 > 1000) { this.ips = this.n * 1000 / (n - this._t0); this.n = 0; this._t0 = n; } this.on({ wl: m.wl, lm: m.lm, asp: this.asp, t: m.t / 1000 }); }
  fermer() { this.actif = false; this.flux?.getTracks().forEach(t => t.stop()); this.flux = null; this.v.srcObject = null; }
}
const OS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [15, 19], [16, 20]];
/** Dessine le squelette. miroir : comme dans une glace. */
export function dessiner(x, w, h, video, d, { miroir = true, couleur = '#f4efe2', fond = true } = {}) {
  x.clearRect(0, 0, w, h); x.save(); if (miroir) { x.translate(w, 0); x.scale(-1, 1); }
  let ox = 0, oy = 0, dw = w, dh = h; const a = d?.asp || (video?.videoWidth ? video.videoWidth / video.videoHeight : w / h); if (a > w / h) { dw = h * a; ox = (w - dw) / 2; } else { dh = w / a; oy = (h - dh) / 2; }
  if (fond && video?.videoWidth) { x.globalAlpha = .75; x.drawImage(video, ox, oy, dw, dh); x.globalAlpha = 1; } const L = d?.lm; if (L) { const p = i => L[i] && [ox + L[i].x * dw, oy + L[i].y * dh], k = Math.max(2, w / 110); x.lineCap = 'round'; x.lineWidth = k; x.strokeStyle = couleur; for (const [i, j] of OS) { const u = p(i), v = p(j); if (!u || !v || (L[i].visibility ?? 1) < .3 || (L[j].visibility ?? 1) < .3) continue; x.beginPath(); x.moveTo(...u); x.lineTo(...v); x.stroke(); }
    for (const [i, c] of [[15, '#4f7dff'], [16, '#ff4a50']]) { const u = p(i); if (u && (L[i].visibility ?? 1) > .3) { x.fillStyle = c; x.beginPath(); x.arc(...u, k * 3.2, 0, 7); x.fill(); } } const n = p(0); if (n) { x.beginPath(); x.arc(...n, k * 5, 0, 7); x.stroke(); } }
  x.restore();
}
