"""Cuit les matieres en textures : python bake.py player corps|tenue col|orm|nor"""
import os, sys, bpy, numpy as np, time
from PIL import Image
NAME, OBJ, KIND = sys.argv[1:4]; OUT = os.environ['OUT']; RES = int(os.environ.get('RES', 2048)); T0 = time.time()
bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{NAME}.blend'); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = int(os.environ.get('SPP', 4)); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TH', 2))
ob = bpy.data.objects[OBJ]; mt = ob.material_slots[0].material; nt = mt.node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
im = bpy.data.images.new('b', RES, RES, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; nt.nodes.active = n; n.select = True
if KIND != 'nor': nt.links.new(nt.nodes['E_' + KIND].outputs[0], out.inputs[0])
for o in bpy.data.objects: o.hide_render = KIND == 'nor' and o != ob
bpy.data.objects['poils'].hide_render = True
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; sc.render.bake.margin = 12 * RES // 2048
bpy.ops.object.bake(type='NORMAL' if KIND == 'nor' else 'EMIT')
a = np.empty(RES * RES * 4, np.float32); im.pixels.foreach_get(a); a = np.clip(a.reshape(RES, RES, 4)[::-1, :, :3], 0, 1)
if KIND == 'col': a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
rng = np.random.default_rng(0); a = np.clip(a * 255 + rng.random(a.shape), 0, 255).astype(np.uint8)
p = f'{OUT}/tex/{NAME}_{OBJ}_{KIND}.webp'; os.makedirs(OUT + '/tex', exist_ok=True); Image.fromarray(a).save(p, quality={'col': 88, 'orm': 82, 'nor': 90}[KIND], method=5); print(NAME, OBJ, KIND, os.path.getsize(p) // 1024, 'Ko', round(time.time() - T0), 's', flush=True)
