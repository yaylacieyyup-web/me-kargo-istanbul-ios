"""M.E Kargo: İstanbul — gerçekçi araç gövdeleri (v8).
Gövde, boyuna istasyonlar boyunca örülen yuvarlatılmış kesitlerden oluşur (loft) ve alt bölünmeyle
yumuşatılır. Far, stop, ızgara, cam ve kapı aralıkları gövde yüzeyinin bölgelerine malzeme olarak atanır.
Marka/logo yoktur. Blender ekseni: +X ön, +Z yukarı; glTF'te +X ön, +Y yukarı.
    /home/user/bvenv/bin/python blender/araclar.py [otomobil taksi minibus]
Çıktı: assets/<ad>.glb (sıkıştırmasız)"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
MATS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, hexc, rough=0.6, metal=0.0, emit=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(hexc), 1)
        b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
    return m


def bagla(me, ad):
    o = bpy.data.objects.new(ad, me)
    bpy.context.collection.objects.link(o)
    return o


def uygula(o, md):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.view_layer.objects:
        x.select_set(x == o)
    bpy.ops.object.modifier_apply(modifier=md.name)


def yumusak(o, aci=40):
    for p in o.data.polygons:
        p.use_smooth = True
    md = o.modifiers.new('as', 'NODES') if False else None
    try:
        bpy.context.view_layer.objects.active = o
        for x in bpy.context.view_layer.objects:
            x.select_set(x == o)
        bpy.ops.object.shade_auto_smooth(angle=math.radians(aci))
    except Exception as e:
        print('auto smooth yok', e)


def ip(pts, x):
    xs, ys = zip(*pts)
    return float(np.interp(x, xs, ys))


# ------------------------------------------------------------------ gövde
def govde(P):
    """P: L, W, zb, zs, gh (istasyon→yükseklik listeleri), cam aralıkları, bölge kuralları."""
    L, W = P['L'], P['W']
    R0, R1 = P.get('Ron', 0.42), P.get('Rarka', 0.38)
    xa, xb = -L / 2, L / 2
    # istasyonlar: uçlarda süperelips köşe için yoğun, ortada düzenli + kapı aralığı çiftleri
    fr = [1.0, 0.985, 0.95, 0.9, 0.82, 0.71, 0.57, 0.41, 0.25, 0.1]
    on = [xb - R0 + R0 * (1 - f ** 4) ** 0.25 for f in fr]  # f: yarı genişlik oranı
    arka = [xa + R1 - R1 * (1 - f ** 4) ** 0.25 for f in fr]
    orta = list(np.linspace(xa + R1, xb - R0, P.get('nOrta', 30)))
    ek = []
    for s in P.get('aralik', []):
        ek += [s - 0.007, s + 0.007]
    ek += P.get('ekIst', [])
    xs = sorted(set([round(x, 4) for x in arka + orta + on + ek]))
    # her istasyonun yarı genişlik oranı
    def oran(x):
        if x > xb - R0:
            d = min(1.0, (x - (xb - R0)) / R0)
            return max(0.06, (1 - d ** 4) ** 0.25)
        if x < xa + R1:
            d = min(1.0, ((xa + R1) - x) / R1)
            return max(0.06, (1 - d ** 4) ** 0.25)
        return 1.0
    ghmax = max(v for _, v in P['gh'])
    NH = 12
    kes = []  # her istasyon: yarım kesit noktaları (y, z) h=0..11
    for x in xs:
        f = oran(x)
        w = W / 2 * f * ip(P.get('wPlan', [(xa, 1), (xb, 1)]), x)
        zb, zs, gh = ip(P['zb'], x), ip(P['zs'], x), ip(P['gh'], x)
        t = gh / ghmax
        wg = P['wg'] * f / max(f, 1e-3) * min(1.0, f * 1.15)
        H = zs - zb
        alt = [(0, zb), (0.72 * w, zb), (0.95 * w, zb + 0.05), (w, zb + 0.26 * H), (w * 1.0, zb + 0.62 * H), (0.975 * w, zs - 0.06), (0.93 * w, zs)]
        c = P.get('tac', 0.06)
        kaput = [(0.8 * w, zs + 0.35 * c), (0.6 * w, zs + 0.65 * c), (0.4 * w, zs + 0.85 * c), (0.2 * w, zs + 0.96 * c), (0, zs + c)]
        k = P['kabin']
        wgf = min(wg, 0.93 * w)
        kab = [(k[0] * w, zs + 0.015), (k[1] * w + (1 - k[1]) * wgf * 0 + (wgf - k[1] * w) * 0.55, zs + 0.5 * gh),
               (wgf, zs + gh - P.get('tavanR', 0.07)), (0.78 * wgf, zs + gh), (0, zs + gh + 0.02)]
        ust = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(kaput, kab)]
        kes.append((x, w, zs, gh, t, alt + ust))
    # halka: sağ 0..11, sol 10..1  → 22 nokta
    bm = bmesh.new()
    halka = []
    for (x, w, zs, gh, t, pts) in kes:
        r = [bm.verts.new((x, pts[h][0], pts[h][1])) for h in range(NH)]
        l = [bm.verts.new((x, -pts[h][0], pts[h][1])) for h in range(NH - 2, 0, -1)]
        halka.append(r + l)
    n = len(halka[0])
    bant = list(range(NH - 1)) + list(range(NH - 2, -1, -1))  # yüz j: hangi yarım bant (h..h+1)
    bilgi = []
    for i in range(len(halka) - 1):
        a, b = halka[i], halka[i + 1]
        for j in range(n):
            j2 = (j + 1) % n
            try:
                f = bm.faces.new((a[j], a[j2], b[j2], b[j]))
            except ValueError:
                continue
            bilgi.append((f, i, bant[j], j < NH - 1))
    # uç kapakları
    for hh in (halka[0], halka[-1]):
        try:
            bm.faces.new(hh)
        except ValueError:
            pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # malzeme bölgeleri
    ad = ['oto_boya', 'cam', 'sasi', 'far', 'stop', 'siyah', 'sinyal']
    idx = {a: i for i, a in enumerate(ad)}
    for (f, i, bnd, sag) in bilgi:
        x0, x1 = kes[i][0], kes[i + 1][0]
        xm = (x0 + x1) / 2
        w = min(kes[i][1], kes[i + 1][1])
        t = (kes[i][4] + kes[i + 1][4]) / 2
        wr = w / (W / 2)
        m = 'oto_boya'
        kural = P['bolge'](xm, x0, x1, bnd, wr, t, P)
        if kural:
            m = kural
        f.material_index = idx[m]
    me = bpy.data.meshes.new('govde')
    bm.to_mesh(me)
    bm.free()
    for a in ad:
        me.materials.append(MATS[a])
    o = bagla(me, 'govde')
    md = o.modifiers.new('ss', 'SUBSURF')
    md.levels = P.get('ss', 1)
    md.render_levels = md.levels
    uygula(o, md)
    # tekerlek yuvaları
    for xw in P['tekerX']:
        bpy.ops.mesh.primitive_cylinder_add(radius=P['r'] + 0.07, depth=W + 0.4, location=(xw, 0, P['r'] + 0.02), rotation=(math.pi / 2, 0, 0), vertices=40)
        c = bpy.context.object
        md = o.modifiers.new('b', 'BOOLEAN')
        md.object = c
        md.operation = 'DIFFERENCE'
        md.solver = 'EXACT'
        uygula(o, md)
        bpy.data.objects.remove(c)
        # çamurluk içi (koyu)
        bpy.ops.mesh.primitive_cylinder_add(radius=P['r'] + 0.068, depth=W - 0.18, location=(xw, 0, P['r'] + 0.02), rotation=(math.pi / 2, 0, 0), vertices=32, end_fill_type='NOTHING')
        ic = bpy.context.object
        ic.name = 'camurluk'
        ic.data.materials.append(MATS['sasi'])
        bm = bmesh.new(); bm.from_mesh(ic.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.04 * 0], context='VERTS') if False else None
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.to_mesh(ic.data); bm.free()
    yumusak(o, 50)
    return o


# ------------------------------------------------------------------ tekerlek: torna profili
def torna(ad, profil, seg, m, loc, s):
    """profil: (yarıçap, y) noktaları, Y ekseni etrafında döner."""
    bm = bmesh.new()
    halkalar = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        halkalar.append([bm.verts.new((r * math.cos(a), y * s, r * math.sin(a))) for r, y in profil])
    for k in range(seg):
        A, B = halkalar[k], halkalar[(k + 1) % seg]
        for j in range(len(profil) - 1):
            bm.faces.new((A[j], A[j + 1], B[j + 1], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(ad)
    bm.to_mesh(me); bm.free()
    me.materials.append(m)
    o = bagla(me, ad)
    o.location = loc
    for p in me.polygons:
        p.use_smooth = True
    return o


def tekerlek(loc, r, gen, kol=5, jantR=0.64):
    lastik = mat('lastik', '#1b1c1e', 0.9)
    jant = mat('jant', '#b9bec6', 0.3, 1.0)
    gobek = mat('gobek', '#2a2c30', 0.5, 0.6)
    disk = mat('celik', '#7c8088', 0.45, 1.0)
    s = 1 if loc[1] > 0 else -1
    g = gen / 2
    rj = r * jantR
    # lastik: sırt, omuz, yanak, topuk
    torna('lastik', [(rj * 0.98, -g * 0.92), (r * 0.9, -g), (r * 0.985, -g * 0.85), (r, -g * 0.55), (r, g * 0.55), (r * 0.985, g * 0.85),
                     (r * 0.9, g), (rj * 0.98, g * 0.92)], 32, lastik, loc, 1)
    # jant dudağı + içi koyu fıçı
    torna('jant', [(rj * 0.86, g * 0.55), (rj, g * 0.8), (rj * 1.02, g * 0.88), (rj * 0.97, g * 0.9)], 32, jant, loc, s)
    torna('gobek', [(rj * 0.86, g * 0.55), (rj * 0.86, -g * 0.7), (0.05, -g * 0.7)], 20, gobek, loc, s)
    # fren diski
    torna('celik', [(rj * 0.72, -g * 0.15), (rj * 0.72, -g * 0.35), (0.06, -g * 0.35)], 20, disk, loc, s)
    # kollar
    for k in range(kol):
        a = 2 * math.pi * k / kol
        bm = bmesh.new()
        w0, w1 = 0.045 * r / 0.31, 0.03 * r / 0.31
        r0, r1 = 0.07 * r / 0.31, rj * 0.9
        y0, y1 = g * 0.78, g * 0.62
        ps = []
        for (rr, ww, yy) in ((r0, w0, y0), (r1, w1, y1)):
            for sgn in (-1, 1):
                for dy in (0, -0.025):
                    ps.append(((rr, sgn * ww), yy + dy))
        vs = []
        for (rr, tw), yy in ps:
            x = rr * math.cos(a) - tw * math.sin(a)
            z = rr * math.sin(a) + tw * math.cos(a)
            vs.append(bm.verts.new((x, yy * s, z)))
        # 8 köşe: kutu
        f = lambda *i: bm.faces.new([vs[j] for j in i])
        f(0, 2, 6, 4); f(1, 5, 7, 3); f(0, 1, 3, 2); f(4, 6, 7, 5); f(0, 4, 5, 1); f(2, 3, 7, 6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        me = bpy.data.meshes.new('kol'); bm.to_mesh(me); bm.free(); me.materials.append(jant)
        o = bagla(me, 'kol'); o.location = loc
    torna('gobek', [(0.0, g * 0.8), (0.055 * r / 0.31, g * 0.8), (0.07 * r / 0.31, g * 0.74)], 16, gobek, loc, s)


def kaplama(ad, poli, govdeO, m, yon=1, ofs=0.004, kes=3):
    """(y, z) çokgenini gövdenin ön (yon=1) veya arka (yon=-1) yüzüne X yönünde yansıtır."""
    bm = bmesh.new()
    X = yon * 4.0
    vs = [bm.verts.new((X, y, z)) for y, z in poli]
    es = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=es)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=kes, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(ad); bm.to_mesh(me); bm.free()
    me.materials.append(m)
    o = bagla(me, ad)
    md = o.modifiers.new('sw', 'SHRINKWRAP'); md.target = govdeO; md.wrap_method = 'PROJECT'
    md.use_project_x = True; md.use_negative_direction = True; md.use_positive_direction = True; md.offset = ofs
    md.project_limit = 6.0
    uygula(o, md)
    # gövdeye isabet etmeyen köşeler X'te kalır: onları sil
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) > 3.5], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces:
        if f.normal.x * yon < 0:
            f.normal_flip()
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return o


def ayna2(poli):
    return poli + [(-y, z) for y, z in reversed(poli)]


def kutu(ad, boy, loc, m, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = ad
    o.scale = boy
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = 2
        uygula(o, md)
        for p in o.data.polygons:
            p.use_smooth = True
    o.data.materials.append(m)
    return o


def elips(ad, r, loc, m, olcek):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=16, ring_count=8)
    o = bpy.context.object
    o.name = ad
    o.scale = olcek
    bpy.ops.object.transform_apply(scale=True)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(m)
    return o


def plaka(x, z, yon):
    p = mat('plaka', '#f3f3f0', 0.45)
    tr = mat('laci', '#1c3d8f', 0.4)
    kutu('plaka', (0.02, 0.52, 0.112), (x, 0, z), p)
    kutu('plaka_tr', (0.022, 0.06, 0.112), (x + 0.001 * yon, 0.23, z), tr)


def export(fn):
    ms = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.join()
    o = bpy.context.object
    # kullanılmayan malzeme yuvalarını at
    bpy.ops.object.material_slot_remove_unused()
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB', use_selection=True, export_apply=True)
    print('yazıldı', fn, len(o.data.polygons), 'yüz', os.path.getsize(os.path.join(OUT, fn)) // 1024, 'KB')


# ------------------------------------------------------------------ binek (sedan) + taksi
def sedan_bolge(xm, x0, x1, b, wr, t, P):
    L = P['L']; xf, xr = L / 2, -L / 2
    # alt taban
    if b <= 1:
        return 'sasi'
    # kapı aralıkları (gövde yanında, camın altına kadar)
    for s in P['aralik']:
        if x0 < s < x1 and 1 <= b <= 6:
            return 'sasi'
    # kaput / bagaj kapağı aralığı (üstte enine)
    for s in P.get('ustAralik', []):
        if x0 < s < x1 and b >= 6 and t < 0.05:
            return 'sasi'
    on = xm > xf - P['Ron'] * 0.55
    arka = xm < xr + P['Rarka'] * 0.55
    # camlar
    if t > 0.12:
        # ön cam / arka cam: tavanın ortası ve kenarı
        if b in (9, 10) and P['onCam'][0] < xm < P['onCam'][1]:
            return 'cam'
        if b in (9, 10) and P['arkaCam'][0] < xm < P['arkaCam'][1]:
            return 'cam'
        if b in (7, 8):
            for a0, a1 in P['yanCam']:
                if a0 < xm < a1 and t > 0.55:
                    return 'cam'
            if P['onCam'][0] + 0.12 < xm < P['onCam'][1]:
                return 'siyah'
            return 'siyah' if t > 0.55 else None
    return None


def sedan(renk='#c9ccd1', ad='otomobil', taksi=False):
    reset()
    boya = mat('oto_boya', renk, 0.32)
    mat('cam', '#1b232b', 0.05, 0.0)
    mat('sasi', '#1e2023', 0.6)
    mat('far', '#f3f1ea', 0.08, 0.0, emit=1.5)
    mat('stop', '#b3140c', 0.2, 0.0, emit=1.0)
    mat('siyah', '#141518', 0.45)
    mat('sinyal', '#ffa21a', 0.3, 0, emit=0.5)
    L, W = 4.5, 1.78
    xw0, xw1, xr1, xr0 = 1.02, 0.16, -0.78, -1.5
    P = dict(L=L, W=W, Ron=0.34, Rarka=0.3, r=0.315, tekerX=(1.33, -1.31), wg=0.71, kabin=(0.9, 0.9), tac=0.035,
             zb=[(-2.25, 0.34), (-2.05, 0.26), (-1.6, 0.21), (1.6, 0.21), (2.05, 0.27), (2.25, 0.33)],
             zs=[(-2.25, 0.9), (-2.18, 0.97), (-1.95, 1.02), (-1.4, 1.03), (-0.5, 1.0), (0.6, 0.98), (1.02, 0.96), (1.6, 0.91), (2.0, 0.86), (2.25, 0.8)],
             gh=[(-2.25, 0), (xr0, 0), (xr1, 0.44), (-0.3, 0.47), (xw1, 0.465), (xw0, 0), (2.25, 0)],
             aralik=[0.98, -0.12, -1.12], ustAralik=[1.08, -1.58],
             onCam=(xw1 - 0.02, xw0 + 0.02), arkaCam=(xr0 - 0.02, xr1 + 0.02), yanCam=[(-0.05, xw0 - 0.12), (-1.05, -0.2), (xr0 + 0.12, -1.13)],
             bolge=sedan_bolge, nOrta=34)
    o = govde(P)
    far = MATS['far']; siyah = MATS['siyah']; stop = MATS['stop']; krom = mat('krom', '#d6dade', 0.15, 1.0)
    for s in (1, -1):
        kaplama('far', [(s * y, z) for y, z in [(0.4, 0.735), (0.66, 0.765), (0.8, 0.77), (0.85, 0.72), (0.8, 0.66), (0.52, 0.655), (0.4, 0.69)]], o, far, 1)
        kaplama('sis', [(s * (0.66 + 0.05 * math.cos(a)), 0.43 + 0.03 * math.sin(a)) for a in np.linspace(0, 6.28, 12, endpoint=False)], o, far, 1, kes=1)
        kaplama('stop', [(s * y, z) for y, z in [(0.4, 0.86), (0.78, 0.875), (0.86, 0.85), (0.86, 0.77), (0.62, 0.76), (0.4, 0.79)]], o, stop, -1)
        kaplama('geri', [(s * y, z) for y, z in [(0.44, 0.835), (0.56, 0.84), (0.56, 0.8), (0.44, 0.8)]], o, far, -1, ofs=0.006, kes=1)
    kaplama('izgara', [(-0.36, 0.7), (0.36, 0.7), (0.3, 0.55), (-0.3, 0.55)], o, siyah, 1)
    kaplama('izgara_krom', [(-0.37, 0.715), (0.37, 0.715), (0.36, 0.7), (-0.36, 0.7)], o, krom, 1, ofs=0.006, kes=1)
    kaplama('hava', [(-0.55, 0.32), (0.55, 0.32), (0.6, 0.45), (0.5, 0.48), (-0.5, 0.48), (-0.6, 0.45)], o, siyah, 1)
    # aynalar, kollar, silecekler, plakalar
    for s in (1, -1):
        elips('ayna', 0.07, (0.86, s * 0.98, 1.06), MATS['oto_boya'], (1.0, 1.25, 0.8))
        kutu('ayna_kol', (0.06, 0.1, 0.03), (0.88, s * 0.9, 1.03), MATS['siyah'])
        for xk in (0.32, -0.68):
            kutu('kol', (0.13, 0.025, 0.028), (xk, s * 0.885, 0.9), MATS['siyah'], 0.006)
    for yy in (-0.25, 0.3):
        kutu('silecek', (0.04, 0.55, 0.012), (xw0 - 0.06, yy, 0.98), MATS['siyah'], rot=(0, 0.6, 0.12))
    plaka(L / 2 + 0.01, 0.5, 1)
    plaka(-L / 2 - 0.005, 0.66, -1)
    for xw in P['tekerX']:
        for s in (1, -1):
            tekerlek((xw, s * 0.78, P['r']), P['r'], 0.205)
    if taksi:
        tabela = mat('taksi_beyaz', '#fffdf0', 0.4, 0, emit=0.6)
        siyah = mat('taksi_siyah', '#121212', 0.5)
        kutu('tepe', (0.26, 0.6, 0.14), (-0.3, 0, 1.55), tabela, 0.03)
        kutu('tepe_ayak', (0.2, 0.42, 0.03), (-0.3, 0, 1.475), siyah)
        for s in (1, -1):
            for i in range(16):
                kutu('dama', (0.12, 0.012, 0.055), (-1.75 + i * 0.235, s * 0.895, 0.6 + (i % 2) * 0.055), siyah)
    export(ad + '.glb')


# ------------------------------------------------------------------ kargo vanı (panelvan)
def van_bolge(xm, x0, x1, b, wr, t, P):
    L = P['L']; xf, xr = L / 2, -L / 2
    if b <= 1:
        return 'sasi'
    for s in P['aralik']:
        if x0 < s < x1 and 1 <= b <= 9:
            return 'sasi'
    on = xm > xf - P['Ron'] * 0.55
    arka = xm < xr + P['Rarka'] * 0.6
    if on and b <= 2:
        return 'siyah'
    if arka:
        if b in (4, 5, 6) and 0.8 < wr < 0.97:
            return 'stop'
        if b <= 2:
            return 'siyah'
    # yan alt şerit (çizik koruma)
    if b == 2 and not on and not arka:
        return 'siyah'
    if t > 0.1:
        if b in (9, 10) and P['onCam'][0] < xm < P['onCam'][1]:
            return 'cam'
        if b in (7, 8):
            for a0, a1 in P['yanCam']:
                if a0 < xm < a1 and t > 0.3:
                    return 'cam'
    return None


def van(ad='minibus'):
    reset()
    mat('oto_boya', '#f6f6f3', 0.3)  # beyaz gövde, turuncu/lacivert şerit oyunda logoyla
    mat('cam', '#1b232b', 0.05, 0.0)
    mat('sasi', '#1e2023', 0.6)
    mat('far', '#f3f1ea', 0.08, 0.0, emit=1.5)
    mat('stop', '#b3140c', 0.2, 0.0, emit=1.0)
    mat('siyah', '#16171a', 0.55)
    mat('sinyal', '#ffa21a', 0.3, 0, emit=0.5)
    L, W = 4.6, 1.86
    xw0, xw1 = 1.32, 0.42
    P = dict(L=L, W=W, Ron=0.5, Rarka=0.2, r=0.33, tekerX=(1.45, -1.4), wg=0.86, kabin=(0.96, 0.95), tac=0.05, tavanR=0.1,
             zb=[(-2.3, 0.4), (-2.15, 0.3), (-1.8, 0.26), (1.7, 0.26), (2.1, 0.3), (2.3, 0.4)],
             zs=[(-2.3, 1.02), (-1.5, 1.06), (0.5, 1.08), (xw0, 1.1), (1.8, 1.07), (2.1, 1.03), (2.3, 0.99)],
             gh=[(-2.3, 0.8), (xw1, 0.8), (xw0, 0.0), (2.3, 0.0)],
             aralik=[1.3, 0.38, -0.55, -2.17], onCam=(xw1 - 0.05, xw0 + 0.02), yanCam=[(0.47, xw0 - 0.1)],
             bolge=van_bolge, nOrta=36)
    o = govde(P)
    far = MATS['far']; siyah = MATS['siyah']
    for s in (1, -1):
        kaplama('far', [(s * y, z) for y, z in [(0.5, 0.98), (0.84, 1.0), (0.9, 0.93), (0.86, 0.84), (0.6, 0.83), (0.5, 0.88)]], o, far, 1)
        kaplama('sis', [(s * (0.7 + 0.05 * math.cos(a)), 0.47 + 0.03 * math.sin(a)) for a in np.linspace(0, 6.28, 12, endpoint=False)], o, far, 1, kes=1)
    kaplama('izgara', [(-0.45, 0.93), (0.45, 0.93), (0.42, 0.72), (-0.42, 0.72)], o, siyah, 1)
    kaplama('hava', [(-0.6, 0.36), (0.6, 0.36), (0.66, 0.52), (-0.66, 0.52)], o, siyah, 1)
    for s in (1, -1):
        kutu('ayna', (0.12, 0.05, 0.24), (1.2, s * 1.0, 1.28), MATS['siyah'], 0.025, rot=(0, 0, s * 0.2))
        kutu('ayna_kol', (0.06, 0.12, 0.04), (1.22, s * 0.94, 1.2), MATS['siyah'])
        kutu('kol', (0.14, 0.025, 0.03), (0.6, s * 0.93, 1.0), MATS['siyah'], 0.006)
        kutu('kol2', (0.14, 0.025, 0.03), (0.2, s * 0.93, 1.0), MATS['siyah'], 0.006)
        kutu('ray', (1.1, 0.02, 0.025), (-0.15, s * 0.93, 1.72), MATS['siyah'])
    for yy in (-0.3, 0.35):
        kutu('silecek', (0.04, 0.6, 0.012), (xw0 - 0.08, yy, 1.1), MATS['siyah'], rot=(0, 0.45, 0.12))
    # arka kapı kolu
    kutu('arka_kol', (0.025, 0.16, 0.03), (-L / 2 - 0.005, 0.05, 1.08), MATS['siyah'])
    plaka(L / 2 + 0.005, 0.5, 1)
    plaka(-L / 2 - 0.0, 0.5, -1)
    for xw in P['tekerX']:
        for s in (1, -1):
            tekerlek((xw, s * 0.8, P['r']), P['r'], 0.205, kol=6, jantR=0.6)
    export(ad + '.glb')


if __name__ == '__main__':
    hedef = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['otomobil', 'taksi', 'minibus']
    for h in hedef:
        if h == 'otomobil':
            sedan('#c9ccd1', 'otomobil')
        elif h == 'taksi':
            sedan('#f2c21b', 'taksi', taksi=True)
        elif h == 'minibus':
            van('minibus')
