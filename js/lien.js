// Liaison directe téléphone → PC. Le téléphone lit le corps et n'envoie que des points.
import { UTILES } from './detect.js';
const PRE = 'boxe-direct-', LET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const nouveauCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LET[b % LET.length]).join('');
export const conf = () => { const q = new URLSearchParams(location.search), o = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } }; if (q.get('relais')) { const [h, p] = q.get('relais').split(':'); Object.assign(o, { host: h, port: +p, path: '/', secure: false, config: { iceServers: [] } }); } return o; };
const MSG = { 'network': 'Le service de mise en relation ne répond pas.', 'server-error': 'Le service de mise en relation est en panne.', 'socket-error': 'La connexion au service de mise en relation a échoué.', 'socket-closed': 'La connexion au service de mise en relation a été coupée.', 'peer-unavailable': 'Ce code ne correspond à aucun écran ouvert.', 'browser-incompatible': 'Ce navigateur ne permet pas la liaison directe.', 'webrtc': 'La liaison directe a été refusée par le réseau.' };
export const texteErreur = e => MSG[e?.type] || 'La liaison a échoué.';

/** Tableau compact : t, asp, puis pour chaque point utile x y z monde, x y image, visibilité. */
export function coder(d) { const a = new Float32Array(3 + UTILES.length * 6); a[0] = d.t; a[1] = d.asp; a[2] = d.wl && d.lm ? 1 : 0; if (a[2]) UTILES.forEach((i, k) => { const w = d.wl[i], l = d.lm[i]; a.set([w.x, w.y, w.z, l.x, l.y, l.visibility ?? 1], 3 + k * 6); }); return a.buffer; }
export function lire(b) { const a = new Float32Array(b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); if (!a[2]) return { wl: null, lm: null, asp: a[1], t: a[0] }; const wl = [], lm = []; UTILES.forEach((i, k) => { const o = 3 + k * 6; wl[i] = { x: a[o], y: a[o + 1], z: a[o + 2] }; lm[i] = { x: a[o + 3], y: a[o + 4], visibility: a[o + 5] }; }); return { wl, lm, asp: a[1], t: a[0] }; }

export class Hote { // côté PC
  constructor(on) { this.on = on; this.code = nouveauCode(); }
  ouvrir() { const p = this.p = new window.Peer(PRE + this.code, conf()); p.on('open', () => this.on('ouvert', this.code)); p.on('error', e => { if (e.type === 'unavailable-id') { this.code = nouveauCode(); p.destroy(); this.ouvrir(); } else this.on('erreur', texteErreur(e)); }); p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { } }, 1500); });
    p.on('connection', c => { this.c?.close(); this.c = c; c.on('open', () => this.on('relie')); c.on('data', d => { if (typeof d === 'string') this.on('message', d); else this.on('points', lire(d)); }); c.on('close', () => { if (this.c === c) { this.c = null; this.on('perdu'); } }); }); }
  dire(m) { if (this.c?.open) this.c.send(m); }
  fermer() { this.p?.destroy(); this.p = this.c = null; }
}
export class Invite { // côté téléphone
  constructor(on) { this.on = on; }
  relier(code) { this.code = code; const p = this.p = new window.Peer(conf()); p.on('open', () => this.appel()); p.on('error', e => { this.on('erreur', texteErreur(e), e.type); }); }
  appel() { const c = this.c = this.p.connect(PRE + this.code, { reliable: false, serialization: 'binary' }); c.on('open', () => this.on('relie')); c.on('data', d => this.on('message', d)); c.on('close', () => { this.on('perdu'); setTimeout(() => { if (this.p && !this.p.destroyed && !this.p.disconnected) this.appel(); else if (this.p && !this.p.destroyed) { this.p.reconnect(); } }, 1500); }); }
  envoyer(d) { if (this.c?.open && (this.c.dataChannel?.bufferedAmount ?? 0) < 20000) { this.c.send(coder(d)); return true; } return false; }
}
