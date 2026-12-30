#!/bin/sh
# dist/ klasörünü hazırlar (v3)
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/assets/m
npx esbuild src/oyun.js --bundle --minify --format=iife --outfile=dist/oyun.js --log-level=warning
cp src/index.html KAYNAKLAR.txt dist/
# meshopt sıkıştırılmış modeller + sıkıştırmasız yedekleri (WebAssembly açılmazsa)
for f in kamyon minibus raf bant palet kedi cay otomobil ev yorgan yemekmasasi banko tepsi otobus durak apt1 apt2 apt3 apt4 agac1 agac2 taksi marti otomobil_lod taksi_lod; do cp assets/m/$f.glb dist/assets/m/; done
mkdir -p dist/assets/rb
cp assets/rb/*.glb dist/assets/rb/
cp assets/rb_anim_m.glb assets/rb_anim_f.glb assets/ROCKETBOX_LICENSE.txt dist/assets/
cp assets/archivo*.woff2 assets/kapak.jpg dist/assets/
mkdir -p dist/assets/doku && cp assets/doku/*.jpg dist/assets/doku/
for f in hit coin good lose tick win adim dusme kasa korna miyav cay muzik; do cp assets/$f.mp3 dist/assets/; done
du -sh dist; du -sh dist/assets/m
