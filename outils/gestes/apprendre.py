"""Entraine le petit reseau de reconnaissance des coups. python apprendre.py prefixe_train prefixe_test sortie.json [epoques]"""
import sys, json, numpy as np
tr, te, out = sys.argv[1:4]; EP = int(sys.argv[4]) if len(sys.argv) > 4 else 60; rng = np.random.default_rng(int(sys.argv[5]) if len(sys.argv) > 5 else 0); C = 5; import os
H = tuple(int(x) for x in os.environ.get('H', '40,20').split(','))
def load(p): y = np.fromfile(p + '.y', np.float32).reshape(-1, 8); return np.fromfile(p + '.x', np.float32).reshape(len(y), -1), y
def cible(y):
    c, tau = y[:, 0].astype(int), y[:, 1]; lab = np.where((c > 0) & (tau >= -.045) & (tau <= .075), c, 0); w = np.ones(len(y)); flou = (c > 0) & (((tau > -.11) & (tau < -.045)) | ((tau > .075) & (tau < .13))); w[flou] = 0; return lab, w
X, Y = load(tr); mu, sd = X.mean(0), X.std(0) + 1e-4; X = np.clip((X - mu) / sd, -6, 6); L, W = cible(Y); n = np.bincount(L[W > 0], minlength=C); cw = np.array([.9] + [min(6, .35 * n[0] / max(1, k)) for k in n[1:]]); W = W * cw[L]; keep = W > 0; X, L, W = X[keep], L[keep], W[keep]
D = [X.shape[1], *H, C]; P = []
for a, b in zip(D, D[1:]): P += [rng.normal(0, np.sqrt(2 / (a + b)), (a, b)), np.zeros(b)]
M = [np.zeros_like(p) for p in P]; V = [np.zeros_like(p) for p in P]; t = 0; BS = 256
def fwd(P, x): h1 = np.tanh(x @ P[0] + P[1]); h2 = np.tanh(h1 @ P[2] + P[3]); z = h2 @ P[4] + P[5]; z -= z.max(1, keepdims=True); e = np.exp(z); return h1, h2, e / e.sum(1, keepdims=True)
for ep in range(EP):
    o = rng.permutation(len(X)); lr = 2.5e-3 * .5 * (1 + np.cos(np.pi * ep / EP)) + 2e-5
    for i in range(0, len(o) - BS, BS):
        j = o[i:i + BS]; x = X[j] + rng.normal(0, .06, (BS, X.shape[1])); l, w = L[j], W[j]; h1, h2, p = fwd(P, x); m1 = rng.random(h1.shape) > .1
        h1 = h1 * m1 / .9; h2 = np.tanh(h1 @ P[2] + P[3]); z = h2 @ P[4] + P[5]; z -= z.max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True)
        y = np.full((BS, C), .02 / C); y[np.arange(BS), l] += .98; g = (p - y) * w[:, None] / w.sum(); g2 = (g @ P[4].T) * (1 - h2 ** 2); g1 = (g2 @ P[2].T) * (1 - np.tanh(x @ P[0] + P[1]) ** 2) * m1 / .9; G = [x.T @ g1 + 1e-4 * P[0], g1.sum(0), h1.T @ g2 + 1e-4 * P[2], g2.sum(0), h2.T @ g + 1e-4 * P[4], g.sum(0)]; t += 1
        for k in range(6): M[k] = .9 * M[k] + .1 * G[k]; V[k] = .999 * V[k] + .001 * G[k] ** 2; P[k] -= lr * M[k] / (1 - .9 ** t) / (np.sqrt(V[k] / (1 - .999 ** t)) + 1e-8)
json.dump({'mu': [round(float(v), 4) for v in mu], 'sd': [round(float(v), 4) for v in sd], 'couches': [{'w': [round(float(v), 4) for v in P[i].ravel()], 'b': [round(float(v), 4) for v in P[i + 1]], 'n': list(P[i].shape)} for i in (0, 2, 4)]}, open(out, 'w'), separators=(',', ':'))
Xt, Yt = load(te); p = fwd(P, np.clip((Xt - mu) / sd, -6, 6))[2]; Lt, Wt = cible(Yt); ok = Wt > 0; q = p.argmax(1); print('image par image', round(float((q[ok] == Lt[ok]).mean()), 3)); cm = np.zeros((C, C), int); np.add.at(cm, (Lt[ok], q[ok]), 1); print(cm)
