"""Poly Haven modellerini telefona uygun hale getirir: dokular 512 px WebP, tek GLB.
    python blender/props.py"""
import bpy, os, glob, sys

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HAM = os.path.join(KOK, 'ham')
OUT = os.path.join(KOK, 'assets')
LISTE = {  # id: (çıktı adı, doku boyu)
    'cardboard_box_01': ('koli', 512),
    'hand_truck': ('elarabasi', 512),
    'WetFloorSign_01': ('islakzemin', 256),
    'korean_fire_extinguisher_01': ('yangin', 256),
    'plastic_crate_03': ('kasa', 512),
    'mounted_fluorescent_lights': ('lamba', 256),
    'metal_trash_can': ('cop', 256),
    'wall_clock': ('saat', 256),
    'metal_office_desk': ('buro', 512),
    'Barrel_01': ('varil', 256),
    'industrial_storage_cart': ('arabа', 512),
}
HEDEF = {'koli': 900, 'kasa': 2500, 'lamba': 1200, 'araba': 3500, 'cop': 2500, 'elarabasi': 3500,
         'yangin': 1800, 'saat': 1200, 'buro': 3000}

for pid, (ad, boy) in LISTE.items():
    ad = ad.replace('а', 'a')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f = glob.glob(os.path.join(HAM, pid, '*.gltf'))[0]
    bpy.ops.import_scene.gltf(filepath=f)
    for im in bpy.data.images:
        if im.size[0] > boy:
            im.scale(boy, boy)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    top = sum(len(o.data.polygons) for o in meshes) * 2
    if ad in HEDEF and top > HEDEF[ad]:
        oran = HEDEF[ad] / top
        for o in meshes:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = oran
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, ad + '.glb'), export_format='GLB',
                              export_image_format='WEBP', export_image_quality=80, use_selection=True)
    print('yazıldı', ad, os.path.getsize(os.path.join(OUT, ad + '.glb')) // 1024, 'KB')
