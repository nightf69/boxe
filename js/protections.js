// Protège-tibias : une coque de cuir moulée sur la jambe du modèle, puis accrochée à l'os du tibia.
import * as THREE from 'three';
import { S2 } from './fighter.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NA = 28, NH = 30, OUV = 1.95; // demi-ouverture de la coque, en radians
function cuir(couleur) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'), k = new THREE.Color(couleur), css = m => '#' + k.clone().multiplyScalar(m).getHexString(); x.fillStyle = css(1); x.fillRect(0, 0, 256, 512);
  x.fillStyle = '#efe9da'; x.fillRect(0, 0, 256, 16); x.fillRect(0, 496, 256, 16); x.fillStyle = css(.45); x.fillRect(0, 150, 256, 7); x.fillRect(0, 352, 256, 7); x.fillRect(80, 157, 5, 195); x.fillRect(171, 157, 5, 195); x.fillStyle = '#efe9da'; x.fillRect(120, 190, 16, 128);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.setLineDash([5, 5]); x.lineWidth = 1.5; for (const y of [144, 163, 346, 365]) { x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); } for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * .07})`; x.fillRect(Math.random() * 256, Math.random() * 512, 2 + Math.random() * 5, 1 + Math.random() * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** À appeler avant la première pose, quand le modèle est encore au repos. */
export function protegerTibias(f, couleur) {
  f.tibias = []; f.group.updateMatrixWorld(true); const inv = f.group.matrixWorld.clone().invert(), pts = [], v = V();
  for (const k of ['skin', 'gear']) { const m = f.meshes[k], P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.y > .05 && v.y < .62) pts.push(v.clone()); } }
  const mat = new THREE.MeshPhysicalMaterial({ map: cuir(couleur), roughness: .42, clearcoat: .35, clearcoatRoughness: .35, side: THREE.DoubleSide });
  const sangle = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: .8, side: THREE.DoubleSide });
  for (const s of S2) {
    const g = s === 'L' ? 1 : -1, kn = f.J['lowerleg01.' + s], an = f.J['foot.' + s], y0 = an.y + .055, y1 = kn.y - .055, axe = y => V().lerpVectors(an, kn, (y - an.y) / (kn.y - an.y)), L = pts.filter(p => p.x * g > .02);
    // rayon de la jambe dans chaque direction, puis lissage
    let R = Array.from({ length: NH + 1 }, (_, j) => { const y = y0 + (y1 - y0) * j / NH, c = axe(y), l = new Float32Array(NA + 1).fill(.045); for (const p of L) { if (Math.abs(p.y - y) > .022) continue; const a = Math.atan2(p.x - c.x, p.z - c.z), r = Math.hypot(p.x - c.x, p.z - c.z); if (r > .13) continue; const i = (a / OUV + 1) / 2 * NA; for (let q = Math.max(0, Math.ceil(i - 1.6)); q <= Math.min(NA, Math.floor(i + 1.6)); q++) l[q] = Math.max(l[q], r); } return l; });
    for (let n = 0; n < 4; n++) R = R.map((l, j) => l.map((r, i) => Math.max(r * .985, (r * 2 + l[Math.max(0, i - 1)] + l[Math.min(NA, i + 1)] + R[Math.max(0, j - 1)][i] + R[Math.min(NH, j + 1)][i]) / 6)));
    // deux sangles ferment la coque derrière le mollet
    for (const h of [.20, .74]) { const y = y0 + (y1 - y0) * h, N = 40, c = axe(y), r = new Float32Array(N).fill(.03); for (const p of L) if (Math.abs(p.y - y) < .02) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < .13) { const i = Math.round((Math.atan2(p.x - c.x, p.z - c.z) / Math.PI + 1) / 2 * N) % N; for (const q of [i - 1, i, i + 1]) r[(q + N) % N] = Math.max(r[(q + N) % N], d); } }
      const P = [], I = []; for (let i = 0; i < N; i++) { const a = (i / N * 2 - 1) * Math.PI, l = (r[(i + N - 1) % N] + r[i] * 2 + r[(i + 1) % N]) / 4 + .0045; for (const e of [-.016, .016]) P.push(c.x + Math.sin(a) * l, y + e, c.z + Math.cos(a) * l); const j = (i + 1) % N; I.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); const b = new THREE.Mesh(G, sangle); b.castShadow = b.receiveShadow = true; b.frustumCulled = false; f.group.add(b); f.group.updateMatrixWorld(true); f.b['lowerleg01.' + s].bone.attach(b); f.tibias.push(b); }
    const pos = [], uv = [], idx = [], W = NA + 1; for (let j = 0; j <= NH; j++) for (let i = 0; i <= NA; i++) { const u = i / NA, h = j / NH, a = (u * 2 - 1) * OUV, c = axe(y0 + (y1 - y0) * h), bord = Math.min(ss(0, .07, u), ss(0, .07, 1 - u), ss(0, .05, h), ss(0, .05, 1 - h)), bourrelet = .55 + .45 * Math.abs(Math.sin(h * Math.PI * 3)), devant = .5 + .5 * Math.cos(a), r = R[j][i] + .003 + bord * (.007 + .011 * devant * bourrelet); pos.push(c.x + Math.sin(a) * r, c.y, c.z + Math.cos(a) * r); uv.push(u, h); if (i && j) { const b = j * W + i; idx.push(b - W - 1, b - W, b - 1, b - W, b, b - 1); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; f.group.add(m); f.group.updateMatrixWorld(true); f.b['lowerleg01.' + s].bone.attach(m); f.tibias.push(m);
  }
}
