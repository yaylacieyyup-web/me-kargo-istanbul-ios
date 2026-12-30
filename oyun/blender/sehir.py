"""M.E Kargo: İstanbul — sokak modelleri (Blender).
    /home/user/bvenv/bin/python blender/sehir.py
Çıktı: assets/apt1..4.glb (İstanbul apartmanları), agac1..2.glb, taksi.glb, marti.glb, kedi.glb
Apartman: cephe +Y yönüne bakar (oyunda yola), gövde -Y'ye uzanır. Ölçüler metre."""
import bpy, bmesh, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import modeller as M
from modeller import reset, mat, box, cyl, son, profil, teker, export, OUT


def koni(name, r1, r2, h, loc, m, verts=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=h, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    return son(o, m, smooth=True)


def kure(name, r, loc, m, scale=(1, 1, 1), sub=2, bozul=0.0, seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.object; o.name = name
    o.scale = scale; bpy.ops.object.transform_apply(scale=True)
    if bozul:  # tutarlı gürültü: yumuşak tümsekler
        from mathutils import noise, Vector
        ofs = Vector((seed * 1.7, seed * 0.3, seed * 2.1))
        for v in o.data.vertices:
            k = 1 + noise.noise(v.co * (1.3 / max(r, 0.01)) + ofs) * bozul
            v.co = v.co * k
    return son(o, m, smooth=True)


# ---------------------------------------------------------------- apartman
def pencere(x, z, w, h, M_, isikli=False, perdeli=False, kepenk=False):
    box('cerceve', (w + 0.14, 0.06, h + 0.14), (x, 0.03, z), M_['beyaz'])
    box('cam', (w, 0.04, h), (x, 0.05, z), M_['isik'] if isikli else M_['cam'])
    box('kayit', (0.05, 0.05, h), (x, 0.07, z), M_['beyaz'])
    box('kayit2', (w, 0.05, 0.05), (x, 0.07, z + h * 0.18), M_['beyaz'])
    box('denizlik', (w + 0.3, 0.2, 0.07), (x, 0.1, z - h / 2 - 0.06), M_['beyaz'])
    box('lento', (w + 0.3, 0.1, 0.1), (x, 0.05, z + h / 2 + 0.1), M_['silme'])
    if perdeli:
        box('perde', (w * 0.32, 0.02, h * 0.9), (x - w * 0.32, 0.035, z), M_['perde'])
    if kepenk:
        for s in (-1, 1):
            box('panjur', (w * 0.5, 0.04, h + 0.05), (x + s * (w * 0.75 + 0.08), 0.06, z), M_['panjur'])


def balkon(x, z, w, M_, rnd, camasir=False):
    d = 0.95
    box('balkon_doseme', (w, d, 0.14), (x, d / 2, z), M_['silme'], 0.02)
    box('korkuluk_ust', (w, 0.05, 0.05), (x, d - 0.03, z + 0.95), M_['demir'])
    for s in (-1, 1):
        box('korkuluk_yan', (0.05, d, 0.05), (x + s * (w / 2 - 0.03), d / 2, z + 0.95), M_['demir'])
    n = int(w / 0.14)
    for i in range(n + 1):
        xx = x - w / 2 + 0.04 + i * (w - 0.08) / n
        box('parmak', (0.025, 0.025, 0.88), (xx, d - 0.03, z + 0.5), M_['demir'])
    # saksılar
    for i in range(rnd.randint(1, 3)):
        sx = x - w / 2 + 0.3 + rnd.random() * (w - 0.6)
        cyl('saksi', 0.13, 0.22, (sx, d - 0.2, z + 0.18), M_['saksi'], verts=8)
        kure('bitki', 0.2, (sx, d - 0.2, z + 0.42), M_['yesil'] if rnd.random() < 0.6 else M_['cicek'], (1, 1, 0.8), 2, 0.12, rnd.randint(0, 99))
    if camasir:  # çamaşır ipi + renkli çamaşırlar
        cyl('ip', 0.008, w - 0.2, (x, d - 0.12, z + 1.55), M_['demir'], rot=(0, math.pi / 2, 0), verts=4)
        renk = ['ca1', 'ca2', 'ca3', 'beyaz']
        xx = x - w / 2 + 0.3
        while xx < x + w / 2 - 0.4:
            cw = 0.3 + rnd.random() * 0.3
            box('camasir', (cw, 0.02, 0.35 + rnd.random() * 0.25), (xx + cw / 2, d - 0.12, z + 1.33), M_[rnd.choice(renk)])
            xx += cw + 0.08
    # balkon kapısı (pencere yerine)
    box('balkon_kapi_cerceve', (1.1, 0.06, 2.2), (x, 0.03, z + 1.17), M_['beyaz'])
    box('balkon_kapi', (0.96, 0.04, 2.06), (x, 0.05, z + 1.17), M_['cam'])


def apartman(fn, W, kat, tip, seed):
    reset()
    rnd = random.Random(seed)
    M_ = dict(
        cephe=mat('apt_cephe', '#e8b77a', 0.85), zemin=mat('apt_zemin', '#8e877c', 0.8), beyaz=mat('apt_beyaz', '#f4efe6', 0.6),
        silme=mat('apt_silme', '#e9e1d2', 0.7), cam=mat('apt_cam', '#2f4560', 0.1, 0.3), isik=mat('apt_isik', '#ffd27a', 0.3, 0, emit=1.0),
        perde=mat('apt_perde', '#efe4c8', 0.9), demir=mat('apt_demir', '#2b2f36', 0.5, 0.6), tente=mat('apt_tente', '#c0392b', 0.8),
        kapi=mat('apt_kapi', '#5a3b25', 0.6), vitrin=mat('apt_vitrin', '#3d5a78', 0.05, 0.2, emit=0.18), cati=mat('apt_cati', '#a4553a', 0.8),
        saksi=mat('apt_saksi', '#b5562f', 0.8), yesil=mat('apt_yesil', '#4f9a47', 0.9), cicek=mat('apt_cicek', '#e0587a', 0.8),
        klima=mat('apt_klima', '#e9ebee', 0.5), panjur=mat('apt_panjur', '#4f7a5a', 0.7),
        ca1=mat('apt_ca1', '#3f6fb5', 0.9), ca2=mat('apt_ca2', '#e8c23a', 0.9), ca3=mat('apt_ca3', '#d9534f', 0.9),
    )
    D, H0, HK = 9.0, 3.4, 3.0
    H = H0 + kat * HK
    box('govde', (W, D, H), (0, -D / 2, H / 2), M_['cephe'])
    # zemin kat: taş kaplama, dükkan vitrini, tente, apartman kapısı
    box('zemin_kaplama', (W + 0.04, 0.08, H0), (0, 0.02, H0 / 2), M_['zemin'])
    box('kat_silme', (W + 0.24, 0.32, 0.2), (0, 0.14, H0 + 0.12), M_['beyaz'], 0.02)
    vw = W * 0.46
    vx = -W / 2 + 0.45 + vw / 2
    box('vitrin_cerceve', (vw + 0.16, 0.08, 2.4), (vx, 0.07, 1.4), M_['demir'])
    box('vitrin', (vw, 0.06, 2.24), (vx, 0.1, 1.42), M_['vitrin'])
    box('vitrin_kayit', (0.05, 0.05, 2.24), (vx + vw * 0.2, 0.13, 1.42), M_['demir'])
    box('tabela_zemin', (vw + 0.2, 0.06, 0.4), (vx, 0.08, 3.08), M_['beyaz'])
    t = box('tente', (vw + 0.3, 1.15, 0.05), (vx, 0.55, 2.68), M_['tente'], rot=(-0.38, 0, 0))
    for i in range(int(vw / 0.5)):
        box('tente_saçak', (0.24, 0.02, 0.16), (vx - vw / 2 + 0.25 + i * 0.5, 1.09, 2.38), M_['tente'])
    kx = W / 2 - 1.25
    box('kapi_kasa', (1.4, 0.1, 2.55), (kx, 0.05, 1.27), M_['beyaz'])
    box('kapi', (1.15, 0.06, 2.3), (kx, 0.1, 1.15), M_['kapi'])
    box('kapi_cam', (0.6, 0.02, 0.9), (kx, 0.135, 1.6), M_['cam'])
    box('kapi_kolu', (0.04, 0.06, 0.2), (kx + 0.42, 0.16, 1.05), M_['demir'])
    box('basamak', (1.6, 0.35, 0.14), (kx, 0.18, 0.07), M_['silme'])
    box('kapi_lamba', (0.14, 0.12, 0.2), (kx + 0.85, 0.12, 2.3), M_['isik'])
    # üst katlar
    n = max(2, int(W / 2.4))
    ar = W / n
    cumba = tip in ('cumba', 'cati')
    ci = n // 2
    for k in range(kat):
        z0 = H0 + k * HK
        box('kat_bant', (W + 0.06, 0.06, 0.12), (0, 0.03, z0 + 0.06), M_['silme'])
        for i in range(n):
            x = -W / 2 + ar * (i + 0.5)
            if cumba and i == ci and n >= 3:
                continue
            bal = (tip == 'balkon' and i % 2 == 0) or (tip == 'sade' and i == 0 and k % 2 == 1)
            if bal:
                balkon(x, z0, min(ar - 0.3, 2.2), M_, rnd, camasir=rnd.random() < 0.35)
            else:
                pencere(x, z0 + 1.55, 1.15, 1.45, M_, isikli=rnd.random() < 0.13, perdeli=rnd.random() < 0.5, kepenk=tip == 'cati' and ar > 2.3)
                if rnd.random() < 0.22:
                    box('klima', (0.75, 0.28, 0.5), (x + 0.0, 0.16, z0 + 0.42), M_['klima'], 0.02)
                    box('klima_izgara', (0.5, 0.02, 0.3), (x, 0.31, z0 + 0.42), M_['demir'])
    if cumba and n >= 3:  # İstanbul cumbası: 1. kattan çatıya taşan kutu
        x = -W / 2 + ar * (ci + 0.5)
        cw, cd = ar + 0.3, 0.85
        ch = kat * HK - 0.3
        box('cumba', (cw, cd, ch), (x, cd / 2, H0 + 0.25 + ch / 2), M_['cephe'])
        box('cumba_alt', (cw + 0.12, cd + 0.12, 0.18), (x, cd / 2, H0 + 0.25), M_['beyaz'])
        box('cumba_ust', (cw + 0.2, cd + 0.2, 0.18), (x, cd / 2, H0 + 0.25 + ch), M_['beyaz'])
        for k in range(kat):
            z = H0 + k * HK + 1.55
            box('cumba_cam', (cw - 0.5, 0.04, 1.45), (x, cd + 0.01, z), M_['isik'] if rnd.random() < 0.2 else M_['cam'])
            box('cumba_cer', (cw - 0.36, 0.03, 1.59), (x, cd - 0.005, z), M_['beyaz'])
            box('cumba_den', (cw - 0.2, 0.18, 0.07), (x, cd + 0.06, z - 0.8), M_['beyaz'])
            for s in (-1, 1):
                box('cumba_yan', (0.03, cd - 0.3, 1.3), (x + s * (cw / 2 + 0.01), cd / 2, z), M_['cam'])
    # saçak + çatı
    box('sacak', (W + 0.5, 0.7, 0.28), (0, 0.15, H + 0.12), M_['beyaz'], 0.03)
    if tip == 'cati':
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1, radius2=0, depth=1, location=(0, -D / 2, H + 0.26 + 1.1), rotation=(0, 0, math.pi / 4))
        c = bpy.context.object; c.name = 'cati'; c.scale = ((W + 0.6) / 1.414, (D + 0.6) / 1.414, 2.2)
        bpy.ops.object.transform_apply(scale=True); son(c, M_['cati'])
        box('baca', (0.5, 0.5, 1.4), (W * 0.25, -D * 0.6, H + 1.6), M_['zemin'])
    else:
        box('parapet', (W, 0.25, 0.7), (0, 0.0, H + 0.6), M_['cephe'])
        cyl('su_deposu', 0.6, 1.2, (-W * 0.2, -D * 0.55, H + 0.85), M_['klima'], verts=12)
        box('depo_ayak', (1.0, 1.0, 0.3), (-W * 0.2, -D * 0.55, H + 0.15), M_['demir'])
        cyl('anten', 0.03, 2.2, (W * 0.3, -D * 0.4, H + 1.1), M_['demir'], verts=4)
        box('anten_kol', (1.0, 0.04, 0.04), (W * 0.3, -D * 0.4, H + 1.9), M_['demir'])
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=5, radius=0.45, location=(W * 0.1, -0.9, H + 0.95))
        u = bpy.context.object; u.name = 'canak'; u.scale = (1, 0.35, 1); bpy.ops.object.transform_apply(scale=True); son(u, M_['beyaz'], smooth=True)
    export(fn)


# ---------------------------------------------------------------- ağaç
def agac(fn, seed, cinar=True):
    reset()
    rnd = random.Random(seed)
    kab = mat('agac_govde', '#6e5038', 0.9)
    y1 = mat('agac_yaprak', '#4f9a47', 0.9)
    y2 = mat('agac_yaprak2', '#3d8a3a', 0.9)
    koni('govde', 0.17, 0.1, 2.8, (0, 0, 1.4), kab, 9)
    dallar = []
    for i in range(4 if cinar else 3):
        a = i * 2 * math.pi / (4 if cinar else 3) + rnd.random() * 0.6
        L = 1.1 + rnd.random() * 0.4
        ux, uy = math.cos(a), math.sin(a)
        cyl('dal', 0.06, L, (ux * L * 0.35, uy * L * 0.35, 2.4 + L * 0.3), kab, rot=(-uy * 0.9, ux * 0.9, 0), verts=6)
        dallar.append((ux * L * 0.7, uy * L * 0.7, 2.6 + L * 0.6))
    # yaprak kümeleri: bozulmuş küreler, iki ton yeşil
    kure('tepe', 1.15, (0, 0, 3.6), y1, (1, 1, 0.85), 3, 0.16, seed)
    for j, (x, y, z) in enumerate(dallar):
        kure('kume', 0.85 + rnd.random() * 0.25, (x, y, z), y2 if j % 2 else y1, (1, 1, 0.8), 3, 0.16, seed + j + 1)
    if cinar:
        kure('ust', 0.8, (0.2, -0.1, 4.4), y2, (1, 1, 0.8), 3, 0.16, seed + 9)
    # ağaç dibi: demir ızgara + toprak
    box('izgara', (1.1, 1.1, 0.03), (0, 0, 0.015), mat('agac_izgara', '#3a3f48', 0.5, 0.6))
    box('toprak', (0.9, 0.9, 0.035), (0, 0, 0.018), mat('agac_toprak', '#5a4030', 1.0))
    export(fn)


# ---------------------------------------------------------------- taksi
def taksi():
    """Sarı İstanbul taksisi: otomobil gövdesi + tepe lambası + damalı şerit. +X ön."""
    reset()
    govde = mat('oto_boya', '#f5c518', 0.3, 0.1, coat=0.8)
    cam = mat('cam', '#22303d', 0.05, 0.2)
    sasi = mat('sasi', '#24262a', 0.6, 0.3)
    far = mat('far', '#fff6d0', 0.1, 0, emit=2.0)
    stop = mat('stop', '#ff2a1a', 0.2, 0, emit=1.5)
    siyah = mat('taksi_siyah', '#1d1d1d', 0.6)
    beyaz = mat('taksi_beyaz', '#ffffff', 0.5, 0, emit=0.6)
    W = 1.75
    profil('govde', [(-2.2, 0.3), (2.15, 0.3), (2.25, 0.55), (2.2, 0.8), (1.05, 0.95), (0.5, 1.42), (-1.0, 1.44), (-1.75, 0.98), (-2.25, 0.9), (-2.3, 0.55)], W, govde, 0.12)
    profil('on_cam', [(1.03, 0.97), (0.52, 1.4), (0.57, 1.4), (1.08, 0.97)], W - 0.2, cam)
    profil('arka_cam', [(-1.7, 1.0), (-1.02, 1.42), (-1.07, 1.42), (-1.75, 1.0)], W - 0.24, cam)
    for s in (1, -1):
        y = s * (W / 2 + 0.003)
        profil('yan_cam', [(-1.55, 1.02), (0.95, 1.0), (0.47, 1.37), (-0.95, 1.39)], 0.02, cam, y=y)
        box('ayna', (0.06, 0.1, 0.1), (1.0, s * (W / 2 + 0.08), 1.0), sasi, 0.02)
        for i in range(14):  # damalı şerit
            box('dama', (0.15, 0.012, 0.07), (-1.9 + i * 0.29, s * (W / 2 + 0.006), 0.66 + (i % 2) * 0.07), siyah)
        box('far', (0.06, 0.32, 0.1), (2.21, s * 0.6, 0.72), far, 0.02)
        box('stop', (0.05, 0.3, 0.12), (-2.29, s * 0.6, 0.8), stop, 0.01)
    box('on_tampon', (0.14, W + 0.02, 0.2), (2.22, 0, 0.42), sasi, 0.04)
    box('arka_tampon', (0.14, W + 0.02, 0.2), (-2.29, 0, 0.42), sasi, 0.04)
    box('izgara', (0.03, 0.7, 0.12), (2.26, 0, 0.66), sasi)
    box('tepe_lamba', (0.32, 0.62, 0.17), (-0.3, 0, 1.53), beyaz, 0.03)
    box('tepe_ayak', (0.2, 0.4, 0.04), (-0.3, 0, 1.45), siyah)
    for x in (-1.38, 1.38):
        for s in (1, -1):
            teker('t', (x, s * 0.78, 0.32), 0.32, 0.22)
    export('taksi.glb')


# ---------------------------------------------------------------- martı (kanatlar ayrı: oyunda çırpar)
def marti():
    reset()
    beyaz = mat('marti_beyaz', '#f7f7f4', 0.7)
    gri = mat('marti_gri', '#9aa3ad', 0.7)
    sari = mat('marti_gaga', '#f2b632', 0.5)
    siyah = mat('marti_siyah', '#1d1d1d', 0.5)
    kure('govde', 0.12, (0, 0, 0), beyaz, (2.4, 0.9, 0.85), 2)
    kure('bas', 0.075, (0.27, 0, 0.05), beyaz, (1.1, 1, 1), 1)
    koni('gaga', 0.025, 0.0, 0.1, (0.37, 0, 0.04), sari, 6, rot=(0, math.pi / 2, 0))
    koni('kuyruk', 0.07, 0.01, 0.16, (-0.32, 0, 0.0), beyaz, 5, rot=(0, -math.pi / 2, 0))
    govde = bpy.context.scene.objects
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active = bpy.data.objects['govde']
    bpy.ops.object.join(); g = bpy.context.object; g.name = 'marti_govde'
    for s, ad in ((1, 'marti_kanat_sol'), (-1, 'marti_kanat_sag')):
        profil(ad, [(0.12, 0), (0.0, 0), (-0.18, 0.55 * s), (0.02, 0.62 * s)], 0.015, gri)
        k = bpy.context.object
        # profil XZ düzleminde: kanadı yatay (XY) yap
        k.rotation_euler = (-math.pi / 2, 0, 0); bpy.ops.object.transform_apply(rotation=True)
        box(ad + '_uc', (0.1, 0.12, 0.016), (-0.1, 0.6 * s, 0), siyah)
        bpy.ops.object.select_all(action='DESELECT'); bpy.data.objects[ad + '_uc'].select_set(True); k.select_set(True)
        bpy.context.view_layer.objects.active = k; bpy.ops.object.join(); bpy.context.object.name = ad
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'marti.glb'), export_format='GLB', use_selection=True, export_apply=True)
    print('yazıldı marti.glb')


# ---------------------------------------------------------------- kedi: yumuşak gövde, ayrı bacaklar / baş / kuyruk
def kedi():
    reset()
    tur = mat('kedi_tur', '#e48a3c', 0.85)
    koyu = mat('kedi_cizgi', '#b65b22', 0.85)
    acik = mat('kedi_acik', '#fbead2', 0.85)
    goz = mat('kedi_goz', '#9fd36a', 0.2, 0, emit=0.3)
    siyah = mat('kedi_siyah', '#161211', 0.4)
    pembe = mat('kedi_pembe', '#f19aa0', 0.6)
    # gövde: elipsoitler → voxel remesh (tek pürüzsüz parça) → yumuşat
    for (x, z, r, sx, sy, sz) in [(0.08, 0.21, 0.1, 1.35, 1.0, 1.0), (-0.07, 0.215, 0.1, 1.45, 0.98, 0.98), (0.17, 0.25, 0.07, 1.0, 1.0, 1.15)]:
        kure('g', r, (x, 0, z), tur, (sx, sy, sz), 3)
    bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join(); g = bpy.context.object; g.name = 'kedi_govde'
    md = g.modifiers.new('rm', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = 0.012
    bpy.ops.object.modifier_apply(modifier='rm')
    md = g.modifiers.new('sm', 'SMOOTH'); md.iterations = 8; md.factor = 0.8
    bpy.ops.object.modifier_apply(modifier='sm')
    md = g.modifiers.new('dc', 'DECIMATE'); md.ratio = 0.6
    bpy.ops.object.modifier_apply(modifier='dc')
    for pp in g.data.polygons: pp.use_smooth = True
    if not g.data.materials: g.data.materials.append(tur)
    # sırttaki tekir çizgileri: gövdeye gömülü yassı elipsoitler (yalnız üstte görünür)
    for i in range(4):
        kure('cizgi', 0.1, (0.11 - i * 0.065, 0, 0.245), koyu, (0.22, 1.0, 0.75), 2)
    kure('gogus', 0.07, (0.17, 0, 0.17), acik, (0.9, 1, 1.1), 2)
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name != 'kedi_govde':
            o.select_set(True)
    g.select_set(True); bpy.context.view_layer.objects.active = g; bpy.ops.object.join(); g = bpy.context.object; g.name = 'kedi_govde'
    parcalar = []
    # baş (boyun noktası etrafında döner)
    kure('kafa', 0.085, (0.27, 0, 0.32), tur, (1.0, 1.08, 0.92), 2)
    kure('agiz', 0.045, (0.335, 0, 0.295), acik, (0.8, 1.2, 0.7), 2)
    box('burun', (0.016, 0.026, 0.016), (0.373, 0, 0.312), pembe, 0.006)
    for s in (1, -1):
        koni('kulak', 0.042, 0.004, 0.075, (0.255, s * 0.048, 0.4), tur, 4, rot=(s * -0.3, -0.15, 0.785))
        koni('kulak_ic', 0.026, 0.002, 0.05, (0.262, s * 0.046, 0.395), pembe, 4, rot=(s * -0.3, -0.15, 0.785))
        kure('goz', 0.018, (0.338, s * 0.037, 0.34), goz, (0.6, 1, 1), 1)
        box('gozbebek', (0.004, 0.006, 0.024), (0.35, s * 0.037, 0.34), siyah)
        for b in (-1, 1):
            box('biyik', (0.002, 0.08, 0.002), (0.36, s * 0.07, 0.3 + b * 0.008), acik, rot=(b * 0.12, 0, 0))
    bpy.ops.object.select_all(action='DESELECT')
    bas = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'kedi_govde']
    for o in bas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bas[0]; bpy.ops.object.join(); b = bpy.context.object; b.name = 'kedi_bas'
    bpy.context.scene.cursor.location = (0.2, 0, 0.27); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    parcalar.append('kedi_bas')
    # bacaklar: kalça noktasından döner
    for (x, s, ad, m_) in [(0.13, 1, 'kedi_bacak_os', acik), (0.13, -1, 'kedi_bacak_oa', acik), (-0.13, 1, 'kedi_bacak_as', tur), (-0.13, -1, 'kedi_bacak_aa', tur)]:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.026, depth=0.19, vertices=8, location=(x, s * 0.05, 0.1))
        l = bpy.context.object; son(l, m_, smooth=True)
        kure('pati', 0.03, (x + 0.012, s * 0.05, 0.016), acik, (1.25, 1, 0.6), 1)
        p = bpy.context.object
        bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); l.select_set(True); bpy.context.view_layer.objects.active = l
        bpy.ops.object.join(); l = bpy.context.object; l.name = ad
        bpy.context.scene.cursor.location = (x, s * 0.05, 0.2); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        parcalar.append(ad)
    # kuyruk: kavisli boru (yay), kökten döner
    cv = bpy.data.curves.new('kuy', 'CURVE'); cv.dimensions = '3D'; cv.bevel_depth = 0.02; cv.bevel_resolution = 2
    sp = cv.splines.new('BEZIER'); sp.bezier_points.add(2)
    for i, (co) in enumerate([(-0.17, 0, 0.24), (-0.29, 0, 0.3), (-0.33, 0, 0.45)]):
        bp = sp.bezier_points[i]; bp.co = co; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    sp.bezier_points[2].radius = 0.7
    ko = bpy.data.objects.new('kedi_kuyruk', cv); bpy.context.collection.objects.link(ko)
    bpy.ops.object.select_all(action='DESELECT'); ko.select_set(True); bpy.context.view_layer.objects.active = ko
    bpy.ops.object.convert(target='MESH'); ko = bpy.context.object; ko.name = 'kedi_kuyruk'; son(ko, tur, smooth=True)
    bpy.context.scene.cursor.location = (-0.17, 0, 0.24); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'kedi.glb'), export_format='GLB', use_selection=True, export_apply=True)
    print('yazıldı kedi.glb')


if __name__ == '__main__':
    hepsi = len(sys.argv) < 2 or sys.argv[-1].endswith('.py')
    if hepsi or 'apt' in sys.argv:
        apartman('apt1.glb', 8.0, 4, 'balkon', 1)
        apartman('apt2.glb', 9.6, 5, 'cumba', 2)
        apartman('apt3.glb', 7.2, 3, 'cati', 3)
        apartman('apt4.glb', 7.6, 5, 'sade', 4)
    if hepsi or 'agac' in sys.argv:
        agac('agac1.glb', 11, True)
        agac('agac2.glb', 23, False)
    if hepsi or 'taksi' in sys.argv:
        taksi()
    if hepsi or 'marti' in sys.argv:
        marti()
    if hepsi or 'kedi' in sys.argv:
        kedi()
