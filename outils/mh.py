"""Lecture du maillage MakeHuman (CC0) et application des morphologies."""
import os, json, numpy as np
D = os.environ['MH_DATA']            # .../makehuman/data
T = D + '/targets/'

def load_base():
    v, vt, faces, group = [], [], {}, None
    for l in open(D + '/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': group = p[1]; faces.setdefault(group, [])
        elif p[0] == 'f':
            faces[group].append([tuple(int(x) - 1 for x in q.split('/')[:2]) for q in p[1:]])
    return np.array(v), np.array(vt), faces

def add(v, name, w):
    if abs(w) < 1e-6: return
    for l in open(T + name + '.target'):
        if l[0] == '#' or not l.strip(): continue
        p = l.split(); i = int(p[0])
        v[i] += w * np.array([float(p[1]), float(p[2]), float(p[3])])

def macro(v, muscle=.9, weight=.42, height=.55, ideal=.8, age='young', eth={'caucasian': 1}):
    """muscle, weight, height de 0 a 1 ; 0.5 = moyenne."""
    for e, w in eth.items(): add(v, f'macrodetails/{e}-male-{age}', w)
    def split(x, lo, mid, hi):
        return {hi: (x - .5) * 2, mid: 1 - (x - .5) * 2} if x >= .5 else {lo: 1 - x * 2, mid: x * 2}
    for m, a in split(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').items():
        for g, b in split(weight, 'minweight', 'averageweight', 'maxweight').items():
            add(v, f'macrodetails/universal-male-{age}-{m}-{g}', a * b)
            h = (height - .5) * 2
            add(v, f'macrodetails/height/male-{age}-{m}-{g}-{"max" if h > 0 else "min"}height', a * b * abs(h))
            add(v, f'macrodetails/proportions/male-{age}-{m}-{g}-idealproportions', a * b * ideal)

def skeleton(v):
    s = json.load(open(D + '/rigs/default.mhskel'))
    w = json.load(open(D + '/rigs/default_weights.mhw'))['weights']
    J = {k: v[i].mean(0) for k, i in s['joints'].items()}
    return {b: (J[x['head']], J[x['tail']], x['parent']) for b, x in s['bones'].items()}, w
