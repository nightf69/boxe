// Tâche de fond : lit les images de la caméra et renvoie les points du corps.
// Si l'appareil est trop lent avec un réglage, elle passe toute seule au suivant et garde le plus rapide.
let det = null, V = null, essais = [], n = 0, durees = [], vus = 0, fige = false, avant = null, tMax = 0;
const base = new URL('..', self.location.href).href, LENT = 46, median = a => [...a].sort((x, y) => x - y)[a.length >> 1], nom = () => essais[n].join(' ');
async function creer([delegue, modele]) {
  V = V || await import(base + 'vendor/mediapipe/vision_bundle.mjs'); const files = { wasmLoaderPath: base + 'vendor/mediapipe/wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'vendor/mediapipe/wasm/vision_wasm_internal.wasm' };
  return V.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: base + 'modeles/pose_landmarker_' + modele + '.task', delegate: delegue }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
}
async function passer(i) { let err = ''; for (; i < essais.length; i++) { try { const d = await creer(essais[i]); try { det?.close(); } catch { } det = d; n = i; durees = []; vus = 0; return ''; } catch (x) { err = String(x && x.message || x); } } return err || 'aucun réglage ne marche'; }
/** Appelé après chaque lecture : change de réglage si la médiane est trop lente. */
async function juger(ms, corps) {
  if (fige) return; vus++; const bloque = ms > 400 && vus > 2; if (!bloque) { if (!corps || vus < 5) return; durees.push(ms); if (durees.length < 14) return; }
  const m = bloque ? ms : median(durees); if (avant && avant.m < m * 1.1) { fige = true; const r = await passer(avant.n); if (r) return; self.postMessage({ type: 'reglage', sorte: nom() }); return; }
  if (m < LENT || n === essais.length - 1) { fige = true; self.postMessage({ type: 'reglage', sorte: nom() }); return; }
  avant = { n, m }; const cible = bloque ? Math.max(n + 1, essais.findIndex(e => e[0] === 'CPU')) : n + 1; const r = await passer(cible); if (r) fige = true; else self.postMessage({ type: 'reglage', sorte: nom() });
}
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') { essais = m.essais || [['GPU', 'full'], ['GPU', 'lite'], ['CPU', 'lite']]; fige = !!m.essais; const err = await passer(0); self.postMessage(err ? { type: 'erreur', err } : { type: 'pret', sorte: nom() }); return; }
  if (m.type === 'image') {
    let r = null; const t0 = performance.now(), t = tMax = Math.max(tMax + 1, m.t); try { r = det.detectForVideo(m.image, t); } catch (x) { self.postMessage({ type: 'erreur', err: String(x && x.message || x) }); } m.image.close && m.image.close(); const ms = performance.now() - t0;
    const g = a => a && a[0] ? a[0].map(p => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })) : null, lm = r && g(r.landmarks), wl = r && g(r.worldLandmarks); r && r.close && r.close();
    await juger(ms, !!lm); self.postMessage({ type: 'points', wl, lm, t: m.t, ms });
  }
};
