"""M.E Kargo: İstanbul — Blender ile modellenen araçlar ve depo eşyaları.
    python blender/modeller.py
Çıktı: assets/kamyon.glb, minibus.glb, raf.glb, bant.glb, palet.glb"""
import bpy, bmesh, math, os

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
MATS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, hexc, rough=0.6, metal=0.0, emit=0.0, coat=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(hexc), 1)
        b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
    return m


def son(o, m, bevel=0.0, seg=2, smooth=False):
    if bevel:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = 1
        md.limit_method = 'ANGLE'
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='b')
    if m:
        o.data.materials.append(m)
    if smooth or bevel:
        for p in o.data.polygons:
            p.use_smooth = True
        try:
            bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
        except Exception:
            pass
    return o


def box(name, size, loc, m, bevel=0.0, seg=2, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return son(o, m, bevel, seg)


def cyl(name, r, depth, loc, m, rot=(0, 0, 0), verts=14, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object
    o.name = name
    return son(o, m, bevel, 2, True)


def profil(name, pts, width, m, bevel=0.0, y=0.0):
    """XZ düzleminde çokgen, Y yönünde width kalınlığında katı."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, y - width / 2, z)) for x, z in pts]
    f = bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=[f])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, width, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    return son(o, m, bevel, 3)


def text(name, s, size, loc, rot, m, extrude=0.008, font_bold=True):
    return None
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = s
    o.data.size = size
    o.data.extrude = extrude
    o.data.align_x = 'CENTER'
    o.data.align_y = 'CENTER'
    o.data.space_character = 1.05
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.object
    o.name = name
    o.data.materials.clear()
    o.data.materials.append(m)
    return o


def teker(name, loc, r=0.5, w=0.3, cift=False):
    lastik = mat('lastik', '#1a1a1a', 0.92)
    jant = mat('jant', '#c4c9d1', 0.3, 0.9)
    gobek = mat('gobek', '#2c2f34', 0.5, 0.6)
    s = 1 if loc[1] > 0 else -1
    bpy.ops.mesh.primitive_torus_add(major_radius=r - w * 0.35, minor_radius=w * 0.5, location=loc,
                                     rotation=(math.pi / 2, 0, 0), major_segments=16, minor_segments=6)
    t = bpy.context.object
    t.name = name
    t.scale = (1, 1, 0.75)
    bpy.ops.object.transform_apply(scale=True)
    son(t, lastik, smooth=True)
    cyl(name + '_jant', r * 0.62, w * 0.7, loc, jant, rot=(math.pi / 2, 0, 0), verts=14, bevel=0.02)
    cyl(name + '_gobek', r * 0.2, w * 0.74, (loc[0], loc[1] + s * 0.02, loc[2]), gobek, rot=(math.pi / 2, 0, 0), verts=12)
    for i in range(0):  # bijon delikleri
        a = i * math.pi / 3
        cyl(name + '_b%d' % i, 0.03, w * 0.76, (loc[0] + math.cos(a) * r * 0.36, loc[1], loc[2] + math.sin(a) * r * 0.36),
            gobek, rot=(math.pi / 2, 0, 0), verts=8)


def export(fn):
    # aynı malzemeli parçalar tek çizim çağrısı olsun diye hepsini birleştir
    ms = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.join()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB', use_selection=True,
                              export_apply=True)
    print('yazıldı', fn, os.path.getsize(os.path.join(OUT, fn)) // 1024, 'KB')


TUR = '#ff6b2c'
LACI = '#14203f'


def kamyon():
    """Kasası arkadan açık kargo kamyonu. +X ön, kasa arkası -X, zemin z=0.
    Kasa tabanı z=1.2, iç ölçü 7.0 x 2.4 x 2.5."""
    reset()
    boya = mat('kasa_boya', '#fbfaf7', 0.5)
    ic = mat('kasa_ic', '#d9dde3', 0.7)
    taban = mat('kasa_taban', '#b98a5a', 0.8)
    tur = mat('turuncu', TUR, 0.3, 0.0, coat=0.8)
    laci = mat('laci', LACI, 0.35, 0.0, coat=0.6)
    sasi = mat('sasi', '#24262a', 0.6, 0.4)
    krom = mat('krom', '#d9dde3', 0.15, 1.0)
    cam = mat('cam', '#1d2a36', 0.05, 0.2)
    far = mat('far', '#fff6d0', 0.1, 0, emit=2.0)
    stop = mat('stop', '#ff2a1a', 0.2, 0, emit=1.5)
    sinyal = mat('sinyal', '#ffa21a', 0.2, 0, emit=1.0)
    L, W, H, z0 = 7.0, 2.5, 2.6, 1.2
    t = 0.05
    # dış gövde paneli (yuvarlatılmış köşeler)
    box('kasa_tavan', (L, W, t), (0, 0, z0 + H), boya, 0.02)
    for s in (1, -1):
        box('kasa_yan', (L, t, H), (0, s * (W / 2), z0 + H / 2), boya, 0.015)
        box('ic_yan', (L - 0.1, 0.01, H - 0.12), (0, s * (W / 2 - 0.035), z0 + H / 2), ic)
        # yan ray kirişleri (iç)
        for z in (0.6, 1.4):
            box('ray', (L - 0.2, 0.04, 0.08), (0, s * (W / 2 - 0.06), z0 + z), ic)
    box('kasa_on', (t, W, H), (L / 2, 0, z0 + H / 2), boya, 0.015)
    box('kasa_taban', (L, W, 0.08), (0, 0, z0 - 0.04), taban)
    # köşe dikmeleri ve arka çerçeve
    for s in (1, -1):
        box('arka_dikme', (0.12, 0.14, H + 0.1), (-L / 2, s * (W / 2), z0 + H / 2), sasi, 0.02)
        box('on_dikme', (0.1, 0.1, H + 0.1), (L / 2, s * (W / 2), z0 + H / 2), boya, 0.02)
        box('alt_kiris', (L, 0.1, 0.16), (0, s * (W / 2), z0 - 0.08), sasi, 0.01)
    box('arka_ust', (0.18, W + 0.1, 0.3), (-L / 2, 0, z0 + H - 0.05), sasi, 0.02)  # sarma kapı kutusu
    box('arka_esik', (0.14, W, 0.12), (-L / 2, 0, z0 - 0.06), krom, 0.01)
    # tavan üstü kenar
    for s in (1, -1):
        box('tavan_kenar', (L, 0.06, 0.06), (0, s * W / 2, z0 + H + 0.02), boya, 0.02)
    # yan grafik: turuncu dalga şerit + lacivert alt şerit + yazı
    for s in (1, -1):
        y = s * (W / 2 + 0.03)
        rot = (math.pi / 2, 0, 0 if s > 0 else math.pi)
        box('serit_alt', (L - 0.3, 0.012, 0.3), (0, y, z0 + 0.28), laci)
        box('serit_tur', (L - 0.3, 0.012, 0.12), (0, y, z0 + 0.52), tur)
        text('yazi', 'M.E KARGO', 0.82, (-0.3, y + s * 0.005, z0 + 1.55), rot, tur, 0.015)
        text('alt_yazi', 'Türkiye’nin her yerine', 0.26, (-0.3, y + s * 0.005, z0 + 0.95), rot, laci, 0.006)
        # yan koruma (yandan dalma)
        box('koruma', (3.0, 0.05, 0.08), (0.2, s * 1.18, 0.65), sasi)
        box('koruma2', (3.0, 0.05, 0.08), (0.2, s * 1.18, 0.95), sasi)
        # yakıt tankı tek tarafta
    cyl('yakit', 0.3, 1.1, (L / 2 - 0.6, 1.05, 0.75), krom, rot=(0, math.pi / 2, 0))
    # arka stop lambaları ve tampon
    box('arka_tampon', (0.12, W - 0.1, 0.16), (-L / 2 - 0.05, 0, 0.62), sasi, 0.02)
    for s in (1, -1):
        box('stop', (0.05, 0.28, 0.12), (-L / 2 - 0.1, s * 1.0, 0.75), stop, 0.01)
        box('sinyal', (0.05, 0.1, 0.12), (-L / 2 - 0.1, s * 0.78, 0.75), sinyal, 0.01)
        box('camurluk', (0.5, 0.35, 0.04), (-L / 2 + 0.35, s * 1.05, 0.95), sasi)
    # şasi
    box('sasi', (L + 2.3, 1.0, 0.26), (1.05, 0, 0.82), sasi)
    # kabin: yan profil (ön camı eğimli)
    cx0 = L / 2 + 0.08
    pts = [(cx0, 0.55), (cx0 + 2.05, 0.55), (cx0 + 2.15, 0.75), (cx0 + 2.18, 1.65),
           (cx0 + 2.0, 2.75), (cx0 + 1.75, 3.15), (cx0 + 0.15, 3.2), (cx0, 3.1)]
    profil('kabin', pts, W, tur, 0.09)
    # kabin camları
    profil('on_cam', [(cx0 + 2.205, 1.95), (cx0 + 2.035, 2.75), (cx0 + 1.79, 3.08), (cx0 + 1.84, 3.08),
                       (cx0 + 2.09, 2.76), (cx0 + 2.255, 1.95)], W - 0.35, cam)
    for s in (1, -1):
        profil('yan_cam', [(cx0 + 0.95, 2.05), (cx0 + 1.95, 2.05), (cx0 + 1.95, 2.72), (cx0 + 1.72, 3.05), (cx0 + 0.95, 3.05)],
               0.02, cam, y=s * (W / 2 + 0.004))
        box('kapi_cizgi', (0.02, 0.01, 1.6), (cx0 + 0.9, s * (W / 2 + 0.006), 1.75), sasi)
        box('kapi_kol', (0.18, 0.04, 0.04), (cx0 + 1.05, s * (W / 2 + 0.02), 1.85), krom, 0.01)
        box('basamak', (0.5, 0.25, 0.05), (cx0 + 1.4, s * (W / 2 - 0.05), 0.5), krom)
        # ayna
        box('ayna_kol', (0.05, 0.35, 0.04), (cx0 + 2.0, s * (W / 2 + 0.17), 2.55), sasi)
        box('ayna', (0.08, 0.14, 0.42), (cx0 + 2.0, s * (W / 2 + 0.36), 2.45), sasi, 0.02)
        text('kapi_yazi', 'M.E', 0.32, (cx0 + 0.5, s * (W / 2 + 0.01), 1.95), (math.pi / 2, 0, 0 if s > 0 else math.pi), mat('beyaz', '#ffffff', 0.4), 0.006)
    # ızgara, farlar, tampon
    box('izgara', (0.04, 1.4, 0.6), (cx0 + 2.205, 0, 1.25), sasi, 0.01)
    for i in range(5):
        box('izgara_cubuk', (0.03, 1.36, 0.03), (cx0 + 2.23, 0, 1.03 + i * 0.11), krom)
    for s in (1, -1):
        box('far', (0.06, 0.38, 0.2), (cx0 + 2.19, s * 0.95, 1.2), far, 0.03)
        box('sis', (0.05, 0.16, 0.08), (cx0 + 2.22, s * 0.9, 0.65), far, 0.01)
    box('on_tampon', (0.22, W + 0.05, 0.34), (cx0 + 2.22, 0, 0.7), sasi, 0.05)
    box('plaka', (0.02, 0.52, 0.12), (cx0 + 2.34, 0, 0.7), mat('plaka', '#f2f2f2', 0.4))
    box('tavan_spoyler', (0.9, W - 0.1, 0.3), (cx0 + 0.6, 0, 3.32), tur, 0.08)
    # tekerlekler
    for x in (-L / 2 + 1.1, -L / 2 + 2.15):
        for s in (1, -1):
            teker('t', (x, s * 1.02, 0.52), 0.52, 0.32)
    for s in (1, -1):
        teker('t', (cx0 + 1.3, s * 1.02, 0.52), 0.52, 0.32)
        box('camurluk_on', (1.1, 0.3, 0.05), (cx0 + 1.3, s * 1.05, 1.08), sasi, 0.02)
    export('kamyon.glb')


def minibus():
    """M.E Kargo minibüsü (oyun ikonundaki gibi). +X ön."""
    reset()
    tur = mat('turuncu', TUR, 0.3, 0.0, coat=0.8)
    laci = mat('laci', LACI, 0.35, coat=0.5)
    cam = mat('cam', '#1d2a36', 0.05, 0.2)
    beyaz = mat('beyaz', '#ffffff', 0.4)
    sasi = mat('sasi', '#24262a', 0.6, 0.3)
    krom = mat('krom', '#d9dde3', 0.15, 1.0)
    far = mat('far', '#fff6d0', 0.1, 0, emit=2.0)
    stop = mat('stop', '#ff2a1a', 0.2, 0, emit=1.5)
    W = 2.0
    pts = [(-2.45, 0.35), (2.3, 0.35), (2.75, 0.55), (2.8, 1.05), (2.55, 1.35), (1.75, 2.15),
           (1.55, 2.5), (-2.35, 2.52), (-2.5, 2.35)]
    profil('govde', pts, W, tur, 0.14)
    profil('on_cam', [(2.58, 1.36), (1.79, 2.16), (1.6, 2.47), (1.66, 2.47), (1.85, 2.17), (2.63, 1.37)], W - 0.25, cam)
    for s in (1, -1):
        y = s * (W / 2 + 0.003)
        profil('yan_cam_on', [(0.95, 1.6), (1.85, 1.6), (1.62, 2.0), (1.5, 2.32), (0.95, 2.32)], 0.02, cam, y=y)
        profil('yan_cam_arka', [(-2.2, 1.65), (0.75, 1.65), (0.75, 2.3), (-2.2, 2.3)], 0.02, cam, y=y)
        box('serit', (4.9, 0.012, 0.2), (0.1, s * (W / 2 + 0.012), 0.72), laci)
        text('yazi', 'M.E KARGO', 0.5, (-0.7, s * (W / 2 + 0.02), 1.2), (math.pi / 2, 0, 0 if s > 0 else math.pi), beyaz, 0.012)
        box('ayna', (0.06, 0.12, 0.22), (1.75, s * (W / 2 + 0.15), 1.75), sasi, 0.02)
        box('kapi_cizgi', (0.015, 0.01, 1.7), (0.8, s * (W / 2 + 0.008), 1.4), sasi)
        box('kayar_ray', (2.6, 0.012, 0.03), (-0.6, s * (W / 2 + 0.008), 1.58), sasi)
    for s in (1, -1):
        box('far', (0.08, 0.34, 0.16), (2.74, s * 0.72, 1.0), far, 0.03)
        box('stop', (0.05, 0.12, 0.42), (-2.48, s * 0.88, 1.2), stop, 0.01)
    box('on_tampon', (0.2, W + 0.04, 0.26), (2.8, 0, 0.55), sasi, 0.05)
    box('arka_tampon', (0.2, W + 0.04, 0.24), (-2.5, 0, 0.5), sasi, 0.05)
    box('izgara', (0.04, 1.0, 0.22), (2.79, 0, 0.92), sasi, 0.01)
    text('arka_yazi', 'M.E', 0.45, (-2.51, 0, 1.6), (math.pi / 2, 0, -math.pi / 2), beyaz, 0.01)
    box('plaka', (0.02, 0.5, 0.11), (2.91, 0, 0.55), mat('plaka', '#f2f2f2', 0.4))
    box('tavan_bagaj', (2.2, 1.5, 0.05), (-0.8, 0, 2.62), krom)
    for x in (-1.8, 0.2):
        box('bagaj_ayak', (0.05, 1.5, 0.1), (x, 0, 2.56), krom)
    for x in (-1.55, 1.75):
        for s in (1, -1):
            teker('t', (x, s * 0.9, 0.38), 0.38, 0.26)
    export('minibus.glb')


def raf():
    """Palet rafı: 2.7 m en, 0.9 m derinlik, 3 kat. Önü -Y (oyunda dönülür)."""
    reset()
    dik = mat('raf_dikme', '#2463c9', 0.4, 0.5)
    kiris = mat('raf_kiris', TUR, 0.35, 0.4)
    tel = mat('raf_tel', '#9aa3ad', 0.4, 0.9)
    W, D, H = 2.7, 0.9, 2.6
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            box('dikme', (0.08, 0.06, H), (x, y, H / 2), dik, 0.008)
            box('ayak', (0.16, 0.14, 0.02), (x, y, 0.01), dik)
        for z in (0.35, 1.0, 1.65, 2.3):
            box('yatay', (0.035, D, 0.035), (x, 0, z), dik)
        for i, z in enumerate((0.35, 1.0, 1.65)):
            a = math.atan2(0.65, D)
            box('capraz', (0.03, math.hypot(D, 0.65), 0.03), (x, 0, z + 0.325), dik,
                rot=(a if i % 2 else -a, 0, 0))
    for z in (0.12, 0.92, 1.72):
        for y in (-D / 2, D / 2):
            box('kiris', (W, 0.05, 0.12), (0, y, z), kiris, 0.01)
        # tel ızgara raf zemini
        box('zemin', (W - 0.04, D, 0.012), (0, 0, z + 0.06), tel)
        for i in range(12):
            box('tel', (0.012, D, 0.025), (-W / 2 + 0.12 + i * 0.225, 0, z + 0.05), tel)
    export('raf.glb')


def bant():
    """Konveyör bant + tarayıcı kemer. Bant +X yönünde akar, 0..L arası; üst yüzey z=0.82."""
    reset()
    govde = mat('bant_govde', '#c9ced6', 0.35, 0.7)
    sari = mat('bant_sari', '#ffc21a', 0.4)
    kayis = mat('kayis', '#202226', 0.85)  # three.js bu malzemeye hareketli doku verir
    siyah = mat('siyah', '#15171a', 0.5, 0.3)
    yesil = mat('led', '#20e08a', 0.2, 0, emit=3.0)
    tur = mat('turuncu', TUR, 0.35)
    L, W, Z = 5.0, 0.8, 0.82
    # kayış (UV bant boyunca 0..1)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(L / 2, 0, Z))
    k = bpy.context.object
    k.name = 'kayis'
    k.scale = (L, W - 0.08, 1)
    bpy.ops.object.transform_apply(scale=True)
    k.data.materials.append(kayis)
    for s in (1, -1):
        box('yan', (L + 0.1, 0.05, 0.18), (L / 2, s * W / 2, Z - 0.04), govde, 0.01)
        box('kenar', (L + 0.1, 0.06, 0.03), (L / 2, s * W / 2, Z + 0.06), sari)
    for x in (0.25, L / 2, L - 0.25):
        for s in (1, -1):
            box('ayak', (0.06, 0.06, Z - 0.1), (x, s * (W / 2 - 0.05), (Z - 0.1) / 2), govde)
        box('travers', (0.05, W, 0.05), (x, 0, 0.25), govde)
    cyl('tambur1', 0.07, W - 0.08, (0.0, 0, Z - 0.07), govde, rot=(math.pi / 2, 0, 0))
    cyl('tambur2', 0.07, W - 0.08, (L, 0, Z - 0.07), govde, rot=(math.pi / 2, 0, 0))
    box('motor', (0.35, 0.25, 0.25), (L - 0.3, -W / 2 - 0.2, Z - 0.3), mat('motor', '#2f6fe0', 0.4, 0.4), 0.02)
    # bant sonu durdurucu
    box('stoper', (0.06, W, 0.22), (L + 0.08, 0, Z + 0.1), tur, 0.01)
    # tarayıcı kemer (x = 2.3)
    X = 2.3
    for s in (1, -1):
        box('kemer_ayak', (0.18, 0.12, 1.9), (X, s * (W / 2 + 0.12), 0.95), siyah, 0.02)
        box('led_dikey', (0.02, 0.02, 0.8), (X - 0.095, s * (W / 2 + 0.06), Z + 0.45), yesil)
    box('kemer_ust', (0.36, W + 0.42, 0.28), (X, 0, 1.92), siyah, 0.03)
    box('led_yatay', (0.02, W, 0.03), (X - 0.19, 0, 1.82), yesil)
    text('kemer_yazi', 'TARAYICI', 0.13, (X - 0.185, 0, 1.95), (math.pi / 2, 0, -math.pi / 2), mat('beyaz', '#ffffff', 0.4), 0.004)
    # durum ekranı direği (ekranın kendisi oyunda çizilir)
    box('ekran_direk', (0.05, 0.05, 1.2), (X + 0.6, W / 2 + 0.35, 0.6), siyah)
    box('ekran_kasa', (0.08, 0.7, 0.45), (X + 0.6, W / 2 + 0.35, 1.45), siyah, 0.02)
    export('bant.glb')


def palet():
    """Euro palet 1.2 x 0.8, yükseklik 0.144."""
    reset()
    ah = mat('palet_ahsap', '#b48d5c', 0.85)
    ah2 = mat('palet_ahsap2', '#a07a4b', 0.85)
    for i in range(5):
        box('ust', (1.2, 0.1, 0.022), (0, -0.35 + i * 0.175, 0.133), ah if i % 2 else ah2, 0.004)
    for y in (-0.35, 0, 0.35):
        for x in (-0.55, 0, 0.55):
            box('takoz', (0.1, 0.1, 0.078), (x, y, 0.083), ah2, 0.004)
        box('alt', (1.2, 0.1, 0.022), (0, y, 0.011), ah, 0.004)
    for x in (-0.55, 0, 0.55):
        box('kiris', (0.1, 0.8, 0.022), (x, 0, 0.033), ah, 0.004)
    export('palet.glb')


def kedi():
    """İstanbul sokak kedisi: alçak poligon, turuncu tekir. +X burun, gövde parçaları ayrı adlarla (oyunda oynatılır)."""
    reset()
    tur = mat('kedi_tur', '#e8873a', 0.8)
    acik = mat('kedi_acik', '#fbe6c8', 0.8)
    koyu = mat('kedi_koyu', '#2a1d14', 0.5)
    pembe = mat('kedi_pembe', '#f19aa0', 0.6)
    def ad(o, n):
        o.name = n
        return o
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=7, radius=0.13, location=(0, 0, 0.17))
    g = bpy.context.object; g.scale = (1.55, 0.95, 0.9); bpy.ops.object.transform_apply(scale=True); son(g, tur, smooth=True); ad(g, 'govde')
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=7, radius=0.1, location=(0.2, 0, 0.27))
    h = bpy.context.object; h.scale = (0.95, 1.05, 0.9); bpy.ops.object.transform_apply(scale=True); son(h, tur, smooth=True)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.05, location=(0.27, 0, 0.245))
    m = bpy.context.object; m.scale = (0.8, 1.1, 0.7); bpy.ops.object.transform_apply(scale=True); son(m, acik, smooth=True)
    for s in (1, -1):
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.045, depth=0.08, location=(0.18, s * 0.055, 0.36))
        k = bpy.context.object; k.rotation_euler = (s * 0.25, 0, 0.785); son(k, tur)
        box('goz', (0.012, 0.018, 0.026), (0.288, s * 0.035, 0.29), koyu)
        for x in (0.12, -0.12):
            cyl('bacak', 0.028, 0.14, (x, s * 0.06, 0.07), acik if x > 0 else tur, verts=6)
    box('burun', (0.012, 0.018, 0.012), (0.315, 0, 0.255), pembe)
    for i in range(3):
        box('cizgi', (0.03, 0.2, 0.01), (-0.05 + i * 0.07, 0, 0.285), mat('kedi_cizgi', '#b9591f', 0.8))
    # kuyruk ayrı nesne: oyunda sallanır
    bpy.ops.mesh.primitive_cylinder_add(radius=0.022, depth=0.28, vertices=6, location=(-0.2, 0, 0.3))
    ku = bpy.context.object; ku.rotation_euler = (0, -0.5, 0); son(ku, tur, smooth=True)
    bpy.context.view_layer.objects.active = ku
    bpy.ops.object.transform_apply(rotation=True)
    bpy.context.scene.cursor.location = (-0.133, 0, 0.177)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.select_all(action='SELECT'); ku.select_set(False)
    bpy.context.view_layer.objects.active = g
    bpy.ops.object.join(); g = bpy.context.object; g.name = 'kedi_govde'
    ku.name = 'kedi_kuyruk'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'kedi.glb'), export_format='GLB', use_selection=True, export_apply=True)
    print('yazıldı kedi.glb')


def cay():
    """Çay ocağı: küçük masa, demlik, çay bardakları, tabure."""
    reset()
    ah = mat('masa_ahsap', '#a8693a', 0.7)
    beyaz = mat('masa_ust', '#f3efe6', 0.6)
    celik = mat('celik', '#c8ced6', 0.3, 0.8)
    kirmizi = mat('cay_kirmizi', '#b8321f', 0.2, 0.0)
    cam = mat('cay_cam', '#e8f1f6', 0.05)
    box('masa_ust', (1.0, 0.6, 0.05), (0, 0, 0.76), beyaz, 0.01)
    for x in (-0.44, 0.44):
        for y in (-0.24, 0.24):
            box('ayak', (0.05, 0.05, 0.74), (x, y, 0.37), ah)
    cyl('demlik_alt', 0.12, 0.2, (-0.25, 0, 0.885), celik, verts=14)
    cyl('demlik_ust', 0.075, 0.14, (-0.25, 0, 1.055), celik, verts=12)
    cyl('kapak', 0.03, 0.04, (-0.25, 0, 1.14), kirmizi, verts=8)
    for i, (x, y) in enumerate([(0.1, -0.1), (0.25, 0.05), (0.38, -0.12)]):
        cyl('tabak', 0.05, 0.01, (x, y, 0.79), kirmizi, verts=12)
        cyl('bardak', 0.03, 0.08, (x, y, 0.835), cam, verts=10)
        cyl('cay', 0.027, 0.06, (x, y, 0.83), mat('cay_rengi', '#a8351a', 0.1), verts=10)
    for x in (-0.3, 0.35):
        cyl('tabure', 0.17, 0.04, (x, 0.6, 0.45), kirmizi, verts=12)
        for a in range(3):
            ang = a * 2.094
            box('tabure_ayak', (0.03, 0.03, 0.44), (x + math.cos(ang) * 0.11, 0.6 + math.sin(ang) * 0.11, 0.22), celik)
    export('cay.glb')


def otomobil():
    """Oyuncunun beyaz binek arabası. +X ön, boy ~4.3 m."""
    reset()
    govde = mat('oto_boya', '#eef0f2', 0.25, 0.1, coat=0.9)
    cam = mat('cam', '#22303d', 0.05, 0.2)
    sasi = mat('sasi', '#24262a', 0.6, 0.3)
    krom = mat('krom', '#d9dde3', 0.15, 1.0)
    far = mat('far', '#fff6d0', 0.1, 0, emit=2.0)
    stop = mat('stop', '#ff2a1a', 0.2, 0, emit=1.5)
    W = 1.75
    profil('govde', [(-2.15, 0.3), (2.1, 0.3), (2.2, 0.55), (2.15, 0.8), (1.0, 0.95), (0.45, 1.42), (-0.95, 1.44), (-1.65, 1.0), (-2.2, 0.92), (-2.25, 0.55)], W, govde, 0.12)
    profil('on_cam', [(0.98, 0.97), (0.47, 1.4), (0.52, 1.4), (1.03, 0.97)], W - 0.2, cam)
    profil('arka_cam', [(-1.6, 1.01), (-0.97, 1.42), (-1.02, 1.42), (-1.65, 1.01)], W - 0.24, cam)
    for s in (1, -1):
        y = s * (W / 2 + 0.003)
        profil('yan_cam', [(-1.5, 1.02), (0.9, 1.0), (0.42, 1.37), (-0.9, 1.39)], 0.02, cam, y=y)
        box('ayna', (0.06, 0.1, 0.1), (0.95, s * (W / 2 + 0.08), 1.0), sasi, 0.02)
        box('kapi_kolu', (0.12, 0.02, 0.03), (0.15, s * (W / 2 + 0.01), 0.85), krom)
        box('kapi_kolu2', (0.12, 0.02, 0.03), (-0.9, s * (W / 2 + 0.01), 0.85), krom)
        box('far', (0.06, 0.32, 0.1), (2.16, s * 0.6, 0.72), far, 0.02)
        box('stop', (0.05, 0.3, 0.12), (-2.24, s * 0.6, 0.8), stop, 0.01)
    box('on_tampon', (0.14, W + 0.02, 0.2), (2.17, 0, 0.42), sasi, 0.04)
    box('arka_tampon', (0.14, W + 0.02, 0.2), (-2.24, 0, 0.42), sasi, 0.04)
    box('izgara', (0.03, 0.7, 0.12), (2.21, 0, 0.66), sasi)
    box('plaka', (0.02, 0.5, 0.11), (2.25, 0, 0.42), mat('plaka', '#f2f2f2', 0.4))
    box('plaka2', (0.02, 0.5, 0.11), (-2.32, 0, 0.55), mat('plaka', '#f2f2f2', 0.4))
    for x in (-1.35, 1.35):
        for s in (1, -1):
            teker('t', (x, s * 0.78, 0.32), 0.32, 0.22)
    export('otomobil.glb')


def ev():
    """Yatak odası eşyaları: yatak (yorganlı), komodin + çalar saat, dolap, halı, kapı. Yatak başı -Y."""
    reset()
    ah = mat('ev_ahsap', '#9a6b43', 0.6)
    ah2 = mat('ev_ahsap2', '#c8a27a', 0.6)
    carsaf = mat('carsaf', '#f4f1ea', 0.9)
    yorgan = mat('yorgan', '#3f6fb5', 0.9)
    yastik = mat('yastik', '#ffffff', 0.9)
    hali = mat('hali', '#b8432f', 0.95)
    hali2 = mat('hali2', '#e8c16a', 0.95)
    metal = mat('ev_metal', '#c8ced6', 0.3, 0.8)
    saat = mat('saat_kirmizi', '#d63a26', 0.3)
    ekran = mat('saat_ekran', '#7dff9a', 0.2, 0, emit=1.2)
    # yatak: 1.4 x 2.0, kafa tarafı -Y
    box('yatak_cerceve', (1.5, 2.1, 0.3), (0, 0, 0.2), ah, 0.03)
    box('yatak_bas', (1.5, 0.08, 0.95), (0, -1.06, 0.48), ah, 0.03)
    box('yatak_ayak', (1.5, 0.06, 0.5), (0, 1.06, 0.3), ah, 0.02)
    box('sile', (1.4, 2.0, 0.18), (0, 0, 0.44), carsaf, 0.05)
    box('yastik', (0.6, 0.35, 0.14), (-0.33, -0.78, 0.59), yastik, 0.06)
    box('yastik2', (0.6, 0.35, 0.14), (0.33, -0.78, 0.59), yastik, 0.06)
    # komodin + çalar saat (yatağın solunda, +X)
    box('komodin', (0.45, 0.4, 0.5), (1.05, -0.8, 0.25), ah2, 0.02)
    box('saat', (0.16, 0.08, 0.1), (1.05, -0.85, 0.55), saat, 0.02)
    box('saat_ekran', (0.11, 0.005, 0.05), (1.05, -0.81, 0.56), ekran)
    # dolap
    box('dolap', (1.2, 0.6, 2.1), (-1.9, 1.3, 1.05), ah2, 0.02)
    box('dolap_cizgi', (0.01, 0.005, 1.9), (-1.9, 0.997, 1.1), ah)
    for x in (-1.96, -1.84):
        box('dolap_kulp', (0.02, 0.03, 0.18), (x, 0.99, 1.1), metal)
    # halı
    box('hali', (1.6, 1.1, 0.01), (0.4, 1.7, 0.005), hali)
    box('hali_ic', (1.3, 0.8, 0.012), (0.4, 1.7, 0.006), hali2)
    export('ev.glb')
    # yorgan ayrı: karakter yatarken üstünü örter
    reset()
    yorgan = mat('yorgan', '#3f6fb5', 0.9)
    box('yorgan', (1.48, 1.45, 0.16), (0, 0.32, 0.6), yorgan, 0.06)
    export('yorgan.glb')


def mobilya():
    """Yemekhane masası + banklar, müşteri bankosu + bilgisayar, yemek tepsisi."""
    reset()
    ust = mat('masa_ust2', '#f2ede4', 0.5)
    ayak = mat('masa_ayak', '#3b4150', 0.4, 0.6)
    bank = mat('bank', '#c47a3c', 0.6)
    box('masa', (2.6, 0.9, 0.05), (0, 0, 0.74), ust, 0.01)
    for x in (-1.15, 1.15):
        box('masa_ayak', (0.06, 0.7, 0.7), (x, 0, 0.37), ayak)
    for y in (-0.72, 0.72):
        box('bank', (2.5, 0.34, 0.05), (0, y, 0.45), bank, 0.01)
        for x in (-1.1, 1.1):
            box('bank_ayak', (0.05, 0.3, 0.43), (x, y, 0.22), ayak)
    export('yemekmasasi.glb')
    reset()
    banko = mat('banko', '#1e3566', 0.4)
    banko_ust = mat('banko_ust', '#f4f1ea', 0.4)
    tur = mat('turuncu', '#ff6b2c', 0.4)
    siyah = mat('siyah', '#1d1f24', 0.4)
    ekran = mat('pc_ekran', '#9fd3ff', 0.2, 0, emit=0.9)
    box('banko', (2.2, 0.6, 1.05), (0, 0, 0.525), banko, 0.02)
    box('banko_ust', (2.3, 0.7, 0.05), (0, 0, 1.075), banko_ust, 0.01)
    box('banko_serit', (2.21, 0.01, 0.16), (0, 0.302, 0.8), tur)
    box('monitor', (0.55, 0.04, 0.34), (-0.4, -0.12, 1.33), siyah, 0.01)
    box('monitor_ekran', (0.5, 0.005, 0.29), (-0.4, -0.1, 1.33), ekran)
    box('monitor_ayak', (0.05, 0.05, 0.14), (-0.4, -0.14, 1.15), siyah)
    box('klavye', (0.42, 0.14, 0.02), (-0.4, -0.25, 1.11), siyah, 0.005)
    box('barkod', (0.08, 0.12, 0.05), (0.15, -0.2, 1.12), tur, 0.01)
    export('banko.glb')
    reset()
    tepsi = mat('tepsi', '#c9653a', 0.5)
    tabak = mat('tabak', '#ffffff', 0.4)
    pilav = mat('pilav', '#f3ead2', 0.9)
    kofte = mat('kofte', '#6b3a22', 0.8)
    salata = mat('salata', '#4fa04a', 0.8)
    ekmek = mat('ekmek', '#d8a25a', 0.8)
    cam = mat('cay_cam', '#e8f1f6', 0.05)
    cay = mat('cay_rengi', '#a8351a', 0.1)
    box('tepsi', (0.42, 0.3, 0.015), (0, 0, 0.008), tepsi, 0.005)
    cyl('tabak', 0.12, 0.015, (-0.05, 0, 0.022), tabak, verts=16)
    cyl('pilav', 0.07, 0.04, (-0.09, 0.02, 0.045), pilav, verts=10)
    for i in range(3):
        cyl('kofte', 0.022, 0.02, (0.0 + i * 0.03, -0.04 + (i % 2) * 0.03, 0.04), kofte, verts=8)
    cyl('salata', 0.03, 0.025, (0.0, 0.06, 0.04), salata, verts=8)
    box('ekmek', (0.1, 0.05, 0.04), (0.14, 0.08, 0.035), ekmek, 0.015)
    cyl('bardak', 0.028, 0.08, (0.15, -0.07, 0.055), cam, verts=10)
    cyl('cay', 0.025, 0.06, (0.15, -0.07, 0.05), cay, verts=10)
    export('tepsi.glb')


def otobus():
    """Şehir içi halk otobüsü (genel tasarım). +X ön, boy 12 m."""
    reset()
    govde = mat('otobus_boya', '#f2f2ee', 0.3, 0.0, coat=0.6)
    serit = mat('otobus_serit', '#d8432b', 0.35)
    cam = mat('cam', '#1d2a36', 0.05, 0.2)
    sasi = mat('sasi', '#24262a', 0.6, 0.3)
    far = mat('far', '#fff6d0', 0.1, 0, emit=2.0)
    stop = mat('stop', '#ff2a1a', 0.2, 0, emit=1.5)
    tabelaM = mat('hat_tabela', '#ffb020', 0.3, 0, emit=1.6)
    W = 2.5
    profil('govde', [(-6.0, 0.35), (5.9, 0.35), (6.05, 0.6), (6.05, 3.0), (5.85, 3.15), (-5.9, 3.15), (-6.05, 2.95), (-6.05, 0.5)], W, govde, 0.1)
    profil('on_cam', [(6.06, 1.1), (6.06, 2.85), (6.07, 2.85), (6.07, 1.1)], W - 0.3, cam)
    box('on_cam2', (0.02, W - 0.3, 1.7), (6.06, 0, 1.98), cam)
    box('hat', (0.03, 1.6, 0.25), (6.07, 0, 2.95), tabelaM)
    for s in (1, -1):
        y = s * (W / 2 + 0.004)
        box('yan_cam', (10.4, 0.02, 1.05), (-0.3, y, 2.2), cam)
        box('serit', (12.0, 0.015, 0.28), (0, s * (W / 2 + 0.01), 1.25), serit)
        box('etek', (12.0, 0.02, 0.18), (0, s * (W / 2 + 0.01), 0.5), sasi)
        box('far', (0.05, 0.32, 0.18), (6.06, s * 0.9, 0.85), far)
        box('stop', (0.05, 0.2, 0.4), (-6.06, s * 1.0, 1.2), stop)
        box('ayna', (0.08, 0.1, 0.35), (6.15, s * (W / 2 + 0.2), 2.4), sasi)
    for x in (4.6, -0.8):
        box('kapi', (1.15, 0.03, 2.3), (x, -(W / 2 + 0.01), 1.55), cam)
    box('on_tampon', (0.2, W + 0.02, 0.3), (6.08, 0, 0.5), sasi, 0.04)
    box('arka_tampon', (0.2, W + 0.02, 0.3), (-6.08, 0, 0.5), sasi, 0.04)
    box('tavan', (8.0, 1.6, 0.25), (-1.0, 0, 3.27), govde, 0.05)
    for x in (3.9, -3.6):
        for s in (1, -1):
            teker('t', (x, s * 1.05, 0.48), 0.48, 0.3)
    export('otobus.glb')


def durak():
    """Otobüs durağı: çatılı bekleme yeri + bank + direk tabela. Arkası +Y."""
    reset()
    celik = mat('durak_celik', '#3a3f48', 0.4, 0.6)
    cam = mat('durak_cam', '#bcd7e8', 0.05, 0.1)
    cati = mat('durak_cati', '#1e3566', 0.5)
    bank = mat('durak_bank', '#c47a3c', 0.6)
    tab = mat('durak_tabela', '#ffffff', 0.4, 0, emit=0.3)
    for x in (-1.4, 1.4):
        box('dikme', (0.08, 0.08, 2.5), (x, 0.55, 1.25), celik)
    box('cati', (3.2, 1.4, 0.08), (0, 0.1, 2.55), cati, 0.02)
    box('arka_cam', (2.8, 0.03, 1.7), (0, 0.6, 1.3), cam)
    box('bank', (2.2, 0.4, 0.06), (0, 0.3, 0.46), bank, 0.01)
    box('bank_ayak', (2.0, 0.06, 0.44), (0, 0.45, 0.22), celik)
    box('direk', (0.07, 0.07, 2.8), (2.0, -0.4, 1.4), celik)
    box('levha', (0.04, 0.6, 0.6), (2.0, -0.4, 2.6), tab, 0.01)
    export('durak.glb')


if __name__ == '__main__':
    import sys
    if 'kedi' in sys.argv:
        kedi(); sys.exit()
    if 'otobus' in sys.argv:
        otobus(); durak(); sys.exit()
    if 'yeni' in sys.argv:
        otomobil(); ev(); mobilya(); sys.exit()
    kedi()
    cay()
    kamyon()
    minibus()
    raf()
    bant()
    palet()
