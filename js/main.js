// Chef d'orchestre : chargement, menus, entrées (caméra, téléphone, clavier), boucle de jeu, affichage.
import * as THREE from 'three';
import { Arena, QUALITY } from './scene.js';
import { loadFighter } from './fighter.js';
import { Boxer, ZONES } from './anim.js';
import { Combat, REGLES, NOMS } from './combat.js';
import { Cadre } from './cadre.js';
import { Son } from './son.js';
import { Detect } from './detect.js';
import { Reseau } from './reseau.js';
import { Camera, dessiner } from './pose.js';
import { Hote } from './lien.js';
import { Salon, lireCode } from './salon.js';
import { Echauffement } from './echauffement.js';
import { protegerTibias } from './protections.js';

const $ = id => document.getElementById(id), // la discipline est lue avant tout le reste : elle décide des modèles à charger
  corps = document.body, params = new URLSearchParams(location.search), clamp = THREE.MathUtils.clamp;
const memo = { lire: k => { try { return localStorage.getItem('boxe-' + k); } catch { return null; } }, ecrire: (k, v) => { try { localStorage.setItem('boxe-' + k, v); } catch { } } };
const son = new Son(); let A, P, R, C, K, solo, salon, mode = 'clavier', ecranAvant = 'titre', D, cam, hote, ech, points = null, enPause = false, verrou = null, dernierPoint = 0;

const ecran = n => { if (corps.dataset.ecran === n) return; ecranAvant = corps.dataset.ecran; corps.dataset.ecran = n; const f = document.querySelector(`#${n} button.grand, #${n} button`); if (f && n !== 'calibrage') f.focus({ preventScroll: true }); };
const relancer = (el, cl = 'va') => { el.classList.remove(cl); void el.offsetWidth; el.classList.add(cl); };

// ------------------------------------------------------------------ chargement
async function charger() {
  if (!document.createElement('canvas').getContext('webgl2')) { $('ch-texte').textContent = 'Ce navigateur ne sait pas afficher de 3D (WebGL 2). Essaie avec une version récente de Chrome, Edge ou Firefox.'; return; }
  let n = 0; const total = 22, pas = t => { n++; $('ch-barre').style.transform = `scaleX(${Math.min(1, n / total)})`; if (t) $('ch-texte').textContent = t; };
  try {
    await Promise.all([document.fonts.load('900 40px "Big Shoulders Display"'), document.fonts.load('700 40px "Big Shoulders Display"')]).catch(() => { });
    const nom = params.get('qualite') || memo.lire('qualite') || (/Mobi|Android/.test(navigator.userAgent) ? 'basse' : 'haute'), Q = { ...(QUALITY[nom] || QUALITY.moyenne) }; qualite = QUALITY[nom] ? nom : 'moyenne'; A = new Arena($('scene'), Q); A.resize(innerWidth, innerHeight); pas('Installation du public'); await A.buildCrowd(); pas('Chargement des boxeurs');
    const [pf, rf, reseau] = await Promise.all([loadFighter(kick() ? 'player_kick' : 'player', { onStep: () => pas() }), loadFighter(kick() ? 'rival_kick' : 'rival', { onStep: () => pas() }), Reseau.charger('modeles/coups.json')]); A.scene.add(pf.group, rf.group); if (kick()) { protegerTibias(pf, 0x1c46b8); protegerTibias(rf, 0xb01620); } P = new Boxer(pf, { player: true }); R = new Boxer(rf); P.opp = R; R.opp = P;
    C = solo = new Combat(A, P, R, { son, ecran: evenement }); K = new Cadre(A.camera, C); salon = creerSalon(); C.d = C.dT = 1.75; K.aller('titre', true); D = new Detect(geste, reseau); D.lead = P.lead; choisirSport(); pas('Mise en lumière'); for (let i = 0; i < 4; i++) tour(1 / 60); A.renderer.compile(A.scene, A.camera); A.render(1 / 60); pas(); inviter(lireCode(params.get('duel'))); await new Promise(r => setTimeout(r, 60)); ecran('titre'); requestAnimationFrame(boucle);
  } catch (e) { console.error(e); $('ch-texte').textContent = 'Le chargement a échoué (' + (e.message || e) + '). Recharge la page.'; }
}

// ------------------------------------------------------------------ boucle
let repriseT = 0, baisses = 0, t0 = 0, moy = 16, images = 0, qualite = 'moyenne', dernierReglage = 0;
function tour(dt) {
  if (!enPause && !salon.coupure) { const g = C.update(dt); P.update(g); R.update(g); A.update(dt); son.ambiance(A.excite); tracer(P, 0, g); tracer(R, 1, g); } K.update(dt);
}
/** Laisse une traînée derrière le gant ou le pied pendant l'attaque. */
function tracer(B, i, dt) { const p = B.p, on = p && p.phase === 1 && p.k > .12 || p && p.phase === 2; A.trainees[i].suivre(on ? (p.type === 'genou' ? null : p.T.jambe ? B.f.world('foot.' + p.side) : B.f.glove(p.side)) : null, dt, A.camera, p && p.T.jambe ? .075 : p && p.T.saut ? .085 : .055); if (p && p.T.saut && p.parti && p.phase < 3) A.jet(B.f.world('root'), dt); }
let dtLisse = 1 / 60, retard = 0;
/** Les images n'arrivent pas à intervalle parfait : on lisse le pas de temps sans perdre de temps au total. */
function lisserPas(dt) { dtLisse += (dt - dtLisse) * (Math.abs(dt - dtLisse) > .02 ? .6 : .15); retard += dt - dtLisse; const c = retard * .12; retard -= c; return Math.max(.001, dtLisse + c); }
function boucle(t) {
  requestAnimationFrame(boucle); const brut = (t - t0) / 1000; t0 = t; if (brut > .5 || brut <= 0) return; const dt = lisserPas(Math.min(brut, .05)); entrees(dt); tour(dt); A.render(dt); if (/jeu|repos/.test(corps.dataset.ecran)) jauges(); vues(t); adapter(brut * 1000, t);
}
/** Baisse la définition, puis les effets, si l'ordinateur ne suit pas. */
function adapter(ms, t) {
  moy += (Math.min(ms, 120) - moy) * .04; images++; if (images < 90 || t - dernierReglage < 1800) return; const f = A.scaleF || 1;
  if (mode === 'pc' && cam?.actif && cam.ips > 0 && cam.ips < 16 && f > .6 && t - dernierReglage > 3000) { A.scaleF = Math.max(.6, f * .85); A.bute = true; A.resize(innerWidth, innerHeight); dernierReglage = t; return; } // la lecture du corps passe avant l'image
  if (moy > 21 && f > .55) { A.scaleF = Math.max(.55, f * .86); A.resize(innerWidth, innerHeight); dernierReglage = t; moy = 16; A.bute = true; clearTimeout(repriseT); repriseT = setTimeout(() => { A.bute = false; }, 60000 * ++baisses); } // chaque changement coûte une saccade : on n'essaie de remonter qu'après une minute, puis deux
  else if (moy < 17.4 && f < 1 && !A.bute && corps.dataset.ecran !== 'jeu') { A.scaleF = Math.min(1, f * 1.08); A.bute = A.scaleF >= 1; A.resize(innerWidth, innerHeight); dernierReglage = t + 4000; }
  else if (moy > 30 && f <= .56 && qualite !== 'basse') { const suite = qualite === 'haute' ? 'moyenne' : 'basse'; if (memo.lire('qualite') !== suite) { memo.ecrire('qualite', suite); alerte('Graphismes réduits au prochain lancement : ton PC peine.'); } dernierReglage = t + 60000; }
}
const jv = $('vie-j'), av = $('vie-a'), jv2 = jv.previousElementSibling, av2 = av.previousElementSibling, js = $('sou-j'), as = $('sou-a'), jj = $('jam-j'), ja = $('jam-a'), ht = $('h-temps'), X = v => `scaleX(${clamp(v, 0, 1).toFixed(3)})`;
function jauges() { const j = C.j, a = C.a; jv.style.transform = X(j.vie / j.max); av.style.transform = X(a.vie / a.max); jv2.style.transform = jv.style.transform; av2.style.transform = av.style.transform; js.style.transform = X(j.souffle / 100); as.style.transform = X(a.souffle / 100); jj.style.transform = X(1 - j.jambe / 100); ja.style.transform = X(1 - a.jambe / 100); jj.parentNode.classList.toggle('mal', j.jambe > 60); ja.parentNode.classList.toggle('mal', a.jambe > 60); const s = Math.ceil(C.temps ?? REGLES.duree), x = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (ht.textContent !== x) { ht.textContent = x; ht.parentNode.classList.toggle('presse', s <= 10); } }

// ------------------------------------------------------------------ entrées
const touches = {}; let slipX = 0, slipY = 0;
function entrees() {
  const E = C.entree; if (mode === 'clavier') { E.filme = false; E.garde = touches.Space ? 1 : 0; E.x = (touches.ArrowLeft ? 1 : 0) - (touches.ArrowRight ? 1 : 0); E.bas = touches.ArrowDown ? 1 : 0; E.tibia = touches.ArrowUp && kick() ? 1 : 0; P.track = null; return; }
  const vu = performance.now() - dernierPoint < 600 && D.track.ok; E.filme = vu; E.garde = vu ? D.garde : 0; E.x = vu ? D.x : 0; E.bas = vu ? D.bas : 0; E.tibia = vu && kick() ? D.tibia : 0; P.track = vu ? D.track : null;
  if (corps.dataset.ecran === 'jeu' && !salon.coupure) { const m = performance.now() - dernierPoint > 1500 ? (mode === 'telephone' ? 'Le téléphone n’envoie plus rien' : 'La caméra ne répond plus') : !D.track.ok ? 'Je ne te vois plus' : D.cadre === 'pres' ? 'Recule un peu' : D.cadre === 'tete' ? 'Ta tête sort de l’image' : ''; if (m !== al) { al = m; $('h-alerte').textContent = m; } }
}
let al = '', alT = 0; function alerte(m, d = 5000) { $('h-alerte').textContent = al = m; clearTimeout(alT); alT = setTimeout(() => { $('h-alerte').textContent = al = ''; }, d); }
function lirePoints(d) { points = d; dernierPoint = performance.now(); D.lire(d.wl, d.lm, d.asp, d.t); if (corps.dataset.ecran === 'calibrage') ech?.suivre(D); }
function geste(e, d) {
  if (e === 'coup') { if (corps.dataset.ecran === 'calibrage') { ech?.coup(d); C.P.punch(d.side, d.type, ZONES[d.type] || d.zone, { quick: true }); } else if (!enPause && !salon.coupure) C.frapper(d.side, d.type, d.zone, d.force, true); }
  if (e === 'bras') { const s = corps.dataset.ecran; if (s === 'fin' && C.t > 2.5) rejouer(); else if (s === 'calibrage' && ech?.passable) commencer(); else if (s === 'pause') pause(false); }
}
const COUPS = { KeyF: ['L', 0], KeyJ: ['R', 0], KeyD: ['L', 'crochet'], KeyK: ['R', 'crochet'], KeyC: ['L', 'uppercut'], KeyN: ['R', 'uppercut'], KeyV: ['L', 'geyser'], KeyB: ['R', 'geyser'] };
const JAMBES = { KeyR: ['L', 'low'], KeyU: ['R', 'low'], KeyE: ['L', 'middle'], KeyI: ['R', 'middle'], KeyS: ['L', 'genou'], KeyL: ['R', 'genou'], KeyG: ['L', 'retourne'], KeyH: ['R', 'retourne'] };
addEventListener('keydown', e => {
  if (e.target.matches?.('input[type=text]') && e.code !== 'Escape') return; if (e.repeat) { if (touches[e.code]) e.preventDefault(); return; } const s = corps.dataset.ecran; if (e.key.toLowerCase() === 'm') { muet(); return; } if (e.code === 'Escape') { if (s === 'jeu' || s === 'repos') pause(true); else if (s === 'pause') pause(false); else if (s === 'salon') accueil(); else if (['regles', 'telephone', 'calibrage'].includes(s)) retour(); return; }
  if (s !== 'jeu' || mode !== 'clavier') return; touches[e.code] = true; const c = COUPS[e.code]; if (c) { const type = c[1] || (c[0] === P.lead ? 'jab' : 'direct'); C.frapper(c[0], type, e.shiftKey ? 'corps' : 'tete', 1, false); } const x = kick() && JAMBES[e.code]; if (x) C.frapper(x[0], x[1] === 'middle' && e.shiftKey ? 'high' : x[1], 'tete', 1, false); if (c || x || /Arrow|Space/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { touches[e.code] = false; }); addEventListener('blur', () => { for (const k in touches) touches[k] = false; });
let souris = 0; addEventListener('pointermove', () => { corps.classList.add('souris'); clearTimeout(souris); souris = setTimeout(() => corps.classList.remove('souris'), 2200); });
document.addEventListener('visibilitychange', () => { if (document.hidden && (corps.dataset.ecran === 'jeu' || (salon?.duel && corps.dataset.ecran === 'repos'))) pause(true); if (son.c && !enPause) document.hidden ? son.c.suspend() : son.c.resume(); });
// la musique d'accueil part au premier geste, que le navigateur attend avant tout son
son.musique('accueil'); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!enPause) son.demarrer(); }, { capture: true });

// ------------------------------------------------------------------ vignettes caméra
const pip = $('pip'), pipX = pip.getContext('2d'), cal = $('cal-vue'), calX = cal.getContext('2d'); let vT = 0;
function vues(t) { if (t - vT < 32) return; vT = t; const s = corps.dataset.ecran, v = mode === 'pc' ? $('video') : null; if (mode === 'clavier') return; const vieux = performance.now() - dernierPoint > 700; if (s === 'calibrage') { dessiner(calX, cal.width, cal.height, v, vieux ? null : points); $('cal-info').textContent = mode === 'pc' ? (cam?.ips ? `${Math.round(cam.ips)} lectures par seconde${cam.ips < 14 ? '. C’est peu : ferme les autres onglets, ou passe par le téléphone.' : ''}` : 'Démarrage de la lecture du corps') : 'Points reçus du téléphone'; } else if (s === 'jeu') dessiner(pipX, pip.width, pip.height, v, vieux ? null : points); }

// ------------------------------------------------------------------ évènements du combat
const mot = $('mot'), conseil = $('conseil'), grand = $('grand'), dire = (t, d = 1.5, s = '') => { grand.textContent = t; if (s) { const x = document.createElement('small'); x.textContent = s; grand.append(x); } grand.style.setProperty('--d', d + 's'); relancer(grand); };
function evenement(e, d) {
  switch (e) {
    case 'presentation': if (salon.duel) preparer(); son.musique(1); son.sourd(true); K.aller('presentation', true); ecran('jeu'); dire('Prêt ?', 2.8, d.contre ? `Contre ${d.contre}` : `Adversaire ${d.niveau.toLowerCase()}`); $('h-round').textContent = 'Round 1'; $('effort').classList.remove('va'); A.screen(A.nom, ''); break;
    case 'round': son.musique(d.n); son.sourd(false); K.aller('jeu'); ecran('jeu'); $('h-round').textContent = 'Round ' + d.n; A.screen('ROUND ' + d.n, ''); dire(kick() ? 'Combat !' : 'Boxe !', 1.1); break;
    case 'texte': mot.textContent = d.t; mot.className = d.c; relancer(mot); break;
    case 'annonce': { const m = { low: 'Lève le genou', high: 'Baisse-toi', retourne: 'Baisse-toi', geyser: 'Penche-toi sur le côté' }[d.type]; if (m && C.niveau.combos < 3) { conseil.textContent = m; relancer(conseil); } break; }
    case 'chute': son.sourd(true); $('effort').classList.toggle('va', d.joueur && C.j.chutes < 3); $('effort').querySelector('i').style.transform = 'scaleX(0)'; K.aller(d.joueur ? 'joueurSol' : 'profil', !d.joueur); if (!d.joueur) setTimeout(() => { if (C.mode === 'compte') K.aller('sol', true); }, 1500); break;
    case 'compte': dire(String(d.s), .95); A.screen(String(d.s), ''); break;
    case 'effort': $('effort').querySelector('i').style.transform = X(d.n / d.but); son.valider(); break;
    case 'releve': $('effort').classList.remove('va'); setTimeout(() => { if (C.mode === 'reprise') K.aller('jeu'); }, 1500); break;
    case 'reprise': son.sourd(false); K.aller('jeu'); A.screen('ROUND ' + C.round, ''); dire(kick() ? 'Combat !' : 'Boxe !', .9); break;
    case 'repos': son.sourd(true); K.aller('repos'); $('r-titre').textContent = 'Fin du round ' + d.n; stats($('r-stats'), d.j, d.a); $('r-s').textContent = REGLES.repos; ecran('repos'); A.screen('ROUND ' + d.n, 'TERMINÉ'); break;
    case 'attente': $('r-s').textContent = d.s; if (d.s === 1) K.aller('jeu'); break;
    case 'decision': son.sourd(true); K.aller('repos'); dire('Décision', 3.4, 'Les juges comptent les points'); A.screen('DÉCISION', ''); break;
    case 'fin': son.musique('accueil'); son.sourd(false); $('effort').classList.remove('va'); resultat(d); break;
  }
}
function stats(el, j, a) { el.replaceChildren(); const c = (t, k = '') => { const s = document.createElement('span'); s.textContent = t; s.className = k; el.append(s); }; c('', 't'); c('Toi', 't n'); c(salon.duel ? salon.lui?.nom || 'Adversaire' : 'Lui', 't n'); for (const [n, k] of [['Coups lancés', 'lances'], ['Coups touchés', 'touches'], ['Coups parés', 'bloques'], ['Coups évités', 'evites'], ['Chutes', 'chutes']]) { c(n); c(j[k], 'n'); c(a[k], 'n'); } }
function resultat(d) {
  K.aller('victoire'); const g = d.gagne === 'joueur', nul = d.gagne === 'nul', s = d.temps, quand = `round ${d.round}, ${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`; $('f-titre').textContent = nul ? 'Match nul' : g ? 'Tu as gagné' : 'Tu as perdu'; $('f-type').textContent = d.type === 'ko' ? 'Par KO, ' + quand : d.type === 'arret' ? 'Arrêt de l’arbitre, ' + quand : `Aux points, ${d.j} à ${d.a}`;
  const j = d.joueur.total, f = Object.entries(j.coups).sort((x, y) => y[1] - x[1])[0]; $('f-detail').textContent = j.lances ? `Tu as lancé ${j.lances} coups et touché ${j.touches} fois, soit ${Math.round(100 * j.touches / j.lances)} %. ${f && f[1] ? `Ton coup le plus utilisé est le ${NOMS[f[0]].toLowerCase()} (${f[1]}).` : ''}` : 'Tu n’as lancé aucun coup.';
  stats($('f-stats'), j, d.adversaire.total); $('f-geste').hidden = mode === 'clavier'; $('f-geste').textContent = 'Lève les deux bras pour rejouer.'; A.screen(nul ? 'NUL' : g ? 'VICTOIRE' : 'DÉFAITE', d.type === 'points' ? `${d.j} - ${d.a}` : d.type === 'ko' ? 'KO' : 'ARRÊT'); setTimeout(() => { if (C.mode === 'fin') ecran('fin'); }, 2200);
}

// ------------------------------------------------------------------ parcours
const niveau = () => document.querySelector('input[name=niveau]:checked').value, aDeux = () => niveau() === 'ami' || !!salon?.invite;
const sport = () => document.querySelector('input[name=sport]:checked').value, kick = () => sport() === 'kick';
function choisirSport() { const k = kick(); corps.dataset.sport = sport(); document.querySelectorAll('.nom-jeu').forEach(e => e.textContent = k ? 'Kickboxing' : 'Boxe'); document.title = (k ? 'Kickboxing' : 'Boxe') + ' : ta caméra te met sur le ring'; $('t-intro').textContent = k ? 'Poings, pieds, genoux. La caméra lit tes gestes, ton combattant les fait.' : 'La caméra lit tes gestes. Ton boxeur les fait.'; if (!C) return; C.choisir(sport()); if (D) D.pieds = k; A.baptiser(k ? 'KICKBOXING' : 'BOXE'); if (corps.dataset.ecran === 'titre' || corps.dataset.ecran === 'chargement') A.screen(A.nom, ''); memo.ecrire('sport', sport()); }
document.querySelectorAll('input[name=sport]').forEach(e => e.addEventListener('change', () => { memo.ecrire('sport', sport()); corps.dataset.ecran = 'chargement'; $('ch-barre').style.transform = 'scaleX(0)'; $('ch-texte').textContent = 'Changement de tenue'; const u = new URL(location.href); u.searchParams.delete('sport'); u.href === location.href ? location.reload() : location.replace(u); })); // chaque discipline a ses combattants et sa tenue
function reglerGarde() { const g = document.querySelector('input[name=garde]:checked').value; P.lead = g; D.lead = g; memo.ecrire('garde', g); memo.ecrire('niveau', niveau()); }
async function veiller() { try { verrou = await navigator.wakeLock?.request('screen'); } catch { } }
function preparer() { ech = null; K.sec = false; corps.classList.toggle('filme', mode !== 'clavier'); enPause = false; hote?.dire('jeu'); veiller(); }
function commencer() { if (salon.actif) { ech = null; salon.pret(); return; } preparer(); C.lancer(niveau()); }
function rejouer() { son.valider(); commencer(); }
function accueil() { salon.quitter(); inviter(''); enPause = false; son.c?.resume(); son.musique('accueil'); son.sourd(false); ech = null; cam?.fermer(); hote?.fermer(); hote = null; points = null; P.track = null; mode = 'clavier'; corps.classList.remove('filme'); C.passer('attente'); P.setState('garde'); R.setState('garde'); C.dT = 1.75; C.vaT = 0; R.f.group.visible = true; A.screen(A.nom, ''); K.aller('titre'); ecran('titre'); verrou?.release?.().catch(() => { }); verrou = null; }
/** Un pas en arrière : une invitation reçue reste valable, on peut changer de caméra. */
function retour() { if (corps.dataset.ecran === 'regles') return ecran('titre'); const c = salon.invite; accueil(); if (c) inviter(c); }
/** À deux, la pause arrête les deux écrans. recue : elle vient de l'autre. */
function pause(oui, recue = false) { if (salon.duel) { if (!recue) salon.lien.dire({ e: 'pause', oui }); else if (!/jeu|repos|pause/.test(corps.dataset.ecran)) return; } $('p-titre').textContent = recue && oui ? `Pause demandée par ${salon.lui?.nom || 'ton adversaire'}` : 'Pause'; enPause = oui; ecran(oui ? 'pause' : C.mode === 'repos' ? 'repos' : 'jeu'); if (son.c) oui ? son.c.suspend() : son.c.resume(); }
function erreur(titre, texte, encore) { $('e-titre').textContent = titre; $('e-texte').textContent = texte; $('e-encore').onclick = encore; ecran('erreur'); }
const CAUSES = { NotAllowedError: ['La caméra est bloquée', 'Le navigateur a refusé l’accès. Clique sur l’icône de caméra ou de cadenas dans la barre d’adresse, autorise la caméra, puis réessaie.'], NotFoundError: ['Aucune caméra trouvée', 'Branche une webcam, ou joue avec le téléphone comme caméra.'], NotReadableError: ['La caméra est déjà prise', 'Une autre application l’utilise (visioconférence, enregistrement). Ferme-la, puis réessaie.'] };
let cameras = [], iCam = -1;
async function jouerPC(id) {
  son.demarrer(); reglerGarde(); mode = 'pc'; D.reset(); calibrer(); $('cal-titre').textContent = 'Ouverture de la caméra'; $('cal-aide').textContent = 'Le navigateur te demande l’autorisation.';
  try { cam = cam || new Camera($('video'), lirePoints); if (params.get('lecture')) cam.essais = [params.get('lecture').split('-')]; await cam.ouvrir({ id: id || memo.lire('camera') || undefined }); if (mode !== 'pc') return cam.fermer(); cameras = await Camera.liste(); $('cal-camera').hidden = cameras.length < 2; const act = cam.flux.getVideoTracks()[0]?.getSettings?.().deviceId; iCam = cameras.findIndex(c => c.deviceId === act); $('cal-titre').textContent = 'Préparation de la lecture du corps'; $('cal-aide').textContent = 'Quelques secondes la première fois.'; await cam.demarrer('full'); if (mode === 'pc') ech?.afficher(); }
  catch (e) { console.error(e); cam?.fermer(); const c = CAUSES[e.name] || (e.message === 'camera-absente' ? ['Caméra indisponible ici', 'Ce navigateur ne donne pas accès à la caméra. Il faut une adresse en https et un navigateur récent.'] : ['La lecture du corps n’a pas démarré', String(e.message || e)]); erreur(...c, () => jouerPC(id)); }
}
async function jouerTel() {
  son.demarrer(); reglerGarde(); mode = 'telephone'; D.reset(); ecran('telephone'); $('tel-etat').textContent = 'Ouverture de la liaison'; hote?.fermer();
  hote = new Hote(async (e, d) => {
    if (e === 'ouvert') { $('tel-code').textContent = d; const u = new URL('telephone.html', location.href); u.search = ''; u.searchParams.set('c', d); if (params.get('relais')) u.searchParams.set('relais', params.get('relais')); window.adresseTel = u.href; const { default: qr } = await import('../vendor/qrcode.mjs'), q = qr(0, 'M'); q.addData(u.href); q.make(); $('tel-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); $('tel-etat').textContent = 'En attente du téléphone'; }
    else if (e === 'relie') { $('tel-etat').textContent = 'Téléphone relié'; son.valider(); if (corps.dataset.ecran === 'telephone') calibrer(); } else if (e === 'points') lirePoints(d);
    else if (e === 'perdu') { if (corps.dataset.ecran === 'calibrage') ecran('telephone'); $('tel-etat').textContent = 'Téléphone déconnecté, il va réessayer'; } else if (e === 'erreur' && corps.dataset.ecran === 'telephone') $('tel-etat').textContent = d + ' Vérifie la connexion, ou joue avec la caméra du PC.';
  }); hote.ouvrir();
}
function calibrer() { son.musique('accueil'); C.passer('attente'); C.dT = 2.5; P.setState('garde'); R.setState('garde'); ecran('calibrage'); K.aller('calibrage'); ech = new Echauffement(P, D, { kick: kick(), pret: () => { if (corps.dataset.ecran === 'calibrage') commencer(); }, valider: () => { son.valider(); hote?.dire('bip'); } }); ech.afficher(); }

function jouerClavier() { son.demarrer(); reglerGarde(); mode = 'clavier'; commencer(); }
const MODES = { pc: () => jouerPC(), telephone: jouerTel, clavier: jouerClavier }, jouer = m => { if (!aDeux()) return MODES[m](); son.demarrer(); reglerGarde(); salon.ouvrir(m); };

// ------------------------------------------------------------------ combat à deux
/** Passe d'un combat à l'autre sans que les boxeurs sautent de place. */
function prendreCombat(n) { if (n === C) return; for (const k of ['angle', 'va', 'vaT', 'd', 'dT', 'T']) n[k] = C[k]; n.centre.copy(C.centre); n.entree = C.entree; n.passer('attente'); P.setState('garde'); R.setState('garde'); P.couper(); R.couper(); C = n; n.prendre(); n.reset(); K.C = n; }
/** Vient d'un lien d'invitation : l'accueil ne propose plus que la garde et la caméra. */
function inviter(code) { salon.invite = code; corps.classList.toggle('invite', !!code); $('t-invite').textContent = code ? `Un combat de ${kick() ? 'kickboxing' : 'boxe'} t’attend. Règle ta garde, puis choisis comment jouer.` : ''; if (!code && params.has('duel')) { params.delete('duel'); const u = new URL(location.href); u.searchParams.delete('duel'); history.replaceState(null, '', u); } }
function creerSalon() {
  return new Salon({
    ecran, visible: n => corps.dataset.ecran === n, sport, garde: () => P.lead, nom: () => $('nom').value, jouer: m => MODES[m](), valider: () => son.valider(), alerte: m => { $('h-alerte').textContent = al = m; }, erreur: (...a) => { enPause = false; son.c?.resume(); son.musique('accueil'); son.sourd(false); erreur(...a); },
    pause: oui => pause(oui, true), revanche: n => { $('f-geste').hidden = false; $('f-geste').textContent = `${n} veut une revanche.${mode === 'clavier' ? '' : ' Lève les deux bras pour accepter.'}`; },
    changerSport: (s, code) => { const u = new URL(location.href); u.searchParams.set('sport', s); u.searchParams.set('duel', code); location.replace(u); },
    combat: d => { const n = d || solo; prendreCombat(n); $('nom-a').textContent = d ? salon.lui.nom || 'Adversaire' : 'Adversaire'; if (d) return; R.lead = 'L'; R.track = null; if (/jeu|repos|pause|fin/.test(corps.dataset.ecran)) { enPause = false; son.c?.resume(); son.musique('accueil'); son.sourd(false); K.aller('titre'); C.dT = 1.75; C.vaT = 0; A.screen(A.nom, ''); } },
  }, { A, P, R, io: { son, ecran: evenement } });
}
$('nom').value = memo.lire('nom') || ''; $('nom').onchange = () => memo.ecrire('nom', $('nom').value.trim());
const adversaire = () => { corps.dataset.adversaire = niveau(); }; document.querySelectorAll('input[name=niveau]').forEach(e => e.addEventListener('change', adversaire)); $('t-seul').onclick = () => inviter('');

$('b-pc').onclick = () => jouer('pc'); $('b-tel').onclick = () => jouer('telephone'); $('b-clavier').onclick = () => jouer('clavier'); $('b-regles').onclick = () => ecran('regles'); $('b-rejouer').onclick = rejouer; $('cal-passer').onclick = commencer; $('b-reprendre').onclick = () => pause(false); $('b-pause').onclick = () => pause(true);
$('cal-camera').onclick = () => { iCam = (iCam + 1) % cameras.length; memo.ecrire('camera', cameras[iCam].deviceId); jouerPC(cameras[iCam].deviceId); };
const texteSon = () => { $('b-son').textContent = son.muet ? 'Remettre le son' : 'Couper le son'; $('b-musique').textContent = son.sansMusique ? 'Remettre la musique' : 'Couper la musique'; $('b-muet').classList.toggle('non', son.muet); $('b-muet').title = son.muet ? 'Remettre le son (M)' : 'Couper le son (M)'; $('b-muet').setAttribute('aria-pressed', son.muet); };
const muet = () => { son.couper(!son.muet); texteSon(); }; $('b-son').onclick = $('b-muet').onclick = muet; $('b-musique').onclick = () => { son.couperMusique(!son.sansMusique); memo.ecrire('musique', son.sansMusique ? 'non' : 'oui'); texteSon(); };
$('b-suivante').onclick = () => { son.changerMusique(); memo.ecrire('piste', son.decalage); pause(false); }; if (memo.lire('musique') === 'non') son.couperMusique(true); son.decalage = +memo.lire('piste') || 0; texteSon();
$('b-plein').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => { }); };
document.querySelectorAll('[data-accueil]').forEach(b => b.onclick = accueil); document.querySelectorAll('[data-retour]').forEach(b => b.onclick = retour);
for (const k of ['niveau', 'garde']) { const v = memo.lire(k), r = v && document.querySelector(`input[name=${k}][value="${v}"]`); if (r) r.checked = true; } adversaire();
let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => A?.resize(innerWidth, innerHeight), 120); });
window.boxe = { get C() { return C; }, get D() { return D; }, get P() { return P; }, get R() { return R; }, get K() { return K; }, get A() { return A; }, get cam() { return cam; }, get mode() { return mode; }, get son() { return son; }, get salon() { return salon; }, tour, lirePoints };
{ const r = document.querySelector(`input[name=sport][value="${params.get('sport') || memo.lire('sport') || 'kick'}"]`); if (r) r.checked = true; choisirSport(); }
charger();
