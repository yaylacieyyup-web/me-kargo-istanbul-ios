#!/usr/bin/env python3
"""oyun/ (3D oyunun kaynağı) -> www/ (iPhone uygulamasının içindeki oyun).
Oyunu derler (oyun/tools/derle.sh), çıktıyı www/ klasörüne kopyalar, test kancalarını kapatır.
Çalıştır: python3 scripts/build_www.py   (önce bir kez: cd oyun && npm ci)"""
import os, re, shutil, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = os.path.join(R, 'oyun')
if not os.path.isdir(os.path.join(O, 'node_modules')):
    subprocess.check_call(['npm', 'ci', '--no-audit', '--no-fund'], cwd=O)
subprocess.check_call(['sh', 'tools/derle.sh'], cwd=O)
W = os.path.join(R, 'www')
shutil.rmtree(W, ignore_errors=True)
shutil.copytree(os.path.join(O, 'dist'), W)
p = os.path.join(W, 'index.html')
s = open(p, encoding='utf-8').read()
s, n = re.subn(r'<html lang="tr"', '<html lang="tr" class="app"', s, count=1)
assert n == 1, '<html> etiketi bulunamadı'
s = re.sub(r'<meta name="claude:[^>]*>\s*', '', s)
open(p, 'w', encoding='utf-8').write(s)
bad = [f for f in ('index.html', 'oyun.js') if re.search(r'https?://(?!www\.w3\.org|blog\.selfshadow)', open(os.path.join(W, f), encoding='utf-8').read())]
assert not bad, 'internet adresi kaldı: %s' % bad
toplam = sum(os.path.getsize(os.path.join(a, f)) for a, _, fs in os.walk(W) for f in fs)
print('www/ hazır (%.1f MB)' % (toplam / 1e6))
