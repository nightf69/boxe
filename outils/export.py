"""Exporte la geometrie et le squelette, sans matiere : python export.py player"""
import os, sys, bpy
NAME = sys.argv[1]; OUT = os.environ['OUT']; bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{NAME}.blend')
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    for a in [a.name for a in o.data.attributes if a.name[:2] in ('m_', 'g_')]: o.data.attributes.remove(o.data.attributes[a])
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}_raw.glb', export_format='GLB', export_materials='NONE', export_texcoords=True, export_normals=True, export_skins=True, export_all_influences=False, export_animations=False, export_attributes=True, export_yup=True, export_apply=False)
