"""Spectateur basse definition (assis / debout bras leves), meme topologie pour passer de l'un a l'autre."""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, mh
v, vt, F = mh.load_base(); mh.macro(v, muscle=.45, weight=.6, height=.5, ideal=.3); v *= .1; SK, W = mh.skeleton(v); lo = v[:13380, 1].min(); v[:, 1] -= lo
J = {b: (a - [0, lo, 0], p) for b, (a, c, p) in SK.items()}; bpy.ops.wm.read_factory_settings(use_empty=True)
fs = [[c[0] for c in f] for f in F['body']]; me = bpy.data.meshes.new('p'); me.from_pydata([tuple(x) for x in v[:13380]], [], fs); ob = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = 460 / (2 * len(fs)); m.use_symmetry = False; bpy.ops.object.modifier_apply(modifier='d'); me.calc_loop_triangles()
P = np.array([x.co[:] for x in me.vertices]); T = np.array([t.vertices[:] for t in me.loop_triangles]); near = np.array([np.argmin(((v[:13380] - q) ** 2).sum(1)) for q in P])
par = {b: x[1] for b, x in J.items()}; wt = {}
for b, l in W.items():
    for i, w in l: wt.setdefault(i, []).append((b, w))
def R(ax, a): a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
def pose(rot, drop=0):
    M = {}
    def g(b):
        if b in M: return M[b]
        h, p = J[b]; r = rot.get(b, np.eye(3)); A = np.eye(4); A[:3, :3] = r; A[:3, 3] = h - r @ h; M[b] = (g(p) if p else np.eye(4)) @ A; return M[b]
    out = np.zeros_like(P)
    for k, i in enumerate(near):
        ws = wt.get(i, [('root', 1)]); s = sum(w for _, w in ws)
        for b, w in ws: A = g(b); out[k] += w / s * (A[:3, :3] @ P[k] + A[:3, 3])
    out[:, 1] -= drop; return out
sit, up = {}, {}
for s, q in (('L', 1), ('R', -1)):
    sit[f'upperleg01.{s}'] = R('y', q * 8) @ R('x', -84); sit[f'lowerleg01.{s}'] = R('x', 82); sit[f'upperarm01.{s}'] = R('z', -q * 34) @ R('x', -18); sit[f'lowerarm01.{s}'] = R('x', -48) @ R('y', -q * 30)
    up[f'upperarm01.{s}'] = R('z', q * 112) @ R('y', -q * 12); up[f'lowerarm01.{s}'] = R('z', q * 22)
seat = J['upperleg01.L'][0][1] - J['lowerleg01.L'][0][1]
sit['spine03'] = R('x', 7); a = pose(sit, seat - .02); b = pose(up)
def dom(i):
    w = max(wt.get(i, [('root', 1)]), key=lambda x: x[1])[0]
    if any(w.startswith(k) for k in ('head', 'jaw', 'oris', 'special', 'levator', 'temporalis', 'orbic', 'oculi', 'risor', 'eye', 'tongue', 'neck02', 'neck03')): return 2. if (v[i][1] > J['head'][0][1] + .115 or v[i][2] < J['head'][0][2] - .03 and v[i][1] > J['head'][0][1]) else 1.
    if any(w.startswith(k) for k in ('wrist', 'finger', 'metacarpal')): return 1.
    if any(w.startswith(k) for k in ('upperleg', 'lowerleg', 'foot', 'toe', 'pelvis', 'root')): return 3.
    return 0.
reg = [dom(i) for i in near]; json.dump({'a': a.round(3).ravel().tolist(), 'b': b.round(3).ravel().tolist(), 'r': reg, 'i': T.ravel().tolist()}, open(sys.argv[1], 'w'), separators=(',', ':')); print(len(P), len(T), a[:, 1].min(), a[:, 1].max(), b[:, 1].max())
