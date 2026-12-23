"""Matieres procedurales (peau, tenue, yeux, poils) en noeuds Cycles, et cuisson en textures."""
import bpy, math, numpy as np
class X:                                                     # petite algebre sur les noeuds
    t = None
    def __init__(s, k): s.k = k
    @staticmethod
    def w(a): return a.k if isinstance(a, X) else a
    @classmethod
    def m(c, op, *a, clamp=False):
        n = c.t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, x in enumerate(a):
            x = c.w(x)
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: c.t.links.new(x, n.inputs[i])
        return X(n.outputs[0])
    def __add__(s, o): return X.m('ADD', s, o)
    __radd__ = __add__
    def __sub__(s, o): return X.m('SUBTRACT', s, o)
    def __rsub__(s, o): return X.m('SUBTRACT', o, s)
    def __mul__(s, o): return X.m('MULTIPLY', s, o)
    __rmul__ = __mul__
    def __truediv__(s, o): return X.m('DIVIDE', s, o)
    def sat(s): return X.m('ADD', s, 0, clamp=True)
    def abs(s): return X.m('ABSOLUTE', s)
    def pow(s, e): return X.m('POWER', s, e)
    def ss(s, a, b):
        n = X.t.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; X.t.links.new(s.k, n.inputs[0]); n.inputs[1].default_value = a; n.inputs[2].default_value = b; return X(n.outputs[0])
def attr(n): a = X.t.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; return X(a.outputs['Fac'])
def pos(scale=(1, 1, 1)):
    g = X.t.nodes.new('ShaderNodeNewGeometry')
    if scale == (1, 1, 1): return g.outputs['Position']
    m = X.t.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY'; X.t.links.new(g.outputs['Position'], m.inputs[0]); m.inputs[1].default_value = scale; return m.outputs[0]
def noise(sc, det=3, rough=.55, p=None, dist=0.):
    n = X.t.nodes.new('ShaderNodeTexNoise'); X.t.links.new(p or pos(), n.inputs['Vector']); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist; return X(n.outputs[0])
def voro(sc, feat='F1', p=None, rnd=1.):
    n = X.t.nodes.new('ShaderNodeTexVoronoi'); n.feature = feat; X.t.links.new(p or pos(), n.inputs['Vector']); n.inputs['Scale'].default_value = sc; n.inputs['Randomness'].default_value = rnd; return X(n.outputs['Distance'])
def tex(path):
    n = X.t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True); n.image.colorspace_settings.name = 'Non-Color'; return X(n.outputs['Color'])
def ao(d, local=False, inside=False):
    n = X.t.nodes.new('ShaderNodeAmbientOcclusion'); n.inputs['Distance'].default_value = d; n.samples = 12; n.only_local = local; n.inside = inside; return X(n.outputs['AO'])
def mix(a, b, f, mode='MIX'):
    n = X.t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.inputs[0].default_value = 1
    if isinstance(f, X): X.t.links.new(f.k, n.inputs[0])
    else: n.inputs[0].default_value = f
    for i, c in ((6, a), (7, b)):
        if isinstance(c, X): X.t.links.new(c.k, n.inputs[i])
        else: n.inputs[i].default_value = (*c, 1)
    return X(n.outputs[2])
def start(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; X.t = m.node_tree; return m
def finish(m, col, rough, height, occ, third, dist=.001, metal=0., coat=0.):
    """Range les sorties pour la cuisson : couleur, AO/rugosite/canal libre, relief."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; L = nt.links.new
    L(col.k, b.inputs['Base Color']); L(X.w(rough), b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0; b.inputs['Coat Weight'].default_value = coat
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = 1; bp.inputs['Strength'].default_value = 1; L(height.k, bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    e = nt.nodes.new('ShaderNodeEmission'); e.name = 'E_col'; L(col.k, e.inputs[0]); c = nt.nodes.new('ShaderNodeCombineColor'); f = nt.nodes.new('ShaderNodeEmission'); f.name = 'E_orm'; L(c.outputs[0], f.inputs[0])
    for i, s in enumerate((occ, rough, third)):
        if isinstance(s, X): L(s.k, c.inputs[i])
        else: c.inputs[i].default_value = s
SK = {'player': dict(base=(.470, .262, .172), dark=(.330, .160, .100), red=(.50, .165, .115), lip=(.36, .135, .110), hair=(.028, .016, .010), beard=.42, brow=.75),
      'rival': dict(base=(.150, .074, .043), dark=(.080, .037, .022), red=(.185, .066, .042), lip=(.150, .058, .046), hair=(.008, .006, .005), beard=.70, brow=.7)}
GEAR = {'player': dict(main=(.012, .035, .20), trim=(.62, .59, .52), glove=(.012, .040, .26), gtrim=(.62, .59, .52), boot=(.62, .61, .57), btrim=(.012, .035, .20), lace=(.02, .05, .25)),
        'rival': dict(main=(.32, .008, .012), trim=(.010, .010, .012), glove=(.36, .010, .012), gtrim=(.012, .012, .014), boot=(.012, .012, .014), btrim=(.32, .008, .012), lace=(.75, .72, .66))}
GEAR['player_kick'] = dict(GEAR['player'], main=(.010, .012, .018), trim=(.020, .110, .58))
GEAR['rival_kick'] = dict(GEAR['rival'], main=(.34, .010, .014), trim=(.60, .40, .10))
def materials(name, body, gear, hr, eyes, T, OUT, tenue=None):
    c = SK[name]; m = start('peau')
    red, beard, hair, brow, vein, face, br, nose, hd = [attr('m_' + k) for k in 'red beard hair brow vein face bruise nose head'.split()]
    lip = tex(T + '/mpfb_lips.jpg'); areo = tex(T + '/mpfb_aureolae.jpg'); lid = tex(T + '/mpfb_eyelids.jpg'); ear = tex(T + '/mpfb_ears.jpg')
    col = mix(c['base'], c['dark'], (noise(7, 4) - .38) * .9); col = mix(col, c['red'], ((noise(26, 5, .6) - .47) * 1.5).sat() * .55); col = mix(col, c['red'], (red * .55 + ear * .35 + lid * .25).sat())
    col = mix(col, tuple(x * .62 for x in c['base']), voro(95).ss(.16, .05) * noise(16, 2).ss(.56, .70) * .6)                                 # taches
    col = mix(col, (.045, .020, .012), voro(19).ss(.062, .036) * noise(5, 1).ss(.52, .6))                                                       # grains de beaute
    ridge = (1 - (noise(17, 2, .5, dist=.6) - .5).abs() * 13).sat(); ridge2 = (1 - (noise(30, 1, .5, dist=.4) - .5).abs() * 11).sat(); vn = (ridge * .9 + ridge2 * .45) * vein * noise(6, 1).ss(.40, .60)
    col = mix(col, tuple(a * b for a, b in zip(c['base'], (.70, .84, 1.02))), vn * .30)
    fol = voro(1150, rnd=.9).ss(.50, .22); fol2 = noise(700, 2)
    col = mix(col, tuple(.55 * a + .45 * b for a, b in zip(c['hair'], (c['base'][0] * .28, c['base'][1] * .32, c['base'][2] * .42))), beard * c['beard'] * (.50 + fol * .5))
    col = mix(col, c['hair'], (hair * (.70 + fol2 * .35)).sat() * (.93 if name == 'player' else .50)); col = mix(col, c['hair'], (brow * c['brow'] * (.35 + fol2)).sat())
    lipn = noise(900, 3, .6, pos((1, 1, .22))); col = mix(col, c['lip'], lip * (.62 + lipn * .5)); col = mix(col, tuple(a * .45 for a in c['lip']), areo * .75)
    cav = ao(.012, True); wide = ao(.10); col = mix(col, tuple(a * b for a, b in zip(c['dark'], (.62, .42, .38))), (1 - cav) * .85)
    pores = voro(1000, rnd=1.) ; skn = noise(420, 4, .62); wr = noise(150, 5, .6, pos((1, 1, 2.2)))
    ht = (pores.ss(0, .55) * (.00007 + .00016 * nose + .00009 * face)) + skn * .00032 + wr * .00055 + vn.ss(.15, .9) * .00105 + lipn * lip * .0006 + fol * beard * .00012 + noise(46, 3) * .0011
    ro = .50 + (skn - .5) * .30 + (wr - .5) * .15 - nose * .13 - lip * .12 - .05 * face + beard * .08 + hair * .22 - (noise(9, 3) - .5) * .22
    finish(m, col, ro.sat(), ht, (cav * .45 + wide * .55), br); body.data.materials.clear(); body.data.materials.append(m)

    q = GEAR[tenue or name]; m = start('tenue'); k = attr('g_mat'); is_ = lambda i: X.m('COMPARE', k, float(i), .45)
    band, hem, side, toe, rim, gd, gt = [attr('g_' + s) for s in 'band hem side toe rim d t'.split()]
    band = band.ss(-.0500, -.0488); hem = hem.ss(.0162, .0150); side = 1 - side.abs() * 2.6
    P = pos(); sep = X.t.nodes.new('ShaderNodeSeparateXYZ'); X.t.links.new(P, sep.inputs[0]); z = X(sep.outputs[2]); px = X(sep.outputs[0])
    weave = X.m('SINE', z * 2600) * X.m('SINE', px * 2600); leather = voro(430, 'DISTANCE_TO_EDGE').ss(0, .16); crease = noise(38, 5, .62, dist=.8); fine = noise(900, 2)
    st = side.ss(.30, .32); st2 = side.ss(.50, .52) * (1 - side.ss(.72, .74)); tr = (st + hem.ss(.4, .6) + band).sat()
    cloth = mix(q['main'], q['trim'], tr); cloth = mix(cloth, q['main'], (st2 * (1 - band)).sat()); cloth = mix(cloth, tuple(x * .55 for x in q['main']), (noise(5, 3) - .45).sat() * .9)
    bt = mix(q['boot'], q['btrim'], rim.sat()); hstripe = X.m('SINE', z * 95).ss(.72, .80); bt = mix(bt, q['btrim'], (hstripe * z.ss(.135, .137)).sat())
    sole = mix((.70, .66, .58), (.42, .36, .28), noise(30, 4).ss(.45, .75))
    gm = mix(q['glove'], tuple(x * .5 for x in q['glove']), crease.ss(.48, .74) * .6); gm = mix(gm, tuple(min(1, x * 1.3 + .03) for x in q['glove']), leather.ss(1, 0) * .12)
    strap = mix(q['gtrim'], tuple(x * .7 for x in q['gtrim']), noise(60, 3).ss(.5, .8) * .4)
    col = mix(cloth, bt, is_(1)); col = mix(col, sole, is_(2)); col = mix(col, q['lace'], is_(3)); col = mix(col, gm, is_(4)); col = mix(col, strap, is_(5)); col = mix(col, tuple(x * .55 for x in q['gtrim']), is_(6)); col = mix(col, (.05, .045, .04), is_(7))
    cav = ao(.012); wide = ao(.09); dirt = noise(24, 5, .65).ss(.55, .8); col = mix(col, (.02, .015, .012), (1 - cav).sat() * .55); col = mix(col, (.10, .085, .07), dirt * .22 * (is_(1) + is_(2)).sat())
    ht = is_(0) * (weave * .00004 + noise(70, 4) * .0012 + band * X.m('SINE', z * 1700) * .00035) + is_(4) * (leather * .00016 + crease * .0011 + fine * .00008) + (is_(5) + is_(6)) * (X.m('SINE', px * 2200 + z * 2200) * .00012 + fine * .0002) + is_(1) * (leather * .00014 + crease * .0011 + hstripe * z.ss(.135, .137) * .0005) + is_(3) * X.m('SINE', z * 5000) * .0002 + is_(2) * (X.m('SINE', z * 1500) * .0004 + fine * .0003)
    ro = is_(0) * (.36 + (noise(60, 3) - .5) * .25 + tr * .08) + is_(1) * (.42 + (crease - .5) * .5) + is_(2) * .75 + is_(3) * .85 + is_(4) * (.27 + (crease - .45) * .55 + leather.ss(1, 0) * .12) + is_(5) * .62 + is_(6) * .55 + is_(7) * .9
    finish(m, col, ro.sat(), ht, (cav * .4 + wide * .6), is_(0)); gear.data.materials.clear(); gear.data.materials.append(m)

    m = start('poils'); sh = attr('_SHADE'); b = m.node_tree.nodes['Principled BSDF']; X.t.links.new(mix((0, 0, 0), tuple(min(1, x * 2.2) for x in c['hair']), (sh * .75).sat()).k, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; hr.data.materials.clear(); hr.data.materials.append(m)
    im = eye_tex(name); I = bpy.data.images.new('oeil', 512, 512); I.pixels.foreach_set(np.c_[im.reshape(-1, 3), np.ones(512 * 512)].astype(np.float32).ravel()); I.pack(); m = start('oeil'); t = X.t.nodes.new('ShaderNodeTexImage'); t.image = I; b = m.node_tree.nodes['Principled BSDF']; X.t.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .06
    from PIL import Image
    Image.fromarray((np.clip(im[::-1], 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{tenue or name}_oeil.png')
    for e in eyes: e.data.materials.clear(); e.data.materials.append(m)
def eye_tex(name, N=512):
    """Iris vu de face : fibres radiales, limbe sombre, veines du blanc. sRGB."""
    rng = np.random.default_rng(3); y, x = np.mgrid[0:N, 0:N] / N - .5; r = np.hypot(x, y) * 2; a = np.arctan2(y, x); R = .172; P = .062
    f = sum(np.sin(a * k + rng.uniform(0, 6.3) + 6 * r * rng.uniform(-1, 1)) * w for k, w in ((23, .5), (41, .4), (67, .35), (97, .3), (151, .2))); q = np.clip((r - P) / (R - P), 0, 1)
    i0, i1 = (np.array((.20, .33, .40)), np.array((.45, .42, .30))) if name == 'player' else (np.array((.13, .065, .03)), np.array((.26, .13, .05)))
    iris = (i0 * q[..., None] + i1 * (1 - q[..., None])) * (1 + .28 * f[..., None]) * (1 - .75 * np.clip((q - .72) / .28, 0, 1)[..., None] ** 1.5)
    vv = np.clip(np.sin(a * 9 + 5 * np.sin(r * 14 + a * 2)) - .93, 0, 1) * 14 * np.clip((r - .26) / .2, 0, 1); w = np.array((.80, .76, .72)) * (1 - .25 * np.clip((r - .22) / .3, 0, 1)[..., None]); w = w * (1 - vv[..., None] * np.array((.06, .32, .34)))
    s = lambda u, v, x: np.clip((x - u) / (v - u), 0, 1)[..., None]; c = iris + (w - iris) * s(R - .008, R + .010, r); return c * s(P - .006, P + .006, r)
