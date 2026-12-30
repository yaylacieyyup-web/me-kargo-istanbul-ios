# Rocketbox FBX → glb (küçültülmüş dokularla)
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
fbx, cikis, tex = a[0], a[1], a[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o, do_unlink=True)
for act in list(bpy.data.actions): bpy.data.actions.remove(act)
for o in bpy.data.objects:
    if o.type == 'ARMATURE': o.animation_data_clear()
for m in bpy.data.materials:
    on = m.name.split('_')[0]  # m011
    parca = m.name.split('_', 1)[1] if '_' in m.name else m.name
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bs.outputs[0], out.inputs[0])
    bs.inputs['Roughness'].default_value = 0.85
    if 'Specular IOR Level' in bs.inputs: bs.inputs['Specular IOR Level'].default_value = 0.2
    yol = None
    for uz in ['.jpg', '.png']:
        f = os.path.join(tex, f'{on}_{parca}{uz}')
        if os.path.exists(f): yol = f
    if not yol: print('DOKU YOK', m.name); continue
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(yol)
    nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])
    if yol.endswith('.png'):
        nt.links.new(t.outputs['Alpha'], bs.inputs['Alpha'])
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
bpy.ops.export_scene.gltf(filepath=cikis, export_format='GLB', export_animations=False, export_skins=True, export_morph=False,
                          export_image_format='AUTO', export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False)
print('TAMAM', cikis)
