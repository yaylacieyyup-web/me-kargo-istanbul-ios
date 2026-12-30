import bpy, sys
fbx = sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
for o in bpy.data.objects:
    print(o.type, o.name, tuple(round(v,3) for v in o.scale), tuple(round(v,2) for v in o.rotation_euler), o.parent.name if o.parent else None, (len(o.data.polygons) if o.type=='MESH' else ''), [m.name for m in getattr(o.data,'materials',[])] if o.type=='MESH' else '')
for m in bpy.data.materials:
    imgs=[n.image.name+' '+str(n.image.size[:]) for n in (m.node_tree.nodes if m.node_tree else []) if n.type=='TEX_IMAGE' and n.image]
    print('MAT', m.name, imgs)
arm=[o for o in bpy.data.objects if o.type=='ARMATURE']
if arm:
    b=arm[0].data.bones; print('bones', len(b), [x.name for x in b][:70])
for a in bpy.data.actions: print('ACT', a.name, a.frame_range[:])
