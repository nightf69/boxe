"""Geometrie du boxeur : sculpture des muscles, short, chaussures, gants, cheveux. Tout est code ici."""
import numpy as np, math
from numpy.linalg import norm
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def g(x, s): return np.exp(-(x / s) ** 2)
def win(a, b, f, x): return ss(a - f, a + f, x) * (1 - ss(b - f, b + f, x))
def unit(a): return a / (norm(a, axis=-1, keepdims=True) + 1e-12)
def seg(p, a, b):
    """distance point-segment 3D et abscisse"""
    d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return norm(p - a - t[:, None] * d, axis=1), t

def sculpt(p, n, J, arm, amp=1.0):
    """Hauteur (m) a ajouter le long de la normale. p en metres, repere MakeHuman (y haut, z avant)."""
    y0, y1 = J['spine04'][0][1], J['spine01'][0][1]; t = (p[:, 1] - y0) / (y1 - y0)
    k = J['upperarm01.L'][0][0] / .226; u = np.abs(p[:, 0]) / k; h = np.zeros(len(p))
    body = 1 - ss(.02, .35, arm); F = ss(-.05, .45, n[:, 2]) * body; B = ss(-.05, .45, -n[:, 2]) * body; Sd = ss(.35, .8, np.abs(n[:, 0])) * body
    # abdominaux
    us = np.interp(t, [-.5, .1, .5, .85], [.042, .056, .064, .070])
    ab = win(-.45, .90, .08, t)
    h -= .0040 * g(u, .0105) * ab * F
    h -= .0042 * g(u - us, .0150) * win(-.35, .84, .1, t) * F
    for tc, a in ((.10, .7), (.36, 1), (.61, 1), (.83, .6)): h -= a * .0042 * g(t - tc - .5 * u, .044) * (1 - ss(-.006, .008, u - us)) * F
    h += .0040 * win(.10, .90, .05, t) * (1 - ss(-.012, .004, u - us)) * ss(.004, .016, u) * F
    # pectoraux
    lo = np.interp(u, [0, .03, .10, .16, .22], [.93, .885, .87, .95, 1.22])
    h -= .0050 * g(t - lo, .05) * ss(.012, .03, u) * (1 - ss(.19, .23, u)) * F
    h += .0040 * win(.98, 1.35, .1, t) * win(.03, .16, .02, u) * F
    h -= .0046 * g(u, .0085) * win(.93, 1.55, .08, t) * F
    # dentele et obliques
    ph = (t * 5.2 + u * 9.0) * 2 * math.pi
    h += .0026 * np.clip(np.cos(ph), -.6, 1) * win(.38, .98, .07, t) * win(.108, .158, .012, u) * ss(.0, .3, n[:, 2] + .35) * body
    h -= .0030 * g(t + .02 - (u - .09) * 3.2, .05) * win(.085, .16, .015, u) * F
    # clavicules
    c0, c1 = J['clavicle.L'][0], J['upperarm01.L'][0]; q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    d, s = seg(q, c0 + [.0, .004, .045], c1 + [-.03, .045, .012]); h += .0040 * g(d, .012) * body
    h -= .0024 * g(d - .026, .012) * (p[:, 1] < c1[1] + .04) * F
    # dos
    h -= .0085 * g(u, .0135) * win(-.25, 1.75, .15, t) * B
    h += .0070 * g(u - .038, .020) * win(-.4, .75, .2, t) * B
    h -= .0062 * g(t - (.62 + (u / .13) * .95), .075) * win(.012, .12, .012, u) * B          # bas du trapeze
    h -= .0060 * g(t - (.02 + (u / .17) * .95), .07) * win(.035, .17, .015, u) * B            # grand dorsal
    h += .0075 * g(u - .115, .036) * g(t - 1.18, .16) * B                                      # sous-epineux
    h -= .0066 * g(u - .072 - (1.35 - t) * .012, .010) * win(1.0, 1.62, .1, t) * B              # bord de l'omoplate
    h += .0060 * g(u - .055, .03) * g(t - 1.72, .2) * B
    # bras : repere axial
    for sd in ('L', 'R'):
        a, b, c = J['upperarm01.' + sd][0], J['lowerarm01.' + sd][0], J['wrist.' + sd][0]; sg = 1 if sd == 'L' else -1
        W = arm * (p[:, 0] * sg > 0)
        ax = unit(b - a); r = p - a; s = r @ ax / norm(b - a); r = unit(r - (r @ ax)[:, None] * ax)
        out = unit(np.array([sg * .62, .78, 0]) - ax * (np.array([sg * .62, .78, 0]) @ ax)); fr = np.cross(ax, out) * (1 if np.cross(ax, out)[2] > 0 else -1)
        th = np.arctan2(r @ fr, r @ out)                                                   # 0 = dehors, +pi/2 = devant
        dv = .56 - .20 * np.abs(np.sin(th))
        h -= .0042 * g(s - dv, .055) * (np.cos(th) > -.35) * W * win(.1, .9, .1, s)               # pointe du deltoide
        for tc in (-.12, 2.95): h -= .0040 * g(np.angle(np.exp(1j * (th - tc))), .22) * win(.42, .92, .08, s) * W
        h += .0036 * g(np.angle(np.exp(1j * (th - 1.5))), .75) * g(s - .66, .2) * W                # biceps
        h += .0034 * (g(np.angle(np.exp(1j * (th + 1.0))), .4) + g(np.angle(np.exp(1j * (th + 2.1))), .4)) * g(s - .52, .2) * W   # triceps
        ax = unit(c - b); r = p - b; s2 = r @ ax / norm(c - b); r = unit(r - (r @ ax)[:, None] * ax)
        o2 = unit(out - ax * (out @ ax)); f2 = np.cross(ax, o2) * (1 if np.cross(ax, o2) @ fr > 0 else -1); th = np.arctan2(r @ f2, r @ o2)
        for tc in (.35, 1.5, -.8, -2.2): h -= .0026 * g(np.angle(np.exp(1j * (th - tc - .5 * s2))), .20) * win(.10, .72, .1, s2) * W
    for sd in ('L', 'R'):                                                                    # cuisses
        a, b = J['upperleg01.' + sd][0], J['lowerleg01.' + sd][0]; ax = unit(b - a); r = p - a; s = r @ ax / norm(b - a); L = (np.sign(p[:, 0]) == np.sign(a[0])) * (1 - ss(.02, .3, arm))
        x = (p[:, 0] - (a[0] + (b[0] - a[0]) * s)) * np.sign(a[0]); f = ss(0, .5, n[:, 2]) * L
        h += .0050 * g(x + .038, .026) * g(s - .82, .11) * f + .0040 * g(x - .045, .028) * g(s - .72, .16) * f - .0036 * g(x - .012 * (1 - s) * 4, .012) * win(.45, .85, .1, s) * f
    return h * amp

# ---------------------------------------------------------------- gants (champ de distance)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def ell(P, c, r):
    q = (P - np.array(c)); k0 = norm(q / r, axis=-1); k1 = norm(q / (np.array(r) ** 2), axis=-1); return k0 * (k0 - 1) / (k1 + 1e-9)
def cap(P, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def glove(step=.16):
    """Gant gauche en cm : axe 0 = vers le poing, 1 = cote pouce, 2 = dos de la main."""
    from skimage.measure import marching_cubes
    lo, hi = np.array([-11.5, -8.5, -9.]), np.array([20.5, 10.5, 8.5]); N = ((hi - lo) / step).astype(int)
    G = np.stack(np.meshgrid(*[lo[i] + step * np.arange(N[i]) for i in range(3)], indexing='ij'), -1).astype(np.float32)
    d, w, t = G[..., 0], G[..., 1], G[..., 2]
    m = ell(G, (8.2, -.2, 1.6), (8.8, 6.3, 4.9)); m = smin(m, ell(G, (13.2, -.2, -.3), (5.7, 6.5, 6.1)), 2.2); m = smin(m, ell(G, (10.4, -.3, -3.1), (5.6, 5.9, 3.9)), 1.3)
    m = smin(m, cap(G, (0, 0, .1), (6, 0, .3), 4.7, 5.6), 3.0)
    th = smin(cap(G, (3.2, 4.4, -.6), (8.2, 7.0, -2.0), 2.7, 2.75), cap(G, (8.2, 7.0, -2.0), (12.6, 6.0, -3.6), 2.75, 2.25), .8)
    m = smin(m, th, .55)
    q = G.copy(); q[..., 2] *= 1.12
    cu = np.maximum(norm(q[..., 1:], axis=-1) - (4.75 + .085 * np.abs(d + 1) * (d < -1)), np.maximum(d - 3, -10.6 - d)); m = smin(m, cu, .9)
    m += .12 * np.exp(-((t + 1.5) / .16) ** 2) * (w < 4) * (d > 2)                                 # couture laterale
    m += .11 * np.exp(-((d - 2.6 - .02 * w * w) / .16) ** 2) + .10 * np.exp(-((d - 9.4 - .03 * w * w) / .16) ** 2) * (t > -1)
    m += .07 * np.exp(-((np.abs(w) - 3.6) / .15) ** 2) * (t > 0) * (d > 3) * (d < 9.2)
    band = (np.abs(d + 5.0) < 2.6); m -= .22 * band                                              # bande de serrage
    m = np.where(d < -9.9, m - .22 * np.sqrt(np.clip(1 - ((d + 10.25) / .36) ** 2, 0, 1)), m)
    inner = np.maximum(norm(q[..., 1:], axis=-1) - (4.0 + .085 * np.abs(d + 1) * (d < -1)), d + 3.5); m = np.maximum(m, -inner)
    v, f, _, _ = marching_cubes(m, 0, spacing=(step,) * 3); v = v + lo
    tag = np.zeros(len(v)); tag[np.abs(v[:, 0] + 5.0) < 2.55] = 1; tag[v[:, 0] < -9.75] = 2
    r = norm(v[:, 1:] * [1, 1.12], axis=1); tag[(v[:, 0] < -3.4) & (r < 4.25 + .085 * np.abs(v[:, 0] + 1))] = 3
    return v * .01, f[:, ::-1], tag

# ---------------------------------------------------------------- brins (cheveux, sourcils, cils, barbe)
def strands(rng, P, Nn, tri, mask, count, length, width, comb, lift, seg=2, jitter=.35, color=None):
    """P sommets, tri triangles, mask densite par sommet. length/comb/lift : fonctions de la position."""
    A, B, C = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]; ar = norm(np.cross(B - A, C - A), axis=1) * mask[tri].mean(1); ar = np.clip(ar, 0, None)
    i = rng.choice(len(tri), count, p=ar / ar.sum()); r = rng.random((count, 2)); f = r.sum(1) > 1; r[f] = 1 - r[f]; w = np.c_[1 - r.sum(1), r]
    pick = lambda X: (X[tri[i]] * w[:, :, None]).sum(1)
    p, n = pick(P), unit(pick(Nn)); keep = rng.random(count) < (mask[tri[i]] * w).sum(1); p, n = p[keep], n[keep]; c = len(p)
    cd = comb(p) + rng.normal(0, jitter, (c, 3)); cd = unit(cd - (cd * n).sum(1)[:, None] * n); L = (length(p) * rng.uniform(.7, 1.15, c))[:, None]; lf = np.broadcast_to(lift(p), (c,))[:, None]
    side = unit(np.cross(n, cd)); side = unit(side + rng.normal(0, .5, (c, 3))); W = width * rng.uniform(.7, 1.3, (c, 1))
    V, NN, K = [], [], []
    for s in range(seg + 1):
        x = s / seg; q = p - n * .0006 + L * (n * lf * (x - .35 * x * x) + cd * (1 - lf * .6) * (x * .55 + .45 * x * x)); ww = W * (1 - x * .8)
        V += [q - side * ww, q + side * ww]; NN += [unit(n * .8 + cd * .3 - side * .35), unit(n * .8 + cd * .3 + side * .35)]
    V, NN = np.stack(V, 1).reshape(-1, 3), np.stack(NN, 1).reshape(-1, 3); k = 2 * (seg + 1); base = np.arange(c)[:, None] * k; T = []
    for s in range(seg): T += [base + 2 * s, base + 2 * s + 1, base + 2 * s + 3, base + 2 * s, base + 2 * s + 3, base + 2 * s + 2]
    T = np.concatenate(T, 1).reshape(-1, 3); shade = np.repeat(rng.uniform(.65, 1.35, c), k); return V, NN, T, shade

def tube(path, r, k=6):
    path = np.asarray(path, float); V, F = [], []; up = np.array([.1, .2, 1.])
    for i, p in enumerate(path):
        d = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]); s = unit(np.cross(d, up)); o = np.cross(s, d)
        V += [p + r * (math.cos(a) * s + math.sin(a) * o) for a in np.arange(k) * 2 * math.pi / k]
    for i in range(len(path) - 1):
        for j in range(k): a, b = i * k + j, i * k + (j + 1) % k; F.append((a, b, b + k, a + k))
    return np.array(V), F
