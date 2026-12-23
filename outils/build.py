"""Fabrique un combattant complet : python build.py player|rival|player_kick|rival_kick  (variables MH_DATA, MPFB_TEX, OUT, RES, STAGE)
La version _kick est pieds nus, en short court, avec des gants plus petits."""
import os, sys, math, json, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import mh, geo, fighters, skin
from geo import ss, g, unit, win
TENUE = sys.argv[1]; KICK = TENUE.endswith('_kick'); NAME = TENUE.split('_')[0]; OUT = os.environ['OUT']; RES = int(os.environ.get('RES', 2048)); STAGE = os.environ.get('STAGE', 'all'); T0 = time.time()
log = lambda *a: print(f'[{NAME} {time.time()-T0:5.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
B = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)      # MakeHuman -> Blender
M = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)      # Blender -> MakeHuman

v, vt, F = mh.load_base(); fighters.FIGHTERS[NAME](v); v *= .1
SK, W = mh.skeleton(v); lowy = v[:13380, 1].min(); v[:, 1] -= lowy
J = {b: (a - [0, lowy, 0], c - [0, lowy, 0], p) for b, (a, c, p) in SK.items()}; jt = lambda n: v[sorted({c[0] for f in F[n] for c in f})].mean(0)

# ---------- squelette reduit
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'head', 'jaw', 'eye.L', 'eye.R']
for s in '.L', '.R': KEEP += [b + s for b in ('clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1', 'orbicularis03', 'orbicularis04')]
par = {b: x[2] for b, x in J.items()}
def up(b):
    while b not in KEEP: b = par[b]
    return b
def group_of(b):                                           # les orteils vont sur un seul os
    if b.startswith('toe'): return 'toe1-1' + b[-2:]
    return up(b)
WG = {k: {} for k in KEEP}
for b, l in W.items():
    d = WG[group_of(b)]
    for i, w in l: d[i] = d.get(i, 0) + w

def make(name, faces, uv=False, groups=None):
    ids = sorted({c[0] for f in faces for c in f}); m = {a: i for i, a in enumerate(ids)}
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in B(v[ids])], [], [[m[c[0]] for c in f] for f in faces]); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    if uv:
        l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', vt[[c[1] for f in faces for c in f]].ravel())
    for k, d in WG.items():
        vg = ob.vertex_groups.new(name=k)
        for i, w in d.items():
            if i in m and w > .001: vg.add([m[i]], w, 'REPLACE')
    for k, d in (groups or {}).items():
        vg = ob.vertex_groups.new(name=k)
        for i, w in d.items():
            if i in m: vg.add([m[i]], w, 'REPLACE')
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return ob
def sel(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
def apply(ob, kind, **k):
    sel(ob); m = ob.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)
def co(ob): a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def nr(ob): a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def setco(ob, a): ob.data.vertices.foreach_set('co', a.ravel()); ob.data.update()
def vg(ob, names):
    idx = {ob.vertex_groups[n].index for n in names if n in ob.vertex_groups}; r = np.zeros(len(ob.data.vertices))
    for x in ob.data.vertices:
        for q in x.groups:
            if q.group in idx: r[x.index] += q.weight
    return r
def attr(ob, name, a): x = ob.data.attributes.new(name, 'FLOAT', 'POINT'); x.data.foreach_set('value', np.asarray(a, np.float32))
def kill(ob, mask, ctx='FACES'):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(mask)[0]], context='VERTS'); bm.to_mesh(ob.data); bm.free(); ob.data.update()
def cut(ob, y, above):                                      # coupe horizontale nette
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, y), plane_no=(0, 0, 1), clear_outer=not above, clear_inner=above); bm.to_mesh(ob.data); bm.free(); ob.data.update()
def smooth(ob, f, it, mask=None):
    e = np.array([x.vertices[:] for x in ob.data.edges]); n = len(ob.data.vertices); deg = np.bincount(e.ravel(), minlength=n)[:, None]; a = co(ob); k = f if mask is None else f * mask[:, None]
    for _ in range(it):
        s = np.zeros_like(a); np.add.at(s, e[:, 0], a[e[:, 1]]); np.add.at(s, e[:, 1], a[e[:, 0]]); a = a + k * (s / np.maximum(deg, 1) - a)
    setco(ob, a)
def raw(name, V, Fs, bone=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in V], [], [tuple(f) for f in Fs]); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if bone: ob.vertex_groups.new(name=bone).add(range(len(V)), 1, 'REPLACE')
    return ob

# ---------- corps
SF = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cuir-chevelu.json'))); scalp = {c[0] for i, f in enumerate(F['body']) if str(i) in SF for c in f}
body = make('corps', F['body'], uv=True, groups={'_scalp': {i: 1. for i in scalp}}); apply(body, 'SUBSURF', levels=1, render_levels=1)
p, n = M(co(body)), M(nr(body)); arm = vg(body, [b + s for s in ('.L', '.R') for b in ('shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')])
arm2 = vg(body, [b + s for s in ('.L', '.R') for b in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')])
h = geo.sculpt(p, n, J, arm2, amp=1.0 if NAME == 'player' else 1.05); setco(body, B(p + n * h[:, None])); smooth(body, .35, 1, 1 - ss(.02, .1, vg(body, ['head', 'jaw', 'neck02'])))
p, n = M(co(body)), M(nr(body)); BV = BVHTree.FromPolygons([tuple(x) for x in p], [q.vertices[:] for q in body.data.polygons])
# masques de peau
E = {s: jt(f'joint-{s}-eye') for s in 'lr'}; ex, ey, ez = E['l']; u = np.abs(p[:, 0]); head = vg(body, ['head', 'jaw', 'neck02', 'orbicularis03.L', 'orbicularis03.R', 'orbicularis04.L', 'orbicularis04.R'])
face = head * ss(-.1, .5, n[:, 2] + .5 * (p[:, 2] > ez - .05))
brow_y = lambda x: ey + .0165 + .0075 * ss(0, .024, x - ex + .02) - .010 * ss(.010, .034, x - ex)
brow = win_b = np.exp(-((p[:, 1] - brow_y(u)) / .0042) ** 2) * ss(ex - .022, ex - .014, u) * (1 - ss(ex + .022, ex + .034, u)) * (p[:, 2] > ez - .02) * (head > .5)
ear_z = p[(head > .5) & (u > u[head > .5].max() - .008)][:, 2].mean()
from PIL import Image
LI = np.asarray(Image.open(os.environ['MPFB_TEX'] + '/mpfb_lips.jpg').convert('L'), float)[::-1] / 255; uvv = np.zeros((len(p), 2)); lu = np.zeros(len(body.data.loops) * 2); body.data.uv_layers[0].data.foreach_get('uv', lu); lv = np.zeros(len(body.data.loops), int); body.data.loops.foreach_get('vertex_index', lv); uvv[lv] = lu.reshape(-1, 2)
lips = LI[np.clip((uvv[:, 1] * 2047).astype(int), 0, 2047), np.clip((uvv[:, 0] * 2047).astype(int), 0, 2047)] * (head > .3); ly = p[(lips > .5) & (n[:, 2] > .3)][:, 1].mean()
top = np.interp(u, [0, .010, .022, .030, .044, .056, .066, .076], [ly + .019, ly + .0195, ly + .015, ly + .006, ly + .007, ly + .022, ey - .012, ey + .004])
beard = ss(-.003, .004, top - p[:, 1]) * ss(ly - .074, ly - .052, p[:, 1]) * ss(ear_z + .004, ear_z + .018, p[:, 2]) * (vg(body, ['head', 'jaw', 'neck02', 'neck01']) > .4) * (1 - ss(.1, .4, lips))
beard *= 1 - .75 * g(u - .016, .008) * win(ly - .024, ly - .008, .003, p[:, 1])
side = ss(ey - .035, ey - .005, p[:, 1]) * (1 - ss(ear_z + .008, ear_z + .020, p[:, 2])) ; back = ss(ey - .085, ey - .06, p[:, 1]) * (1 - ss(ear_z - .028, ear_z - .016, p[:, 2]))
crown = ss(ey + .050, ey + .062, p[:, 1] - .012 * g(u - .05, .02) + 0 * u) * (1 - ss(ez - .012 , ez + .004, p[:, 2] + .35 * np.clip(u - .035, 0, 1) - .55 * np.clip(p[:, 1] - ey - .07, 0, .1)))
hair = np.clip(np.maximum.reduce([crown, side * (u > .05), back]), 0, 1) * (head > .6)
hair *= 1 - np.exp(-((p[:, 1] - ey + .008) / .036) ** 2 - ((p[:, 2] - ear_z) / .021) ** 2) * (u > .068)
red = head * (np.exp(-((p - [0, ey - .034, p[head > .9][:, 2].max() - .008]) ** 2).sum(1) / .017 ** 2) + .7 * np.exp(-((np.c_[u, p[:, 1:]] - [.045, ey - .034, ez + .005]) ** 2).sum(1) / .025 ** 2))
for s in 'LR':
    red += .8 * np.exp(-((p - J['lowerarm01.' + s][0]) ** 2).sum(1) / .045 ** 2) + .5 * np.exp(-((p - J['upperarm01.' + s][0] - [0, .04, 0]) ** 2).sum(1) / .07 ** 2) + .7 * np.exp(-((p - J['lowerleg01.' + s][0] - [0, 0, .05]) ** 2).sum(1) / .06 ** 2)
bruise = head * (np.exp(-((np.c_[u, p[:, 1:]] - [ex + .012, ey - .020, ez + .012]) ** 2).sum(1) / .020 ** 2) + .6 * np.exp(-((np.c_[u, p[:, 1:]] - [ex + .008, ey + .024, ez + .02]) ** 2).sum(1) / .013 ** 2)) + .6 * np.exp(-((np.c_[u, p[:, 1:]] - [.12, J['spine02'][0][1] + .05, .09]) ** 2).sum(1) / .06 ** 2)
vein = np.zeros(len(p))
for s in 'LR':
    vein += vg(body, [b + '.' + s for b in ('lowerarm01', 'lowerarm02')]) + .75 * vg(body, ['upperarm02.' + s, 'upperarm01.' + s]) * ss(-.3, .5, n[:, 2])
nose = head * np.exp(-((p - [0, ey - .036, p[head > .9][:, 2].max() - .006]) ** 2).sum(1) / .026 ** 2)
for k, a in dict(m_red=red, m_beard=beard, m_hair=hair, m_brow=brow, m_vein=np.clip(vein, 0, 1), m_face=np.clip(face, 0, 1), m_bruise=np.clip(bruise, 0, 1), m_nose=nose, m_head=head).items(): attr(body, k, np.clip(a, 0, 1.2))
log('corps', len(p))

# ---------- short : tire du collant, evase, puis simulation de tissu
waist = J['spine04'][0][1] + .018; knee = J['lowerleg01.L'][0][1]; hem = knee + (.245 if KICK else .105) * (1 if NAME == 'player' else 1.1); crotch = J['upperleg01.L'][0][1] - .075
TI = F['helper-tights']; sh = make('short', TI); arms = vg(sh, [b + s for s in ('.L', '.R') for b in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')]); kill(sh, arms > .2)
apply(sh, 'SUBSURF', levels=2, render_levels=2); cut(sh, waist, False); cut(sh, hem, True)
# un vrai short enjambe les creux : au-dessus de l'entrejambe, chaque tranche suit son enveloppe convexe
def bridge(q, lo, hi):
    from scipy.spatial import ConvexHull
    cz = q[q[:, 1] > crotch + .05][:, 2].mean(); ys = np.arange(crotch, waist + .012, .008); th = np.linspace(-np.pi, np.pi, 181); tab = []
    for y in ys:
        p = q[np.abs(q[:, 1] - y) < .011][:, [0, 2]] - [0, cz]
        if len(p) < 8: tab.append(tab[-1] if tab else np.full(181, .1)); continue
        e = ConvexHull(p).equations; D = np.stack([np.sin(th), np.cos(th)], 1) @ e[:, :2].T; tab.append(np.min(np.where(D > 1e-6, -e[:, 2] / np.maximum(D, 1e-6), 9), axis=1))
    tab = np.array(tab); an = np.arctan2(q[:, 0], q[:, 2] - cz); fy = np.clip((q[:, 1] - ys[0]) / .008, 0, len(ys) - 1.001); fa = np.clip((an + np.pi) / (2 * np.pi) * 180, 0, 179.999); i, j = fy.astype(int), fa.astype(int); u, v = fy - i, fa - j
    r = (tab[i, j] * (1 - u) + tab[i + 1, j] * u) * (1 - v) + (tab[i, j + 1] * (1 - u) + tab[i + 1, j + 1] * u) * v; w = ss(lo, hi, q[:, 1]); q = q.copy(); q[:, 0] += w * (r * np.sin(an) - q[:, 0]); q[:, 2] += w * (cz + r * np.cos(an) - q[:, 2]); return q
setco(sh, B(bridge(M(co(sh)), crotch + .01, crotch + .07)))
q, nq = M(co(sh)), M(nr(sh)); a = q.copy(); f = ss(0, 1, (waist - .045 - q[:, 1]) / (waist - .045 - hem))
for sg_, s in ((1, 'L'), (-1, 'R')):
    A, K = J['upperleg01.' + s][0], J['lowerleg01.' + s][0]; t = (A[1] - q[:, 1]) / (A[1] - K[1]); ax = A + np.clip(t, 0, 1)[:, None] * (K - A); r = q - ax; r[:, 1] = 0; m = (q[:, 0] * sg_ >= 0); d = unit(r)
    inn = ss(-.2, .8, -d[:, 0] * sg_); lowk = ss(crotch + .10, crotch - .01, q[:, 1]); a[m] += ((d * lowk[:, None] + unit(nq * [1, 0, 1]) * (1 - lowk[:, None])) * (.012 * ss(waist - .045, waist - .10, q[:, 1]) + .052 * f * (1 - .55 * inn))[:, None])[m]
a += nq * (.0025 + .0035 * ss(waist - .04, waist - .08, q[:, 1]))[:, None]; a[:, 0] = np.where((q[:, 1] < crotch + .005) & (np.abs(a[:, 0]) < .006), np.sign(q[:, 0] + 1e-9) * .006, a[:, 0]); setco(sh, B(a)); smooth(sh, .5, 2, (a[:, 1] < waist - .04).astype(float))
col = body.copy(); col.data = body.data.copy(); sc.collection.objects.link(col); sel(col); bpy.ops.object.modifier_add(type='COLLISION'); col.collision.thickness_outer = .003; col.collision.cloth_friction = 6
pin = sh.vertex_groups.new(name='pin'); z = M(co(sh))[:, 1]
for i in range(len(z)): pin.add([i], float(ss(waist - .062, waist - .040, z[i])), 'REPLACE')
sel(sh); bpy.ops.object.modifier_add(type='CLOTH'); cl = sh.modifiers[-1]; c = cl.settings; c.quality = 6; c.mass = .12; c.vertex_group_mass = 'pin'; c.pin_stiffness = 5; c.tension_stiffness = 12; c.compression_stiffness = 12; c.shear_stiffness = 4; c.bending_stiffness = .12; c.shrink_min = -.075; c.air_damping = 2
cl.collision_settings.distance_min = .004; cl.collision_settings.collision_quality = 3; cl.collision_settings.use_self_collision = False
NF = 34; cl.point_cache.frame_end = NF; sc.frame_end = NF
for i in range(1, NF + 1): sc.frame_set(i)
bpy.ops.object.modifier_apply(modifier=cl.name); bpy.data.objects.remove(col); sh.vertex_groups.remove(sh.vertex_groups['pin'])
z = M(co(sh)); smooth(sh, .4, 2, (z[:, 1] < waist - .05).astype(float)); z = M(co(sh)); band = ss(waist - .054, waist - .050, q[:, 1])
z += M(nr(sh)) * (.0045 * band)[:, None]; setco(sh, B(z))
attr(sh, 'g_band', q[:, 1] - waist); attr(sh, 'g_hem', q[:, 1] - hem); an = np.arctan2(q[:, 2] - J['upperleg01.L'][0][2], (np.abs(q[:, 0]) - .06)); attr(sh, 'g_side', np.angle(np.exp(1j * an))); attr(sh, '_LOOSE', f); attr(sh, 'g_mat', np.zeros(len(q)))
apply(sh, 'SOLIDIFY', thickness=.0016, offset=-1, use_rim=True, use_rim_only=True); log('short', len(sh.data.vertices))

# ---------- chaussures : meme base, semelle et lacets
parts = [sh]
for sg_, s in () if KICK else ((1, 'L'), (-1, 'R')):
    ank, kn = J['foot.' + s][0], J['lowerleg01.' + s][0]; topy = ank[1] + (kn[1] - ank[1]) * .46
    b = make('botte' + s, TI); x = M(co(b)); kill(b, (x[:, 0] * sg_ < .02) | (x[:, 1] > topy + .08)); apply(b, 'SUBSURF', levels=2, render_levels=2); cut(b, topy, False)
    x = M(co(b)); toe = ss(ank[2] + .055, ank[2] + .09, x[:, 2]); smooth(b, .6, 14, toe); smooth(b, .5, 3); x, nx = M(co(b)), M(nr(b))
    x = x + nx * (.0045 + .003 * toe)[:, None]; x[:, 1] = np.maximum(x[:, 1], .012); rim = ss(topy - .012, topy - .004, x[:, 1]); x += nx * (.0025 * rim)[:, None]; setco(b, B(x))
    fx = x[x[:, 1] < .055][:, [0, 2]]; H = []
    for k in np.arange(56) * 2 * math.pi / 56:
        d = np.array([math.cos(k), math.sin(k)]); H.append(fx[np.argmax(fx @ d)] + d * .0062)
    H = np.array(H)
    for _ in range(3): H = (np.roll(H, 1, 0) + H * 2 + np.roll(H, -1, 0)) / 4
    rings = [(.0, .97), (.003, 1.0), (.018, 1.0), (.026, .985), (.027, .93)]; V = []; Fs = []; cx = H.mean(0); nseg = len(H)
    for yy, sc_ in rings: lift = .004 * ss(ank[2] + .11, ank[2] + .17, H[:, 1]); r = cx + (H - cx) * sc_; V += [(r[i, 0], yy + lift[i], r[i, 1]) for i in range(nseg)]
    for k in range(len(rings) - 1):
        for i in range(nseg): a0, b0 = k * nseg + i, k * nseg + (i + 1) % nseg; Fs.append((a0, b0, b0 + nseg, a0 + nseg)[::-1])
    Fs.append(list(range(nseg))); so = raw('sem' + s, B(np.array(V)), Fs)
    tw = ss(ank[2] + .075, ank[2] + .115, np.array(V)[:, 2]); g1, g2 = so.vertex_groups.new(name='foot.' + s), so.vertex_groups.new(name='toe1-1.' + s)
    for i, w in enumerate(tw): g1.add([i], 1 - float(w), 'REPLACE'); g2.add([i], float(w), 'REPLACE')
    attr(so, 'g_mat', np.full(len(V), 2.)); attr(b, 'g_mat', np.full(len(x), 1.)); attr(b, 'g_toe', toe); attr(b, 'g_rim', rim)
    bv = BVHTree.FromPolygons([tuple(k) for k in x], [k.vertices[:] for k in b.data.polygons]); rows = []
    for k in np.linspace(0, 1, 11):                         # oeillets, du cou-de-pied vers le tibia
        if k < .3: o = np.array([0, ank[1] + .09, ank[2] + .098 - k / .3 * .055]); d = (0, -1, 0)
        else: o = np.array([0, ank[1] + .035 + (k - .3) / .7 * (topy - ank[1] - .055), ank[2] + .3]); d = (0, 0, -1)
        cxk = np.interp(o[1] if k >= .3 else ank[1], [ank[1], kn[1]], [ank[0], kn[0]]) + (.004 * sg_); L = []
        for sx in (-.013, .013):
            hit = bv.ray_cast(Vector((cxk + sx, o[1], o[2])), Vector(d)); L.append(None if hit[0] is None else np.array(hit[0]) + np.array(hit[1]) * .0022)
        if all(i is not None for i in L): rows.append(L)
    LV, LF = [], []
    def addt(P, r):
        V_, F_ = geo.tube(P, r); o = len(LV); LV.extend(V_); LF.extend([tuple(i + o for i in f) for f in F_])
    for i in range(len(rows) - 1):
        for a0, b0 in ((rows[i][0], rows[i + 1][1]), (rows[i][1], rows[i + 1][0])): mid = (a0 + b0) / 2; ct = unit(mid - np.array([ank[0], mid[1], ank[2]])); addt([a0, (a0 + mid) / 2 + ct * .0016, mid + ct * (.0030 if i % 2 else .0016), (b0 + mid) / 2 + ct * .0016, b0], .0015)
    if rows:
        k0 = (rows[-1][0] + rows[-1][1]) / 2 + np.array([0, .002, .004])
        for dx in (-1, 1): addt([k0, k0 + [dx * .012, .008, .006], k0 + [dx * .026, .002, .004], k0 + [dx * .020, -.010, .005], k0 + [dx * .004, -.003, .004]], .0014); addt([k0, k0 + [dx * .008, -.014, .004], k0 + [dx * .013, -.032, .001]], .0014)
    la = raw('lacet' + s, B(np.array(LV)), LF); attr(la, 'g_mat', np.full(len(LV), 3.)); tree = BVHTree.FromPolygons([tuple(k) for k in x], [k.vertices[:] for k in b.data.polygons])
    bw = [{q_.group: q_.weight for q_ in vx.groups} for vx in b.data.vertices]
    for i, P in enumerate(LV):
        fi = tree.find_nearest(Vector(P))[2]; vi = b.data.polygons[fi].vertices[0]
        for gi, w in bw[vi].items():
            nm = b.vertex_groups[gi].name; (la.vertex_groups.get(nm) or la.vertex_groups.new(name=nm)).add([i], w, 'REPLACE')
    apply(b, 'SOLIDIFY', thickness=.003, offset=-1, use_rim=True, use_rim_only=True); parts += [b, so, la]
log('chaussures')

# ---------- gants
GV, GF, GT = geo.glove(.2); BACK = {}
for sg_, s, c_ in ((1, 'L', 'l'), (-1, 'R', 'r')):
    wr = J['wrist.' + s][0]; ax = unit(wr - J['lowerarm01.' + s][0]); thumb = jt(f'joint-{c_}-finger-2-1') - jt(f'joint-{c_}-finger-5-1'); lat = unit(thumb - ax * (thumb @ ax)); bk = np.cross(ax, lat); mid = jt(f'joint-{c_}-finger-3-1'); palm_n = jt(f'joint-{c_}-finger-3-3') - mid
    if bk @ palm_n > 0: bk = -bk                              # le dos est a l'oppose des doigts replies
    BACK[s] = list(map(float, bk)); sc_ = (1.0 if NAME == 'player' else 1.05) * (.90 if KICK else 1); P = wr + (GV[:, :1] * ax + GV[:, 1:2] * lat + GV[:, 2:] * bk) * sc_; det = np.linalg.det(np.stack([ax, lat, bk])); gl = raw('gant' + s, B(P), (GF if det > 0 else GF[:, ::-1]).tolist(), 'wrist.' + s)
    attr(gl, 'g_mat', np.where(GT == 1, 5., np.where(GT == 2, 6., np.where(GT == 3, 7., 4.)))); attr(gl, 'g_d', GV[:, 0]); attr(gl, 'g_t', GV[:, 2]); apply(gl, 'DECIMATE', ratio=13000 / len(GF)); parts.append(gl)
log('gants')

# ---------- faces cachees
x = M(co(body)); dead = np.zeros(len(x), bool)
for s in 'LR':
    wr = J['wrist.' + s][0]; ax = unit(wr - J['lowerarm01.' + s][0]); dead |= (((x - wr) @ ax) > -.012) & (np.linalg.norm(x - wr, axis=1) < .3)
    topy = J['foot.' + s][0][1] + (J['lowerleg01.' + s][0][1] - J['foot.' + s][0][1]) * .46; dead |= (x[:, 1] < topy - .035) & (not KICK)
dead |= (x[:, 1] < waist - .06) & (x[:, 1] > hem + .13) & (arm < .3); kill(body, dead)

# ---------- yeux
eyes = []
for s, c_ in (('L', 'l'), ('R', 'r')):
    ids = sorted({c[0] for f in F[f'helper-{c_}-eye'] for c in f}); P = v[ids]; ce = (P.min(0) + P.max(0)) / 2; R = (P[:, 0].max() - P[:, 0].min()) / 2 * .985; N1, N2 = 28, 40; V, UV_, Fs = [], [], []
    for i in range(N1 + 1):
        ph = math.pi * i / N1
        for j in range(N2):
            a = 2 * math.pi * j / N2; bulge = 1 + .055 * math.exp(-(ph / .36) ** 2); V.append(ce + R * bulge * np.array([math.sin(ph) * math.cos(a), math.sin(ph) * math.sin(a), math.cos(ph)])); UV_.append((.5 + .5 * ph / math.pi * math.cos(a), .5 + .5 * ph / math.pi * math.sin(a)))
    for i in range(N1):
        for j in range(N2): k, l = i * N2 + j, i * N2 + (j + 1) % N2; Fs.append((k, k + N2, l + N2, l))
    e = raw('oeil' + s, B(np.array(V)), Fs, 'eye.' + s); l = e.data.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.array([UV_[i] for f in Fs for i in f]).ravel()); eyes.append(e)

# ---------- poils
rng = np.random.default_rng(7); x, nx = M(co(body)), M(nr(body)); tri = np.array([t.vertices[:] for t in (body.data.calc_loop_triangles() or body.data.loop_triangles)]); ga = lambda k: np.array([d.value for d in body.data.attributes[k].data]); HS = []
crownc = np.array([0, x[:, 1].max(), ez - .10])
def comb(P):                                               # du sommet vers l'avant et les cotes
    d = P - crownc; o = np.c_[d[:, 0] * .6, -.35 - 0 * d[:, 0], d[:, 2] * .3 + .06]; o[:, 2] += .5 * ss(ey + .07, ey + .09, P[:, 1]); return unit(o)
if NAME == 'player':
    topl = lambda P: np.interp(P[:, 1] - ey, [-.03, .02, .055, .085], [.003, .005, .010, .020])
    HS.append(geo.strands(rng, x, nx, tri, ga('m_hair'), 21000, topl, .00042, comb, lambda P: np.interp(P[:, 1] - ey, [0, .06, .09], [.35, .5, .72]), 2, .28))
    HS.append(geo.strands(rng, x, nx, tri, ga('m_beard') * .5, 5000, lambda P: np.full(len(P), .0022), .00016, lambda P: np.tile([0, -1., .2], (len(P), 1)), lambda P: np.full(len(P), .5), 1, .3))
else:
    HS.append(geo.strands(rng, x, nx, tri, ga('m_beard'), 15000, lambda P: np.interp(ly - P[:, 1], [-.03, .01, .04], [.0035, .0065, .0110]), .00034, lambda P: np.c_[P[:, 0] * 2, np.full(len(P), -1.), np.full(len(P), .25)], lambda P: np.full(len(P), .55), 2, .55))
def browdir(P): o = np.c_[np.sign(P[:, 0]) * (.55 + 14 * (np.abs(P[:, 0]) - ex + .02)), 1.0 - 34 * np.clip(np.abs(P[:, 0]) - ex + .02, 0, 1), 0 * P[:, 0]]; return unit(o)
HS.append(geo.strands(rng, x, nx, tri, ga('m_brow'), 1500, lambda P: np.full(len(P), .0072), .00026, browdir, lambda P: np.full(len(P), .22), 2, .16))
LV, LN, LT, LS = [], [], [], []                              # cils : le long des bandes prevues par MakeHuman
for c_ in 'lr':
    for grp, sgn, Lc in ((f'helper-{c_}-eyelashes-1', 1, .008), (f'helper-{c_}-eyelashes-2', -1, .005)):
        ids = sorted({c[0] for f in F[grp] for c in f}); P = v[ids]; ce = E[c_]; near = P[np.linalg.norm(P - ce, axis=1) < np.median(np.linalg.norm(P - ce, axis=1))]; near = near[np.argsort(near[:, 0])]
        if len(near) < 3: continue
        s_ = np.linspace(0, len(near) - 1, 70); Q = np.stack([np.interp(s_, range(len(near)), near[:, i]) for i in range(3)], 1) + rng.normal(0, .0002, (70, 3)); sg_ = 1 if c_ == 'l' else -1
        ymean = Q[:, 1].mean(); sgn = 1 if ymean > ce[1] else -1; Lc = .0085 if sgn > 0 else .0048
        for P0 in Q:
            d = unit(np.array([(P0[0] - ce[0]) * 28, .55 * sgn, .9])); m_ = P0 + d * Lc * .55; e_ = P0 + d * Lc + np.array([0, .0026 * sgn, 0]); si = np.array([.00016, 0, 0]); o = len(LV); LV += [P0 - si, P0 + si, m_ - si * .7, m_ + si * .7, e_]; LN += [[0, .3, 1]] * 5; LT += [(o, o + 1, o + 3), (o, o + 3, o + 2), (o + 2, o + 3, o + 4)]; LS += [.35] * 5
HS.append((np.array(LV), unit(np.array(LN)), np.array(LT), np.array(LS)))
o = 0; PV, PN, PT, PS = [], [], [], []
for V, N, T, Sh in HS: PV.append(V); PN.append(N); PT.append(T + o); PS.append(Sh); o += len(V)
PV, PN, PT, PS = map(np.concatenate, (PV, PN, PT, PS)); hr = raw('poils', B(PV), PT.tolist()); attr(hr, '_SHADE', PS); np.save(f'{OUT}/{TENUE}_hn.npy', PN)
hd = hr.vertex_groups.new(name='head'); jk = hr.vertex_groups.new(name='jaw'); jwv = ga  # la barbe suit la machoire
tr = BVHTree.FromPolygons([tuple(k) for k in x], [k.vertices[:] for k in body.data.polygons]); jv = vg(body, ['jaw']); 
for i in range(0, len(PV)):
    if PV[i, 1] < ly + .02 and PV[i, 2] > ear_z:
        fi = tr.find_nearest(Vector(PV[i]))[2]; w = float(jv[body.data.polygons[fi].vertices[0]]); jk.add([i], w, 'REPLACE'); hd.add([i], 1 - w, 'REPLACE')
    else: hd.add([i], 1, 'REPLACE')
hr.data.normals_split_custom_set_from_vertices([tuple(k) for k in B(PN)]); log('poils', len(PT))

# ---------- equipement en un seul maillage, une seule texture
bpy.ops.object.select_all(action='DESELECT')
for q_ in parts: q_.select_set(True)
bpy.context.view_layer.objects.active = sh; bpy.ops.object.join(); gear = sh; gear.name = 'tenue'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0025); bpy.ops.object.mode_set(mode='OBJECT')
if 'UVMap' not in gear.data.uv_layers: gear.data.uv_layers[0].name = 'UVMap'
log('tenue', len(gear.data.polygons))

# ---------- armature
ad = bpy.data.armatures.new('sq'); ar = bpy.data.objects.new('squelette', ad); sc.collection.objects.link(ar); sel(ar); bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for k in KEEP:
    a, c, _ = J[k]; e = ad.edit_bones.new(k); e.head = B(a[None])[0]; e.tail = B(c[None])[0]; eb[k] = e
    if e.length < .004: e.tail = e.head + Vector((0, 0, .02))
for k in KEEP:
    q_ = par[k]
    if q_: eb[k].parent = eb[up(q_)]
bpy.ops.object.mode_set(mode='OBJECT')
for o_ in [body, gear, hr] + eyes:
    for q_ in list(o_.vertex_groups):
        if q_.name.startswith('_'): o_.vertex_groups.remove(q_)
    sel(o_); bpy.ops.object.vertex_group_limit_total(limit=4) if len(o_.vertex_groups) > 1 else None; bpy.ops.object.vertex_group_normalize_all(lock_active=False) if len(o_.vertex_groups) > 1 else None
    m = o_.modifiers.new('sq', 'ARMATURE'); m.object = ar; o_.parent = ar
skin.materials(NAME, body, gear, hr, eyes, os.environ['MPFB_TEX'], OUT, TENUE)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{TENUE}.blend'); log('enregistre')
json.dump({'height': float(x[:, 1].max()), 'eye': list(map(float, E['l'])), 'back': BACK, 'parent': {k: (up(par[k]) if par[k] else None) for k in KEEP}, 'waist': float(waist), 'joints': {k: [list(map(float, J[k][0])), list(map(float, J[k][1]))] for k in KEEP}}, open(f'{OUT}/{TENUE}.json', 'w'))
