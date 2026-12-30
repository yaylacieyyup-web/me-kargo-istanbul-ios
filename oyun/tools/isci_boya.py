"""OTAĞ köylü modelinin dokusunu M.E Kargo elemanı kıyafetine boyar.
   python tools/isci_boya.py ham/koylu2.glb assets/isci.glb [önizleme.png]"""
import io, sys, numpy as np
from PIL import Image
from pygltflib import GLTF2
g = GLTF2().load(sys.argv[1])
blob = g.binary_blob()
bv = g.bufferViews[g.images[0].bufferView]
img = Image.open(io.BytesIO(blob[bv.byteOffset:bv.byteOffset + bv.byteLength])).convert('RGB')
a = np.asarray(img).astype(np.float32)
R, G, B = a[..., 0], a[..., 1], a[..., 2]
lum = 0.3 * R + 0.59 * G + 0.11 * B
H, W = lum.shape
yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
ten = (R > 120) & (R - B > 45) & (R - G > 15) & (G - B > 8)
def boya(mask, rgb, kontrast=1.0):
    m = max(1.0, lum[mask].mean())
    f = np.clip((lum[mask] / m) ** kontrast, 0.45, 1.5)[:, None]
    a[mask] = np.clip(np.array(rgb, np.float32)[None, :] * f, 0, 255)
ust = (xx >= .5) & (yy < .465) & ~ten
boya(ust, (32, 44, 78), 0.7)                          # lacivert pantolon ve gömlek kolları
yelek = (xx < .5) & (yy >= .5) & (yy < .745)
boya(yelek, (255, 112, 28), 0.5)                      # turuncu reflektörlü yelek
for y0 in (.585, .655):
    a[yelek & (yy > y0) & (yy < y0 + .018)] = (222, 228, 234)
kemer = (xx >= .5) & (yy >= .5) & (yy < .745)
boya(kemer, (28, 30, 36), 0.6)                        # siyah kemer
baret = (xx < .25) & (yy >= .75)
boya(baret, (245, 196, 32), 0.2)                      # sarı baret
baret_ust = (((xx - .43) ** 2 + (yy - .42) ** 2) < .0036) | ((xx > .06) & (xx < .44) & (yy > .305) & (yy < .375))
boya(baret_ust, (245, 196, 32), 0.2)
out = Image.fromarray(a.astype(np.uint8))
if len(sys.argv) > 3: out.resize((512, 512)).save(sys.argv[3])
buf = io.BytesIO(); out.save(buf, 'WEBP', quality=88); nb = buf.getvalue()
blob = blob + b'\0' * ((-len(blob)) % 4)
bv.byteOffset = len(blob); bv.byteLength = len(nb)
blob = blob + nb + b'\0' * ((-len(nb)) % 4)
g.buffers[0].byteLength = len(blob)
g.set_binary_blob(blob)
g.save_binary(sys.argv[2])
print('yazıldı', sys.argv[2])
