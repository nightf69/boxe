"""Monte les sons du jeu à partir d'enregistrements CC0 (liste et adresses dans sons/SOURCES.md).
Usage : python fabriquer_sons.py dossier_des_sources dossier_de_sortie [coups|foule|musique]"""
import glob, os, subprocess, sys
import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR = 44100
SRC, OUT = sys.argv[1], sys.argv[2]
QUOI = sys.argv[3] if len(sys.argv) > 3 else 'coups foule musique'
R = np.random.default_rng(7)
dB = lambda v: 10 ** (v / 20)


def lire(motif, ch=1):
    f = sorted(glob.glob(os.path.join(SRC, motif), recursive=True))
    assert f, motif
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f[0], '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    return x.reshape(-1, ch).astype(float) if ch > 1 else x.astype(float)


def ecrire(nom, x, debit='112k', crete=-1.5, norme=True):
    x = np.asarray(x)
    if norme:
        x = x / (np.abs(x).max() + 1e-9) * dB(crete)
    x = x.reshape(len(x), -1)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', debit, '-map_metadata', '-1', os.path.join(OUT, nom + '.mp3')], input=x.astype(np.float32).tobytes(), check=True)


def filtre(x, f, type_, ordre=2):
    return sosfilt(butter(ordre, f, type_, fs=SR, output='sos'), x, axis=0)


def vitesse(x, k):  # k > 1 : plus rapide et plus aigu
    n = np.arange(0, len(x) - 1, k)
    return np.interp(n, np.arange(len(x)), x)


def calee(x, duree=.45, recul=.004):
    """Cale l'extrait sur son attaque la plus forte : tous les calques frappent ensemble."""
    e = np.convolve(x ** 2, np.ones(110) / 110, 'same')
    i = int(e.argmax())
    seuil = e[i] * .06
    while i > 0 and e[i] > seuil:
        i -= 1
    i = max(0, i - int(recul * SR))
    y = x[i:i + int(duree * SR)].copy()
    y[:40] *= np.linspace(0, 1, 40)
    q = min(len(y), int(.12 * SR))
    y[-q:] *= np.linspace(1, 0, q) ** 2
    return y / (np.abs(y).max() + 1e-9)


def monter(calques, duree=.6):
    y = np.zeros(int(duree * SR))
    for x, g in calques:
        n = min(len(x), len(y))
        y[:n] += x[:n] * dB(g)
    return y


def salle(duree=1.3, clair=5000):  # réponse d'une grande salle
    n = int(duree * SR)
    r = R.standard_normal((n, 2)) * (np.exp(-np.arange(n) / SR * 5.2) * np.clip(np.arange(n) / (.012 * SR), 0, 1))[:, None]
    r = filtre(r, clair, 'low')
    return r / np.sqrt((r ** 2).sum(0))


def doux(x, k=1.6):  # écrêtage doux : plus dense, plus fort à crête égale
    x = x / (np.abs(x).max() + 1e-9)
    return np.tanh(k * x) / np.tanh(k)


def coups():
    gant = [calee(lire(f'**/qubodupPunch0{i}.flac'), .4) for i in range(1, 6)]
    peau = [calee(lire(f'**/wet_towel_on_floor-{i:02}.flac'), .22, .001) for i in range(1, 13)]
    film = {i: calee(lire(f'**/hit{i:02}.mp3.flac'), .42) for i in (10, 12, 13, 14, 15, 16, 17, 18, 23, 28, 31, 32)}
    grave = calee(lire('**/impact-deep-hard.flac'), .7)
    cuir = [calee(lire(f'**/impact-medium-{n}.flac'), .2) for n in ('firm', 'soft', 'hard')]
    fin = lambda y, k=1.7: doux(filtre(y, 45, 'high'), k)
    for n, (g, p, f) in enumerate([(0, 4, 14), (3, 7, 15), (4, 9, 17), (0, 11, 18)]):  # tête, coup simple
        ecrire(f'tete{n + 1}', fin(monter([(gant[g], -5), (filtre(peau[p], 260, 'high'), -4), (film[f], -3)], .42)))
    for n, (g, p, f) in enumerate([(3, 5, 12), (4, 0, 13), (0, 7, 23), (3, 11, 16)]):  # tête, coup lourd
        ecrire(f'lourd{n + 1}', fin(monter([(vitesse(gant[g], .85), -3), (vitesse(filtre(peau[p], 220, 'high'), .9), -4), (film[f], -1), (grave, -7)], .75), 2.1))
    for n, (g, p, f) in enumerate([(1, 2, 28), (2, 6, 32), (1, 9, 31)]):  # corps : plus sourd
        ecrire(f'corps{n + 1}', fin(monter([(gant[g], -2), (filtre(peau[p], 1500, 'low'), -2), (filtre(film[f], 1900, 'low'), -5)], .45), 2))
    for n, (c, p) in enumerate([(0, 1), (1, 9), (0, 6)]):  # garde : cuir contre cuir
        ecrire(f'garde{n + 1}', fin(monter([(cuir[c], -2), (filtre(vitesse(peau[p], 1.25), 1700, 'low'), -4), (cuir[2], -13)], .28), 1.4))
    chute = np.zeros(int(1.5 * SR))
    for t, x, g in [(0, vitesse(film[28], .7), 0), (0, grave, -1), (.02, vitesse(filtre(peau[2], 900, 'low'), .7), -3), (.17, vitesse(gant[2], .75), -7), (.31, vitesse(gant[1], .9), -13)]:
        i = int(t * SR); chute[i:i + len(x)] += x[:len(chute) - i] * dB(g)
    r = fftconvolve(chute[:, None], salle(1.1, 1800), axes=0)[:len(chute)]
    ecrire('chute', doux(filtre(chute[:, None] + r * .35, 40, 'high'), 1.8))
    # cloche de ring : partiels d'un timbre en bronze, frappe métallique, salle
    n = int(2.6 * SR); t = np.arange(n) / SR; c = np.zeros(n)
    for f, a, d in [(622, .35, 1.5), (1245, 1, 1.3), (1251, .7, 1.25), (1868, .5, .8), (2490, .55, .9), (3390, .4, .55), (4680, .28, .35), (6100, .18, .2)]:
        c += a * np.sin(2 * np.pi * f * t + f) * np.exp(-t / d * 3.2)
    frappe = R.standard_normal(n) * np.exp(-t * 260); c = c * np.clip(t / .0008, 0, 1) + filtre(frappe, 2500, 'high') * .9
    un = c / np.abs(c).max(); un = un[:, None] + fftconvolve(un[:, None], salle(1.6, 7000), axes=0)[:n] * .30
    un[-4000:] *= np.linspace(1, 0, 4000)[:, None]; ecrire('cloche', doux(un, 1.2))


def nappe(voix, duree, copies, vit, bas=3800, proches=0):
    """Beaucoup de copies décalées, à des hauteurs et des places différentes, sur une boucle fermée."""
    n = int(duree * SR); y = np.zeros((n, 2))
    for c in range(copies + proches):
        v = voix[R.integers(len(voix))]; x = vitesse(v, R.uniform(*vit)); x = np.roll(x, R.integers(len(x)))[:n]
        q = min(len(x) // 4, int(.4 * SR)); x = x.copy(); x[:q] *= np.linspace(0, 1, q); x[-q:] *= np.linspace(1, 0, q)
        loin = R.uniform(.35, 1) if c < copies else 2.4; x = filtre(x, 900 + bas * loin, 'low', 1) * loin; pan = R.uniform(0, 1)
        i = (R.integers(n) + np.arange(len(x))) % n
        y[i, 0] += x * np.cos(pan * np.pi / 2); y[i, 1] += x * np.sin(pan * np.pi / 2)
    ir = salle(1.8, 3600); h = np.zeros((n, 2)); h[:len(ir)] = ir[:n]
    w = np.fft.irfft(np.fft.rfft(y, axis=0) * np.fft.rfft(h, axis=0), n, axis=0)  # circulaire : la boucle reste fermée
    return y * .5 + w


def foule():
    cri = filtre(lire('**/crowd_shouting_0.ogg'), 180, 'high'); applau = lire('**/applause-clapping*.wav'); applau = applau[int(4 * SR):int(36 * SR)]
    oh = lire('**/oooooooooo.ogg'); oh = oh[int(.15 * SR):int(2.1 * SR)]; oh = oh / np.abs(oh).max()
    n1 = lambda x: x / (np.sqrt((x ** 2).mean()) + 1e-9)
    cri, applau = n1(cri), n1(applau)
    fond = n1(nappe([cri], 24, 34, (.62, 1.0), 2200, 3)) + n1(nappe([applau], 24, 4, (.8, 1), 1500)) * .16
    b = int(.25 * SR); ecrire('foule', np.concatenate([fond[-b:], fond, fond[:b]]), '112k', -4)
    env = lambda n, a, tenue, d: np.interp(np.arange(n) / SR, [0, a, a + tenue, a + tenue + d], [0, 1, .85, 0])[:, None]
    for nom, duree, a, tenue, copies, app in [('clameur1', 3.0, .22, .7, 60, .3), ('clameur2', 3.4, .30, .9, 60, .3), ('ovation', 7.0, .35, 3.0, 110, .8)]:
        n = int(duree * SR); v = n1(nappe([cri], duree, copies, (.72, 1.22), 5200, 6)); ap = n1(nappe([applau], duree, 9, (.85, 1.1), 5200))
        ecrire(nom, doux((v + ap * app) * env(n, a, tenue, duree - a - tenue), 1.5), '112k', -2)
    for nom, base in [('oh1', 1.0), ('oh2', .92)]:  # « oh » du public : une voix multipliée par 90
        n = int(2.4 * SR); y = np.zeros((n, 2)); f = n1(nappe([cri], 2.4, 30, (.7, 1.1), 3000)) * .35
        for _ in range(90):
            x = vitesse(oh, base * R.choice([.62, .7, .8, 1, 1.12, 1.35]) * R.uniform(.93, 1.07)); x = x[:int(R.uniform(.9, 1.5) * SR)].copy(); q = int(.09 * SR); x[:q] *= np.linspace(0, 1, q); q = int(.5 * SR); x[-q:] *= np.linspace(1, 0, q)
            i = int(abs(R.normal(.03, .07)) * SR); m = min(len(x), n - i); p = R.uniform(0, 1); y[i:i + m, 0] += x[:m] * np.cos(p * np.pi / 2); y[i:i + m, 1] += x[:m] * np.sin(p * np.pi / 2)
        y = n1(y) + f * env(n, .15, .5, 1.5); y = y + fftconvolve(y, salle(1.2, 3200), axes=0)[:n] * .8
        ecrire(nom, doux(y * env(n, .05, .7, 1.6), 1.4), '112k', -2)


def musique():
    """(fichier, nom, début, durée, fondu de boucle). Fondu 0 : la source boucle déjà d'elle-même."""
    for motif, nom, d, l, x in [('**/loop/loop.flac', 'round1', 0, None, 0), ('**/jrpg_battle_loop.mp3', 'round2', 0, None, 0), ('**/megasong_0.mp3', 'round3', 0, 118, 2.5), ('**/steel_commander_0.mp3', 'accueil', 0, 128, 2.5)]:
        if nom not in QUOI and 'musique' not in QUOI: continue
        y = lire(motif, 2); a = np.abs(y).max(1) > .003; y = y[a.argmax():len(y) - a[::-1].argmax()] if x else y
        if l: y = y[int(d * SR):int((d + l) * SR)]
        if nom == 'round1': y = y[:40 * SR]  # à 40,0 s le morceau reprend son début (corrélation .89)
        if x:
            q = int(x * SR); r = np.linspace(0, 1, q)[:, None]; tete = y[:q] * np.sin(r * np.pi / 2) + y[-q:] * np.cos(r * np.pi / 2); y = np.concatenate([tete, y[q:-q]])
        m = filtre(filtre(y, 60, 'high'), 9000, 'low'); g = .115 / np.sqrt((m ** 2).mean()); y = y * g; y = np.where(np.abs(y) > .7, np.sign(y) * (.7 + .28 * np.tanh((np.abs(y) - .7) / .28)), y)
        b = int(.25 * SR); y = np.concatenate([y[-b:], y, y[:b]])  # marges : son.js boucle de 0,125 s à 0,125 s + durée
        ecrire(nom, y, '128k', norme=False); print(nom, 'boucle de', round((len(y) - 2 * b) / SR, 5), 's')


for q in ('coups', 'foule'):
    if q in QUOI: globals()[q]()
if any(k in QUOI for k in ('musique', 'round', 'accueil')): musique()
