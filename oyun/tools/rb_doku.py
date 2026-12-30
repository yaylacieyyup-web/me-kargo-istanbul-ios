# Rocketbox dokularını küçült, gerekirse yeniden boya (M.E Kargo üniforması)
import sys, os, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
RB = '/home/user/microsoft/microsoft-rocketbox/Assets/Avatars/'
OUT = '/home/user/istanbul/ham/rb/tex/'
FONT = '/usr/share/fonts/truetype/noto/NotoSans-Black.ttf'
def font(px):
    for f in [FONT, '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(f): return ImageFont.truetype(f, px)
    return ImageFont.load_default()

def hsv_kaydir(im, maske_fn, hedef_rgb, koyulastir=1.0):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6
    s = d / (mx + 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    m = maske_fn(h, s, mx)
    # hedef rengin tonu, orijinal parlaklık deseni korunur
    th, ts, tv = colorsys.rgb_to_hsv(*[c / 255 for c in hedef_rgb])
    ref = np.median(mx[m]) if m.any() else 1
    v = np.clip(mx / ref * tv * koyulastir, 0, 1)
    out = np.stack([np.zeros_like(v)] * 3, -1)
    i = np.floor(th * 6); f = th * 6 - i; p = v * (1 - ts); q = v * (1 - f * ts); t = v * (1 - (1 - f) * ts)
    i = int(i) % 6
    rgb = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)][i]
    out = np.stack(rgb, -1)
    sonuc = np.where(m[..., None], out, a)
    return Image.fromarray((np.clip(sonuc, 0, 1) * 255).astype(np.uint8))

def logo(im, merkez, genislik, aci, buyuk=True):
    W = im.size[0]
    lw = int(genislik * W); lh = int(lw * (0.42 if buyuk else 0.5))
    L = Image.new('RGBA', (lw, lh), (0, 0, 0, 0)); g = ImageDraw.Draw(L)
    px = int(lh * 0.5)
    while px > 6 and g.textlength('M.E KARGO', font=font(px)) > lw * 0.94: px -= 1
    g.text((lw / 2, lh * 0.36), 'M.E KARGO', font=font(px), fill=(20, 32, 70, 240), anchor='mm')
    f2 = font(int(lh * 0.2))
    g.text((lw / 2, lh * 0.8), 'İSTANBUL' if buyuk else 'İSTANBUL', font=f2, fill=(255, 255, 255, 230), anchor='mm')
    L = L.rotate(aci, expand=True)
    im.paste(L, (int(merkez[0] * W - L.size[0] / 2), int(merkez[1] * W - L.size[1] / 2)), L)

def isle(av, pre, boy, govde=None):
    yol = RB + av + '/Textures/'
    for parca in ['body', 'head', 'helmet', 'opacity']:
        f = yol + f'{pre}_{parca}_color.tga'
        if not os.path.exists(f): continue
        im = Image.open(f)
        if parca == 'opacity':
            im.convert('RGBA').resize((256, 256), Image.LANCZOS).save(OUT + f'{pre}_{parca}.png', optimize=True); continue
        im = im.convert('RGB')
        if parca == 'body' and govde: im = govde(im)
        b = boy if parca != 'helmet' else boy // 2
        im.resize((b, b), Image.LANCZOS).save(OUT + f'{pre}_{parca}.jpg', quality=82, optimize=True)

def kargo_polo(im):
    # kırmızı tişört → M.E turuncusu; logo göğüs ve sırta
    im = hsv_kaydir(im, lambda h, s, v: ((h < 0.035) | (h > 0.95)) & (s > 0.45) & (v > 0.12), (255, 106, 19), 0.94)
    logo(im, (0.487, 0.645), 0.12, 0, buyuk=False)
    logo(im, (0.487, 0.24), 0.26, 180, buyuk=True)
    return im

def lacivert_tulum(im):
    return hsv_kaydir(im, lambda h, s, v: (h > 0.53) & (h < 0.7) & (s > 0.35), (34, 52, 90), 1.0)

if __name__ == '__main__':
    isle('Adults/Male_Adult_06', 'm011', 1024, kargo_polo)
    for av, pre in [('Professions/Construction_Male_07', 'm107'), ('Professions/Construction_Male_08', 'm108')]:
        isle(av, pre, 512)
    for av in ['Adults/Male_Adult_05', 'Adults/Male_Adult_04', 'Professions/Business_Male_04', 'Adults/Female_Adult_04', 'Adults/Male_Adult_01', 'Adults/Female_Adult_01', 'Adults/Female_Adult_05', 'Adults/Male_Adult_13', 'Adults/Male_Adult_14', 'Professions/Construction_Female_01']:
        pre = [f for f in os.listdir(RB + av + '/Textures') if f.endswith('_body_color.tga')][0].split('_')[0]
        isle(av, pre, 512)
        print(av, pre)
