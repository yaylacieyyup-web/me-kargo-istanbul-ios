# Rocketbox animasyonlarını taban iskelete dünya uzayında aktar (bake), tek glb paketinde topla
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
taban, cikis, anims = a[0], a[1], a[2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=taban)
A = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
for o in list(bpy.data.objects):
    if o is not A: bpy.data.objects.remove(o, do_unlink=True)
for act in list(bpy.data.actions): bpy.data.actions.remove(act)
A.animation_data_clear()
A.name = 'Bip01'
YUZ = ('Eye', 'Jaw', 'Lip', 'Tongue', 'Mouth', 'Masseter', 'Caninus', 'Cheek', 'Eyebrow', 'Nose')
toplanan = []
for f in anims:
    ad = os.path.basename(f).split('.')[0]
    once = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f)
    yeni = [o for o in bpy.data.objects if o not in once]
    B = [o for o in yeni if o.type == 'ARMATURE'][0]
    act = B.animation_data.action
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    # nesne düzeyi kök hareketini sil, B'yi A ile aynı yere koy
    try:
        kanallar = act.layers[0].strips[0].channelbags[0].fcurves
    except Exception:
        kanallar = act.fcurves
    for fc in list(kanallar):
        if not fc.data_path.startswith('pose.bones'): kanallar.remove(fc)
    B.location = A.location; B.rotation_euler = A.rotation_euler; B.scale = A.scale
    for o in yeni:
        if o is not B: bpy.data.objects.remove(o, do_unlink=True)
    # A'ya kısıtlar
    for pb in A.pose.bones:
        if pb.name not in B.pose.bones or any(y in pb.name for y in YUZ): continue
        c = pb.constraints.new('COPY_ROTATION'); c.target = B; c.subtarget = pb.name
        if pb.name == 'Bip01 Pelvis':
            c2 = pb.constraints.new('COPY_LOCATION'); c2.target = B; c2.subtarget = pb.name
    bpy.context.view_layer.objects.active = A
    for o in bpy.context.selected_objects: o.select_set(False)
    A.select_set(True)
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.nla.bake(frame_start=f0, frame_end=f1, step=2, only_selected=True, visual_keying=True, clear_constraints=True, use_current_action=False, bake_types={'POSE'}, channel_types={'LOCATION', 'ROTATION'})
    bpy.ops.object.mode_set(mode='OBJECT')
    yeniAct = A.animation_data.action
    yeniAct.name = ad; yeniAct.use_fake_user = True
    A.animation_data.action = None
    toplanan.append((ad, yeniAct))
    bpy.data.objects.remove(B, do_unlink=True)
    bpy.data.actions.remove(act)
    print('ANIM', ad, f0, f1)
for ad, act in toplanan:
    tr = A.animation_data.nla_tracks.new(); tr.name = ad
    st = tr.strips.new(ad, int(act.frame_range[0]), act)
    try: st.action_slot = act.slots[0]
    except Exception as e: print('slot', e)
bpy.ops.export_scene.gltf(filepath=cikis, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_skins=True, export_morph=False, export_yup=True, export_force_sampling=True, export_optimize_animation_size=True,
                          export_anim_single_armature=True)
print('TAMAM', cikis, len(toplanan))
