// GEYSER=.15 node seances-jambes.js nom secondes : coups de pied, genoux, tours sur soi et pas de côté, filmés de face et lus par MediaPipe.
// Même principe que seances.js ; le corps est vu en entier. Le jeu doit être servi sur le port 8000. Résultat dans ./seances-jambes/.
const { chromium } = require('playwright'), fs = require('fs'); (async () => {
  fs.mkdirSync('seances-jambes', { recursive: true }); const [nom, dur = 40] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 480, height: 360 } }); p.on('pageerror', e => console.log(e.message));
  await p.goto('http://localhost:8000/outils/gestes/vue.html?q=basse&t=player_kick&r=rival_kick'); await p.waitForFunction('window.ready', null, { timeout: 90000 });
  const r = await p.evaluate(async ([ms, GEYSER]) => {
    const fin = performance.now() + ms, U = (a, b) => a + Math.random() * (b - a), V3 = THREE.Vector3, out = [], w = new Worker('./js/pose-travail.js'), att = () => new Promise(k => w.onmessage = e => k(e.data)); let q = att(); w.postMessage({ type: 'init', essais: [['CPU', 'full']] }); await q;
    const autre = Math.random() < .4, B = autre ? R : P, O = autre ? P : R; O.f.group.visible = false; B.isPlayer = true; B.pieds = true; B.yaw = 0; O.pos.set(0, 0, 30); B.opp = null; A.scene.traverse(x => { if (x.material === A.crowdM) x.visible = false; }); A.ring.visible = false; A.scene.fog = null; A.renderer.shadowMap.enabled = false; A.hall.visible = false; const cv = document.getElementById('c'), W = 480, H = 360; A.renderer.setSize(W, H, false);
    let but = [0, 1, .8]; B.aim = (z, s, ty) => new V3(...but); let T = 0, n = 0;
    while (performance.now() < fin) {
      const dist = U(2.5, 3.6), c = { dist, haut: U(.6, 1.4), fov: U(48, 62), az: U(-.25, .25) }, asp = W / H, fps = U(20, 30), cam = new THREE.PerspectiveCamera(c.fov, asp, .1, 50); cam.position.set(Math.sin(c.az) * dist, c.haut, Math.cos(c.az) * dist); cam.lookAt(U(-.1, .1), U(.85, .98), 0); A.scene.background = new THREE.Color().setHSL(Math.random(), U(0, .3), U(.2, .7)); A.scene.environmentIntensity = U(.8, 1.6); n++; T += 1; B.pos.set(0, 0, 0); let vit = 1;
      const im = async lab => { A.renderer.setRenderTarget(null); A.renderer.render(A.scene, cam); const bm = await createImageBitmap(cv); q = att(); w.postMessage({ type: 'image', image: bm, t: Math.round(T * 1000) }, [bm]); const m = await q, k = B.p; out.push({ t: +T.toFixed(4), S: n, asp, lab, p: k ? [k.side, k.type, +((k.t - k.wind - k.T.strike) / vit).toFixed(3)] : null, lm: m.lm && m.lm.map(z => [z.x, z.y, z.visibility].map(x => +x.toFixed(4))), wl: m.wl && m.wl.map(z => [z.x, z.y, z.z].map(x => +x.toFixed(3))) }); };
      const run = async (s, lab, f) => { const k = Math.max(1, Math.round(s * fps)); for (let i = 0; i < k; i++) { f && f(i / k); for (let j = 0; j < 3; j++) B.update(1 / fps / 3 * vit); T += 1 / fps; await im(lab); } };
      for (let i = 0; i < 30; i++) B.update(.03); await run(.7, 'repos');
      for (let a = 0; a < 7 && performance.now() < fin; a++) {
        const g0 = +GEYSER, u = Math.random() < g0 ? 2 + Math.random() : Math.random(), s = Math.random() < .35 ? 'L' : 'R'; vit = U(.55, 1);
        if (u >= 2) { but = [-(s === 'L' ? 1 : -1) * U(-.05, .08), U(1.42, 1.6), U(.34, .46)]; if (u > 2.65) { B.slipT.set(0, U(.2, .34), 0); await run(U(.3, .5), 'esquive'); B.slipT.set(0, 0, 0); await run(U(0, .12), 'esquive'); } const p = B.punch(s, u > 2.65 ? 'uppercut' : 'geyser', 'tete', { tele: u > 2.65 ? 0 : U(.18, .4) }); await run((p.wind + p.T.strike + p.T.hold + p.T.rec) / vit + U(.15, .45), s + ' ' + p.type); continue; }
        if (u < .74) { const ty = ['low', 'low', 'genou', 'genou', 'middle', 'high', 'retourne', 'retourne'][Math.floor(Math.random() * 8)], g = s === 'L' ? 1 : -1; but = { low: [-g * U(-.1, .15), U(.42, .68), U(.62, .85)], middle: [-g * U(-.1, .15), U(.95, 1.18), U(.6, .8)], high: [-g * U(-.1, .1), U(1.38, 1.6), U(.5, .7)], genou: [-g * U(-.08, .08), U(.92, 1.15), U(.38, .5)], retourne: [g * U(.7, .9), 1.45, 0] }[ty]; const p = B.punch(s, ty, 'tete'); await run((p.wind + p.T.strike + p.T.hold + p.T.rec) / vit + U(.15, .45), s + ' ' + ty); }
        else if (u < .86) { const x0 = B.pos.x, x1 = U(-.3, .3), z0 = B.pos.z, z1 = U(-.25, .25); await run(U(.4, .8), 'pas', k => { B.pos.x = x0 + (x1 - x0) * k; B.pos.z = z0 + (z1 - z0) * k; }); }
        else if (u < .94) { const ty = ['jab', 'direct', 'crochet', 'uppercut'][Math.floor(Math.random() * 4)]; but = [0, 1.45, .7]; const p = B.punch(ty === 'direct' ? 'R' : 'L', ty, 'tete'); await run(.6 / vit, 'poing'); }
        else { B.slipT.set(U(-.25, .25), U(0, .3), 0); await run(.4, 'esquive'); B.slipT.set(0, 0, 0); await run(.4, 'esquive'); }
      }
    } return JSON.stringify(out);
  }, [dur * 1000, process.env.GEYSER || .15]);
  fs.writeFileSync(`seances-jambes/${nom}.json`, r); await b.close(); const d = JSON.parse(r); console.log(nom, d.length, 'images', new Set(d.map(x => x.S + x.lab)).size);
})();
