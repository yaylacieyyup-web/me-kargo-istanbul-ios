// İstanbul Kargo — v3
// Kamyon gelir → koliyi indir → banda koy (tarayıcı okur) → ilçe rafına yerleştir
// Hafif, parlak, stilize: tek ışık + gökyüzü ışığı, birleştirilmiş sabit geometri, koli başına tek çizim.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SU from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gorselKur, GercekMat, GercekFizik, yuzeyAyarla, fizikliMi, gercekOnce, gercekAnahtar, ADIM } from './gorsel.js';

const $ = id => document.getElementById(id);
const TR = n => Math.round(n).toLocaleString('tr-TR');
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const sec = a => a[Math.floor(Math.random() * a.length)];
const MOBIL = matchMedia('(pointer:coarse)').matches;
const UP = new THREE.Vector3(0, 1, 0);

/* ================= kayıt ================= */
const KEY = 'meKargoIstanbul3';
const S = { gun: 1, kasa: 0, toplam: 0, kirik: 0, kalite: MOBIL ? 1 : 2, ses: 1, muzik: 1, yildiz: {}, yuk: {}, enKombo: 0, xp: 0, seri: 0, sonGiris: '', lig: { hafta: -1, puan: [] }, kupa: 0, rekor: 0 };
try {
  const v = localStorage.getItem(KEY);
  if (v) Object.assign(S, JSON.parse(v));
  else {
    const e = JSON.parse(localStorage.getItem('meKargoIstanbul2') || 'null');
    if (e) { S.gun = e.gun || 1; S.kasa = e.kasa || 0; S.toplam = e.toplam || 0; if (e.kalite != null) S.kalite = Math.min(2, e.kalite); }
  }
} catch (e) {}
// iPhone'da tam grafik belleği aşıp sahneyi kaybettiriyordu: telefonda hafif başla (menüden yükseltilebilir)
if (MOBIL && !S.kalV2) { S.kalite = 0; S.kalV2 = 1; }
const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ================= renkler ================= */
const P = { tur: '#ff6a13', laci: '#1e3566', koyu: '#14203f', krem: '#f6f0e4', sari: '#ffc21a', zemin: '#dcd7ce', yesil: '#14935a' };
const ILCE = [
  { ad: 'Kadıköy', renk: '#ef4b3c' },
  { ad: 'Beşiktaş', renk: '#2f7de1' },
  { ad: 'Fatih', renk: '#13a89e' },
  { ad: 'Üsküdar', renk: '#8f5ad6' },
  { ad: 'Şişli', renk: '#f2a900' },
];
const BUYUK = s => s.toLocaleUpperCase('tr-TR');

/* ================= işleyici, sahne ================= */
const cv = $('view');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', stencil: false });
R.outputColorSpace = THREE.SRGBColorSpace;
R.toneMapping = THREE.NeutralToneMapping;
R.toneMappingExposure = 1.0;
R.shadowMap.type = THREE.PCFShadowMap;
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (S.kalite > 0) S.kalite = 0; S.baglamKayip = (S.baglamKayip || 0) + 1; kaydet();
  const m = document.createElement('div'); m.textContent = 'Grafik yeniden başlatılıyor…';
  m.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#14203f;color:#fff;font:700 20px sans-serif;z-index:99';
  document.body.appendChild(m); setTimeout(() => location.reload(), 900);
}, false);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(58, 1, 0.08, 140);
// görüntü: güneş, gökyüzü, gölge, yansıma, son işlem → gorsel.js
const gorsel = gorselKur(R, scene, cam);
gorsel.kalite(S.kalite);

function kaliteKur() {
  const k = S.kalite;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, [MOBIL ? 1.3 : 1, 1.5, 2][k]));
  gorsel.kalite(k);
  for (const b of bloblar) b.visible = k === 0 && ADIM < 3; // gerçek gölge yoksa (test modu) yuvarlak gölge
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
  boyut();
}

/* ================= dokular ================= */
function tuval(w, h, ciz) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  ciz(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const FONT = (w, px) => `${w} ${px}px Archivo, Arial, sans-serif`;
function sigdir(g, s, w, px, ag = 900) {
  g.font = FONT(ag, px);
  while (g.measureText(s).width > w && px > 8) { px -= 2; g.font = FONT(ag, px); }
}
function yuvarlak(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
/* oyuncunun kargo firması */
const FIRMA_VARSAYILAN = 'M.E Kargo';
const firmaAd = () => (S.firma || FIRMA_VARSAYILAN).trim() || FIRMA_VARSAYILAN;
const FIRMA = () => BUYUK(firmaAd());
const firmaKisa = () => { const k = FIRMA().split(/\s+/).filter(Boolean); return k[0].length <= 4 ? k[0] : k.slice(0, 3).map(x => x[0]).join(''); };
const MARKA = []; // firma adını taşıyan tabelalar: ad değişince yeniden çizilir
function tabelaDoku(yazi, renk, w, h, opt) {
  const pw = opt.pw || 512, ph = opt.ph || Math.round(pw * h / w);
  return tuval(pw, ph, (g, W, H) => {
    g.fillStyle = renk; g.fillRect(0, 0, W, H);
    if (opt.kenar) { g.strokeStyle = opt.kenar; g.lineWidth = H * 0.08; g.strokeRect(0, 0, W, H); }
    g.fillStyle = opt.yazi || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    sigdir(g, yazi, W * 0.88, H * (opt.alt ? 0.44 : 0.62));
    g.fillText(yazi, W / 2, opt.alt ? H * 0.4 : H * 0.54);
    if (opt.alt) { g.globalAlpha = 0.9; sigdir(g, opt.alt, W * 0.88, H * 0.2, 700); g.fillText(opt.alt, W / 2, H * 0.78); }
  });
}
function tabelaMat(yazi, renk, w, h, opt = {}) {
  const marka = yazi === MARKA_YAZI;
  if (marka) yazi = FIRMA();
  const t = tabelaDoku(yazi, renk, w, h, opt);
  const tm = new GercekMat({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: opt.parla ?? 0.3, side: opt.cift ? THREE.DoubleSide : THREE.FrontSide, roughness: 0.55 });
  tm.userData.yuzey = 'tabela';
  if (marka) MARKA.push({ tm, renk, w, h, opt });
  return tm;
}
const MARKA_YAZI = '\u0001firma';
function markaYenile() {
  for (const m of MARKA) {
    const eski = m.tm.map, t = tabelaDoku(FIRMA(), m.renk, m.w, m.h, m.opt);
    m.tm.map = t; m.tm.emissiveMap = t; m.tm.needsUpdate = true; eski && eski.dispose();
  }
  document.title = 'İstanbul Kargo';
}
function tabela(yazi, renk, w, h, opt) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tabelaMat(yazi, renk, w, h, opt));
  scene.add(m); return m;
}

/* ================= malzemeler ================= */
const LC = {};
function L(renk, opt = {}) {
  const k = renk + '|' + (opt.e || 0) + '|' + (opt.cast === false ? 0 : 1) + '|' + (opt.ad || '');
  if (LC[k]) return LC[k];
  const m = fizikliMi(opt.ad) ? new GercekFizik({ color: renk }) : new GercekMat({ color: renk });
  if (opt.e) { m.emissive.set(opt.er || renk); m.emissiveIntensity = opt.e; }
  m.name = opt.ad || ''; yuzeyAyarla(m, opt.ad || '');
  if (opt.cast === false) m.userData.golgesiz = true;
  return (LC[k] = m);
}
// glTF malzemelerini (Blender'dan) stilize paletle eşleştir
const ADRENK = {
  raf_dikme: P.laci, raf_kiris: P.tur, raf_tel: '#c9d0d8',
  turuncu: P.tur, laci: P.laci, kasa_boya: '#fbfaf6', kasa_ic: '#dfe3e8', kasa_taban: '#b98a5a', sasi: '#2c3038', krom: '#d2d8df',
  cam: '#1d262f', lastik: '#202226', jant: '#c4cad2', gobek: '#2a2a2a', plaka: '#f4f4f4', far: '#fff6d0', stop: '#ff3b2a', sinyal: '#ffa21a',
  bant_govde: '#aeb7c2', kayis: '#2b2f36', bant_sari: P.sari, motor: P.laci, siyah: '#23262c', led: '#21d07a',
  palet_ahsap: '#c99459', palet_ahsap2: '#b07b45',
  masa_ahsap: '#a8693a', masa_ust: '#f4f0e8', celik: '#c8ced6', cay_kirmizi: '#c63b2c', cay_cam: '#e8f1f6', cay_rengi: '#b5401c',
  kedi_tur: '#f39340', kedi_acik: '#fff0dc', kedi_koyu: '#2a1d14', kedi_pembe: '#f6a3a8', kedi_cizgi: '#c9631f',
};
const EMIS = { far: 0.9, stop: 0.7, sinyal: 0.7, led: 1.2, apt_isik: 0.85, apt_vitrin: 0.18, taksi_beyaz: 0.5 };
const DOKULU = {};
function lamb(m) {
  if (m.userData && m.userData.bizim) return m;
  const ad = m.name || '';
  if (m.map) { // fotoğraf dokulu malzeme (ağaçlar): dokuyu koru, yapraklar alfa ile kesilir
    if (DOKULU[ad]) return DOKULU[ad];
    const n = new GercekMat({ map: m.map, color: 0xffffff, roughness: 0.8 });
    n.name = ad; yuzeyAyarla(n, ad);
    if (/yaprak/.test(ad)) { n.alphaTest = 0.5; n.side = THREE.DoubleSide; n.alphaToCoverage = true; n.userData.yuzey = 'yaprakF'; n.roughness = 0.75; }
    n.userData.bizim = 1;
    return (DOKULU[ad] = n);
  }
  const renk = ADRENK[ad] || '#' + m.color.getHexString();
  const n = L(renk, { e: EMIS[ad], ad });
  n.userData.bizim = 1; n.name = ad;
  return n;
}

/* ================= sabit geometri birleştirme ================= */
const KOVA = new Map();
function f32(g) {
  const n = new THREE.BufferGeometry(), cnt = g.getAttribute('position').count;
  for (const [a, sz] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const s = g.getAttribute(a), arr = new Float32Array(cnt * sz);
    if (s) for (let i = 0; i < cnt; i++) { arr[i * sz] = s.getX(i); arr[i * sz + 1] = s.getY(i); if (sz === 3) arr[i * sz + 2] = s.getZ(i); }
    n.setAttribute(a, new THREE.BufferAttribute(arr, sz));
  }
  if (g.index) n.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
  else { const ix = new Uint32Array(cnt); for (let i = 0; i < cnt; i++) ix[i] = i; n.setIndex(new THREE.BufferAttribute(ix, 1)); }
  if (!g.getAttribute('normal')) n.computeVertexNormals();
  return n;
}
function kova(mat, geo, mx) {
  const g = f32(geo); if (mx) g.applyMatrix4(mx);
  if (!KOVA.has(mat)) KOVA.set(mat, []);
  KOVA.get(mat).push(g);
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const GB = new THREE.BoxGeometry(1, 1, 1), GCy = new THREE.CylinderGeometry(1, 1, 1, 14);
const kutu = (mat, w, h, d, x, y, z, ry = 0) => kova(mat, GB, M4(x, y, z, 0, ry, 0, w, h, d));
const silindir = (mat, r, h, x, y, z) => kova(mat, GCy, M4(x, y, z, 0, 0, 0, r, h, r));
function duzlem(mat, w, h, x, y, z, rx, ry, ru = 1, rv = 1) {
  const g = new THREE.PlaneGeometry(1, 1);
  if (ru !== 1 || rv !== 1) { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv); }
  kova(mat, g, M4(x, y, z, rx, ry, 0, w, h, 1));
}
function nesne(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse(c => { if (c.isMesh) kova(lamb(c.material), c.geometry, c.matrixWorld); });
}
function birlestir() {
  for (const [mat, gs] of KOVA) {
    const m = new THREE.Mesh(mergeGeometries(gs, false), mat);
    m.castShadow = !mat.userData.golgesiz; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    scene.add(m);
    gs.forEach(g => g.dispose());
  }
  KOVA.clear();
}

/* ================= fizik ================= */
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.solver.iterations = 12; world.solver.tolerance = 0.0005;
const mKoli = new CANNON.Material('koli'), mZemin = new CANNON.Material('zemin'), mBant = new CANNON.Material('bant');
world.addContactMaterial(new CANNON.ContactMaterial(mKoli, mZemin, { friction: 0.5, restitution: 0.04 }));
world.addContactMaterial(new CANNON.ContactMaterial(mKoli, mKoli, { friction: 0.6, restitution: 0.02 }));
world.addContactMaterial(new CANNON.ContactMaterial(mKoli, mBant, { friction: 0.0, restitution: 0.0 }));
world.defaultContactMaterial.friction = 0.4;
world.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: mZemin, quaternion: new CANNON.Quaternion().setFromEuler(-Math.PI / 2, 0, 0) }));
function statik(boy, pos, q, mat = mZemin) {
  const b = new CANNON.Body({ type: CANNON.Body.STATIC, material: mat, shape: new CANNON.Box(new CANNON.Vec3(boy[0] / 2, boy[1] / 2, boy[2] / 2)) });
  b.position.set(pos.x ?? pos[0], pos.y ?? pos[1], pos.z ?? pos[2]);
  if (q) b.quaternion.set(q.x, q.y, q.z, q.w);
  b.aabbNeedsUpdate = true; b.updateAABB();
  world.addBody(b);
  return b;
}
const engeller = [];
const engel = (x0, x1, z0, z1) => engeller.push({ x0, x1, z0, z1 });
const kamEngel = [];
const gizli = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
const kamKutuG = new THREE.BoxGeometry(1, 1, 1);
function kamKutu(w, h, d, x, y, z) { const p = new THREE.Mesh(kamKutuG, gizli); p.scale.set(w, h, d); p.position.set(x, y, z); p.updateMatrixWorld(); kamEngel.push(p); }
function kamDuvar(w, h, x, y, z, rx, ry) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), gizli); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); p.updateMatrixWorld(); kamEngel.push(p); }

/* ================= depo binası ================= */
const DX = 13, DZ = 9, DH = 7, KAPI = 2.05, KAPI_H = 3.8;
const BANT = { x0: 2.0, x1: 7.0, z: -5.4, y: 0.82, tara: 4.3, hiz: 1.0 };
const T_DUR = { z: -12.55, y: -1.2 };
let kepenk, saatAkrep, saatYelkovan, panoCtx, panoTex;
const zeminRenk = (renk, t) => '#' + new THREE.Color(P.zemin).lerp(new THREE.Color(renk), t).getHexString();
function depoKur() {
  // zemin: açık epoksi, büyük karolar
  const zt = tuval(512, 512, (g, w, h) => {
    g.fillStyle = '#e2ddd4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(120,100,80,.06)' : 'rgba(255,255,255,.12)'; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    g.fillStyle = 'rgba(110,95,80,.18)';
    for (let i = 0; i <= 4; i++) { g.fillRect(i * 128 - 1, 0, 2, h); g.fillRect(0, i * 128 - 1, w, 2); }
  });
  zt.wrapS = zt.wrapT = THREE.RepeatWrapping; zt.repeat.set(DX * 2 / 4, DZ * 2 / 4);
  const zm = new GercekMat({ map: zt, roughness: 0.55 }); zm.userData.yuzey = 'zemin';
  const zem = new THREE.Mesh(new THREE.PlaneGeometry(DX * 2, DZ * 2), zm);
  zem.rotation.x = -Math.PI / 2; zem.receiveShadow = true; scene.add(zem);

  // zemin işaretleri
  const sari = L(P.sari, { cast: false });
  const cz = (m, x, z, w, d) => duzlem(m, w, d, x, 0.004, z, -Math.PI / 2, 0);
  cz(sari, 0, -3.3, 19.5, 0.12); cz(sari, 0, 3.4, 15, 0.12);
  cz(sari, -9.5, 0.05, 0.12, 6.7); cz(sari, 9.5, 0.05, 0.12, 6.7);
  cz(sari, -KAPI, -7.9, 0.12, 2.2); cz(sari, KAPI, -7.9, 0.12, 2.2);
  const tarali = new GercekMat({ map: tuval(256, 64, (g, w, h) => {
    g.fillStyle = '#23262c'; g.fillRect(0, 0, w, h); g.strokeStyle = P.sari; g.lineWidth = 14;
    for (let i = -h; i < w + h; i += 40) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
  }) }); tarali.userData.golgesiz = true;
  cz(tarali, 0, -8.45, 4.1, 1.0);
  const parkM = L(zeminRenk(P.tur, 0.3), { cast: false });
  cz(parkM, 9.0, 5.6, 6.4, 2.9);

  // duvarlar: krem alt, turuncu şerit, açık oluklu üst
  const krem = L(P.krem, { cast: false });
  const serit = L(P.tur, { cast: false });
  const supurge = L('#3a3f48', { cast: false });
  const olukT = tuval(64, 16, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#e6ebf1'); gr.addColorStop(0.5, '#f7f9fb'); gr.addColorStop(1, '#d6dde6'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  olukT.wrapS = olukT.wrapT = THREE.RepeatWrapping;
  const oluk = new GercekMat({ map: olukT }); oluk.userData.golgesiz = true;
  const A1 = 1.25, A2 = 1.5;
  const duvar = (w, x, z, ry) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    duzlem(krem, w, A1, x, A1 / 2, z, 0, ry);
    duzlem(serit, w, A2 - A1, x, (A1 + A2) / 2, z, 0, ry);
    duzlem(oluk, w, DH - A2, x, (A2 + DH) / 2, z, 0, ry, w / 0.45, 1);
    kutu(supurge, Math.abs(nz) > 0.5 ? w : 0.05, 0.14, Math.abs(nx) > 0.5 ? w : 0.05, x + nx * 0.02, 0.07, z + nz * 0.02);
  };
  duvar(DZ * 2, -DX, 0, Math.PI / 2); duvar(DZ * 2, DX, 0, -Math.PI / 2);
  { const kx0 = KAPI_X - 0.6, kx1 = KAPI_X + 0.6;
    duvar(kx0 + DX, (-DX + kx0) / 2, DZ, Math.PI); duvar(DX - kx1, (kx1 + DX) / 2, DZ, Math.PI);
    duzlem(oluk, 1.2, DH - 2.3, KAPI_X, 2.3 + (DH - 2.3) / 2, DZ, 0, Math.PI, 1.2 / 0.45, 1); }
  duvar(DX - KAPI, -(DX + KAPI) / 2, -DZ, 0); duvar(DX - KAPI, (DX + KAPI) / 2, -DZ, 0);
  duzlem(oluk, KAPI * 2, DH - KAPI_H, 0, KAPI_H + (DH - KAPI_H) / 2, -DZ, 0, 0, KAPI * 2 / 0.45, 1);
  kamDuvar(DZ * 2, DH, -DX, DH / 2, 0, 0, Math.PI / 2); kamDuvar(DZ * 2, DH, DX, DH / 2, 0, 0, -Math.PI / 2);
  kamDuvar(DX * 2, DH, 0, DH / 2, DZ, 0, Math.PI);
  kamDuvar(DX - KAPI, DH, -(DX + KAPI) / 2, DH / 2, -DZ, 0, 0); kamDuvar(DX - KAPI, DH, (DX + KAPI) / 2, DH / 2, -DZ, 0, 0);
  kamDuvar(KAPI * 2, DH - KAPI_H, 0, KAPI_H + (DH - KAPI_H) / 2, -DZ, 0, 0);
  kamDuvar(DX * 2, DZ * 2, 0, DH, 0, Math.PI / 2, 0);
  statik([0.4, DH, DZ * 2], [-DX - 0.2, DH / 2, 0]); statik([0.4, DH, DZ * 2], [DX + 0.2, DH / 2, 0]);
  statik([DX * 2, DH, 0.4], [0, DH / 2, DZ + 0.2]);
  statik([DX - KAPI, DH, 0.4], [-(DX + KAPI) / 2, DH / 2, -DZ - 0.2]); statik([DX - KAPI, DH, 0.4], [(DX + KAPI) / 2, DH / 2, -DZ - 0.2]);

  // tavan, makaslar, ışıklar
  const tavan = L('#f4f6f8', { cast: false });
  duzlem(tavan, DX * 2, DZ * 2, 0, DH, 0, Math.PI / 2, 0);
  const laci = L(P.laci);
  const laciG = L(P.laci, { cast: false });
  for (const x of [-6.5, 0, 6.5]) kutu(laciG, 0.22, 0.42, DZ * 2, x, DH - 0.25, 0);
  for (const z of [-6, -2, 2, 6]) kutu(laciG, DX * 2, 0.14, 0.12, 0, DH - 0.5, z);
  const isik = L('#ffffff', { e: 1.0, cast: false, ad: 'depo_lamba' });
  const armatur = L('#c9ced6', { cast: false });
  for (const x of [-9.75, -3.25, 3.25, 9.75]) for (const z of [-4.5, 0, 4.5]) {
    kutu(isik, 2.0, 0.06, 0.32, x, DH - 1.15, z);
    kutu(armatur, 2.1, 0.06, 0.4, x, DH - 1.1, z);
  }
  // yan pencere şeridi
  const camM = L('#bfe2ff', { e: 0.75, cast: false, ad: 'depo_pencere' });
  for (const s of [-1, 1]) for (let z = -6.6; z <= 6.6; z += 2.2) {
    duzlem(camM, 1.9, 0.85, s * (DX - 0.03), 5.7, z, 0, -s * Math.PI / 2);
    kutu(laciG, 0.06, 0.95, 0.08, s * (DX - 0.02), 5.7, z - 0.98); kutu(laciG, 0.06, 0.95, 0.08, s * (DX - 0.02), 5.7, z + 0.98);
    kutu(laciG, 0.06, 0.08, 2.0, s * (DX - 0.02), 5.24, z); kutu(laciG, 0.06, 0.08, 2.0, s * (DX - 0.02), 6.16, z);
  }
  // kolonlar: lacivert + sarı-siyah koruma
  const koruma = new GercekMat({ map: tuval(16, 128, (g, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#23262c' : P.sari; g.fillRect(0, i * h / 6, w, h / 6 + 1); } }) });
  const kolon = (x, z) => {
    kutu(laci, 0.34, DH, 0.34, x, DH / 2, z);
    kutu(koruma, 0.46, 1.0, 0.46, x, 0.5, z);
    engel(x - 0.25, x + 0.25, z - 0.25, z + 0.25); statik([0.46, DH, 0.46], [x, DH / 2, z]); kamKutu(0.46, DH, 0.46, x, DH / 2, z);
  };
  for (const x of [-6.5, 6.5]) { kolon(x, -DZ + 0.25); kolon(x, DZ - 0.25); }
  for (const z of [-1.7, 5]) { kolon(-DX + 0.25, z); kolon(DX - 0.25, z); }

  // rampa kapısı
  const sariM = L(P.sari), siyah = L('#1f2227');
  for (const s of [-1, 1]) {
    kutu(sariM, 0.18, KAPI_H, 0.24, s * (KAPI + 0.09), KAPI_H / 2, -DZ + 0.06);
    kutu(siyah, KAPI - 1.25, KAPI_H - 0.2, 0.5, s * (1.25 + (KAPI - 1.25) / 2), (KAPI_H - 0.2) / 2, -DZ - 0.3);
    statik([KAPI - 1.25, KAPI_H, 0.6], [s * (1.25 + (KAPI - 1.25) / 2), KAPI_H / 2, -DZ - 0.3]);
    kutu(siyah, 0.25, 0.35, 0.2, s * 1.45, -0.5, -DZ - 0.12);
  }
  kutu(sariM, KAPI * 2 + 0.36, 0.2, 0.24, 0, KAPI_H + 0.1, -DZ + 0.06);
  kutu(L('#8c96a3'), KAPI * 2 + 0.3, 0.45, 0.45, 0, KAPI_H + 0.42, -DZ + 0.26);
  const kt = tuval(64, 256, (g, w, h) => { for (let y = 0; y < h; y += 16) { g.fillStyle = '#dfe5ec'; g.fillRect(0, y, w, 12); g.fillStyle = '#aab4c0'; g.fillRect(0, y + 12, w, 4); } });
  kt.wrapT = THREE.RepeatWrapping; kt.repeat.set(1, 1.5);
  kepenk = new THREE.Mesh(new THREE.BoxGeometry(KAPI * 2, KAPI_H, 0.06), new GercekMat({ map: kt }));
  kepenk.position.set(0, KAPI_H / 2, -DZ + 0.13); kepenk.castShadow = true; scene.add(kepenk);

  // dış avlu + rampa + İstanbul silueti
  const avlu = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), L('#b7b2a8', { cast: false }));
  avlu.rotation.x = -Math.PI / 2; avlu.position.set(0, -1.2, -DZ - 34); avlu.receiveShadow = true; scene.add(avlu);
  kutu(L('#a6a39c'), DX * 2, 1.2, 0.6, 0, -0.6, -DZ - 0.3);
  for (const s of [-1, 1]) duzlem(L('#ffffff', { cast: false }), 0.14, 14, s * 1.6, -1.19, -DZ - 9, -Math.PI / 2, 0);
  const siluet = tuval(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#7d93b8';
    const cami = (x, r, min) => {
      const y = h * 0.8;
      g.fillRect(x - r * 1.6, y - r * 0.6, r * 3.2, h - y + r * 0.6);
      g.beginPath(); g.arc(x, y - r * 0.6, r, Math.PI, 0); g.fill();
      for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 1.25, y - r * 0.3, r * 0.45, Math.PI, 0); g.fill(); }
      for (const s of min) { g.fillRect(x + s * r * 2.1 - 2, y - r * 3.4, 4, r * 3.4); g.beginPath(); g.moveTo(x + s * r * 2.1 - 3, y - r * 3.4); g.lineTo(x + s * r * 2.1, y - r * 4.1); g.lineTo(x + s * r * 2.1 + 3, y - r * 3.4); g.fill(); }
    };
    g.fillRect(0, h * 0.88, w, h);
    for (let x = 0; x < w; x += 12) { const bh = 10 + Math.sin(x * 0.37) * 7 + Math.cos(x * 0.11) * 5; g.fillRect(x, h * 0.88 - bh, 11, bh); }
    cami(w * 0.22, 23, [-1, 1]); cami(w * 0.5, 30, [-1, 1, -1.5, 1.5]); cami(w * 0.83, 20, [-1, 1]);
    const gx = w * 0.67, gy = h * 0.88;
    g.fillRect(gx - 8, gy - 75, 16, 75); g.beginPath(); g.moveTo(gx - 10, gy - 75); g.lineTo(gx, gy - 100); g.lineTo(gx + 10, gy - 75); g.fill();
  });
  const sil = new THREE.Mesh(new THREE.PlaneGeometry(130, 32), new THREE.MeshBasicMaterial({ map: siluet, transparent: true, toneMapped: false, opacity: 0.8 }));
  sil.position.set(0, 9, -DZ - 60); scene.add(sil);

  // arka duvar: İstanbul duvar resmi + büyük tabela
  const mural = tuval(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const R_ = 'rgba(30,53,102,.92)';
    g.fillStyle = R_;
    const cami = (x, r, min) => {
      const y = h * 0.9;
      g.fillRect(x - r * 1.6, y - r * 0.6, r * 3.2, h - y + r * 0.6);
      g.beginPath(); g.arc(x, y - r * 0.6, r, Math.PI, 0); g.fill();
      for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 1.25, y - r * 0.3, r * 0.45, Math.PI, 0); g.fill(); }
      for (const s of min) { g.fillRect(x + s * r * 2.1 - 3, y - r * 3.2, 6, r * 3.2); g.beginPath(); g.moveTo(x + s * r * 2.1 - 5, y - r * 3.2); g.lineTo(x + s * r * 2.1, y - r * 3.9); g.lineTo(x + s * r * 2.1 + 5, y - r * 3.2); g.fill(); }
    };
    g.fillRect(0, h * 0.93, w, h);
    cami(w * 0.18, 40, [-1, 1]); cami(w * 0.5, 54, [-1, 1, -1.5, 1.5]);
    const gx = w * 0.8, gy = h * 0.93;
    g.fillRect(gx - 18, gy - 140, 36, 140); g.beginPath(); g.moveTo(gx - 22, gy - 140); g.lineTo(gx, gy - 190); g.lineTo(gx + 22, gy - 140); g.fill();
    g.fillStyle = P.tur; g.fillRect(w * 0.3, h * 0.84, 90, 16); g.fillStyle = '#fff'; g.fillRect(w * 0.3 + 14, h * 0.78, 60, 14);
    g.fillStyle = R_; g.fillRect(w * 0.3 + 38, h * 0.7, 10, 20);
    g.strokeStyle = R_; g.lineWidth = 4;
    for (const [x, y] of [[0.62, 0.25], [0.66, 0.18], [0.36, 0.3]]) { g.beginPath(); g.moveTo(w * x - 14, h * y); g.quadraticCurveTo(w * x - 7, h * y - 9, w * x, h * y); g.quadraticCurveTo(w * x + 7, h * y - 9, w * x + 14, h * y); g.stroke(); }
  });
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.25), new GercekMat({ map: mural, transparent: true }));
  mm.position.set(3.5, 2.95, DZ - 0.04); mm.rotation.y = Math.PI; scene.add(mm);
  const tb = tabela(MARKA_YAZI, P.tur, 7.0, 1.15, { alt: 'İSTANBUL AKTARMA MERKEZİ', pw: 1024, ph: 168, parla: 0.35 });
  tb.position.set(1.5, 5.4, DZ - 0.05); tb.rotation.y = Math.PI;
  const u1 = tabela('BARET VE YELEK ZORUNLU', P.laci, 2.8, 0.5); u1.position.set(-6.5, 2.4, -DZ + 0.03);
  const u2 = tabela('KOLİLERİ FIRLATMAYIN', '#d63a26', 2.6, 0.45); u2.position.set(9.6, 2.4, -DZ + 0.03);
  const u3 = tabela('KAZASIZ GÜN: 214', P.yesil, 2.2, 0.42); u3.position.set(DX - 0.04, 2.3, 6.8); u3.rotation.y = -Math.PI / 2;

  // duvar saati (vardiya saati)
  const saatYuz = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new GercekMat({ map: tuval(128, 128, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = P.tur; g.lineWidth = 7; g.stroke();
    g.fillStyle = P.koyu; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(64 + Math.sin(a) * 48 - 2, 64 - Math.cos(a) * 48 - 5, 4, 10); }
  }), emissive: '#fff', emissiveIntensity: 0.15 }));
  saatYuz.position.set(4.6, 4.5, -DZ + 0.03); scene.add(saatYuz);
  const elM = new GercekMat({ color: P.koyu });
  saatAkrep = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.01).translate(0, 0.1, 0), elM);
  saatYelkovan = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.32, 0.01).translate(0, 0.15, 0), elM);
  saatAkrep.position.set(4.6, 4.5, -DZ + 0.05); saatYelkovan.position.set(4.6, 4.5, -DZ + 0.06); scene.add(saatAkrep, saatYelkovan);
  // günün hedefi panosu
  const pc = document.createElement('canvas'); pc.width = 512; pc.height = 320; panoCtx = pc.getContext('2d');
  panoTex = new THREE.CanvasTexture(pc); panoTex.colorSpace = THREE.SRGBColorSpace;
  const pano = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.375), new GercekMat({ map: panoTex, emissive: '#fff', emissiveMap: panoTex, emissiveIntensity: 0.3 }));
  pano.position.set(-4.0, 2.55, -DZ + 0.05); scene.add(pano);
  kutu(L(P.laci), 2.32, 1.5, 0.04, -4.0, 2.55, -DZ + 0.01);
}
function panoYaz() {
  if (!panoCtx || !G) return;
  const g = panoCtx, w = 512, h = 320;
  g.fillStyle = '#21402f'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f4f1e6'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = FONT(900, 34); g.fillText('GÜNÜN HEDEFİ', 28, 46);
  g.font = FONT(700, 26);
  const b = koliler.filter(k => k.bitti && !k.kirik).length;
  g.fillText(`Gün ${S.gun} · ${G.n} koli`, 28, 104);
  g.fillText(`Rafta: ${b}`, 28, 150);
  g.fillText(`En iyi kombo: x${G.enKombo || 0}`, 28, 196);
  g.fillStyle = '#ffd27a'; g.font = FONT(800, 24); g.fillText(G.yanlis || G.kirik ? 'Dikkat, hata var!' : 'Hatasız gidiyoruz ✓', 28, 252);
  g.fillStyle = '#e8e0cc'; g.fillRect(0, h - 14, w, 14);
  panoTex.needsUpdate = true;
}

/* ================= koliler ================= */
const koliGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.07);
const KOLIMAT = {};
function koliMat(durum, tip) { // durum: -1 okunmadı, 0..4 ilçe, 9 kırık; tip: 0 normal, 1 kırılır, 2 ağır
  const k = durum + '_' + tip;
  if (KOLIMAT[k]) return KOLIMAT[k];
  const t = tuval(256, 256, (g, w, h) => {
    g.fillStyle = durum === 9 ? '#8a6c4c' : '#cf9e68'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(120,70,30,.08)' : 'rgba(255,235,200,.1)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
    g.strokeStyle = 'rgba(110,65,25,.35)'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = tip === 1 || tip === 3 ? '#e23b2a' : tip === 4 ? '#ffc21a' : 'rgba(232,196,140,.95)'; g.fillRect(100, 0, 56, h);
    const bant = { 1: 'KIRILACAK', 3: 'ACİL · ACİL', 4: '★ ŞANSLI ★' }[tip];
    if (bant) { g.save(); g.translate(128, 128); g.rotate(-Math.PI / 2); g.fillStyle = tip === 4 ? '#5a3b00' : '#fff'; g.font = FONT(900, 26); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bant, 0, 2); g.restore(); }
    if (tip === 3) { g.fillStyle = '#e2381f'; yuvarlak(g, 12, 14, 80, 42, 8); g.fill(); g.fillStyle = '#fff'; g.font = FONT(900, 24); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ACİL', 52, 36); }
    if (tip === 4) { g.fillStyle = '#ffc21a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 14 : 32; g.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.fill(); }
    if (tip === 2) { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#23262c' : P.sari; g.beginPath(); g.moveTo(12 + i * 14, 14); g.lineTo(26 + i * 14, 14); g.lineTo(12 + i * 14, 46); g.lineTo(-2 + i * 14, 46); g.fill(); } g.fillStyle = '#23262c'; g.font = FONT(900, 22); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('AĞIR', 18, 66); }
    g.fillStyle = '#fff'; yuvarlak(g, 164, 150, 84, 96, 8); g.fill();
    const renk = durum >= 0 && durum < 5 ? ILCE[durum].renk : P.koyu;
    g.fillStyle = renk; yuvarlak(g, 164, 150, 84, 30, [8, 8, 0, 0]); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const yazi = durum >= 0 && durum < 5 ? BUYUK(ILCE[durum].ad) : firmaKisa();
    sigdir(g, yazi, 76, 18); g.fillText(yazi, 206, 166);
    g.fillStyle = P.koyu;
    for (let x = 172, i = 0; x < 240; i++) { const bw = [2, 3, 4][(i * 7) % 3]; g.fillRect(x, 188, bw, 34); x += bw + 2; }
    g.font = FONT(800, 12); g.fillText('İSTANBUL', 206, 234);
  });
  const m = new GercekMat({ map: t });
  if (durum === 9) m.color.set('#b9a58e');
  if (tip === 4) { m.emissive.set('#ffb300'); m.emissiveIntensity = 0.28; }
  return (KOLIMAT[k] = m);
}
const tipOf = k => (k.sansli ? 4 : k.acil ? 3 : k.kirilir ? 1 : k.agir ? 2 : 0);
let koliNo = 0;
function koliYap(ozel = {}) {
  const k = Object.assign({
    no: 10000 + Math.floor(Math.random() * 89999), ilce: Math.floor(Math.random() * ILCE.length),
    kirilir: Math.random() < 0.2, agir: false, acil: false, sansli: false, okundu: false, bitti: false, kirik: false, id: koliNo++,
  }, ozel);
  if (!('agir' in ozel)) k.agir = !k.kirilir && Math.random() < 0.18;
  const s = k.agir ? 1.22 : 0.85 + Math.random() * 0.3;
  k.w = 0.42 * s * (0.9 + Math.random() * 0.22); k.h = 0.32 * s * (0.85 + Math.random() * 0.28); k.d = 0.38 * s * (0.9 + Math.random() * 0.22);
  k.kutle = k.agir ? 24 : 3 + k.w * k.h * k.d * 90;
  k.mesh = new THREE.Mesh(koliGeo, koliMat(-1, tipOf(k)));
  k.mesh.scale.set(k.w, k.h, k.d); k.mesh.castShadow = true; k.mesh.receiveShadow = true;
  k.body = new CANNON.Body({ mass: k.kutle, material: mKoli, shape: new CANNON.Box(new CANNON.Vec3(k.w / 2, k.h / 2, k.d / 2)),
    linearDamping: 0.04, angularDamping: 0.12, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.6 });
  k.body.koli = k;
  k.body.addEventListener('collide', e => carpma(k, e));
  scene.add(k.mesh); world.addBody(k.body);
  return k;
}
function etiketYenile(k) { k.mesh.material = koliMat(k.kirik ? 9 : k.okundu ? k.ilce : -1, tipOf(k)); }
let carpSesT = 0;
function carpma(k, e) {
  if (k.tween) return;
  const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
  if (v > 1.1 && carpSesT <= 0) {
    if (v > 3) ses('hit', Math.min(1, v / 7) * 0.7, 0.8 + Math.random() * 0.3); else ses('dusme', Math.min(1, v / 3) * 0.8, 0.9 + Math.random() * 0.25);
    carpSesT = 0.07;
    if (v > 3 && k.agir) sarsinti = Math.max(sarsinti, 0.18);
  }
  if (k.kirilir && !k.kirik && k !== elde && !k.tutan && v > 3.6 && G && !G.bitti && G.faz === 'oyun') kir(k);
}
function kir(k) {
  k.kirik = true; k.bitti = true;
  etiketYenile(k); k.mesh.scale.y = k.h * 0.8;
  ses('lose', 0.6); ses('hit', 1, 0.5); sarsinti = 0.35;
  G.kirik++; S.kirik++; S.kasa -= 25; G.kazanc -= 25; kombo(false);
  pop('−25 ₺', k.body.position, 'kirmizi');
  mesaj('Kırılacak koli kırıldı! <b>−25 ₺</b>', 'kotu');
  konus('kirik');
  konfeti(k.body.position, ['#cf9e68', '#a87341', '#ffffff'], 26);
  panoYaz(); bitisKontrol();
}

/* ================= yükleme ================= */
const gl = new GLTFLoader();
let SIKISTIR = true;
const yuzde = {};
function ilerle(url, e) { if (e.total) { yuzde[url] = e.loaded / e.total; const v = Object.values(yuzde); $('yukBar').style.transform = `scaleX(${Math.min(1, v.reduce((a, b) => a + b, 0) / YUK_N)})`; } }
const YUK_N = 28;
const yukle = url => new Promise((ok, no) => gl.load(url, ok, e => ilerle(url, e), no));
const MODEL = {
  kamyon: 'm/kamyon.glb', minibus: 'm/minibus.glb', raf: 'm/raf.glb', bant: 'm/bant.glb', palet: 'm/palet.glb', kedi: 'm/kedi.glb', cay: 'm/cay.glb',
  otomobil: 'm/otomobil.glb', masa: 'm/yemekmasasi.glb', banko: 'm/banko.glb', tepsi: 'm/tepsi.glb', ev: 'm/ev.glb', yorgan: 'm/yorgan.glb', otobus: 'm/otobus.glb', durak: 'm/durak.glb', apt1: 'm/apt1.glb', apt2: 'm/apt2.glb', apt3: 'm/apt3.glb', apt4: 'm/apt4.glb', agac1: 'm/agac1.glb', agac2: 'm/agac2.glb', taksi: 'm/taksi.glb', otoLod: 'm/otomobil_lod.glb', taksiLod: 'm/taksi_lod.glb', marti: 'm/marti.glb',
  oyuncu: 'rb/oyuncu.glb', kemal: 'rb/kemal.glb', animM: 'rb_anim_m.glb',
};
const MODEL2 = { animF: 'rb_anim_f.glb', ayse: 'rb/ayse.glb', isci1: 'rb/isci1.glb', isci2: 'rb/isci2.glb', isci3: 'rb/isci3.glb', mus1: 'rb/mus1.glb', mus2: 'rb/mus2.glb', mus3: 'rb/mus3.glb', mus4: 'rb/mus4.glb' };
let LG = {};
let oyuncu, mudur, ayse = null, kedi, kamyon, bant, kayisTex, ledMat, ekranCtx, ekranTex, raflar = [];
const bloblar = [];

async function kur() {
  await MeshoptDecoder.ready;
  gl.setMeshoptDecoder(MeshoptDecoder);
  const adlar = Object.keys(MODEL);
  const Lg = Object.fromEntries((await Promise.all(adlar.map(a => yukle('assets/' + MODEL[a])))).map((g, i) => [adlar[i], g]));
  LG = Lg; ANIM.m = Lg.animM.animations;
  sesYukle();
  $('yukleniyor').textContent = 'Raflar diziliyor…';
  depoKur();

  // kamyon
  kamyon = Lg.kamyon.scene;
  kamyon.traverse(c => { if (c.isMesh) { c.material = lamb(c.material); c.castShadow = true; c.receiveShadow = true; } });
  const logoM = tabelaMat(MARKA_YAZI, P.tur, 5.6, 1.3, { alt: 'İSTANBUL · AYNI GÜN TESLİMAT', pw: 1024, ph: 238, parla: 0.12 });
  for (const s of [1, -1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.3), logoM); d.position.set(-0.3, 2.55, s * 1.262); if (s < 0) d.rotation.y = Math.PI; kamyon.add(d); }
  kamyon.rotation.y = Math.PI / 2; kamyon.position.set(0, T_DUR.y, T_DUR.z - 22); scene.add(kamyon);
  const KZ0 = -DZ - 0.05, KZ1 = -DZ - 7.05;
  statik([0.2, 3, 7.2], [-1.32, 1.3, (KZ0 + KZ1) / 2]); statik([0.2, 3, 7.2], [1.32, 1.3, (KZ0 + KZ1) / 2]);
  statik([2.6, 0.2, 7.2], [0, 2.72, (KZ0 + KZ1) / 2]); statik([2.6, 3, 0.2], [0, 1.3, KZ1 - 0.08]);
  kamDuvar(7, 2.6, -1.18, 1.3, (KZ0 + KZ1) / 2, 0, Math.PI / 2); kamDuvar(7, 2.6, 1.18, 1.3, (KZ0 + KZ1) / 2, 0, -Math.PI / 2);
  kamDuvar(2.4, 7, 0, 2.58, (KZ0 + KZ1) / 2, Math.PI / 2, 0);

  // konveyör bant + tarayıcı
  bant = Lg.bant.scene; bant.position.set(BANT.x0, 0, BANT.z);
  bant.traverse(c => {
    if (!c.isMesh) return;
    const ad = c.material.name;
    if (ad === 'kayis') {
      kayisTex = tuval(128, 16, (g, w, h) => { g.fillStyle = '#2b2f36'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d424b'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 7, h); });
      kayisTex.wrapS = THREE.RepeatWrapping; kayisTex.repeat.set(14, 1);
      c.material = new GercekMat({ map: kayisTex });
    } else if (ad === 'led') { ledMat = new GercekMat({ color: '#21d07a', emissive: '#21d07a', emissiveIntensity: 1 }); c.material = ledMat; }
    else c.material = lamb(c.material);
    c.castShadow = true; c.receiveShadow = true;
  });
  scene.add(bant);
  statik([5.0, 0.2, 0.72], [BANT.x0 + 2.5, BANT.y - 0.1, BANT.z], null, mBant);
  statik([5.2, 0.3, 0.06], [BANT.x0 + 2.5, BANT.y + 0.1, BANT.z - 0.4], null, mBant); statik([5.2, 0.3, 0.06], [BANT.x0 + 2.5, BANT.y + 0.1, BANT.z + 0.4], null, mBant);
  statik([0.08, 0.4, 0.8], [BANT.x1 + 0.08, BANT.y + 0.12, BANT.z]);
  engel(BANT.x0 - 0.15, BANT.x1 + 0.2, BANT.z - 1.15, BANT.z + 0.62);
  const ec = document.createElement('canvas'); ec.width = 256; ec.height = 160; ekranCtx = ec.getContext('2d');
  ekranTex = new THREE.CanvasTexture(ec); ekranTex.colorSpace = THREE.SRGBColorSpace;
  const ek = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.41), new THREE.MeshBasicMaterial({ map: ekranTex, toneMapped: false }));
  ek.position.set(BANT.x0 + 2.9, 1.45, BANT.z - 0.69); scene.add(ek);
  ekranYaz(null);
  const bt = tabela('BANT → TARAYICI → RAF', P.laci, 2.6, 0.38); bt.position.set(BANT.x0 + 2.5, 2.6, BANT.z - 0.75);
  for (const [x, yazi, renk] of [[BANT.x0 + 0.45, 'KOLİYİ BURAYA KOY', P.tur], [BANT.x1 - 0.45, 'OKUNAN KOLİLER', P.yesil]]) {
    const t = tabela(yazi, renk, 1.7, 0.36, { parla: 0.12 }); t.rotation.x = -Math.PI / 2; t.position.set(x, 0.006, BANT.z + 1.0);
  }

  // raflar
  const RAFYER = [
    { i: 0, x: DX - 1.15, z: -4.3, ry: -Math.PI / 2 }, { i: 3, x: DX - 1.15, z: 0.9, ry: -Math.PI / 2 },
    { i: 1, x: -DX + 1.15, z: -4.3, ry: Math.PI / 2 }, { i: 4, x: -DX + 1.15, z: 0.9, ry: Math.PI / 2 },
    { i: 2, x: -2.0, z: DZ - 0.65, ry: Math.PI },
  ];
  for (const y of RAFYER) raflar.push(rafKur(Lg.raf, y.x, y.z, y.ry, y.i));
  const dekor = koliMat(-1, 0);
  for (const [x, z, ry] of [[-6.4, DZ - 0.65, Math.PI], [9.6, DZ - 0.65, Math.PI]]) {
    const r = rafKur(Lg.raf, x, z, ry, -1);
    for (let kat = 0; kat < 3; kat++) for (let j = 0; j < 4; j++) if (Math.random() < 0.8) {
      const w = 0.4 + Math.random() * 0.22, h = 0.3 + Math.random() * 0.28, d = 0.4 + Math.random() * 0.25;
      kova(dekor, koliGeo, new THREE.Matrix4().multiplyMatrices(r.mx, M4(-1.0 + j * 0.65, [0.186, 0.986, 1.786][kat] + h / 2, (Math.random() - 0.5) * 0.15, 0, (Math.random() - 0.5) * 0.2, 0, w, h, d)));
    }
  }
  // paletler
  const paletYigin = (x, z, ry, kat) => {
    const p = Lg.palet.scene.clone(true); p.position.set(x, 0, z); p.rotation.y = ry; p.updateMatrixWorld(true); nesne(p);
    for (let a = 0; a < kat; a++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      if (a === kat - 1 && Math.random() < 0.3) continue;
      kova(dekor, koliGeo, new THREE.Matrix4().multiplyMatrices(p.matrixWorld, M4(-0.4 + i * 0.4, 0.144 + 0.15 + a * 0.3, -0.2 + j * 0.4, 0, (Math.random() - 0.5) * 0.08, 0, 0.38, 0.29, 0.38)));
    }
    const yat = Math.abs(Math.sin(ry)) > 0.5, hw = yat ? 0.4 : 0.6, hd = yat ? 0.6 : 0.4;
    engel(x - hw, x + hw, z - hd, z + hd); statik([hw * 2, 0.14 + kat * 0.3, hd * 2], [x, (0.14 + kat * 0.3) / 2, z]);
  };
  paletYigin(-10.6, -7.7, 0, 4); paletYigin(-9.2, -7.7, 0, 3); paletYigin(-10.6, -6.5, 0, 2);
  paletYigin(8.4, -7.8, 0, 3);
  // dağıtım minibüsü
  const mb = Lg.minibus.scene; mb.position.set(9.0, 0, 5.6); mb.rotation.y = Math.PI; mb.updateMatrixWorld(true); nesne(mb);
  const mlogo = tabelaMat(MARKA_YAZI, P.tur, 3.0, 0.6, { pw: 512, ph: 102, parla: 0.1 });
  for (const s of [1, -1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.6), mlogo);
    d.position.set(-0.4, 1.2, s * 1.012); if (s < 0) d.rotation.y = Math.PI;
    d.applyMatrix4(mb.matrixWorld); scene.add(d);
  }
  engel(6.1, 11.7, 4.5, 6.7); statik([5.6, 2.6, 2.1], [8.9, 1.3, 5.6]); kamKutu(5.6, 2.6, 2.1, 8.9, 1.3, 5.6);
  const dg = tabela('DAĞITIM', P.tur, 1.8, 0.4, { parla: 0.12 }); dg.rotation.x = -Math.PI / 2; dg.position.set(9.0, 0.007, 3.85);
  // müdür odası
  const ofX0 = -DX, ofX1 = -9.4, ofZ0 = 6.0, ofZ1 = DZ;
  const ofW = ofX1 - ofX0, ofD = ofZ1 - ofZ0, ofCx = (ofX0 + ofX1) / 2, ofCz = (ofZ0 + ofZ1) / 2;
  kutu(L('#f9f6ef'), ofW, 1.0, ofD, ofCx, 0.5, ofCz);
  kutu(L('#bfe2ff', { e: 0.45 }), ofW - 0.02, 1.4, ofD - 0.02, ofCx, 1.7, ofCz);
  kutu(L(P.laci), ofW + 0.06, 0.3, ofD + 0.06, ofCx, 2.55, ofCz);
  for (const [x, z] of [[ofX1, ofZ0], [ofX1, ofZ1 - 0.05], [ofX0 + 0.05, ofZ0]]) kutu(L(P.laci), 0.1, 2.4, 0.1, x, 1.2, z);
  kutu(L('#c4572a'), 0.9, 2.1, 0.06, ofX1 - 1.0, 1.05, ofZ0 - 0.02);
  kutu(L(P.sari), 0.06, 0.06, 0.18, ofX1 - 1.3, 1.05, ofZ0 - 0.08);
  const om = tabela('ŞUBE MÜDÜRÜ', P.tur, 1.6, 0.32, { parla: 0.2 }); om.position.set(ofCx + 0.6, 2.55, ofZ0 - 0.04); om.rotation.y = Math.PI;
  engel(ofX0, ofX1 + 0.05, ofZ0 - 0.05, ofZ1); statik([ofW, 2.7, ofD], [ofCx, 1.35, ofCz]); kamKutu(ofW, 2.7, ofD, ofCx, 1.35, ofCz);
  // su sebili, saksılar, yangın tüpleri, çöp kovası
  silindir(L('#f4f6f8'), 0.18, 1.0, -8.85, 0.5, 8.55); silindir(L('#7fc4ff', { e: 0.25 }), 0.15, 0.4, -8.85, 1.2, 8.55);
  engel(-9.1, -8.6, 8.3, 8.8);
  const ikoB = new THREE.IcosahedronGeometry(0.42, 0), ikoK = new THREE.IcosahedronGeometry(0.3, 0);
  const saksi = (x, z) => { silindir(L('#c4572a'), 0.22, 0.45, x, 0.225, z); kova(L('#3fae5a'), ikoB, M4(x, 0.82, z)); kova(L('#2f9a4c'), ikoK, M4(x + 0.12, 1.2, z - 0.05)); engel(x - 0.3, x + 0.3, z - 0.3, z + 0.3); };
  saksi(2.4, 8.5); saksi(-8.4, -8.5); saksi(DX - 0.5, 8.5);
  for (const [x, z] of [[-5.0, -DZ + 0.25], [6.9, DZ - 0.25], [-DX + 0.25, -6.2], [DX - 0.25, -6.6]]) { silindir(L('#e02b20'), 0.09, 0.5, x, 0.3, z); silindir(L('#23262c'), 0.05, 0.08, x, 0.6, z); }
  silindir(L('#2f9a4c'), 0.25, 0.75, 7.6, 0.375, -8.55); engel(7.3, 7.9, -8.85, -8.25);
  // çay ocağı
  const cy = Lg.cay.scene; cy.position.set(4.6, 0, DZ - 0.75); cy.updateMatrixWorld(true); nesne(cy);
  engel(4.0, 5.2, DZ - 1.6, DZ); statik([1.1, 0.8, 0.65], [4.6, 0.4, DZ - 0.75]);
  const ct = tabela('ÇAY OCAĞI', '#b5401c', 1.4, 0.34, { parla: 0.2 }); ct.position.set(4.6, 2.0, DZ - 0.05); ct.rotation.y = Math.PI;
  // yemekhane, müşteri gişesi, ev, sokak
  yemekhaneKur(Lg); giseKur(Lg); evKur(Lg); sokakKur(Lg);
  birlestir();
  haritaKur(Lg);

  // karakterler (Microsoft Rocketbox)
  oyuncu = new Kisi(Lg.oyuncu, 'm', 'Sen');
  mudur = new Kisi(Lg.kemal, 'm', 'Kemal Abi');
  mudur.kok.position.set(-8.7, 0, 5.2); mudur.yon = 2.3; mudur.kok.rotation.y = mudur.yon;
  engel(-9.1, -8.3, 4.8, 5.6);
  kedi = new Kedi(Lg.kedi.scene);

  kaliteKur();
  yeniGun();
  // gölgelendiricileri önceden derle: oyun başında takılma olmasın
  $('yukleniyor').textContent = 'Son hazırlıklar…';
  const on = [];
  for (const k of [-1, 0, 1, 2, 3, 4]) for (const t of [0, 1, 2, 3, 4]) { const m = new THREE.Mesh(koliGeo, koliMat(k, t)); m.position.set(0, -50, 0); scene.add(m); on.push(m); }
  { const m = new THREE.Mesh(koliGeo, koliMat(9, 1)); m.position.set(0, -50, 0); scene.add(m); on.push(m); }
  try { await R.compileAsync(scene, cam); } catch (e) { R.compile(scene, cam); }
  on.forEach(m => scene.remove(m));
  $('yukleniyor').hidden = true; $('yuk').hidden = true; $('basla').hidden = false;
  muzikHazirla();
  ikinciYukleme();
}
// çalışanlar, Ayşe ve müşteriler arka planda gelir (açılış hızlı kalsın)
let ikinciHazir = false;
async function ikinciYukleme() {
  const adlar = Object.keys(MODEL2);
  const L2 = Object.fromEntries((await Promise.all(adlar.map(a => new Promise(ok => gl.load('assets/' + MODEL2[a], ok, null, () => ok(null)))))).map((g, i) => [adlar[i], g]));
  Object.assign(LG, L2);
  if (!L2.animF) return;
  ANIM.f = L2.animF.animations;
  ayseGltf = L2.ayse;
  if (S.yuk.ayse) ayseKur();
  calisanlariKur(); yayaKur();
  ikinciHazir = true;
}

function rafKur(gltf, x, z, ry, ilce) {
  const o = gltf.scene.clone(true);
  o.position.set(x, 0, z); o.rotation.y = ry; o.updateMatrixWorld(true);
  nesne(o);
  const q = o.quaternion, W = 2.7, D = 0.9;
  const wpos = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(o.matrixWorld);
  for (const top of [0.186, 0.986, 1.786]) statik([W - 0.1, 0.03, D], wpos(0, top - 0.015, 0), q);
  for (const s of [-1, 1]) statik([0.08, 2.6, D], wpos(s * W / 2, 1.3, 0), q);
  statik([W, 2.6, 0.04], wpos(0, 1.3, -D / 2 - 0.02), q);
  const yatay = Math.abs(Math.sin(ry)) > 0.5;
  if (yatay) engel(x - D / 2 - 0.05, x + D / 2 + 0.05, z - W / 2 - 0.05, z + W / 2 + 0.05); else engel(x - W / 2 - 0.05, x + W / 2 + 0.05, z - D / 2 - 0.05, z + D / 2 + 0.05);
  if (yatay) kamKutu(D, 2.6, W, x, 1.3, z); else kamKutu(W, 2.6, D, x, 1.3, z);
  const r = { mx: o.matrixWorld.clone(), q: q.clone(), ilce, on: wpos(0, 0, 1.25), ters: o.matrixWorld.clone().invert(), flas: 0 };
  if (ilce >= 0) {
    const il = ILCE[ilce];
    const t = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.62), tabelaMat(BUYUK(il.ad), il.renk, 2.4, 0.62, { cift: true, parla: 0.4, kenar: 'rgba(255,255,255,.9)' }));
    t.position.copy(wpos(0, 3.3, 0.2)); t.quaternion.copy(q); scene.add(t);
    const tel = L('#6b7280');
    for (const s of [-1, 1]) { const p = wpos(s * 1.0, 3.3 + 1.99, 0.2); kutu(tel, 0.02, 3.4, 0.02, p.x, p.y, p.z); }
    const zm = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.45), new GercekMat({ color: zeminRenk(il.renk, 0.5), emissive: il.renk, emissiveIntensity: 0 }));
    zm.rotation.x = -Math.PI / 2; zm.rotation.z = ry; zm.position.copy(wpos(0, 0.005, 1.2)); zm.receiveShadow = true; scene.add(zm);
    const zy = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.38), tabelaMat(BUYUK(il.ad), il.renk, 1.7, 0.38, { parla: 0.1 }));
    zy.rotation.x = -Math.PI / 2; zy.rotation.z = ry; zy.position.copy(wpos(0, 0.008, 1.62)); scene.add(zy);
    r.zemin = zm;
  }
  return r;
}

function ekranYaz(k) {
  const g = ekranCtx, w = 256, h = 160;
  g.fillStyle = '#0d1a30'; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (!k) {
    g.fillStyle = '#2ee68f'; g.font = FONT(900, 28); g.fillText('TARAYICI HAZIR', w / 2, 66);
    g.fillStyle = '#9fb2cf'; g.font = FONT(700, 17); g.fillText('Koliyi banda koy', w / 2, 108);
  } else {
    const il = ILCE[k.ilce];
    g.fillStyle = il.renk; g.fillRect(0, 0, w, 82);
    g.fillStyle = '#fff'; sigdir(g, BUYUK(il.ad), w - 20, 42); g.fillText(BUYUK(il.ad), w / 2, 44);
    g.font = FONT(700, 18); g.fillText('No ' + k.no, w / 2, 106);
    g.fillStyle = k.kirilir ? '#ff7a66' : k.agir ? P.sari : '#9fb2cf';
    g.font = FONT(900, 17); g.fillText(k.kirilir ? 'KIRILACAK · DİKKAT' : k.agir ? 'AĞIR KOLİ' : 'STANDART', w / 2, 138);
  }
  ekranTex.needsUpdate = true;
}

/* ================= karakterler ================= */
const _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _rq = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _d = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _yq = new THREE.Quaternion();
function nisan(b, dir, w) { // kemiğin +Y eksenini dünya yönüne çevir (w: karışım)
  b.updateWorldMatrix(true, false);
  b.getWorldQuaternion(_wq);
  _ax.set(0, 1, 0).applyQuaternion(_wq);
  _rq.setFromUnitVectors(_ax, dir.normalize());
  _hq.copy(_wq).premultiply(_rq);
  b.parent.getWorldQuaternion(_pq).invert();
  _hq.premultiply(_pq);
  b.quaternion.slerp(_hq, w);
  b.updateMatrixWorld(true);
}
const blobMat = new THREE.MeshBasicMaterial({ map: tuval(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(40,30,20,.45)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false });
// Rocketbox (Bip01) iskeleti: kemikler kendi +X yönünde uzanır
const _d2 = new THREE.Vector3(), _iS = new THREE.Vector3(), _iE = new THREE.Vector3(), _iH = new THREE.Vector3(), _iD = new THREE.Vector3(), _iP = new THREE.Vector3(), _iT = new THREE.Vector3();
function nisanX(b, dir, w) {
  b.updateWorldMatrix(true, false);
  b.getWorldQuaternion(_wq);
  _ax.set(1, 0, 0).applyQuaternion(_wq);
  _rq.setFromUnitVectors(_ax, _d2.copy(dir).normalize());
  _hq.copy(_wq).premultiply(_rq);
  b.parent.getWorldQuaternion(_pq).invert();
  _hq.premultiply(_pq);
  b.quaternion.slerp(_hq, w);
  b.updateMatrixWorld(true);
}
function ik2(ust, alt, el, hedef, pole, w) { // omuz → dirsek → el: iki kemikli ters kinematik
  ust.updateWorldMatrix(true, true);
  ust.getWorldPosition(_iS); alt.getWorldPosition(_iE); el.getWorldPosition(_iH);
  const l1 = _iS.distanceTo(_iE), l2 = _iE.distanceTo(_iH);
  _iD.copy(hedef).sub(_iS); const L0 = Math.max(0.05, Math.min(_iD.length(), (l1 + l2) * 0.999)); _iD.normalize();
  const A = Math.acos(clamp((l1 * l1 + L0 * L0 - l2 * l2) / (2 * l1 * L0), -1, 1));
  _iP.copy(pole).addScaledVector(_iD, -pole.dot(_iD)).normalize();
  _iT.copy(_iS).addScaledVector(_iD, Math.cos(A) * l1).addScaledVector(_iP, Math.sin(A) * l1);
  nisanX(ust, _iT.sub(_iS), w);
  alt.updateWorldMatrix(true, true); alt.getWorldPosition(_iE);
  nisanX(alt, _iT.copy(hedef).sub(_iE), w);
}
const ANIM = { m: null, f: null };
const OTURMA_DUS = { Otur: 0.29, Sandalye: 0.22, Comel: 0.3 };
const KLIP = {
  m: { Idle: 'm_idle_neutral_01', Walk: 'm_walk_neutral_01', Run: 'm_run_neutral_01', Yavas: 'm_walk_slow_01', Otur: 'm_sit_table_idle_neutral_01', Sandalye: 'm_sit_chair_idle_neutral_01', Konus: 'm_gestic_talk_neutral_01', Dinle: 'm_gestic_listen_neutral_01', Gul: 'm_gestic_laugh_low', Ic: 'm_drink_drinking', Calis: 'm_work_table', ElSalla: 'm_wave_01', Esne: 'm_idle_yawn_01', Gerin: 'm_idle_stretch_arms_01', Etraf: 'm_idle_look_around_01', Belge: 'm_documents_check', Kapi: 'm_knock_door', Comel: 'm_crouch_idle' },
  f: { Idle: 'f_idle_neutral_01', Walk: 'f_walk_neutral_01', Run: 'f_walk_neutral_01', Yavas: 'f_walk_slow_01', Otur: 'f_sit_table_idle_neutral_01', Konus: 'f_gestic_talk_neutral_01', Dinle: 'f_gestic_listen_neutral_01', Ic: 'f_drink_drinking', Calis: 'f_work_table', ElSalla: 'f_wave_01', Bekle: 'f_idle_waiting_01', Belge: 'f_documents_check', Canta: 'f_hold_bag_idle_01' },
};
const TEK = ['ElSalla', 'Esne', 'Gerin', 'Kapi'];
const YURUME_HIZ = { m: [1.35, 3.6], f: [1.3, 3.0] };
const _fw = new THREE.Vector3(), _sg = new THREE.Vector3(), _mz = new THREE.Vector3(), _ht = new THREE.Vector3(), _pl = new THREE.Vector3();
class Kisi {
  constructor(gltf, cins = 'm', adi = '') {
    this.cins = cins; this.adi = adi;
    this.kok = new THREE.Group(); scene.add(this.kok);
    const m = SU.clone(gltf.scene);
    m.traverse(o => {
      if (!o.isMesh) return;
      const s0 = o.material, op = /opacity/i.test(s0.name) || s0.transparent;
      const n = new GercekMat({ map: s0.map || null, color: s0.map ? 0xffffff : s0.color, roughness: /head/i.test(s0.name) ? 0.62 : 0.88 }); n.userData.yuzey = 'yok';
      if (op) { n.alphaTest = 0.45; n.side = THREE.DoubleSide; }
      n.name = s0.name; o.material = n; o.castShadow = !op;
    });
    this.kok.add(m); this.m = m;
    this.mixer = new THREE.AnimationMixer(m); this.a = {};
    const klipler = ANIM[cins] || ANIM.m;
    for (const [ad, kn] of Object.entries(KLIP[cins])) {
      const c = klipler.find(c => c.name === kn); if (!c) continue;
      const ac = this.mixer.clipAction(c);
      if (TEK.includes(ad)) { ac.setLoop(THREE.LoopOnce); ac.clampWhenFinished = true; }
      this.a[ad] = ac;
    }
    const B = n => m.getObjectByName('Bip01_' + n);
    this.k = { UpperArmL: B('L_UpperArm'), UpperArmR: B('R_UpperArm'), LowerArmL: B('L_Forearm'), LowerArmR: B('R_Forearm'), FistL: B('L_Hand'), FistR: B('R_Hand'), Head: B('Head'), Spine: B('Spine') };
    this.tasW = 0; this.tasHedef = 0; this.genis = 0.42; this.derin = 0.38; this.agir = false; this.cur = null; this.curAd = ''; this.yon = 0; this.konusT = 0; this.egilT = 0;
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), blobMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01; this.kok.add(blob); bloblar.push(blob); blob.visible = S.kalite === 0;
    this.blob = blob;
    this.oynat('Idle', 0);
    this.mixer.update(Math.random() * 3);
  }
  oynat(ad, sure = 0.25, hiz = 1) {
    if (ad === 'PickUp') { this.egilT = 0.5; return; }
    const a = this.a[ad] || this.a.Idle; if (!a) return;
    a.timeScale = hiz;
    if (this.cur === a) return;
    a.reset().setEffectiveWeight(1).fadeIn(sure).play();
    if (this.cur) this.cur.fadeOut(sure);
    this.cur = a; this.curAd = ad;
    if (sure === 0 && this.m) this.m.position.y = -(OTURMA_DUS[ad] || 0);
  }
  yuru(hiz) {
    const [w, r] = YURUME_HIZ[this.cins];
    if (hiz > 2.6 && this.a.Run && this.cins === 'm') this.oynat('Run', 0.2, clamp(hiz / r, 0.8, 1.4));
    else if (hiz > 0.1) this.oynat('Walk', 0.2, clamp(hiz / w, 0.6, 1.7));
    else this.oynat('Idle', 0.3);
  }
  guncelle(dt) {
    if (!this.kok.visible) return;
    this.mixer.update(dt);
    // animasyon paketinde kalça yüksekliği yok: oturan/çömelen karakteri oturağa indir
    const dus = (OTURMA_DUS[this.curAd] || 0) + (this.curAd === 'Sandalye' ? this.ekDus || 0 : 0); // yatak sandalyeden alçak
    this.m.position.y = dt > 0.2 ? -dus : lerp(this.m.position.y, -dus, Math.min(1, dt * (-dus > this.m.position.y ? 3.2 : 7))); // kalkarken yavaş, otururken hızlı
    if (this.konusT > 0) this.konusT -= dt;
    if (this.egilT > 0) this.egilT -= dt;
    this.tasW = lerp(this.tasW, this.tasHedef, Math.min(1, dt * 9));
    const eg = this.egilT > 0 ? Math.sin(clamp((0.5 - this.egilT) / 0.5, 0, 1) * Math.PI) : 0;
    if ((this.tasW < 0.01 && eg < 0.01) || !this.k.UpperArmL) return;
    this.kok.updateMatrixWorld(true);
    _yq.setFromAxisAngle(UP, this.kok.rotation.y);
    const fw = _fw.set(0, 0, 1).applyQuaternion(_yq), sag = _sg.set(-1, 0, 0).applyQuaternion(_yq);
    if (eg > 0.01 && this.k.Spine) { this.k.Spine.updateWorldMatrix(true, false); nisanX(this.k.Spine, _d.set(0, 1, 0).addScaledVector(fw, 1.1), eg * 0.6); }
    if (this.tasW < 0.01) return;
    const hy = (this.agir ? 0.98 : 1.08) - eg * 0.35;
    _mz.copy(this.kok.position); _mz.y += hy; _mz.addScaledVector(fw, 0.15 + this.derin / 2 + eg * 0.15);
    for (const s of [1, -1]) {
      const L_ = s > 0 ? 'L' : 'R';
      _ht.copy(_mz).addScaledVector(sag, -s * (this.genis / 2 + 0.015));
      _pl.set(0, -1, 0).addScaledVector(sag, -s * 0.6).addScaledVector(fw, -0.3).normalize();
      ik2(this.k['UpperArm' + L_], this.k['LowerArm' + L_], this.k['Fist' + L_], _ht, _pl, this.tasW);
    }
  }
  eller(out) { // taşırken kolinin merkezi
    if (this.tasHedef > 0.5) return out.copy(_mz.copy(this.kok.position).setY(this.kok.position.y + (this.agir ? 0.98 : 1.08) + 0.03).addScaledVector(_fw.set(Math.sin(this.kok.rotation.y), 0, Math.cos(this.kok.rotation.y)), 0.15 + this.derin / 2));
    this.k.FistL.getWorldPosition(_v2); const x = _v2.x, y = _v2.y, z = _v2.z;
    this.k.FistR.getWorldPosition(_v2);
    return out.set((x + _v2.x) / 2, (y + _v2.y) / 2, (z + _v2.z) / 2);
  }
  bas(out) { return this.k.Head.getWorldPosition(out); }
  sil() { scene.remove(this.kok); const i = bloblar.indexOf(this.blob); if (i >= 0) bloblar.splice(i, 1); }
}
// ortak yardımcılar: kişiyi yürüt / döndür
function kisiGit(k, x, z, hiz, dt) {
  const p = k.kok.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.08) { return true; }
  const hy = Math.atan2(dx, dz); let f = hy - k.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); k.yon += f * Math.min(1, dt * 8);
  const v = Math.min(d, hiz * dt); p.x += dx / d * v; p.z += dz / d * v;
  k.yuru(hiz);
  return false;
}
function yonDon(k, hedef, dt, h = 6) { let f = hedef - k.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); k.yon += f * Math.min(1, dt * h); }

class Kedi {
  constructor(sc) {
    this.kok = new THREE.Group(); scene.add(this.kok);
    const ic = sc; ic.rotation.y = -Math.PI / 2; ic.scale.setScalar(0.9);
    ic.traverse(c => { if (c.isMesh) { c.material = lamb(c.material); c.castShadow = true; } });
    this.kuyruk = ic.getObjectByName('kedi_kuyruk'); this.bas = ic.getObjectByName('kedi_bas');
    this.bacak = ['kedi_bacak_os', 'kedi_bacak_aa', 'kedi_bacak_oa', 'kedi_bacak_as'].map(n => ic.getObjectByName(n)).filter(Boolean); this.oturW = 1;
    this.ic = ic; this.kok.add(ic);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), blobMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01; this.kok.add(blob); bloblar.push(blob); blob.visible = S.kalite === 0;
    this.kok.position.set(-2, 0, 1.5);
    this.hedef = null; this.bekle = 2; this.durum = 'otur'; this.t = 0; this.yon = 0; this.sevT = 0;
  }
  yeniHedef() {
    for (let i = 0; i < 20; i++) {
      const p = Math.random() < 0.18 ? new THREE.Vector3(4.6 + rnd(-0.4, 0.4), 0, DZ - 1.7) : new THREE.Vector3(rnd(-8.5, 8.5), 0, rnd(-2.6, 3.0));
      if (serbest(p.x, p.z, 0.25)) { this.hedef = p; return; }
    }
    this.hedef = null;
  }
  guncelle(dt) {
    this.t += dt;
    const p = this.kok.position;
    if (this.sevT > 0) { this.sevT -= dt; this.durum = 'otur'; this.bekle = Math.max(this.bekle, 1.5); }
    if (this.durum === 'otur') {
      this.bekle -= dt;
      this.ic.position.y = 0;
      this.ic.rotation.x = lerp(this.ic.rotation.x, 0, Math.min(1, dt * 6));
      if (this.kuyruk) this.kuyruk.rotation.x = Math.sin(this.t * (this.sevT > 0 ? 9 : 1.6)) * (this.sevT > 0 ? 0.5 : 0.25);
      if (this.bekle <= 0) { this.yeniHedef(); if (this.hedef) this.durum = 'yuru'; else this.bekle = 2; }
    } else {
      const dx = this.hedef.x - p.x, dz = this.hedef.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { this.durum = 'otur'; this.bekle = rnd(3, 9); return; }
      const hy = Math.atan2(dx, dz);
      let fark = hy - this.yon; fark = Math.atan2(Math.sin(fark), Math.cos(fark)); this.yon += fark * Math.min(1, dt * 5);
      const v = 0.75 * dt;
      const nx = p.x + Math.sin(this.yon) * v, nz = p.z + Math.cos(this.yon) * v;
      if (!serbest(nx, nz, 0.22) || Math.hypot(nx - oyuncu.kok.position.x, nz - oyuncu.kok.position.z) < 0.5) { this.durum = 'otur'; this.bekle = 1.2; }
      else { p.x = nx; p.z = nz; }
      this.ic.position.y = Math.abs(Math.sin(this.t * 11)) * 0.025;
      this.ic.rotation.x = Math.sin(this.t * 11) * 0.04;
      if (this.kuyruk) this.kuyruk.rotation.x = Math.sin(this.t * 4) * 0.2;
    }
    // bacaklar: yürürken çapraz adım, otururken altına toplanır; baş oyuncuya bakar
    const yuruyor = this.durum !== 'otur';
    this.oturW = lerp(this.oturW, yuruyor ? 0 : 1, Math.min(1, dt * 4));
    this.bacak.forEach((b, i) => { b.scale.y = 1 - 0.55 * this.oturW; b.rotation.z = yuruyor ? Math.sin(this.t * 11 + (i < 2 ? 0 : Math.PI)) * 0.55 : lerp(b.rotation.z, 0, Math.min(1, dt * 6)); });
    this.ic.position.y += -0.105 * this.oturW;
    if (this.bas) {
      const o = oyuncu.kok.position; let r = 0;
      if (Math.hypot(o.x - p.x, o.z - p.z) < 3.2) { r = Math.atan2(o.x - p.x, o.z - p.z) - this.yon; r = clamp(Math.atan2(Math.sin(r), Math.cos(r)), -0.9, 0.9); }
      this.bas.rotation.y = lerp(this.bas.rotation.y, r, Math.min(1, dt * 4));
    }
    this.kok.rotation.y = this.yon;
  }
  sev() {
    this.sevT = 2.4; this.durum = 'otur';
    const o = oyuncu.kok.position, p = this.kok.position; this.yon = Math.atan2(o.x - p.x, o.z - p.z);
    ses('miyav', 0.8, 0.95 + Math.random() * 0.15);
    for (let i = 0; i < 3; i++) setTimeout(() => pop('❤', new THREE.Vector3(p.x + rnd(-0.2, 0.2), 0.7 + Math.random() * 0.2, p.z + rnd(-0.2, 0.2)), 'kalp'), i * 180);
  }
}

/* ================= Ayşe (yardımcı) ================= */
let ayseGltf = null;
function ayseKur() {
  if (ayse || !ayseGltf) return;
  ayse = new Kisi(ayseGltf, 'f', 'Ayşe Hanım');
  ayse.kok.position.set(7.6, 0, -3.6); ayse.yon = Math.PI; ayse.durum = 'bekle'; ayse.is = null; ayse.t = 0;
}
const AYSE_YER = new THREE.Vector3(6.7, 0, BANT.z + 1.05);
function ayseGuncelle(dt) {
  if (!ayse) return;
  const a = ayse, p = a.kok.position;
  if (ogleMi() && !a.is) { oturGuncelle(a, 5, dt); a.kok.rotation.y = a.yon; a.guncelle(dt); return; }
  if (a.cikis && a.cikis.length) { kisiRota(a, a.cikis, dt); a.kok.rotation.y = a.yon; a.guncelle(dt); return; }
  a.t -= dt;
  const git = (h, hiz) => {
    const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.08) return true;
    const hy = Math.atan2(dx, dz); let f = hy - a.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); a.yon += f * Math.min(1, dt * 8);
    const v = Math.min(d, hiz * dt); p.x += dx / d * v; p.z += dz / d * v;
    a.yuru(hiz);
    return false;
  };
  const oyunda = G && G.faz === 'oyun' && !G.bitti;
  if (a.durum === 'bekle') {
    if (git(AYSE_YER, 1.45)) { a.oynat('Idle'); let f = Math.PI - a.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); a.yon += f * Math.min(1, dt * 5); }
    if (oyunda && a.t <= 0) {
      const k = koliler.find(k => !k.bitti && k.okundu && k !== elde && !k.tutan && !k.tween && k.body.position.x > BANT.x1 - 0.9 && Math.abs(k.body.position.z - BANT.z) < 0.45 && k.body.position.y > 0.75 && k.durgun > 0.6);
      if (k && Math.hypot(p.x - AYSE_YER.x, p.z - AYSE_YER.z) < 0.3) {
        a.is = k; k.tutan = a; a.durum = 'al'; a.t = 0.55;
        a.oynat('PickUp', 0.1, 2.0);
        tweenBasla(k, null, 0.32, 0.18, a);
        a.genis = k.w; a.derin = k.d; a.agir = k.agir;
      }
    }
  } else if (a.durum === 'al') {
    a.tasHedef = 1;
    if (a.t <= 0) { a.durum = 'tasi'; a.raf = raflar.find(r => r.ilce === a.is.ilce); if (Math.random() < 0.35 && !balonAktif()) konus('ayse', null, ayse); }
  } else if (a.durum === 'tasi') {
    if (git(a.raf.on, a.agir ? 1.1 : 1.45)) {
      const yer = rafYeri(a.raf, a.is);
      if (yer) { a.tasHedef = 0; const k = a.is; tweenBasla(k, yer, 0.25, 0, null, a.raf.q); k.tutan = null; a.is = null; a.durum = 'don'; a.t = 0.35; a.oynat('Idle'); }
      else a.t = 1;
    }
  } else if (a.durum === 'don') {
    if (a.t <= 0 && git(AYSE_YER, 1.45)) { a.durum = 'bekle'; a.t = 0.6; }
  }
  a.kok.rotation.y = a.yon;
  a.guncelle(dt);
  if (a.is && !a.is.tween) {
    const k = a.is, b = k.body;
    a.eller(_v3);
    b.position.set(_v3.x, _v3.y, _v3.z); b.velocity.setZero();
    _q.setFromAxisAngle(UP, a.yon); b.quaternion.set(_q.x, _q.y, _q.z, _q.w);
  }
}

/* ================= tween (koli yerine yumuşakça gider) ================= */
const _tq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _th = new THREE.Vector3();
function tweenBasla(k, hedef, sure, gecikme = 0, kisi = null, q = null) {
  const b = k.body;
  b.type = CANNON.Body.KINEMATIC; b.collisionResponse = false; b.allowSleep = false; b.wakeUp();
  b.velocity.setZero(); b.angularVelocity.setZero();
  k.tween = { t: -gecikme, sure, bas: new THREE.Vector3(b.position.x, b.position.y, b.position.z), basQ: new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w), hedef, kisi, q };
}
function tweenGuncelle(dt) {
  for (const k of koliler) {
    const tw = k.tween; if (!tw) continue;
    tw.t += dt;
    if (tw.t < 0) continue;
    const u = Math.min(1, tw.t / tw.sure), e = u * u * (3 - 2 * u);
    const b = k.body;
    let hedef = tw.hedef;
    if (tw.kisi) { tw.kisi.eller(_th); hedef = _th; _tq.setFromAxisAngle(UP, tw.kisi.yon); }
    else if (tw.q) _tq.copy(tw.q); else _tq.identity();
    b.position.set(lerp(tw.bas.x, hedef.x, e), lerp(tw.bas.y, hedef.y, e) + Math.sin(u * Math.PI) * (tw.kisi ? 0.05 : 0.12), lerp(tw.bas.z, hedef.z, e));
    _bq.copy(tw.basQ).slerp(_tq, e); b.quaternion.set(_bq.x, _bq.y, _bq.z, _bq.w);
    if (u >= 1) {
      k.tween = null;
      if (tw.kisi) {
        // elde kalır: oyuncunun elindeyse çarpışma açık (kolileri iter)
        if (tw.kisi === oyuncu) b.collisionResponse = true;
      } else {
        b.collisionResponse = true; b.type = CANNON.Body.DYNAMIC; b.allowSleep = true; b.mass = k.kutle; b.updateMassProperties();
        b.velocity.setZero(); b.wakeUp();
        k.durgun = 0; ses('dusme', 0.45, 1.1);
        k.ezil = 0.18;
      }
    }
  }
}

/* ================= vardiya ================= */
let G = null, koliler = [], elde = null, kilit = 0;
function yeniGun() {
  if (G && G.notlar) G.notlar.forEach(n => scene.remove(n));
  motor(false); SV.dort = false; SV.v = 0; if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); } okIsaret.scale.setScalar(1);
  for (const k of koliler) { scene.remove(k.mesh); world.removeBody(k.body); }
  koliler = []; elde = null;
  if (oyuncu) { oyuncu.tasHedef = 0; oyuncu.tasW = 0; }
  if (ayse) { ayse.is = null; ayse.durum = 'bekle'; ayse.tasHedef = 0; ayse.tasW = 0; ayse.kok.position.copy(AYSE_YER); }
  BANT.hiz = S.yuk.bant ? 1.6 : 1.0;
  const n = Math.min(26, 8 + S.gun * 2);
  G = { n, sure: 140 + n * 11, asama: 'bosalt', bahsis: 0, dk: null, say: { kirilir: 0, agir: 0, acil: 0, sansli: 0, kedi: 0, cay: 0 }, gorevler: [], kazanc: 0, dogru: 0, yanlis: 0, kirik: 0, bitti: false, basladi: false, faz: 'bekle', t: 0, kombo: 0, enKombo: 0, sonDogru: -99, saat: 0, bosT: 0 };
  oyuncu.kok.position.set(0, 0, -4.2); oBody.position.set(0, 0.8, -4.2); oyuncu.yon = Math.PI; kamYaw = 0; kamPitch = 0.42;
  kamyon.position.set(0, T_DUR.y, T_DUR.z - 22); kamyon.rotation.y = Math.PI / 2;
  kepenk.position.y = KAPI_H / 2;
  oyuncu.kok.visible = true; oyuncu.kok.position.y = 0; oyuncu.ot = 0;
  aktifMus = null; for (const m of musteriler) { m.kok.visible = false; m.kok.position.y = 0; }
  for (const w of calisanlar) { w.selam = false; w.k.ot = 0; w.cikis = []; }
  if (van) van.visible = false; if (araba) { araba.visible = !!S.yuk.araba; araba.position.set(0.6, 0, DZ + 1.0); araba.rotation.y = 0; }
  if (otobus) otobus.visible = false;
  $('rehber').hidden = true; elCay(false); if (tepsiler) tepsiler.visible = false;
  cayT = 0; cayHazir = 0;
  $('kombo').hidden = true;
  ekranYaz(null); panoYaz(); gorevYaz();
  hud();
}
function koliDiz() {
  const yig = [];
  for (let r = 0; r < 7; r++) for (const x of [-0.58, 0.58]) yig.push({ x, z: -DZ - 6.5 + r * 0.92, y: 0 });
  const ozel = S.gun === 1 ? [{ kirilir: false, agir: false }, { kirilir: false, agir: false }, { kirilir: false, agir: false }] : [];
  const plan = Array.from({ length: G.n }, (_, i) => ozel[i] || {});
  const sI = S.gun === 1 ? 4 : 2 + Math.floor(Math.random() * (G.n - 3));
  plan[sI] = { kirilir: false, agir: false, sansli: true };
  if (S.gun >= 5 && Math.random() < 0.5) plan[(sI + 5) % G.n] = { kirilir: false, agir: false, sansli: true };
  if (S.gun >= 3) for (let i = 0; i < G.n; i++) if (!plan[i].sansli && Math.random() < 0.16) plan[i] = { kirilir: false, agir: false, acil: true };
  for (let i = 0; i < G.n; i++) {
    const k = koliYap(plan[i]);
    const ag = yig.filter(y => y.y < 1.6).sort((a, b) => a.y - b.y || b.z - a.z)[0];
    k.body.position.set(ag.x + (Math.random() - 0.5) * 0.08, ag.y + k.h / 2 + 0.005, ag.z + (Math.random() - 0.5) * 0.06);
    k.body.quaternion.setFromEuler(0, (Math.random() - 0.5) * 0.2, 0);
    ag.y += k.h + 0.01;
    k.body.sleep();
    koliler.push(k);
  }
  gorevSec();
  hud(); panoYaz();
}

/* ================= etkileşim ================= */
const ileri = (out = new THREE.Vector3()) => out.set(Math.sin(oyuncu.yon), 0, Math.cos(oyuncu.yon));
function enYakinKoli() {
  const p = ileri().multiplyScalar(0.55).add(oyuncu.kok.position);
  let best = null, bd = 1.15;
  for (const k of koliler) {
    if ((k.bitti && !k.hedef) || k.teslim || k === elde || k.tutan || k.tween) continue;
    const b = k.body.position;
    if (b.y > 2.15) continue;
    let d = Math.hypot(b.x - p.x, b.z - p.z) + Math.max(0, 0.6 - b.y) * 0.2 + Math.max(0, b.y - 1.4) * 0.4;
    if (G.asama === 'yukle' && k.hedef) d -= k === siradaki() ? 0.5 : 0.25; // yüklemede sıradaki koli öncelikli
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
function enYakinRaf() {
  let best = null, bd = 1.9;
  const o = oyuncu.kok.position;
  for (const r of raflar) {
    if (r.ilce < 0) continue;
    const d = Math.hypot(r.on.x - o.x, r.on.z - o.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
const yakin = (x, z, r) => Math.hypot(oyuncu.kok.position.x - x, oyuncu.kok.position.z - z) < r;
const bantBasi = () => yakin(BANT.x0 + 0.7, BANT.z + 1.05, 1.3);
let eylem = null, cayT = 0, cayHazir = 0;
function eylemBul() {
  if (!G || G.bitti || kilit > 0) return null;
  if (G.faz === 'teslim') return teslimEylem();
  if (G.faz === 'ev') {
    if (G.yatakta) return { t: 'kalk', ad: 'Yataktan kalk', ikon: 'kalk', renk: P.tur };
    if (G.alarm && yakin(EV.x + EV_TEL.x, EV.z + EV_TEL.z, 1.05)) return { t: 'alarm', ad: 'Alarmı kapat', ikon: 'saat', renk: '#d63a26' };
    if (!G.kahvalti && yakin(EV.x + EV_TEZGAH.x, EV.z - 1.45, 0.95)) return { t: 'kahvalti', ad: 'Çay & kahvaltı', ikon: 'cay', renk: '#b5401c' };
    if (yakin(EV.x + 2.1, EV.z + EV_KAPI.z, 0.9)) return G.alarm ? { t: 'yok', ad: 'Alarm hâlâ çalıyor', ikon: 'saat', renk: '#9aa3b3' } : { t: 'evcik', ad: 'Evden çık', ikon: 'kapi', renk: P.laci };
    return null;
  }
  if (G.faz === 'sokak') {
    if (G.sk === 'durak' && yakin(DURAK1.x, DURAK1.z - 0.4, 1.9)) return { t: 'otobus', ad: 'Otobüsü bekle', ikon: 'otobus', renk: P.laci };
    if ((G.sk === 'varis' || G.sk === 'durak') && yakin(KAPI_X, DZ + 0.75, 1.5)) return { t: 'subegir', ad: 'Şubeye gir', ikon: 'kapi', renk: P.tur };
    return null;
  }
  if (G.faz !== 'oyun') return null;
  if (G.asama === 'devir' && !elde && yakin(mudur.kok.position.x, mudur.kok.position.z, 1.9)) return { t: 'devir', ad: 'Devir teslim · Kemal Abi', ikon: 'konus', renk: P.yesil };
  if (G.ogleBekle && !elde && yakin(KOLTUK[0][0], KOLTUK[0][1] - 0.75, 1.6)) return { t: 'ogle', ad: 'Yemeğe otur', ikon: 'yemek', renk: '#c9653a' };
  if (!elde) {
    if (G.asama === 'gise' && aktifMus && aktifMus.durum === 'bekle' && !aktifMus.sorgu && yakin(BANKO.x + 0.4, BANKO.z - 0.75, 1.25)) return { t: 'sorgu', ad: 'Bilgisayarda sorgula', ikon: 'pc', renk: P.laci };
    const k = enYakinKoli();
    if (k) return { t: 'al', k, ad: k.agir ? 'Ağır koliyi kaldır' : 'Koliyi al', ikon: 'al' };
    if (kedi && yakin(kedi.kok.position.x, kedi.kok.position.z, 1.1)) return { t: 'kedi', ad: 'Sarman\'ı sev', ikon: 'kalp', renk: '#e2577a' };
    if (yakin(4.6, DZ - 1.75, 1.1)) return cayHazir > 0 ? { t: 'yok', ad: 'Çay demleniyor… ' + Math.ceil(cayHazir), ikon: 'cay', renk: '#9aa3b3' } : { t: 'cay', ad: 'Çay iç', ikon: 'cay', renk: '#b5401c' };
    if (yakin(mudur.kok.position.x, mudur.kok.position.z, 1.7)) return { t: 'konus', ad: 'Kemal Abi ile konuş', ikon: 'konus', renk: P.laci };
    return null;
  }
  if (elde.tween) return null;
  if (G.asama === 'gise' && aktifMus && elde === aktifMus.koli && (yakin(BANKO.x + 0.4, BANKO.z - 0.75, 1.5) || yakin(BANKO.x, BANKO.z + 0.75, 1.5))) return { t: 'teslim', ad: 'Müşteriye teslim et', ikon: 'teslim', renk: P.yesil };
  if (G.asama === 'yukle' && elde.hedef && yakin(VAN_KAPI.x, VAN_KAPI.z, 1.5)) return { t: 'yukle', ad: `Okut & yükle · ${elde.durak + 1}. durak`, ikon: 'minibus', renk: P.tur };
  if (bantBasi() && !elde.bitti) return { t: 'bant', ad: elde.okundu ? 'Banda koy (okundu)' : 'Banda koy', ikon: 'bant' };
  const r = enYakinRaf();
  if (r) return { t: 'raf', r, ad: ILCE[r.ilce].ad + ' rafına koy', ikon: 'raf', renk: ILCE[r.ilce].renk };
  return { t: 'birak', ad: 'Yere bırak', ikon: 'birak' };
}
function eylemYap(tur) {
  const e = tur === 'firlat' ? (elde && !elde.tween ? { t: 'firlat' } : null) : eylem;
  if (!e || !G || G.bitti) return;
  if (G.faz === 'oyun') G.basladi = true; G.bosT = 0;
  if (e.t === 'al') al(e.k);
  else if (e.t === 'bant') birak('bant');
  else if (e.t === 'raf') birak('raf', e.r);
  else if (e.t === 'birak') birak('yer');
  else if (e.t === 'firlat') birak('firlat');
  else if (e.t === 'kedi') { kedi.sev(); kilit = 0.8; G.say.kedi++; gorevKontrol(); if (!G.kediSevildi) { G.kediSevildi = true; setTimeout(() => konus('kedi'), 900); } }
  else if (e.t === 'cay') { kilit = 1.0; ses('cay', 0.8); cayT = S.yuk.semaver ? 45 : 25; cayHazir = 40; G.say.cay++; gorevKontrol(); pop('☕ Hız!', oyuncu.kok.position.clone().setY(2.1), 'sari'); if (Math.random() < 0.6) konus('cay'); }
  else if (e.t === 'konus') { konus('konus'); kilit = 0.5; }
  else if (e.t === 'alarm') alarmKapat();
  else if (e.t === 'kalk') yataktanKalk();
  else if (e.t === 'kahvalti') kahvalti();
  else if (e.t === 'evcik') evCik();
  else if (e.t === 'otobus') otobusBekle();
  else if (e.t === 'subegir') subeyeGir();
  else if (e.t === 'ogle') ogleBasla();
  else if (e.t === 'sorgu') sorgula();
  else if (e.t === 'teslim') teslimEt();
  else if (e.t === 'yukle') minibuseYukle();
  else if (e.t === 'kapi') zileBas(e.b);
  else if (e.t === 'ver') koliVer();
  else if (e.t === 'park') parkEt();
  else if (e.t === 'parkSube') subeyeVar();
  else if (e.t === 'arka') arkadanAl();
  else if (e.t === 'kod') kodSor();
  else if (e.t === 'tahsil') tahsilEt();
  else if (e.t === 'bin') minibuseBin();
  else if (e.t === 'devir') devirTeslim();
  hud();
}
function al(k) {
  elde = k;
  for (const o of koliler) if (o !== k && o.body.position.distanceTo(k.body.position) < 1.2) o.body.wakeUp();
  oyuncu.genis = k.w; oyuncu.derin = k.d; oyuncu.agir = k.agir; oyuncu.tasHedef = 1;
  oyuncu.oynat('PickUp', 0.1, 2.0);
  tweenBasla(k, null, 0.3, 0.16, oyuncu);
  kilit = 0.5; ses('dusme', 0.35, 1.4);
  if (k.agir) sarsinti = 0.08;
  if (!G.ilkAl) { G.ilkAl = true; if (S.gun === 1) { mesaj('Koliyi <b>banda</b> götür.'); konus('ilkAl'); } }
}
function birak(nasil, r) {
  const k = elde; if (!k || k.tween) return;
  const b = k.body;
  const f = ileri();
  if (nasil === 'bant') {
    const dolu = koliler.some(o => o !== k && !o.bitti && Math.abs(o.body.position.z - BANT.z) < 0.5 && o.body.position.y > 0.7 && o.body.position.x < BANT.x0 + 0.45 + (o.w + k.w) / 2 + 0.05 && o.body.position.x > BANT.x0 - 0.3);
    if (dolu) { mesaj('Bant başı dolu, bir saniye bekle.'); return; }
    elde = null;
    tweenBasla(k, new THREE.Vector3(BANT.x0 + 0.45, BANT.y + k.h / 2 + 0.03, BANT.z), 0.24, 0, null, new THREE.Quaternion());
  } else if (nasil === 'raf') {
    const yer = rafYeri(r, k);
    if (!yer) { mesaj('Bu raf dolu!', 'kotu'); return; }
    elde = null;
    tweenBasla(k, yer, 0.26, 0, null, r.q);
  } else if (nasil === 'firlat') {
    elde = null;
    b.collisionResponse = true; b.type = CANNON.Body.DYNAMIC; b.allowSleep = true; b.mass = k.kutle; b.updateMassProperties(); b.wakeUp();
    b.velocity.set(f.x * 5.2 + oHiz.x, 2.6, f.z * 5.2 + oHiz.z);
    b.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
    k.durgun = 0; ses('dusme', 0.4, 1.6);
    if (k.kirilir && S.gun <= 3) mesaj('Dikkat: kırılacak koliyi fırlattın!', 'kotu');
    else if (!k.kirilir && Math.random() < 0.4) konus('firlat');
  } else {
    elde = null;
    const o = oyuncu.kok.position;
    oyuncu.oynat('PickUp');
    tweenBasla(k, new THREE.Vector3(o.x + f.x * 0.7, k.h / 2 + 0.01, o.z + f.z * 0.7), 0.36, 0.05, null, new THREE.Quaternion().setFromAxisAngle(UP, oyuncu.yon));
  }
  oyuncu.tasHedef = 0;
  kilit = 0.3;
}
function rafYeri(r, k) {
  const kutular = koliler.filter(o => o !== k && !o.kirik).map(o => {
    const p = (o.tween && o.tween.hedef && !o.tween.kisi ? o.tween.hedef.clone() : new THREE.Vector3(o.body.position.x, o.body.position.y, o.body.position.z)).applyMatrix4(r.ters);
    const e = Math.max(o.w, o.d) / 2;
    return { x0: p.x - e, x1: p.x + e, y0: p.y - o.h / 2, y1: p.y + o.h / 2, z0: p.z - e, z1: p.z + e };
  });
  const sira = k.agir ? [0, 1, 2] : [1, 0, 2];
  for (const kat of sira) {
    const top = [0.186, 0.986, 1.786][kat];
    for (let x = -1.3 + k.w / 2 + 0.03; x <= 1.3 - k.w / 2 - 0.03; x += 0.05) {
      const a = { x0: x - k.w / 2 - 0.02, x1: x + k.w / 2 + 0.02, y0: top + 0.01, y1: top + k.h, z0: -k.d / 2, z1: k.d / 2 };
      if (!kutular.some(o => o.x0 < a.x1 && o.x1 > a.x0 && o.y0 < a.y1 && o.y1 > a.y0 && o.z0 < a.z1 && o.z1 > a.z0)) {
        return new THREE.Vector3(x, top + k.h / 2 + 0.02, 0.04).applyMatrix4(r.mx);
      }
    }
  }
  return null;
}

const _v = new THREE.Vector3();
function puanla(dt) {
  const banttakiler = [];
  for (const k of koliler) {
    if (k.bitti || k === elde || k.tutan || k.tween) continue;
    const b = k.body;
    const durgun = b.sleepState === CANNON.Body.SLEEPING || (b.velocity.lengthSquared() < 0.01 && b.angularVelocity.lengthSquared() < 0.02);
    k.durgun = durgun ? (k.durgun || 0) + dt : 0;
    const banttaMi = b.position.x > BANT.x0 - 0.1 && b.position.x < BANT.x1 + 0.1 && Math.abs(b.position.z - BANT.z) < 0.42 && b.position.y < BANT.y + k.h / 2 + 0.2 && b.position.y > BANT.y;
    if (banttaMi) banttakiler.push(k);
  }
  // bant: öndeki koliye çarpmadan kuyruk olur
  banttakiler.sort((a, b) => b.body.position.x - a.body.position.x);
  let sinir = BANT.x1 - 0.02;
  for (const k of banttakiler) {
    const b = k.body, lim = sinir - k.w / 2;
    b.wakeUp();
    if (b.position.x < lim - 0.01) { b.velocity.x = BANT.hiz; k.durgun = 0; }
    else { b.velocity.x = 0; b.position.x = Math.min(b.position.x, lim); k.durgun += dt; }
    b.velocity.z *= 0.8; b.position.z = lerp(b.position.z, BANT.z, 0.04);
    b.angularVelocity.set(0, b.angularVelocity.y * 0.8, 0);
    sinir = b.position.x - k.w / 2 - 0.03;
    if (!k.okundu && b.position.x > BANT.tara) okut(k);
  }
  for (const k of koliler) {
    if (k.bitti || k === elde || k.tutan || k.tween || k.durgun < 0.3) continue;
    const b = k.body;
    for (const r of raflar) {
      if (r.ilce < 0) continue;
      _v.set(b.position.x, b.position.y, b.position.z).applyMatrix4(r.ters);
      if (Math.abs(_v.x) < 1.36 && _v.z > -0.5 && _v.z < 0.55 && _v.y - k.h / 2 > 0.12 && _v.y < 2.6) { rafaGirdi(k, r); break; }
    }
  }
}
let tarayiciFlas = 0;
function okut(k) {
  k.okundu = true; etiketYenile(k); ekranYaz(k);
  ses('tick', 0.8, 1.2); setTimeout(() => ses('tick', 0.8, 1.5), 110);
  tarayiciFlas = 0.4;
  const il = ILCE[k.ilce];
  pop(il.ad, new THREE.Vector3(k.body.position.x, 1.6, k.body.position.z), '', il.renk);
  if (k.acil) {
    k.acilSon = G.saat + 40;
    if (!G.acilDendi) { G.acilDendi = true; mesaj('<b>ACİL</b> koli · 40 sn · <b>+25 ₺</b>', '', 3.5); konus('acil'); }
  }
  if (S.gun === 1 && !G.ilkOku) { G.ilkOku = true; mesaj(`Okundu: <b>${il.ad}</b> rafına götür.`, '', 3.5); konus('okundu1'); }
}
function kombo(iyi) {
  if (!iyi) { G.kombo = 0; komboYaz(); return 0; }
  const t = G.saat;
  G.kombo = t - G.sonDogru < 22 ? G.kombo + 1 : 1;
  G.sonDogru = t;
  G.enKombo = Math.max(G.enKombo, G.kombo); S.enKombo = Math.max(S.enKombo || 0, G.kombo);
  komboYaz();
  return Math.min(25, (G.kombo - 1) * 5);
}
function komboYaz() {
  const el = $('kombo');
  if (G.kombo >= 2) { el.innerHTML = `KOMBO x${G.kombo}<small>+${Math.min(25, (G.kombo - 1) * 5)} ₺</small>`; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  else el.hidden = true;
}
function rafaGirdi(k, r) {
  if (!k.okundu) {
    if (!k.uyarildi) { k.uyarildi = true; mesaj('Önce banda koy, okutulmadı!', 'kotu'); ses('lose', 0.3); }
    return;
  }
  k.bitti = true;
  const dogru = r.ilce === k.ilce; k.dogru = dogru;
  const at = new THREE.Vector3(k.body.position.x, k.body.position.y + 0.5, k.body.position.z);
  if (dogru) {
    const bonus = kombo(true);
    let acilB = 0;
    if (k.acil) { if (G.saat <= k.acilSon) { acilB = 25; G.say.acil++; setTimeout(() => pop('⏱ Zamanında!', at.clone().setY(at.y + 0.5), 'sari'), 250); } else mesaj('Acil koli geç kaldı, bonus kaçtı.', 'kotu'); }
    if (k.kirilir) G.say.kirilir++;
    if (k.agir) G.say.agir++;
    const v = (k.agir ? 30 : 20) + (k.kirilir ? 12 : 0) + bonus + acilB;
    G.kazanc += v; G.dogru++; S.kasa += v;
    xpEkle(10 + (k.agir || k.kirilir || k.acil ? 5 : 0) + Math.min(10, G.kombo * 2));
    if (k.sansli) { G.say.sansli++; sansAktif = true; setTimeout(sansCark, 450); }
    ses('coin', 0.7, 1 + Math.min(0.5, G.kombo * 0.06)); ses('good', 0.3);
    pop('+' + v + ' ₺', at, 'yesil');
    konfeti(at, [ILCE[k.ilce].renk, P.tur, '#ffffff', P.sari], G.kombo >= 3 ? 34 : 18);
    r.flas = 0.7;
    if (G.kombo === 3 || G.kombo === 6) konus(G.kombo === 3 ? 'kombo3' : 'kombo5');
    else if (Math.random() < 0.15 && !balonAktif()) konus('dogru');
  } else {
    kombo(false);
    G.kazanc -= 15; G.yanlis++; S.kasa -= 15;
    ses('lose', 0.5); sarsinti = 0.15;
    pop('−15 ₺', at, 'kirmizi');
    mesaj(`Yanlış raf! <b>${ILCE[k.ilce].ad}</b> · −15 ₺`, 'kotu');
    konus('yanlis', { dogru: ILCE[k.ilce].ad });
  }
  gorevKontrol(); kaydet(); panoYaz(); bitisKontrol();
}
function bitisKontrol() {
  hud();
  if (G.asama === 'bosalt' && koliler.length && koliler.every(k => k.bitti) && !G.bitti && !G.sonraBekle) { G.sonraBekle = true; setTimeout(ogledenSonraBasla, sansAktif ? 3600 : 1600); }
}

/* ================= gün sonu + dükkan ================= */
const URUNLER = [
  { id: 'bant', ik: '⚙️', ad: 'Hızlı bant motoru', ac: 'Bant %60 daha hızlı akar.', fiyat: 150 },
  { id: 'ayakkabi', ik: '👟', ad: 'Rahat iş ayakkabısı', ac: 'Daha hızlı yürür, koşarsın.', fiyat: 120 },
  { id: 'semaver', ik: '🫖', ad: 'Bakır semaver', ac: 'Çay enerjisi 45 saniye sürer.', fiyat: 90 },
  { id: 'ayse', ik: '👷‍♀️', ad: 'Ayşe Hanım\'ı işe al', ac: 'Bandın sonundaki kolileri doğru rafa taşır.', fiyat: 450 },
];
function magazaHTML() {
  return '<h3>Şube yatırımları</h3><div class="magaza">' + URUNLER.map(u => {
    const var_ = !!S.yuk[u.id];
    return `<div class="urun${var_ ? ' alindi' : ''}"><span class="ik">${u.ik}</span><div><b>${u.ad}</b><small>${u.ac}</small></div><button data-u="${u.id}" ${var_ || S.kasa < u.fiyat ? 'disabled' : ''}>${var_ ? '✓ Alındı' : TR(u.fiyat) + ' ₺'}</button></div>`;
  }).join('') + '</div>';
}
function magazaBagla() {
  document.querySelectorAll('.urun button[data-u]').forEach(b => b.onclick = () => {
    const u = URUNLER.find(x => x.id === b.dataset.u);
    if (!u || S.yuk[u.id] || S.kasa < u.fiyat) return;
    S.kasa -= u.fiyat; S.yuk[u.id] = 1; kaydet(); ses('kasa', 0.7);
    if (u.id === 'ayse') ayseKur();
    $('magazaYer').innerHTML = magazaHTML(); magazaBagla();
    $('kasaYaz').textContent = TR(S.kasa) + ' ₺'; hud();
  });
}
function gunSonu() {
  if (G.bitti) return; G.bitti = true;
  const kalan = Math.max(0, Math.round(G.sure));
  G.kalan = kalan;
  const hiz = Math.round(kalan / 2);
  const hatasiz = G.yanlis === 0 && G.kirik === 0;
  const prim = hatasiz ? 60 + S.gun * 10 : 0;
  const oran = G.dogru / G.n;
  const yildiz = oran >= 0.95 && kalan > G.sure0 * 0.2 ? 3 : oran >= 0.8 ? 2 : oran >= 0.5 ? 1 : 0;
  gorevKontrol(true);
  const gorevOdul = G.gorevler.filter(g => g.tamam).reduce((a, g) => a + g.odul, 0);
  S.kasa += prim + hiz; S.toplam += G.dogru;
  S.yildiz[S.gun] = Math.max(S.yildiz[S.gun] || 0, yildiz);
  const gunPuan = Math.max(0, G.kazanc + hiz + prim + gorevOdul + (G.bahsis || 0) + (G.yanastirOdul || 0) + (G.teslimPrim || 0) + (G.ozelOdul || 0) - (G.hasar || 0) - (G.ceza || 0));
  const rekor = gunPuan > (S.rekor || 0) && S.gun > 1;
  S.rekor = Math.max(S.rekor || 0, gunPuan);
  const lig = ligKaydet(gunPuan);
  xpEkle(20 + yildiz * 15);
  const gun = S.gun; S.gun++; kaydet();
  ses('win', 0.6); ses('kasa', 0.6);
  konus('gunSonu');
  konfeti(oyuncu.kok.position.clone().setY(2.2), [P.tur, P.sari, '#ffffff', ...ILCE.map(i => i.renk)], 80);
  const yarin = S.gun === 3 ? 'Yarından itibaren <b>⏱ ACİL</b> koliler geliyor: tarandıktan sonra 40 saniyede rafına koyarsan +25 ₺!'
    : S.gun === 5 ? 'Artık bazı günler <b>2 şanslı koli</b> çıkabilir!'
    : `Yarın ${koliSay(S.gun)} koli var.`;
  setTimeout(() => {
    kart(`<div class="yildiz">${'<i class="on">★</i>'.repeat(yildiz)}${'<i>★</i>'.repeat(3 - yildiz)}</div>
     <h2>${gun}. gün tamam!${rekor ? '<span class="rekor">REKOR</span>' : ''}</h2>
     <div class="ozet"><div><span>Doğru raf</span><b>${G.dogru}/${G.n}</b></div><div><span>Bugün</span><b>+${TR(gunPuan)} ₺</b></div><div><span>Kasa</span><b id="kasaYaz">${TR(S.kasa)} ₺</b></div></div>
     <div id="arabaYer">${arabaHTML()}</div>
     <details><summary>Ayrıntılar</summary>
     ${rutbeHTML()}
     <div class="satirlar">
      <div><span>Yanlış raf · Kırılan</span><b>${G.yanlis} · ${G.kirik}</b></div>
      <div><span>Koli kazancı</span><b>${TR(G.kazanc)} ₺</b></div>
      <div><span>Hız primi</span><b>+${hiz} ₺</b></div>
      <div><span>Hatasız vardiya</span><b>+${prim} ₺</b></div>
      <div><span>Görevler</span><b>+${gorevOdul} ₺</b></div>
      ${G.yanastirOdul ? `<div><span>Rampaya yanaştırma</span><b>+${G.yanastirOdul} ₺</b></div>` : ''}
      ${G.bahsis ? `<div><span>Bahşişler</span><b>+${G.bahsis} ₺</b></div>` : ''}
      ${G.teslimPrim ? `<div><span>Teslimat primi</span><b>+${G.teslimPrim} ₺</b></div>` : ''}
      ${G.ozelOdul ? `<div><span>Özel teslimat</span><b>+${G.ozelOdul} ₺</b></div>` : ''}
      ${G.hasar ? `<div><span>Araç hasarı</span><b>−${G.hasar} ₺</b></div>` : ''}
      ${G.ceza ? `<div><span>Radar cezası</span><b>−${G.ceza} ₺</b></div>` : ''}
      ${G.bilet ? `<div><span>Otobüs bileti</span><b>−${BILET} ₺</b></div>` : ''}
     </div>
     <ul class="gorevK">${G.gorevler.map(g => `<li class="${g.tamam ? 'ok' : ''}"><span>${g.tamam ? '✔' : '✗'} ${GOREV[g.id].ad(g.hedef)}</span><b>${g.tamam ? '+' + g.odul + ' ₺' : ''}</b></li>`).join('')}</ul>
     ${ligHTML(lig)}
     </details>
     <details><summary>Şube yatırımları</summary><div id="magazaYer">${magazaHTML()}</div></details>
     <button class="btn" id="kDevam">Eve dön</button>`, () => aksamGecis(() => { yeniGun(); baslat(); }));
    magazaBagla(); arabaBagla();
  }, 1600);
}

/* ================= rütbe, görev, lig, şans ================= */
const RUTBE = [['Stajyer', 0], ['Kargo Elemanı', 120], ['Usta Eleman', 350], ['Vardiya Şefi', 750], ['Depo Sorumlusu', 1400], ['Şube Şefi', 2400], ['Bölge Müdürü', 4000]];
const rutbeI = xp => { let i = 0; while (i + 1 < RUTBE.length && xp >= RUTBE[i + 1][1]) i++; return i; };
function rutbeOran() {
  const i = rutbeI(S.xp), son = i + 1 < RUTBE.length, a = RUTBE[i][1], b = son ? RUTBE[i + 1][1] : a + 1;
  return { i, ad: RUTBE[i][0], oran: son ? (S.xp - a) / (b - a) : 1, yazi: son ? `${RUTBE[i + 1][0]}: ${b - S.xp} XP` : 'En üst rütbe!' };
}
function rutbeYaz() { const r = rutbeOran(); $('rAd').textContent = r.ad; $('rKalan').textContent = r.yazi; $('xpBar').style.transform = `scaleX(${r.oran})`; }
function rutbeHTML() { const r = rutbeOran(); return `<div class="rutbeK"><div><b>${r.ad}</b><small>${r.yazi}</small></div><div class="xpIz"><div style="transform:scaleX(${r.oran})"></div></div></div>`; }
function xpEkle(n) {
  const once = rutbeI(S.xp || 0);
  S.xp = (S.xp || 0) + n;
  const simdi = rutbeI(S.xp);
  rutbeYaz();
  if (simdi > once) terfi(simdi);
}
function terfi(i) {
  const odul = i * 50; S.kasa += odul; kaydet(); hud();
  const t = $('terfi');
  t.innerHTML = `<small>TERFİ!</small><b>${RUTBE[i][0]}</b><span>+${odul} ₺ terfi ikramiyesi</span>`;
  t.hidden = false; t.classList.remove('yeni'); void t.offsetWidth; t.classList.add('yeni');
  [523, 659, 784, 1047].forEach((f, j) => setTimeout(() => bip(f, 0.24, 'triangle', 0.09), j * 120));
  setTimeout(() => ses('win', 0.5), 480);
  konfeti(oyuncu.kok.position.clone().setY(2.3), [P.tur, P.sari, '#ffffff', '#7b5cff', '#2f7de1'], 70);
  setTimeout(() => konus('terfi', { rutbe: RUTBE[i][0] }), 700);
  clearTimeout(terfi.z); terfi.z = setTimeout(() => (t.hidden = true), 3400);
}
const GOREV = {
  kombo: { ad: n => `${n}'li kombo yap`, hedef: () => Math.min(8, 3 + Math.floor(S.gun / 2)), deger: () => G.enKombo, odul: 40 },
  kirilir: { ad: n => `${n} kırılacak koliyi sağlam yerleştir`, hedef: () => 2, deger: () => G.say.kirilir, odul: 35, kosul: () => koliler.filter(k => k.kirilir).length >= 2 },
  agir: { ad: n => `${n} ağır koliyi rafına koy`, hedef: () => 2, deger: () => G.say.agir, odul: 35, kosul: () => koliler.filter(k => k.agir).length >= 2 },
  acil: { ad: () => 'Acil koliyi zamanında yetiştir', hedef: () => 1, deger: () => G.say.acil, odul: 40, kosul: () => koliler.some(k => k.acil) },
  sansli: { ad: () => 'Şanslı koliyi rafına ulaştır', hedef: () => 1, deger: () => G.say.sansli, odul: 30 },
  kedi: { ad: () => 'Sarman\'ı sev', hedef: () => 1, deger: () => G.say.kedi, odul: 20 },
  cay: { ad: () => 'Çay ocağında bir çay iç', hedef: () => 1, deger: () => G.say.cay, odul: 20 },
  hatasiz: { ad: () => 'Hiç hata yapmadan günü bitir', hedef: () => 1, deger: son => (son && !G.yanlis && !G.kirik ? 1 : 0), odul: 60, son: true },
  hiz: { ad: n => `Günü ${n} saniye kala bitir`, hedef: () => Math.round((120 + G.n * 9) * 0.3), deger: son => (son ? G.kalan : 0), odul: 50, son: true },
};
let gorevAcT = 0, gorevSabit = false;
function gorevSec() {
  let ids = S.gun === 1 ? ['sansli', 'kedi', 'kombo'] : null;
  if (!ids) {
    const havuz = Object.keys(GOREV).filter(id => !GOREV[id].kosul || GOREV[id].kosul());
    ids = [];
    while (ids.length < 3 && havuz.length) ids.push(havuz.splice(Math.floor(Math.random() * havuz.length), 1)[0]);
  }
  G.gorevler = ids.map(id => ({ id, hedef: GOREV[id].hedef(), tamam: false, odul: GOREV[id].odul + (S.gun - 1) * 5 }));
  gorevYaz(); gorevAcT = 0;
}
function gorevKontrol(son = false) {
  if (!G || !G.gorevler) return;
  for (const g of G.gorevler) {
    const d = GOREV[g.id];
    if (g.tamam || (d.son && !son)) continue;
    if (d.deger(son) >= g.hedef) {
      g.tamam = true; S.kasa += g.odul; xpEkle(25);
      if (!son) {
        mesaj(`✔ ${d.ad(g.hedef)} <b>+${g.odul} ₺</b>`, 'iyi', 2.6);
        bip(880, 0.1, 'triangle', 0.07); setTimeout(() => bip(1320, 0.18, 'triangle', 0.07), 110); ses('good', 0.4);
        gorevAcT = 0;
      }
    }
  }
  gorevYaz(); hud(); kaydet();
}
function gorevYaz() {
  if (!G || !G.gorevler) return;
  $('gSay').textContent = `${G.gorevler.filter(g => g.tamam).length}/${G.gorevler.length}`;
  $('gListe').innerHTML = G.gorevler.map(g => {
    const d = GOREV[g.id];
    const ilerle = d.son || g.tamam ? '' : ` <i>${Math.min(g.hedef, d.deger(false))}/${g.hedef}</i>`;
    return `<li class="${g.tamam ? 'ok' : ''}">${g.tamam ? '✔' : '○'} ${d.ad(g.hedef)}${ilerle}</li>`;
  }).join('');
}
// İstanbul Şube Ligi: bilgisayarın yönettiği rakip şubeler
const SUBELER = [['Ankara Kızılay', 58], ['İzmir Alsancak', 50], ['Bursa Nilüfer', 44], ['Antalya Lara', 37], ['Trabzon Ortahisar', 30]];
const HAFTA = 5;
const koliSay = g => Math.min(26, 8 + g * 2);
function tohum(a, b) { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
const npcPuan = (g, i) => Math.round(koliSay(g) * SUBELER[i][1] * (0.75 + 0.5 * tohum(g, i)));
function ligTablo(gunSon) {
  const h = Math.floor((gunSon - 1) / HAFTA), bas = h * HAFTA + 1;
  const satir = SUBELER.map((s, i) => { let p = 0; for (let g = bas; g <= gunSon; g++) p += npcPuan(g, i); return { ad: s[0], p }; });
  satir.push({ ad: 'Senin şuben · İstanbul', p: S.lig.hafta === h ? S.lig.puan.reduce((a, b) => a + b, 0) : 0, ben: true });
  satir.sort((a, b) => b.p - a.p);
  return { satir, h, gun: gunSon - bas + 1 };
}
function ligKaydet(puan) {
  const g = S.gun, h = Math.floor((g - 1) / HAFTA);
  if (S.lig.hafta !== h) S.lig = { hafta: h, puan: [] };
  const once = S.lig.puan.length ? ligTablo(g - 1).satir.findIndex(s => s.ben) : -1;
  S.lig.puan.push(puan);
  const t = ligTablo(g), sira = t.satir.findIndex(s => s.ben);
  let odul = 0, kupa = false;
  if (t.gun === HAFTA) { odul = [300, 150, 75][sira] || 0; if (sira === 0) { S.kupa = (S.kupa || 0) + 1; kupa = true; } S.kasa += odul; }
  return Object.assign(t, { sira, once, odul, kupa });
}
function ligHTML(L) {
  let not = '';
  if (L.gun === HAFTA) not = L.kupa ? `🏆 Haftayı <b>1.</b> bitirdin! Kupa + ${L.odul} ₺` : L.odul ? `🎖️ Haftayı <b>${L.sira + 1}.</b> bitirdin: +${L.odul} ₺` : 'Hafta bitti. Yeni haftada ilk 3\'e gir, ödülü kap!';
  else if (L.once >= 0 && L.sira < L.once) { const gecilen = L.satir[L.sira + 1]; not = `🚀 ${L.once - L.sira} sıra yükseldin! ${gecilen ? gecilen.ad + ' şubesini geçtin.' : ''}`; }
  else if (L.sira > 0) not = `${L.satir[L.sira - 1].ad} ile aranda <b>${TR(L.satir[L.sira - 1].p - L.satir[L.sira].p)}</b> puan var.`;
  else not = 'Ligin zirvesindesin, yerini koru!';
  return `<h3>İstanbul Şube Ligi · ${L.h + 1}. hafta (${L.gun}/${HAFTA}. gün)</h3><div class="lig">${L.satir.map((s, i) => `<div class="${s.ben ? 'ben' : ''}"><span>${i + 1}</span><b>${s.ad}</b><em>${TR(s.p)}</em></div>`).join('')}</div><p class="kucuk sol">${not}</p>`;
}
let sansAktif = false;
const SANS = [20, 20, 30, 30, 30, 50, 50, 75, 100, 150];
function sansCark() {
  const el = $('sans'), v = sec(SANS);
  el.innerHTML = '<small>ŞANSLI KOLİ!</small><b id="sansS">? ₺</b>'; el.hidden = false; el.classList.remove('bitti');
  if (!G.sansDendi) { G.sansDendi = true; konus('sansli'); }
  let n = 0;
  const tik = () => {
    n++;
    if (n < 16) { $('sansS').textContent = sec(SANS) + ' ₺'; bip(620 + n * 35, 0.05, 'square', 0.035); setTimeout(tik, 45 + n * n * 1.1); return; }
    $('sansS').textContent = '+' + v + ' ₺'; el.classList.add('bitti');
    S.kasa += v; G.kazanc += v; kaydet(); hud();
    ses('coin', 0.9, 1.2); ses('kasa', 0.6);
    if (v >= 100) { ses('win', 0.5); sarsinti = 0.12; }
    konfeti(oyuncu.kok.position.clone().setY(2.4), ['#ffc21a', '#ffe27a', '#ffffff', '#ff9d1a'], v >= 100 ? 90 : 45);
    sansAktif = false;
    setTimeout(() => (el.hidden = true), 1900);
  };
  tik();
}
function seriKontrol() {
  const ts = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const simdi = new Date(), bugun = ts(simdi), dun = ts(new Date(simdi.getTime() - 864e5));
  if (S.sonGiris === bugun) return 0;
  S.seri = S.sonGiris === dun ? (S.seri || 0) + 1 : 1; S.sonGiris = bugun;
  const odul = Math.min(7, S.seri) * 15; S.kasa += odul; kaydet();
  return odul;
}
function sureBitti() {
  if (G.bitti) return; G.bitti = true;
  const kalan = koliler.filter(k => !k.bitti).length;
  const ceza = Math.min(kalan * 10, Math.max(0, S.kasa)); S.kasa -= ceza; kaydet(); // kasa eksiye düşmez
  ses('lose', 0.6);
  // "az kaldı": gerçek ilerleme, bu günün en iyi denemesi ve hedef tek çubukta
  const yer = G.n - kalan; S.enIyiBos = S.enIyiBos || {}; const eski = S.enIyiBos[S.gun] || 0;
  if (yer > eski) S.enIyiBos[S.gun] = yer; kaydet();
  const yuz = v => Math.round(v / Math.max(1, G.n) * 100);
  const baslik = kalan > 0 && kalan <= 3 ? `Sadece ${kalan} koli kaldı!` : 'Mesai bitti';
  kart(`<h2>${baslik}</h2>
   <div class="azkaldi"><div class="cubuk"><i style="width:${yuz(yer)}%"></i>${eski ? `<u style="left:${yuz(eski)}%" title="en iyin"></u>` : ''}</div>
   <div class="etiket"><span>Sen: <b>${yer}/${G.n}</b></span>${eski ? `<span>En iyin: <b>${Math.max(eski, yer)}</b>${yer > eski ? ' · yeni!' : ''}</span>` : ''}<span>Hedef: <b>${G.n}</b></span></div></div>
   <button class="btn" id="kDevam">↻ Tekrar dene</button>
   <p class="kucuk">Kemal Abi: "${kalan > 0 && kalan <= 3 ? 'Az kaldı evlat, bir daha!' : 'Olsun evlat, yarın telafi ederiz.'}"</p>
   <div class="satirlar"><div><span>Doğru rafa giden</span><b>${G.dogru} / ${G.n}</b></div>${ceza ? `<div><span>Gecikme cezası</span><b>−${ceza} ₺</b></div>` : ''}<div class="top"><span>Kasa</span><b>${TR(S.kasa)} ₺</b></div></div>`, () => { yeniGun(); hizliBasla(); });
}

/* ================= kamyon gelişi ================= */

/* ================= hikâye modu: 4 bölüm, 12 gün, final ================= */
const BOLUM = ['İlk Hafta', 'Direksiyon Başında', 'Bayram Yoğunluğu', 'Şube Şefliği'];
const bolumNo = g => g >= 13 ? 5 : Math.ceil(g / 3);
const HIKAYESIZ = /[?&]hikayesiz/.test(location.search);
const GUN_HIKAYE = {
  1: { baslik: 'İlk iş günü', metin: 'Annen sabah mesaj attı: <i>“Oğlum ilk günün hayırlı olsun, Kemal Abi’nin sözünden çıkma.”</i><br>Üsküdar’daki {firma} aktarma merkezinde ilk vardiyan. Kamyonu boşalt, kolileri okut, rafa diz. Öğleden sonra gişede müşterilere bakacaksın.' },
  2: { baslik: 'İlk dağıtım', metin: 'Kemal Abi minibüsün anahtarını uzattı: <i>“Bugün direksiyon sende. Acele etme, adresi iki kere oku. Kapıda kodu sormadan koli verme.”</i>',
    durak: { ad: 'Saadet Teyze', cins: 'f', kapi: 'Evladım, ilaçlarım mı geldi? Eczaneye yürüyemiyorum artık…', tesekkur: 'Allah ne muradın varsa versin evladım! Al şu kolonyayı da.', odul: 40 } },
  3: { baslik: 'Sarman’ın sırrı', metin: 'Depo kedisi Sarman bu sabah en üst rafta yavruladı! Ayşe Hanım’la bir karton kutuyu yuva yaptınız.<br>Kemal Abi: <i>“Kimse ses etmesin, iş de aksamasın.”</i>' },
  4: { baslik: 'Uzak mahalleler', metin: 'Artık iki mahalleye birden çıkıyorsun; ikincisi sahil yolunun ilerisinde. <b>Sahil yolunda radar var, sınır 50 km/s.</b><br>Kemal Abi: <i>“Bugün listede annemin kolisi de var. Ona iyi davran, sonra bana şikâyet eder!”</i>',
    durak: { ad: 'Naciye Hanım', cins: 'f', kapi: 'Sen Kemal’in yanında çalışan çocuksun değil mi? Gel bir çay iç!', tesekkur: 'Kemal’e söyle, akşam yemeğe gelsin. Al bu börek de senin.', odul: 50 } },
  5: { baslik: 'Şikâyet', metin: 'Dün bir müşteri kolisi geç geldi diye şubeyi aramış.<br>Kemal Abi: <i>“Gişede sabırlı ol. Müşteri her zaman haklı değildir ama her zaman müşteridir.”</i>' },
  6: { baslik: 'Doğum günü', metin: 'Listede <b>acil</b> bir koli var: küçük Deniz’in doğum günü hediyesi. Parti akşamüstü başlıyor; <b>7 dakika içinde</b> teslim edersen tam prim!',
    durak: { ad: 'Deniz’in annesi', cins: 'f', tip: 'acil', sure: 420, kapi: 'Hediye geldi mi? Deniz duymasın, sürpriz olacak!', tesekkur: 'Tam zamanında! Deniz çok mutlu olacak, sağ olun.', gec: 'Parti başladı bile… Olsun, yine de teşekkürler.', odul: 60 } },
  7: { baslik: 'Bayram geliyor', metin: 'Bayrama üç gün kala depo tıklım tıklım. Kemal Abi ek mesai istedi, Ayşe Hanım ev yapımı baklava getirdi. Bugün koli her zamankinden çok, üçüncü mahalle de listeye girdi.' },
  8: { baslik: 'Kırılacak emanet', metin: 'Listede <b>çok kırılacak</b> bir koli var: antika bir çay takımı. <b>Yolda bir yere çarparsan kırılır.</b> Yavaş ve dikkatli sür.',
    durak: { ad: 'Fikret Bey', cins: 'm', tip: 'kirilacak', kapi: 'Annemin yadigârı çay takımı… İnşallah sağlamdır?', tesekkur: 'Tek bir çizik yok! Helal olsun sana.', kirik: 'Eyvah… fincanlardan biri kırılmış.', odul: 70 } },
  9: { baslik: 'Arife', metin: 'Bayram arifesi. Kemal Abi herkesi çay ocağında topladı: <i>“Bu hafta canınızı dişinize taktınız. Herkese bayram ikramiyesi!”</i><br><b>+100 ₺ ikramiye</b>', para: 100 },
  10: { baslik: 'Büyük haber', metin: 'Kemal Abi emekli olacağını söyledi: <i>“Şubeyi devredebileceğim tek kişi sensin evlat. Bu hafta seni izleyeceğim.”</i> Dördüncü mahalle de artık senin rotanda.',
    durak: { ad: 'Hayri Usta', cins: 'm', kapi: 'Kemal’in çırağı sen misin? Biz bu şubeyi yıllar önce onunla açtık…', tesekkur: 'Ona selam söyle. İyi bir ustası var, sen de iyi bir usta ol.', odul: 50 } },
  11: { baslik: 'Müfettiş', metin: 'Genel müdürlükten müfettiş geliyor. Kemal Abi’nin gözü üstünde: <b>bugün hatasız bir vardiya</b> şefliğin anahtarı olabilir.' },
  12: { baslik: 'Veda', metin: 'Kemal Abi’nin şubedeki son haftası. Bugünkü listede tanıdık bir adres var: Kemal Abi’nin evi.',
    durak: { ad: 'Gülten Hanım', cins: 'f', kapi: 'Kemal sana bir sürpriz hazırladı, akşam şubede görürsün!', tesekkur: 'Yolun açık olsun evladım. Kemal seninle gurur duyuyor.', odul: 80 } },
  13: { baslik: 'Şube artık senin', metin: 'Veda yemeğinde Kemal Abi şubenin anahtarlarını sana uzattı: <i>“Artık sen Şefsin. Sarman’a iyi bak.”</i><br><b>Hikâye tamamlandı!</b> Serbest vardiyada her gün yeni koliler, dört mahallenin hepsi açık. <b>+500 ₺ şeflik ikramiyesi</b>', para: 500 },
};
function hikayeKarti(devam) {
  const g = S.gun, h = GUN_HIKAYE[g];
  S.hikayeGor = S.hikayeGor || {};
  if (!h || HIKAYESIZ || S.hikayeGor[g]) return devam();
  S.hikayeGor[g] = 1; if (h.para) S.kasa += h.para; kaydet(); hud();
  const b = bolumNo(g), ilk = g >= 13 || (g - 1) % 3 === 0;
  ses('good', 0.4);
  kart(`<div class="bolumUst">${b <= 4 ? `BÖLÜM ${b}/4 · ${BUYUK(BOLUM[b - 1])}` : 'FİNAL'}</div>${ilk && b <= 4 ? `<div class="bolumAd">${BOLUM[b - 1]}</div>` : ''}
    <h2>${g <= 12 ? g + '. gün · ' : ''}${h.baslik}</h2><p>${h.metin.replace(/\{firma\}/g, '<b>' + firmaAd() + '</b>')}</p>
    ${h.durak ? `<p class="kucuk">📦 Bugünkü özel teslimat: <b>${h.durak.ad}</b></p>` : ''}
    <button class="btn" id="kDevam">${g >= 13 ? 'Serbest vardiyaya devam' : 'Güne başla'}</button>`, devam);
}
function baslat() { durdu = false; hikayeKarti(() => { durdu = false; perde(true); setTimeout(evBasla, 450); }); }
function hizliBasla() { durdu = false; perde(true); setTimeout(yanastirBasla, 450); }
function gelisGuncelle(dt) {
  G.t += dt;
  const t = G.t;
  const k = clamp((t - 1.6) / 4.8, 0, 1), e = 1 - Math.pow(1 - k, 3);
  kamyon.position.z = T_DUR.z - 22 * (1 - e);
  if (k > 0 && k < 1 && Math.floor(t * 2.2) !== Math.floor((t - dt) * 2.2)) bip(1150, 0.18, 'square', 0.03);
  if (k >= 1 && !G.dizildi) { G.dizildi = true; koliDiz(); ses('hit', 0.5, 0.6); }
  const kk = Math.min(1, t / 1.8);
  kepenk.position.y = KAPI_H / 2 + kk * (KAPI_H - 0.25);
  if (kk > 0 && kk < 1 && Math.floor(t * 12) !== Math.floor((t - dt) * 12)) bip(80 + Math.random() * 40, 0.06, 'sawtooth', 0.018);
  const a = Math.min(1, t / 7), ea = a * a * (3 - 2 * a);
  cam.position.set(lerp(-4.2, -1.4, ea), lerp(1.9, 2.7, ea), lerp(-3.0, 0.8, ea));
  cam.lookAt(lerp(0.3, 0, ea), lerp(1.6, 1.0, ea), lerp(-16, -9, ea));
  if (t > 7.2) oyunaGec();
}
function oyunaGec(sessiz) {
  if (!G.dizildi) { G.dizildi = true; koliDiz(); }
  kamyon.rotation.y = Math.PI / 2; kamyon.position.x = 0; G.dkH = 510;
  kamyon.position.z = T_DUR.z; kepenk.position.y = KAPI_H / 2 + KAPI_H - 0.25;
  G.faz = 'oyun'; G.sure0 = G.sure; $('atla').hidden = true;
  if (S.gun === 1) mesaj('Turuncu halkaya git, <b>koliyi al</b>.', '', 4);
  if (G.kahvalti) cayT = Math.max(cayT, 25);
  if (!sessiz) konus('basla');
  if (ayse && !S.ayseTanisti) { S.ayseTanisti = 1; kaydet(); setTimeout(() => konus('ayseIlk'), 5000); }
}

/* ================= Kemal Abi konuşuyor ================= */
const SOZ = {
  gecKal: ['Eyvah, geç kalacağım!', 'Kalk artık… kalk!'],
  kahvalti: ['Çay, simit, peynir… şimdi oldu!', 'Kahvaltısız iş olmaz.'],
  gunaydin: ['Günaydın evlat! Kamyon kapıda, hadi bakalım.', 'Hayırlı sabahlar! Bugün {n} koli var, kolay gelsin.', 'Geldin mi aslanım? Kamyon bekliyor, çay sonra!', 'Ankara şubesi bu hafta iddialı. Geçelim onları!', 'Görevlere bir göz at, Kemal Abi\'nin primi hazır!'],
  ilkAl: ['Önce banda koy, tarayıcı nereye gideceğini söyler.'],
  okundu1: ['Ekranda ilçe yazıyor. Bandın sonundan al, o rafa koy.'],
  dogru: ['Aferin!', 'Eline sağlık.', 'Tam yerine!', 'İşte böyle!'],
  kombo3: ['Maşallah, makine gibisin!', 'Bu hızla seni şef yaparım!'],
  kombo5: ['Vay vay vay! Şube seninle bayram ediyor.', 'Kadıköy vapuru bile bu kadar dakik değil!'],
  yanlis: ['Evladım o {dogru} kolisi, etikete bak!', 'Yanlış raf! Üstünde {dogru} yazıyor.'],
  kirik: ['Kırılacak yazıyor be evladım!', 'Eyvah… Müşteriye ne diyeceğiz şimdi?'],
  firlat: ['Fırlatma şunları, müşterinin emaneti!', 'Yavaş! Koli dediğin emanettir.'],
  bekle: ['Hadi hadi, kamyon bekletilmez!', 'Raflar kendi kendine dolmuyor evlat!'],
  azSure: ['Az kaldı, yetiştir!'],
  kedi: ['Sarman şubenin maskotu. O olmadan iş yürümez.', 'Sarman seni sevdi, bu iyiye işaret!'],
  cay: ['Afiyet olsun! Çaysız iş olmaz.', 'Demli olsun, ince belli olsun.'],
  konus: ['Ağır kolilerle koşamazsın, belini koru.', 'Kırılacak kolileri fırlatma, düşürme.', 'Ayşe Hanım\'ı işe alırsan iş hızlanır.', 'Hızlı bant motoru alırsak kuyruk birikmez.', 'Benim zamanımda barkod mu vardı? Ezberlerdik!', 'Peş peşe doğru raf, kombo demek. Kombo da prim demek!', 'Çay ocağı köşede, yorulunca bir bardak iç.'],
  gunSonu: ['Eline sağlık! Bugün helal ettin.', 'Güzel iş çıkardın, yarın görüşürüz.'],
  ayseIlk: ['Ayşe Hanım aramızda! Bandın sonundakileri o da taşıyacak.'],
  terfi: ['Terfi ettin evlat! Artık {rutbe} oldun.', 'Helal olsun! {rutbe} rütbesi hayırlı olsun.'],
  sansli: ['Şanslı koli! Bakalım içinden ne çıkacak!'],
  acil: ['Acil koli! Müşteri kapıda bekliyor, çabuk!'],
  ayse: ['Bunu ben hallederim!', 'Şu da benden olsun.', 'Raf raf, yer yer!'],
  uyan: ['Of… Beş dakika daha… Yok yok, kamyon bekler!', 'Günaydın İstanbul! Hadi bakalım.', 'Yine sabah oldu… Bir çay olsa!'],
  rampa: ['Kamyon rampada bekliyor. Şoför yorgun, sen yanaştır!', 'Hadi bakalım, kamyonu rampaya sen yanaştır. Ağır ol!'],
  yanasti: ['Tam yerine oturttun! Hadi boşaltalım.', 'Maşallah, şoför olsan aç kalmazsın!'],
  basla: ['Kamyon hazır, boşaltalım!', 'Hadi bakalım, kolay gelsin!'],
  ogle: ['Öğle arası! Yemekler geldi, hadi masaya.', 'Mola! Köfteler soğumadan gel evlat.'],
  gise: ['Gişeye müşteriler geliyor, sen bak bakalım.', 'Müşteriler kargosunu almaya geldi. Güler yüz önemli!'],
  dagitim: ['Minibüs hazır! {n} koli dağıtıma çıkıyor.', 'Sokaklar seni bekliyor. {n} koli var, yükle bakalım!'],
  musteri: ['Merhaba! Takip numaram {no}, kargomu almaya geldim.', 'İyi günler, {no} numaralı kargom gelmiş.'],
  tesekkur: ['Çok teşekkürler, kolay gelsin!', 'Ellerinize sağlık, çok hızlıydınız!', 'Allah razı olsun evladım!'],
  kapi: ['Kargo mu? Benim kargom! Ellerinize sağlık.', 'Aaa geldi mi? Bekliyordum, teşekkürler!'],
  hasan: ['Kolay gelsin evlat!', 'Bu paletleri ben sayıyorum, sen kolilere bak.', 'Bel düz, dizler bükük; öyle kaldır!'],
  zeynep: ['Günaydın! Çay taze, demlendi.', 'Kadıköy rafı dolmuş, dikkat et.', 'Dün Moda\'da teslimat yaptım, teyze baklava ikram etti!'],
  murat: ['Sistemde 3 iade var, ben hallediyorum.', 'Müşteri telefonları susmuyor bugün!', 'Barkod okuyucu yine naz yapıyor.'],
};
const SOHBET = [
  [['kemal', 'Afiyet olsun gençler! Köfteler Sultanahmet\'i aratmıyor.'], ['hasan', 'Abi dün Kadıköy\'de trafik felaketti, vapurla gelmek lazım.'], ['zeynep', 'Ben her sabah Üsküdar vapuruna biniyorum, martılara simit atıyorum.'], ['sen', 'Ben de Üsküdar\'dayım! Yarın beraber gelelim.']],
  [['hasan', 'Dün akşam maç vardı, izlediniz mi?'], ['murat', 'İzlemez olur muyum! Son dakika golü, kalbim duracaktı.'], ['kemal', 'Siz maçı bırakın, Ankara şubesi bizi geçiyor!'], ['zeynep', 'Merak etme Kemal Abi, bu hafta lig bizim.']],
  [['zeynep', 'Hafta sonu Belgrad Ormanı\'na gidiyoruz, gelen var mı?'], ['murat', 'Ben varım, mangalı da ben yakarım.'], ['kemal', 'Pazartesi geç kalmak yok ama!'], ['sen', 'Söz Kemal Abi, sabah ilk ben gelirim.']],
  [['kemal', 'Benim zamanımda kolileri sırtta taşırdık, bant mant yoktu.'], ['hasan', 'Hadi ya abi, sırtta mı?'], ['kemal', 'Tabii! Sonra bir çay, bir simit… Ne güzel günlerdi.'], ['murat', 'Çay hâlâ var abi, simit de benden!']],
];
let balonT = 0, balonKisi = null;
const balonAktif = () => balonT > 0;
function konus(tur, deg = {}, kisi = null) {
  let s = sec(SOZ[tur] || [tur]);
  for (const k in deg || {}) s = s.replace('{' + k + '}', deg[k]);
  balonKisi = kisi || mudur;
  $('balonAd').textContent = balonKisi.adi || 'Kemal Abi';
  $('balonYazi').textContent = s;
  const b = $('balon'); b.hidden = false; b.classList.remove('yeni'); void b.offsetWidth; b.classList.add('yeni');
  balonT = 2.4 + s.length * 0.055;
  balonKisi.konusT = Math.min(balonT, 3.5);
}
const _bp = new THREE.Vector3();
function balonGuncelle(dt) {
  const b = $('balon');
  if (balonT <= 0 || !balonKisi) { b.hidden = true; return; }
  balonT -= dt;
  balonKisi.bas(_bp); _bp.y += 0.6;
  const d = _bp.distanceTo(cam.position);
  _bp.project(cam);
  const ekranda = _bp.z < 1 && Math.abs(_bp.x) < 0.8 && _bp.y < 0.72 && _bp.y > -0.5 && d < 15;
  if (ekranda) {
    b.classList.remove('ust');
    const yw = b.offsetWidth / 2 + 8, px = clamp((_bp.x * 0.5 + 0.5) * innerWidth, yw, innerWidth - yw);
    b.style.transform = `translate(${px - yw + 8}px,${(-_bp.y * 0.5 + 0.5) * innerHeight}px) translate(0,-100%)`;
  } else { b.classList.add('ust'); b.style.transform = ''; }
}

/* ================= arayüz ================= */
function hud() {
  $('hGun').textContent = S.gun;
  rutbeYaz();
  $('hKasa').textContent = TR(S.kasa) + ' ₺';
  if (G) { const b = koliler.filter(k => k.bitti).length; $('hKoli').textContent = `${b}/${G.n}`; $('koliBar').style.transform = `scaleX(${G.n ? b / G.n : 0})`; }
}
let mesajT = 0;
function mesaj(h, tur = '', sure = 3.6) { $('hikaye').hidden = true; hikayeT = 0; const m = $('mesaj'); m.innerHTML = h; m.className = tur; m.hidden = false; mesajT = sure; }
const poplar = [];
function pop(yazi, p, cls = '', renk) {
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = yazi;
  if (renk) el.style.color = renk;
  $('poplar').appendChild(el);
  poplar.push({ el, p: p.clone(), t: 0 });
}
function popGuncelle(dt) {
  for (let i = poplar.length - 1; i >= 0; i--) {
    const o = poplar[i]; o.t += dt;
    _bp.copy(o.p); _bp.y += o.t * 0.9; _bp.project(cam);
    const s = o.t < 0.15 ? 0.5 + o.t / 0.15 * 0.7 : o.t < 0.3 ? 1.2 - (o.t - 0.15) / 0.15 * 0.2 : 1;
    o.el.style.transform = `translate(${(_bp.x * 0.5 + 0.5) * innerWidth}px,${(-_bp.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${s})`;
    o.el.style.opacity = _bp.z > 1 ? 0 : o.t > 0.9 ? Math.max(0, 1 - (o.t - 0.9) / 0.4) : 1;
    if (o.t > 1.3) { o.el.remove(); poplar.splice(i, 1); }
  }
}
let durdu = true;
function kart(html, devam) {
  const k = $('kart'); k.innerHTML = '<div class="kutu">' + html + '</div>'; k.hidden = false; durdu = true;
  $('kDevam').onclick = () => { k.hidden = true; durdu = false; bip(600, 0.06); devam && devam(); };
}
const IKON = {
  al: '<svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5v8l-9 5-9-5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M3 8l9 5 9-5M12 13v8" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
  bant: '<svg viewBox="0 0 24 24"><rect x="2" y="13" width="20" height="5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="8" y="5" width="8" height="7" fill="currentColor"/></svg>',
  raf: '<svg viewBox="0 0 24 24"><path d="M3 3v18M21 3v18M3 9h18M3 15h18" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="6" y="4.5" width="5" height="4" fill="currentColor"/><rect x="12" y="10.5" width="6" height="4" fill="currentColor"/></svg>',
  birak: '<svg viewBox="0 0 24 24"><path d="M12 3v11m-5-5l5 5 5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  kalp: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/></svg>',
  cay: '<svg viewBox="0 0 24 24"><path d="M7 8h10l-1.5 11h-7z" fill="currentColor"/><path d="M5 21h14M10 3c-1 1.5 1 2 0 3.5M14 3c-1 1.5 1 2 0 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  konus: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  saat: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 9v4l3 2M4 5l3-2M20 5l-3-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  yemek: '<svg viewBox="0 0 24 24"><path d="M7 3v8m-2-8v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  pc: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9 20h6M12 16v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  teslim: '<svg viewBox="0 0 24 24"><path d="M3 14h4l3 2h4a1.5 1.5 0 0 1 0 3H9m-6 0h3l5 2 8-4a1.5 1.5 0 0 0-1.5-2.6L15 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="9" y="3" width="8" height="7" fill="currentColor"/></svg>',
  kapi: '<svg viewBox="0 0 24 24"><path d="M6 21V4h12v17M3 21h18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="15" cy="13" r="1.4" fill="currentColor"/></svg>',
  kalk: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.6" fill="currentColor"/><path d="M12 9v7m0-5l-4 3m4-3l4 3m-4 2l-3 5m3-5l3 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  otobus: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M4 11h16" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="15" r="1.3" fill="currentColor"/><circle cx="16" cy="15" r="1.3" fill="currentColor"/><path d="M7 18v3m10-3v3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  minibus: '<svg viewBox="0 0 24 24"><path d="M2 16V8a2 2 0 0 1 2-2h11l5 5v5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="7" cy="17" r="2" fill="currentColor"/><circle cx="17" cy="17" r="2" fill="currentColor"/></svg>',
};
let sonEylemAnahtar = '';
function eylemArayuz() {
  const b = $('eylem'), f = $('firlat');
  const an = eylem ? eylem.t + eylem.ad : '';
  if (an !== sonEylemAnahtar) {
    sonEylemAnahtar = an;
    if (eylem) { b.innerHTML = IKON[eylem.ikon] + '<span>' + eylem.ad + '</span>'; b.style.background = eylem.renk || ''; b.hidden = false; b.classList.remove('yeni'); void b.offsetWidth; b.classList.add('yeni'); } else b.hidden = true;
  }
  f.hidden = true;
  const t = $('tasinan');
  if (elde) {
    const h = elde.okundu ? `<i style="background:${ILCE[elde.ilce].renk}"></i><b>${ILCE[elde.ilce].ad}</b>` : '<i style="background:#9aa3b3"></i><b>Okutulmadı</b>';
    const ek = (elde.sansli ? '<em class="sans">★ Şanslı</em>' : '') + (elde.acil ? `<em class="kir">⏱ ${elde.okundu ? Math.max(0, Math.ceil(elde.acilSon - G.saat)) + ' sn' : 'Acil'}</em>` : '') + (elde.kirilir ? '<em class="kir">Kırılacak</em>' : '') + (elde.agir ? '<em class="agir">Ağır</em>' : '');
    if (t.dataset.k !== h + ek) { t.innerHTML = h + ek; t.dataset.k = h + ek; }
    t.hidden = false;
  } else t.hidden = true;
  $('cayRozet').hidden = !(cayT > 0);
  $('gorevler').hidden = !(G && G.gorevler && G.gorevler.length && G.faz === 'oyun');
  $('gListe').hidden = !(gorevAcT > 0 || gorevSabit);
}

/* ================= efektler ================= */
const halka = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 40), new THREE.MeshBasicMaterial({ color: P.tur, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }));
halka.rotation.x = -Math.PI / 2; scene.add(halka);
const okIsaret = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), new THREE.MeshBasicMaterial({ color: P.tur, toneMapped: false }));
okIsaret.rotation.x = Math.PI; scene.add(okIsaret);
const rafKoli = k => { const r = raflar.find(r => r.ilce === k.ilce); const p = k.body.position; return new THREE.Vector3(lerp(p.x, r.on.x, 0.55), p.y, lerp(p.z, r.on.z, 0.55)); };
function hedefBul() {
  if (G && G.faz === 'ev') { if (G.yatakta) return null; return G.alarm ? new THREE.Vector3(EV.x + EV_TEL.x, 0.78, EV.z + EV_TEL.z) : new THREE.Vector3(EV.x + 2.1, 0, EV.z + EV_KAPI.z); }
  if (G && G.faz === 'sokak') return G.sk === 'durak' ? (oyuncu.kok.position.x > DURAK1.x + 4 ? new THREE.Vector3(KAPI_X, 0, DZ + 0.8) : new THREE.Vector3(DURAK1.x + 0.6, 0.14, DURAK1.z - 0.35)) : G.sk === 'varis' ? new THREE.Vector3(KAPI_X, 0, DZ + 0.8) : null;
  if (G && G.faz === 'teslim') return teslimHedef();
  if (!G || G.faz !== 'oyun' || G.bitti) return null;
  if (G.asama === 'devir') return elde ? null : mudur.kok.position.clone().setY(0);
  if (G.ogleBekle && !elde) return new THREE.Vector3(KOLTUK[0][0], 0, KOLTUK[0][1] - 0.75);
  if (G.asama === 'gise') {
    const c = aktifMus; if (!c) return null;
    if (elde && elde === c.koli) return new THREE.Vector3(BANKO.x + 0.4, 0, BANKO.z - 0.85);
    if (!c.sorgu) return c.durum === 'bekle' ? new THREE.Vector3(BANKO.x + 0.4, 0, BANKO.z - 0.85) : null;
    if (c.koli.hedef && !elde) return rafKoli(c.koli);
    return null;
  }
  if (G.asama === 'yukle') {
    if (elde && elde.hedef) return new THREE.Vector3(VAN_KAPI.x, 0, VAN_KAPI.z);
    const k = siradaki();
    return k && !elde ? rafKoli(k) : null;
  }
  if (G.asama !== 'bosalt') return null;
  if (elde) {
    if (!elde.okundu) return new THREE.Vector3(BANT.x0 + 0.7, 0, BANT.z + 1.05);
    const r = raflar.find(r => r.ilce === elde.ilce); return r.on.clone().setY(0);
  }
  const bekleyen = koliler.find(k => !k.bitti && !k.tutan && k.okundu && k.body.position.x > BANT.x0 && Math.abs(k.body.position.z - BANT.z) < 0.5 && k.body.position.y > 0.7);
  if (bekleyen) return new THREE.Vector3(bekleyen.body.position.x, 0, BANT.z + 1.0);
  const yerde = koliler.find(k => !k.bitti && !k.tutan && !k.tween && k.body.position.z > -DZ + 0.3 && k.body.position.y < 0.7);
  if (yerde) return new THREE.Vector3(yerde.body.position.x, 0, yerde.body.position.z);
  if (koliler.some(k => !k.bitti && k.body.position.z < -DZ)) return new THREE.Vector3(0, 0, -DZ - 1.0);
  return null;
}
// konfeti: tek çizim çağrısı
const KON_N = 160;
const konMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), KON_N);
konMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); konMesh.frustumCulled = false; konMesh.visible = false; scene.add(konMesh);
const konP = Array.from({ length: KON_N }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
let konSira = 0;
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s1 = new THREE.Vector3(1, 1, 1);
for (let i = 0; i < KON_N; i++) { konMesh.setColorAt(i, _c.set('#fff')); konMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); }
function konfeti(p, renkler, n) {
  for (let i = 0; i < n; i++) {
    const ix = konSira, o = konP[ix]; konSira = (konSira + 1) % KON_N;
    o.t = 1.6 + Math.random() * 0.6; o.p.set(p.x, p.y, p.z);
    o.v.set(rnd(-2.2, 2.2), rnd(2.5, 5), rnd(-2.2, 2.2));
    o.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); o.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
    konMesh.setColorAt(ix, _c.set(sec(renkler)));
  }
  konMesh.instanceColor.needsUpdate = true;
  konMesh.visible = true;
}
function konfetiGuncelle(dt) {
  if (!konMesh.visible) return;
  let canli = 0;
  for (let i = 0; i < KON_N; i++) {
    const o = konP[i];
    if (o.t > 0) {
      o.t -= dt; canli++;
      o.v.y -= 7 * dt; o.v.multiplyScalar(1 - dt * 1.6);
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.02) { o.p.y = 0.02; o.v.set(0, 0, 0); o.w.multiplyScalar(0.9); }
      o.r.x += o.w.x * dt; o.r.y += o.w.y * dt; o.r.z += o.w.z * dt;
      _m.compose(o.p, _q.setFromEuler(o.r), _s1.setScalar(o.t < 0.3 ? Math.max(0, o.t / 0.3) : 1));
    } else _m.makeScale(0, 0, 0);
    konMesh.setMatrixAt(i, _m);
  }
  konMesh.instanceMatrix.needsUpdate = true;
  if (!canli) konMesh.visible = false;
}
let sarsinti = 0;

/* ================= ses ================= */
let AC = null, ana = null;
const tampon = {}, cozuldu = {};
function acHazir() {
  if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); ana = AC.createGain(); ana.connect(AC.destination); }
  ana.gain.value = S.ses ? 1 : 0;
  if (AC.state === 'suspended') AC.resume();
  sesCoz();
  return AC;
}
function sesCoz() {
  if (!AC) return;
  for (const n in tampon) if (!cozuldu[n] && !cozuldu[n + '_']) { cozuldu[n + '_'] = 1; AC.decodeAudioData(tampon[n].slice(0), b => (cozuldu[n] = b), () => {}); }
}
async function sesYukle() {
  await Promise.all(['hit', 'coin', 'good', 'lose', 'tick', 'win', 'adim', 'dusme', 'kasa', 'korna', 'miyav', 'cay'].map(async n => {
    try { const r = await fetch('assets/' + n + '.mp3'); tampon[n] = await r.arrayBuffer(); } catch (e) {}
  }));
  sesCoz();
}
function ses(n, v = 1, hiz = 1) {
  try {
    acHazir();
    if (!cozuldu[n]) return;
    const s = AC.createBufferSource(), g = AC.createGain();
    s.buffer = cozuldu[n]; s.playbackRate.value = hiz; g.gain.value = v;
    s.connect(g).connect(ana); s.start();
  } catch (e) {}
}
function bip(f, d = 0.08, tip = 'triangle', v = 0.06) {
  try {
    acHazir();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = tip; o.frequency.value = f; g.gain.value = v;
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
    o.connect(g).connect(ana); o.start(); o.stop(AC.currentTime + d);
  } catch (e) {}
}
// müzik: büyük dosya; sayfa açıldıktan sonra arka planda gelir, ilk dokunuşta başlar
let muzikUrl = null, muzikEl = null, muzikG = null;
async function muzikHazirla() {
  try { const r = await fetch('assets/muzik.mp3'); const b = await r.blob(); muzikUrl = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); } catch (e) {}
}
function muzikDene() {
  if (muzikEl || !muzikUrl || !AC || !S.muzik) return;
  const el = new Audio(muzikUrl); el.loop = true; el.playsInline = true;
  muzikEl = el;
  try { const src = AC.createMediaElementSource(el); muzikG = AC.createGain(); src.connect(muzikG).connect(ana); } catch (e) { muzikG = null; }
  muzikSes();
  el.play().catch(() => { if (muzikEl === el) muzikEl = null; });
}
function muzikSes() { if (muzikG) muzikG.gain.value = S.muzik ? 0.28 : 0; else if (muzikEl) { muzikEl.volume = 0.3; muzikEl.muted = !S.muzik; } }
let ortam = null;
function ortamSes() {
  if (ortam || !AC) return;
  const m = AC.createOscillator(); m.type = 'sawtooth'; m.frequency.value = 52;
  const mf = AC.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 150;
  const mg = AC.createGain(); mg.gain.value = 0;
  m.connect(mf).connect(mg).connect(ana); m.start();
  ortam = { mg };
}

/* ================= kontroller ================= */
const tus = {};
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') { if (e.code === 'Enter') e.target.dispatchEvent(new Event('change')); return; }
  tus[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'Space') { eylemYap(); e.preventDefault(); }
  if (e.code === 'Escape' || e.code === 'KeyP') menuAc();
});
addEventListener('keyup', e => { tus[e.code] = false; });
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
const bak = { id: null, x: 0, y: 0 };
let kamYaw = 0, kamPitch = 0.42, sonBak = 0;
addEventListener('pointerdown', () => { acHazir(); ortamSes(); muzikDene(); }, true);
cv.addEventListener('pointerdown', e => {
  if (G && G.faz === 'gelis') return;
  if (e.clientX < innerWidth * 0.45 && joy.id === null && e.pointerType !== 'mouse') {
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.hidden = false;
  } else if (bak.id === null) { bak.id = e.pointerId; bak.x = e.clientX; bak.y = e.clientY; }
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === joy.id) {
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const Ln = Math.hypot(dx, dy), M = 58;
    if (Ln > M) { dx *= M / Ln; dy *= M / Ln; }
    joy.x = dx / M; joy.y = dy / M;
    $('joyTop').style.transform = `translate(${dx}px,${dy}px)`;
  } else if (e.pointerId === bak.id) {
    kamYaw -= (e.clientX - bak.x) * 0.0065; kamPitch = clamp(kamPitch + (e.clientY - bak.y) * 0.0045, 0.12, 1.1);
    bak.x = e.clientX; bak.y = e.clientY; sonBak = performance.now();
  }
});
const birakP = e => {
  if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joy').hidden = true; $('joyTop').style.transform = ''; }
  if (e.pointerId === bak.id) bak.id = null;
};
cv.addEventListener('pointerup', birakP); cv.addEventListener('pointercancel', birakP);
$('eylem').addEventListener('click', () => eylemYap());
$('gBas').addEventListener('click', () => { gorevSabit = !(gorevSabit || gorevAcT > 0); gorevAcT = 0; bip(600, 0.05); });
$('firlat').addEventListener('click', () => eylemYap('firlat'));
$('atla').addEventListener('click', () => {
  if (SN) { snAtla(); return; }
  if (G.faz === 'surus' && G.donus) { subeyeVar(); return; }
  if (G.faz === 'gelis') oyunaGec();
  else if (G.faz === 'yanastir') {
    G.faz = 'gelis'; G.t = 1.8; kamyon.rotation.y = Math.PI / 2; kamyon.position.set(0, T_DUR.y, T_DUR.z - 22);
    $('rehber').hidden = true; $('atla').textContent = 'Geç ›';
    oyuncu.kok.visible = true; oyuncu.kok.position.set(0, 0, -4.2); oyuncu.yon = Math.PI; kamYaw = 0; kamPitch = 0.42;
  }
});

/* ================= menü ================= */
const KAL = ['Düşük', 'Orta', 'Yüksek'];
function menuAc() {
  if (!G || G.bitti || !$('kart').hidden || !$('giris').hidden) return;
  durdu = true; $('menu').hidden = false; menuYaz();
}
function menuYaz() {
  $('mKalite').textContent = 'Grafik: ' + KAL[S.kalite];
  $('mSes').textContent = 'Ses: ' + (S.ses ? 'Açık' : 'Kapalı');
  $('mMuzik').textContent = 'Müzik: ' + (S.muzik ? 'Açık' : 'Kapalı');
}
$('bMenu').onclick = menuAc;
$('mDevam').onclick = () => { $('menu').hidden = true; durdu = false; sesUyandir(); };
$('mKalite').onclick = () => { S.kalite = (S.kalite + 2) % 3; kaydet(); kaliteKur(); menuYaz(); fpsOlc = null; };
$('mSes').onclick = () => { S.ses = S.ses ? 0 : 1; kaydet(); acHazir(); menuYaz(); };
$('mMuzik').onclick = () => { S.muzik = S.muzik ? 0 : 1; kaydet(); muzikDene(); muzikSes(); menuYaz(); };
$('mBas').onclick = () => { $('menu').hidden = true; yeniGun(); baslat(); };
$('mSifir').onclick = () => {
  if (!confirm('Tüm ilerleme silinsin mi?')) return;
  Object.assign(S, { gun: 1, kasa: 0, toplam: 0, kirik: 0, yildiz: {}, yuk: {}, enKombo: 0, ayseTanisti: 0, xp: 0, lig: { hafta: -1, puan: [] }, kupa: 0, rekor: 0 }); rutbeYaz(); kaydet();
  if (ayse) { scene.remove(ayse.kok); ayse = null; }
  $('menu').hidden = true; yeniGun(); baslat();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { menuAc(); if (muzikEl) muzikEl.pause(); } else if (muzikEl && S.muzik) muzikEl.play().catch(() => {}); });

/* ================= hareket ================= */
function serbest(x, z, RAD = 0.32) {
  if (G && G.faz === 'ev') { const lx = x - EV.x, lz = z - EV.z; if (lx < -2.95 || lx > 2.3 || lz < -2.15 || lz > 1.95) return false; for (const b of EV_ENGEL) if (lx > b[0] - RAD && lx < b[1] + RAD && lz > b[2] - RAD && lz < b[3] + RAD) return false; return true; }
  if (G && G.faz === 'sokak') { if (x < -78 || x > 12 || z < DZ + 0.4 || z > SOKAK_Z + 6.25) return false; for (const b of SOKAK_ENGEL) if (x > b[0] - RAD && x < b[1] + RAD && z > b[2] - RAD && z < b[3] + RAD) return false; return true; }
  if (G && G.faz === 'teslim') return teslimSerbest(x, z, RAD);
  const icDepo = x > -DX + RAD && x < DX - RAD && z > -DZ + RAD && z < DZ - RAD;
  const kasa = x > -1.15 + RAD && x < 1.15 - RAD && z > -DZ - 6.95 + RAD && z < -DZ + 0.6;
  if (!icDepo && !kasa) return false;
  for (const o of engeller) if (x > o.x0 - RAD && x < o.x1 + RAD && z > o.z0 - RAD && z < o.z1 + RAD) return false;
  return true;
}
const oBody = new CANNON.Body({ type: CANNON.Body.KINEMATIC, shape: new CANNON.Cylinder(0.3, 0.3, 1.6, 10) });
oBody.allowSleep = false; oBody.collisionFilterGroup = 2; world.addBody(oBody);
const oHiz = new THREE.Vector3();
const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), yonV = new THREE.Vector3(), kamHedef = new THREE.Vector3(), kamBak = new THREE.Vector3(), elHedef = new THREE.Vector3();
let adimT = 0, ipucuGitti = false;
function guncelle(dt) {
  if (kilit > 0) kilit -= dt;
  if (gorevAcT > 0) gorevAcT -= dt;
  if (muzikEl) { const hz = G && G.faz === 'oyun' && !G.bitti && G.basladi && G.sure < 30 ? 1.12 : 1; if (muzikEl.playbackRate !== hz) { muzikEl.preservesPitch = false; muzikEl.playbackRate = hz; } }
  if (carpSesT > 0) carpSesT -= dt;
  if (cayT > 0) cayT -= dt;
  if (cayHazir > 0) cayHazir -= dt;
  if (mesajT > 0) { mesajT -= dt; if (mesajT <= 0) $('mesaj').hidden = true; }
  const oyunda = G && (G.faz === 'oyun' || G.faz === 'teslim' || G.faz === 'ev' || G.faz === 'sokak') && !durdu && !G.bitti;
  if (oyunda) G.saat += dt;
  let ix = joy.x, iy = joy.y;
  if (tus.KeyW || tus.ArrowUp) iy -= 1; if (tus.KeyS || tus.ArrowDown) iy += 1;
  if (tus.KeyA || tus.ArrowLeft) ix -= 1; if (tus.KeyD || tus.ArrowRight) ix += 1;
  const mag = Math.min(1, Math.hypot(ix, iy));
  const agir = elde && elde.agir, tasir = !!elde || (G && G.faz === 'teslim' && G.tasiDurum === 'el');
  const kos = (tus.ShiftLeft || tus.ShiftRight || mag > 0.94) && !agir && G && G.faz !== 'ev';
  const carpan = (S.yuk.ayakkabi ? 1.15 : 1) * (cayT > 0 ? 1.22 : 1);
  let hiz = 0, vx = 0, vz = 0, tvx = 0, tvz = 0;
  const o = oyuncu.kok.position;
  if (oyunda && G.yatakta && mag > 0.35 && kilit <= 0) yataktanKalk();
  if (oyunda && !G.yatakta && mag > 0.08 && kilit <= 0.15) {
    if (!ipucuGitti) { ipucuGitti = true; setTimeout(() => ($('ipucu').hidden = true), 2500); }
    const a = Math.atan2(ix, iy) + kamYaw;
    const mx = Math.sin(a), mz = Math.cos(a);
    let d = Math.atan2(mx, mz) - oyuncu.yon; d = Math.atan2(Math.sin(d), Math.cos(d));
    oyuncu.yon += d * Math.min(1, dt * (agir ? 5.5 : tasir ? 7.5 : 10));
    const don = 1 - Math.min(1, Math.abs(d) / Math.PI) * 0.8; // keskin dönüşte önce dön, sonra yürü
    const ust = (tasir ? (agir ? 1.4 : 2.0) : kos ? 4.0 : G.faz === 'ev' ? 1.6 : 2.2) * carpan;
    tvx = mx * ust * mag * don; tvz = mz * ust * mag * don;
    if (performance.now() - sonBak > 1200 && iy < -0.3) {
      let kd = (oyuncu.yon + Math.PI) - kamYaw; kd = Math.atan2(Math.sin(kd), Math.cos(kd));
      kamYaw += kd * Math.min(1, dt * 0.9 * mag);
    }
    G.bosT = 0;
  } else if (oyunda) {
    G.bosT += dt;
    if (G.bosT > 28 && G.basladi && G.faz === 'oyun' && G.asama === 'bosalt' && !G.ogleBekle) { G.bosT = 0; konus('bekle'); }
  }
  // ivme: insan gibi yavaş kalkış, kısa duruş (ağır yükte daha yavaş)
  if (oyunda) {
    const art = Math.hypot(tvx, tvz) > Math.hypot(ovx, ovz);
    const lim = (art ? (agir ? 3.5 : tasir ? 5.5 : 8.5) : (agir ? 7 : 12)) * dt;
    let ddx = tvx - ovx, ddz = tvz - ovz; const dl = Math.hypot(ddx, ddz);
    if (dl > lim) { ddx *= lim / dl; ddz *= lim / dl; }
    ovx += ddx; ovz += ddz;
    vx = ovx; vz = ovz;
    if (!serbest(o.x + vx * dt, o.z)) { vx = 0; ovx *= 0.2; }
    if (!serbest(o.x + vx * dt, o.z + vz * dt)) { vz = 0; ovz *= 0.2; }
    o.x += vx * dt; o.z += vz * dt;
    insanItme(o);
    hiz = Math.hypot(vx, vz);
  } else { ovx = ovz = 0; }
  oHiz.set(vx, 0, vz);
  oyuncu.kok.rotation.y = oyuncu.yon;
  oBody.velocity.set(dt > 0 ? (o.x - oBody.position.x) / dt : 0, 0, dt > 0 ? (o.z - oBody.position.z) / dt : 0);

  // animasyon
  if (G && G.yatakta) oyuncu.oynat('Sandalye', 0.3);
  else if (kilit <= 0 || hiz > 0.1) oyuncu.yuru(hiz);
  if (hiz > 0.1) { adimT -= dt * hiz; if (adimT <= 0) { adimT = 1.5; ses('adim', 0.2, 0.9 + Math.random() * 0.2); } }
  oyuncu.guncelle(dt);
  // taşınan koli: ellerin arasında
  if (elde && !elde.tween) {
    oyuncu.eller(elHedef);
    const b = elde.body, idt = 1 / Math.max(dt, 0.001);
    if (Math.hypot(elHedef.x - b.position.x, elHedef.y - b.position.y, elHedef.z - b.position.z) > 0.5) { b.position.set(elHedef.x, elHedef.y, elHedef.z); b.velocity.setZero(); }
    else b.velocity.set((elHedef.x - b.position.x) * idt, (elHedef.y - b.position.y) * idt, (elHedef.z - b.position.z) * idt);
    _q.setFromAxisAngle(UP, oyuncu.yon); b.quaternion.set(_q.x, _q.y, _q.z, _q.w);
    b.angularVelocity.setZero();
  }

  tweenGuncelle(dt);
  world.step(1 / 60, dt, 3);
  oBody.position.set(o.x, 0.8, o.z);
  koliSenk(dt);
  for (const k of koliler) if (k.body.position.y < -3) { k.body.position.set(0, 1, -6); k.body.velocity.setZero(); }
  if (G && G.faz === 'oyun' && !G.bitti) puanla(dt);

  // NPC'ler
  mudurGuncelle(dt);
  ayseGuncelle(dt);
  kedi.guncelle(dt);
  calisanlarGuncelle(dt); musteriGuncelle(dt); kapiGuncelle(dt); saatGuncelle(dt); ogleKontrol();
  if (G && G.faz === 'teslim') teslimGuncelle(dt);
  if (G && G.faz === 'ev') evGuncelle(dt);
  if (G && G.faz === 'sokak') sokakGuncelle(dt);
  hayatGuncelle(dt);

  // süre
  if (G && G.basladi && oyunda && G.faz === 'oyun' && G.asama === 'bosalt' && !G.ogleBekle) {
    G.sure -= dt;
    if (G.sure < 30 && !G.azDendi) { G.azDendi = true; konus('azSure'); }
    if (G.sure < 10 && Math.ceil(G.sure) !== Math.ceil(G.sure + dt)) bip(1000, 0.05, 'square', 0.04);
    if (G.sure <= 0) { G.sure = 0; sureBitti(); }
  }
  if (G) {
    if (G.asama === 'bosalt') { const s = Math.ceil(G.sure); $('hSure').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); $('sEt').textContent = G.ogleBekle ? 'MOLA' : 'SÜRE'; }
    else { $('hSure').textContent = (G.servis || 0) + '/' + (G.servisN || 0); $('sEt').textContent = S.gun % 2 === 1 ? 'MÜŞTERİ' : 'TESLİMAT'; }
    $('cSure').classList.toggle('az', G.asama === 'bosalt' && G.sure < 30 && !G.ogleBekle);
  }
  eylem = oyunda ? eylemBul() : null;
  eylemArayuz();

  if (kayisTex) kayisTex.offset.x -= dt * BANT.hiz / 5 * 14;
  if (ortam) ortam.mg.gain.value = 0.025 * Math.max(0, 1 - Math.hypot(o.x - 4.5, o.z - BANT.z) / 10);
  if (tarayiciFlas > 0) tarayiciFlas -= dt;
  if (ledMat) { ledMat.emissiveIntensity = 1 + Math.max(0, tarayiciFlas) * 6; ledMat.emissive.set(tarayiciFlas > 0 ? '#9bffcf' : '#21d07a'); }
  const zt = performance.now() / 150;
  for (const r of raflar) if (r.zemin) { if (r.flas > 0) r.flas -= dt; r.zemin.material.emissiveIntensity = Math.max(0, r.flas) * 0.9 + (elde && elde.okundu && elde.ilce === r.ilce ? 0.25 + Math.sin(zt) * 0.12 : 0); }

  const h = hedefBul();
  const disari = G && (G.faz === 'ev' || G.faz === 'sokak');
  halka.visible = okIsaret.visible = !!h && (disari ? S.gun <= 3 : (S.gun <= 2 || !!elde || G.asama !== 'bosalt' || G.ogleBekle));
  if (h) {
    const tt = performance.now() / 1000;
    halka.position.lerp(tmp.set(h.x, (h.y > 0.3 ? 0 : h.y) + 0.02, h.z), 0.2);
    const s = 1 + Math.sin(tt * 5) * 0.08; halka.scale.set(s, s, s);
    halka.material.color.set(elde && elde.okundu ? ILCE[elde.ilce].renk : P.tur); okIsaret.material.color.copy(halka.material.color);
    okIsaret.position.set(h.y > 0.3 ? h.x : halka.position.x, (h.y > 0.3 ? h.y + 0.62 : 2.3) + Math.sin(tt * 3) * 0.12, h.y > 0.3 ? h.z : halka.position.z); okIsaret.rotation.y += dt * 2;
  }

  // kamera
  const bas = kamBak.set(o.x, 1.5, o.z);
  const mesafe = G && G.faz === 'ev' ? 2.6 : innerWidth < innerHeight ? 4.9 : 4.4;
  yonV.set(Math.sin(kamYaw) * Math.cos(kamPitch), Math.sin(kamPitch), Math.cos(kamYaw) * Math.cos(kamPitch));
  ray.set(bas, yonV); ray.far = mesafe + 0.3;
  const hit = ray.intersectObjects(kamEngel, false)[0];
  const m = hit ? Math.max(0.9, hit.distance - 0.3) : mesafe;
  kamHedef.copy(bas).addScaledVector(yonV, m);
  cam.position.lerp(kamHedef, Math.min(1, dt * 12));
  if (hit) cam.position.copy(kamHedef);
  cam.lookAt(bas.x, bas.y - 0.15, bas.z);
  kamFov(58 + clamp(hiz - 2.3, 0, 2) * 2.2); // koşarken görüş hafifçe genişler
  if (sarsinti > 0) { sarsinti = Math.max(0, sarsinti - dt); cam.position.x += (Math.random() - 0.5) * sarsinti * 0.5; cam.position.y += (Math.random() - 0.5) * sarsinti * 0.5; }
}
function koliSenk(dt) {
  for (const k of koliler) {
    k.mesh.position.copy(k.body.position); k.mesh.quaternion.copy(k.body.quaternion);
    if (k.ezil > 0) {
      k.ezil -= dt; const u = Math.max(0, k.ezil / 0.18);
      k.mesh.scale.set(k.w * (1 + 0.08 * u), k.h * (k.kirik ? 0.8 : 1) * (1 - 0.14 * u), k.d * (1 + 0.08 * u));
    }
  }
}
function mudurGuncelle(dt) {
  if (ogleMi()) { oturGuncelle(mudur, 1, dt); mudur.kok.rotation.y = mudur.yon; mudur.guncelle(dt); return; }
  if (mudur.cikis && mudur.cikis.length) { kisiRota(mudur, mudur.cikis, dt); mudur.kok.rotation.y = mudur.yon; mudur.guncelle(dt); return; }
  const o = oyuncu.kok.position, p = mudur.kok.position;
  const d = Math.hypot(o.x - p.x, o.z - p.z);
  const hedefYon = d < 9 ? Math.atan2(o.x - p.x, o.z - p.z) : 2.3;
  let f = hedefYon - mudur.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); mudur.yon += f * Math.min(1, dt * 3);
  mudur.kok.rotation.y = mudur.yon;
  mudur.oynat(mudur.konusT > 0 ? 'Konus' : 'Idle', 0.4);
  mudur.guncelle(dt);
}

/* ================= v5: gerçek bir iş günü (ev → yol → rampa → depo → öğle → gişe/dağıtım → akşam) ================= */
const EV = new THREE.Vector3(-60, 0, 52);
const EV_OTUR = { x: -0.1, z: 0.55 }; // kalça yatağın kenarında (yatak x: -1.30…-0.10)
const EV_KALK_X = 0.62; // kalkınca durulan yer
const SOKAK_Z = 15;
const KAPI_X = -4.3;
const BANKO = { x: -4.3, z: 6.3 };
const MASA = { x: 1.0, z: 5.9 };
let OTUR_GERI = 0.0;
// öğle yemeği yerleri: [x, z, yön] 0 oyuncu, 1 Kemal, 2 Hasan, 3 Zeynep, 4 Murat, 5 Ayşe
const KOLTUK = [[0.5, 5.18, 0], [0.2, 6.62, Math.PI], [1.3, 5.18, 0], [1.0, 6.62, Math.PI], [1.8, 6.62, Math.PI], [2.05, 5.18, 0]];
let kapiPivot = null, kapiT = 0, araba = null, van = null, tepsiler = null, ekran2Ctx = null, ekran2Tex = null, cayBardak = null;
const BINA = [];
let calisanlar = [], musteriler = [];

/* ---------- perde, hikâye yazısı, saat ---------- */
function perde(kapali) { $('perde').classList.toggle('kapali', !!kapali); }
let hikayeT = 0;
function hikaye(ust, alt, sure = 3.4) {
  $('hkUst').textContent = ust; $('hkAlt').textContent = alt;
  const h = $('hikaye'); h.hidden = false; h.style.animation = 'none'; void h.offsetWidth; h.style.animation = ''; hikayeT = sure;
}
const ss = dk => String(Math.floor(dk / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(dk % 60)).padStart(2, '0');
function saatHedef() {
  if (!G) return 420;
  if (G.asama === 'bosalt' && G.faz === 'oyun') {
    const b = koliler.filter(k => k.bitti).length, yarim = Math.ceil(G.n / 2);
    return G.ogleOldu ? 795 + clamp((b - yarim) / Math.max(1, G.n - yarim), 0, 1) * 120 : 510 + clamp(b / yarim, 0, 1) * 235;
  }
  if (G.asama === 'gise' || G.asama === 'yukle' || G.faz === 'teslim') return 915 + clamp((G.servis || 0) / Math.max(1, G.servisN || 1), 0, 1) * 150;
  return G.dkH || 420;
}
function saatGuncelle(dt) {
  if (!G) return;
  const h = saatHedef();
  G.dk = G.dk == null ? h : G.dk < h ? Math.min(h, G.dk + Math.max(dt * 9, (h - G.dk) * dt * 1.2)) : G.dk;
  $('hSaat').textContent = ss(G.dk);
  saatYelkovan.rotation.z = -(G.dk % 60) / 60 * Math.PI * 2; saatAkrep.rotation.z = -(G.dk / 60 % 12) / 12 * Math.PI * 2;
}

/* ---------- senaryo çalıştırıcı (sinematikler) ---------- */
let SN = null;
function senaryo(adimlar, son, atla) { SN = { a: adimlar, i: -1, t: 0, son, atla }; snSonraki(); $('atla').hidden = false; }
function snSonraki() {
  if (!SN) return;
  SN.i++; SN.t = 0;
  const a = SN.a[SN.i];
  if (!a) { const s = SN.son; SN = null; $('atla').hidden = true; s && s(); return; }
  a.bas && a.bas();
}
function snGuncelle(dt) {
  if (!SN) return;
  const a = SN.a[SN.i]; if (!a) return;
  SN.t += dt;
  const bitti = a.g ? a.g(dt, SN.t) : false;
  if (SN && SN.a[SN.i] === a && (bitti === true || (a.sure && SN.t >= a.sure))) { a.son && a.son(); snSonraki(); }
}
function snAtla() {
  if (!SN) return;
  const s = SN; SN = null; $('atla').hidden = true;
  s.atla && s.atla(); s.son && s.son();
}
const _kp = new THREE.Vector3(), _kl = new THREE.Vector3();
function kamYumusak(px, py, pz, lx, ly, lz, dt, h = 3) {
  _kp.set(px, py, pz); _kl.set(lx, ly, lz);
  if (dt === 0) { cam.position.copy(_kp); cam.userData.bak = _kl.clone(); }
  else { cam.position.lerp(_kp, Math.min(1, dt * h)); if (!cam.userData.bak) cam.userData.bak = _kl.clone(); cam.userData.bak.lerp(_kl, Math.min(1, dt * h)); }
  cam.lookAt(cam.userData.bak);
}

/* ---------- ev ---------- */
function evKur(Lg) {
  const o = (x, z) => [EV.x + x, EV.z + z];
  const parkeT = tuval(256, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = ['#b98657', '#a8784b', '#c39262', '#b07e50'][i % 4]; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(60,35,15,.25)'; g.fillRect(0, i * 32, w, 2); g.fillRect((i * 97) % w, i * 32, 2, 32); }
  });
  parkeT.wrapS = parkeT.wrapT = THREE.RepeatWrapping;
  const parke = new GercekMat({ map: parkeT });
  const X0 = -3.2, X1 = 2.6, Z0 = -2.4, Z1 = 2.2, H = 2.8;
  const [cx, cz] = o((X0 + X1) / 2, (Z0 + Z1) / 2);
  duzlem(parke, X1 - X0, Z1 - Z0, cx, 0.002, cz, -Math.PI / 2, 0, 2.2, 1.8);
  const duv = L('#efe3cf', { cast: false }), duv2 = L('#c9d8e6', { cast: false }), tav = L('#fbf8f2', { cast: false }), sup = L('#8a6a4a', { cast: false });
  duzlem(duv2, X1 - X0, H, cx, H / 2, EV.z + Z1, 0, Math.PI);
  duzlem(duv, X1 - X0, H, cx, H / 2, EV.z + Z0, 0, 0);
  duzlem(duv, Z1 - Z0, H, EV.x + X0, H / 2, cz, 0, Math.PI / 2);
  duzlem(duv, Z1 - Z0, H, EV.x + X1, H / 2, cz, 0, -Math.PI / 2);
  duzlem(tav, X1 - X0, Z1 - Z0, cx, H, cz, Math.PI / 2, 0);
  kutu(sup, X1 - X0, 0.1, 0.03, cx, 0.05, EV.z + Z1 - 0.015); kutu(sup, 0.03, 0.1, Z1 - Z0, EV.x + X0 + 0.015, 0.05, cz);
  // pencere: sabah ışığı + perdeler
  const pen = L('#fff1c9', { e: 1.1, cast: false }), cerceve = L('#ffffff'), perdeM = L('#e9b44c', { cast: false });
  duzlem(pen, 1.5, 1.2, EV.x + X0 + 0.012, 1.55, EV.z + 1.0, 0, Math.PI / 2);
  for (const dz of [-0.78, 0.78]) kutu(cerceve, 0.06, 1.3, 0.06, EV.x + X0 + 0.03, 1.55, EV.z + 1.0 + dz);
  for (const dy of [-0.63, 0.63]) kutu(cerceve, 0.06, 0.06, 1.6, EV.x + X0 + 0.03, 1.55 + dy, EV.z + 1.0);
  kutu(cerceve, 0.06, 0.04, 1.5, EV.x + X0 + 0.03, 1.55, EV.z + 1.0);
  for (const dz of [-1.0, 0.4]) kutu(perdeM, 0.05, 1.8, 0.5, EV.x + X0 + 0.08, 1.45, EV.z + 1.0 + dz);
  // Galata tablosu
  const tab = new GercekMat({ map: tuval(256, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffb26b'); gr.addColorStop(1, '#ffe0b0'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a4a6b'; g.fillRect(0, h * 0.78, w, h);
    g.fillStyle = '#5a4636'; g.fillRect(w * 0.45, h * 0.3, w * 0.12, h * 0.5); g.beginPath(); g.moveTo(w * 0.43, h * 0.3); g.lineTo(w * 0.51, h * 0.1); g.lineTo(w * 0.59, h * 0.3); g.fill();
    for (let x = 0; x < w; x += 18) { const bh = 14 + (x * 7 % 23); g.fillRect(x, h * 0.78 - bh, 16, bh); }
    g.strokeStyle = '#3b2a1e'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }) });
  duzlem(tab, 0.9, 0.68, EV.x - 0.6, 1.75, EV.z + Z1 - 0.02, 0, Math.PI);
  // kapı
  kutu(L('#7a4f2e'), 0.06, 2.1, 0.95, EV.x + X1 - 0.03, 1.05, EV.z - 1.3);
  kutu(L('#d9c08a'), 0.08, 0.05, 0.16, EV.x + X1 - 0.07, 1.0, EV.z - 1.0);
  // eşyalar
  const ev = Lg.ev.scene; ev.position.set(EV.x - 0.6, 0, EV.z + 1.05); ev.updateMatrixWorld(true); nesne(ev);
  const yg = Lg.yorgan.scene; yg.position.set(EV.x - 0.6, 0, EV.z + 1.05); yg.rotation.z = 0.04; yg.updateMatrixWorld(true); nesne(yg);
  // telefon (alarm) komodinin üstünde: yanıp sönen ekran ayrı tutulur
  const tel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.15), new THREE.MeshBasicMaterial({ color: '#7dff9a', toneMapped: false }));
  tel.position.set(EV.x + EV_TEL.x, 0.772, EV.z + EV_TEL.z); tel.rotation.y = 0.4; scene.add(tel); evNes.tel = tel;
  // çalışma masası (telefon burada şarjda: kalkmadan kapatamazsın!)
  const masaM = L('#c8a27a'), ayakM = L('#5a3f2a');
  kutu(masaM, 0.9, 0.04, 0.5, EV.x + 1.95, 0.74, EV.z + 1.9);
  for (const [dx, dz] of [[-0.41, -0.21], [0.41, -0.21], [-0.41, 0.21], [0.41, 0.21]]) kutu(ayakM, 0.04, 0.72, 0.04, EV.x + 1.95 + dx, 0.36, EV.z + 1.9 + dz);
  kutu(L('#2a2f38'), 0.07, 0.012, 0.14, EV.x + EV_TEL.x, 0.764, EV.z + EV_TEL.z);
  silindir(L('#3d8fd1'), 0.045, 0.12, EV.x + 1.62, 0.82, EV.z + 1.98);
  kutu(L('#e9e2d2'), 0.32, 0.05, 0.24, EV.x + 2.18, 0.785, EV.z + 1.95);
  // mutfak tezgahı: çaydanlık, demlik, simit
  const tez = L('#ece6da'), tezUst = L('#7d8a96'), kirmizi = L('#c0392b');
  kutu(tez, 1.6, 0.86, 0.55, EV.x - 0.8, 0.43, EV.z - 2.12); kutu(tezUst, 1.64, 0.04, 0.6, EV.x - 0.8, 0.88, EV.z - 2.12);
  for (const dx of [-0.4, 0.4]) kutu(L('#c9c1b2'), 0.74, 0.7, 0.01, EV.x - 0.8 + dx, 0.45, EV.z - 1.84);
  silindir(kirmizi, 0.12, 0.2, EV.x - 1.3, 1.0, EV.z - 2.15); silindir(kirmizi, 0.08, 0.13, EV.x - 1.3, 1.165, EV.z - 2.15);
  silindir(L('#f4f1ea'), 0.13, 0.015, EV.x - 0.55, 0.91, EV.z - 2.05); silindir(L('#c98b3e'), 0.085, 0.035, EV.x - 0.55, 0.93, EV.z - 2.05);
  silindir(L('#fff6e0'), 0.05, 0.03, EV.x - 0.2, 0.915, EV.z - 2.0);
  kutu(L('#d9cfbf'), 1.6, 0.6, 0.32, EV.x - 0.8, 1.85, EV.z - 2.24);
  // kamera duvarların dışına çıkmasın
  kamDuvar(X1 - X0, H, cx, H / 2, EV.z + Z1, 0, 0); kamDuvar(X1 - X0, H, cx, H / 2, EV.z + Z0, 0, 0);
  kamDuvar(Z1 - Z0, H, EV.x + X0, H / 2, cz, 0, Math.PI / 2); kamDuvar(Z1 - Z0, H, EV.x + X1, H / 2, cz, 0, Math.PI / 2);
  kamDuvar(X1 - X0, Z1 - Z0, cx, H, cz, Math.PI / 2, 0);
}
const evNes = {};

/* ---------- sokak, depo cephesi, kapı ---------- */
function sokakKur(Lg) {
  const asfalt = L('#5b5e64', { cast: false, ad: 'asfalt' }), kaldirim = L('#cfcac0', { ad: 'kaldirim' }), bordur = L('#9d988f', { ad: 'bordur' }), cizgi = L('#f2efe8', { cast: false, ad: 'yol_cizgi' }), otopark = L('#8d9097', { cast: false });
  const Z = SOKAK_Z;
  duzlem(asfalt, 150, 8, -25, 0.002, Z, -Math.PI / 2, 0);
  duzlem(otopark, 150, 2.0, -25, 0.002, DZ + 1.0, -Math.PI / 2, 0);
  kutu(bordur, 60, 0.12, 0.22, -43, 0.06, DZ + 2.0); kutu(bordur, 33, 0.12, 0.22, 29.5, 0.06, DZ + 2.0);
  for (let x = -96; x < 46; x += 6) duzlem(cizgi, 2.6, 0.14, x, 0.006, Z, -Math.PI / 2, 0);
  for (let x = -12; x <= 12; x += 3) duzlem(cizgi, 0.1, 1.8, x, 0.006, DZ + 1.05, -Math.PI / 2, 0);
  kutu(kaldirim, 150, 0.14, 2.6, -25, 0.07, Z + 4 + 1.3);
  kutu(bordur, 150, 0.16, 0.2, -25, 0.08, Z + 4.05);
  duzlem(L('#d8d2c6', { cast: false }), 150, 40, -25, -0.01, Z + 26, -Math.PI / 2, 0);
  // yaya geçidi
  for (let i = 0; i < 7; i++) duzlem(cizgi, 0.5, 6.6, -16 + i * 0.95, 0.007, Z, -Math.PI / 2, 0);
  // karşı sıra: İstanbul apartmanları
  const renk = ['#e8b77a', '#d9826b', '#a7c7b5', '#f0d8b8', '#c9a3a8', '#9fb7cf', '#e6c25a', '#d6d0c4'];
  const pencT = tuval(128, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (const x of [18, 74]) { g.fillStyle = '#f7f2e8'; g.fillRect(x - 6, 26, 48, 74); g.fillStyle = '#3d5168'; g.fillRect(x, 32, 36, 62); g.fillStyle = '#6f8fae'; g.fillRect(x + 2, 34, 15, 28); g.fillStyle = '#ffffff'; g.fillRect(x + 17, 32, 2, 62); g.fillRect(x, 60, 36, 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 6, 100, 48, 5); }
  });
  pencT.wrapS = pencT.wrapT = THREE.RepeatWrapping;
  const cepheM = {}, govM = {};
  const cm = r => cepheM[r] || (cepheM[r] = Object.assign(new GercekMat({ map: pencT, color: r }), {}));
  const gm = r => govM[r] || (govM[r] = L(r));
  const tente = ['#c0392b', '#1e7a4c', '#1e3566', '#d35400'];
  const VAR = [['apt1', 8.0], ['apt2', 9.6], ['apt3', 7.2], ['apt4', 7.6]];
  const tabelalar = [];
  let x = -92, no = 2, i = 0;
  const atlasYazi = [];
  const FZ = Z + 6.6;
  while (x < 40) {
    const [ad, w] = VAR[(i * 3 + (i >> 1)) % 4], r = renk[i % renk.length], bx = x + w / 2;
    if (bx > -15 && bx < 15) { x += w + 0.05; i++; continue; } // depo karşısı: meydan
    aptKoy(Lg[ad], bx, FZ, 0, r, tente[i % 4]);
    BINA.push({ x: bx, w, no, kapiX: bx + w / 2 - 1.25, renk: r });
    tabelalar.push({ x: bx - w / 2 + 0.45 + 0.23 * w, w: 0.46 * w + 0.1, z: FZ - 0.12, ry: 0 });
    atlasYazi.push(no);
    x += w + 0.3; no += 2; i++;
  }
  // depo tarafı: karşılıklı apartmanlar (yola bakar)
  let dx_ = -76, j = 0;
  while (dx_ < 46) {
    const [ad, w] = VAR[(j * 5 + 1) % 4], bx = dx_ + w / 2;
    if (bx + w / 2 > -15.5 && bx - w / 2 < 15.5) { dx_ = Math.max(dx_ + 0.5, 15.5); continue; }
    if (bx + w / 2 > 47) break;
    aptKoy(Lg[ad], bx, DZ, Math.PI, renk[(j + 3) % renk.length], tente[(j + 1) % 4]);
    tabelalar.push({ x: bx + w / 2 - 0.45 - 0.23 * w, w: 0.46 * w + 0.1, z: DZ + 0.12, ry: Math.PI });
    dx_ += w + 0.3; j++;
  }
  kamDuvar(61, 30, -46, 15, DZ + 0.06, 0, 0); kamDuvar(32, 30, 31.5, 15, DZ + 0.06, 0, 0);
  // dükkan tabelaları: tek atlas
  const DUKKAN = ['BAKKAL', 'FIRIN', 'BERBER', 'ECZANE', 'KUAFÖR', 'BÜFE', 'TERZİ', 'ÇİÇEKÇİ', 'KIRTASİYE', 'MANAV', 'KASAP', 'SİMİTÇİ', 'ÇAY OCAĞI', 'NALBUR', 'LOKANTA', 'PASTANE'];
  const DRENK = ['#1e3566', '#c0392b', '#1e7a4c', '#7a3e9d', '#d35400', '#2c3e50', '#9a7d0a', '#16a085'];
  const TA = 4, TB = Math.ceil(tabelalar.length / TA);
  const tAtlas = tuval(TA * 256, TB * 64, g => {
    tabelalar.forEach((t, k) => {
      const cx = (k % TA) * 256, cy = Math.floor(k / TA) * 64, ad = DUKKAN[(k * 7) % DUKKAN.length];
      g.fillStyle = DRENK[k % DRENK.length]; g.fillRect(cx, cy, 256, 64);
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(cx + 4, cy + 4, 248, 3); g.fillRect(cx + 4, cy + 57, 248, 3);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; sigdir(g, ad, 220, 36); g.fillText(ad, cx + 128, cy + 34);
    });
  });
  const tabM = new GercekMat({ map: tAtlas, emissive: '#ffffff', emissiveMap: tAtlas, emissiveIntensity: 0.3, roughness: 0.55 }); tabM.userData.yuzey = 'tabela';
  tabelalar.forEach((t, k) => atlasDortgen(tabM, k, TA, TB, t.x, 3.08, t.z, t.ry, t.w, 0.38));
  // kapı numaraları: tek doku atlası → tek çizim çağrısı
  const NA = 8, NB = Math.ceil(atlasYazi.length / NA);
  const atlas = tuval(NA * 96, NB * 48, (g) => {
    atlasYazi.forEach((n, k) => {
      const cx = (k % NA) * 96, cy = Math.floor(k / NA) * 48;
      g.fillStyle = '#1e3566'; g.fillRect(cx, cy, 96, 48); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(cx + 3, cy + 3, 90, 42);
      g.fillStyle = '#fff'; g.font = FONT(900, 30); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('No ' + n, cx + 48, cy + 26);
    });
  });
  const plakaM = new GercekMat({ map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0.35, roughness: 0.5 }); plakaM.userData.yuzey = 'tabela';
  BINA.forEach((b, k) => {
    const g = new THREE.PlaneGeometry(1, 1), uv = g.getAttribute('uv');
    const u0 = (k % NA) / NA, v1 = 1 - Math.floor(k / NA) / NB, u1 = u0 + 1 / NA, v0 = v1 - 1 / NB;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) ? u1 : u0, uv.getY(j) ? v1 : v0);
    kova(plakaM, g, M4(b.kapiX, 2.78, FZ - 0.1, 0, Math.PI, 0, 0.6, 0.3, 1));
  });
  // ağaçlar, lambalar
  const govde = L('#6b4a2f'), yap = L('#4f9a47'), yap2 = L('#3f8a3c'), direk = L('#3a3f48'), lamba = L('#fff4c9', { e: 0.6 });
  let ai = 0;
  for (let ax = -88; ax < 44; ax += 11) {
    if (ax > -15 && ax < 15) continue;
    agacKoy(ai++ % 2 ? Lg.agac2 : Lg.agac1, ax, DZ + 1.25, ax);
  }
  for (const ax of [-82, -38, -8, 6, 27]) agacKoy(ai++ % 2 ? Lg.agac2 : Lg.agac1, ax, SOKAK_Z + 4.55, ax); // karşı kaldırım
  for (let lx = -90; lx < 40; lx += 15) { SOKAK_ENGEL.push([lx + 4.85, lx + 5.15, DZ + 1.7, DZ + 2.0]); silindir(direk, 0.07, 5.5, lx + 5, 2.75, DZ + 1.85); kutu(direk, 0.12, 0.08, 0.9, lx + 5, 5.45, DZ + 2.25); kutu(lamba, 0.2, 0.08, 0.4, lx + 5, 5.38, DZ + 2.65); }
  // depo karşısı: küçük meydan + çay bahçesi şemsiyeleri
  for (const [mx, mr] of [[-8, '#c0392b'], [-1, '#f39c12'], [6, '#1e7a4c']]) {
    silindir(direk, 0.05, 2.4, mx, 1.2, FZ + 2); kova(L(mr), new THREE.ConeGeometry(1.6, 0.6, 10), M4(mx, 2.5, FZ + 2));
    silindir(L('#f4f1ea'), 0.45, 0.06, mx, 0.72, FZ + 2); silindir(direk, 0.04, 0.7, mx, 0.36, FZ + 2);
  }
  // depo yanı komşu yapılar
  kutu(L('#b9bec6'), 30, 8, 9, DX + 17.3, 4, -4.5); kutu(L('#cfc6b6'), 30, 10, 9, -DX - 17.3, 5, -4.5);
  // depo dış cephesi (sokaktan görünen)
  const cepheT = tuval(256, 128, (g, w, h) => {
    g.fillStyle = '#e9edf2'; g.fillRect(0, 0, w, h);
    for (let xx = 0; xx < w; xx += 8) { g.fillStyle = xx % 16 ? '#dfe4ea' : '#f3f6f9'; g.fillRect(xx, 0, 8, h); }
  });
  cepheT.wrapS = cepheT.wrapT = THREE.RepeatWrapping;
  const cepheD = new GercekMat({ map: cepheT });
  const fz = DZ + 0.03;
  const kx0 = KAPI_X - 0.6, kx1 = KAPI_X + 0.6;
  const parca = (a, b, y0, y1, m, rep) => duzlem(m, b - a, y1 - y0, (a + b) / 2, (y0 + y1) / 2, fz, 0, 0, rep ? (b - a) / 3 : 1, 1);
  parca(-DX, kx0, 0, DH, cepheD, 1); parca(kx1, DX, 0, DH, cepheD, 1); parca(kx0, kx1, 2.3, DH, cepheD, 1);
  kutu(L(P.tur), DX * 2 + 0.1, 0.6, 0.12, 0, 3.0, fz + 0.05);
  kutu(L(P.laci), DX * 2 + 0.1, 0.35, 0.14, 0, DH - 0.2, fz + 0.05);
  for (const s of [-1, 1]) duzlem(cepheD, DZ * 2, DH, s * (DX + 0.03), DH / 2, 0, 0, s * Math.PI / 2, DZ * 2 / 3, 1);
  const tb = tabela(MARKA_YAZI, P.tur, 7.0, 1.5, { alt: 'İSTANBUL AKTARMA MERKEZİ', pw: 1024, parla: 0.25 }); tb.position.set(2.5, 5.0, fz + 0.12);
  const gt = tabela('ŞUBE GİRİŞİ · KARGO TESLİM', P.laci, 2.6, 0.42, { parla: 0.25 }); gt.position.set(KAPI_X, 2.75, fz + 0.1);
  for (const px of [-10.5, -1.5, 7, 10.5]) { duzlem(L('#9fc3e0', { e: 0.2 }), 2.2, 1.0, px, 1.6, fz + 0.01, 0, 0); kutu(L(P.laci), 2.3, 0.08, 0.06, px, 1.08, fz + 0.03); }
  // kapı kasası (iç ve dış) + kapı kanadı
  for (const zz of [DZ - 0.02, DZ + 0.05]) { kutu(L(P.laci), 0.1, 2.35, 0.1, kx0 - 0.05, 1.175, zz); kutu(L(P.laci), 0.1, 2.35, 0.1, kx1 + 0.05, 1.175, zz); kutu(L(P.laci), 1.3, 0.1, 0.1, KAPI_X, 2.33, zz); }
  kapiPivot = new THREE.Group(); kapiPivot.position.set(kx0, 0, DZ);
  const kanat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.26, 0.06), L('#8aa0b8'));
  kanat.position.set(0.59, 1.13, 0); kapiPivot.add(kanat);
  const cam_ = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.07), L('#bfe2ff', { e: 0.3 })); cam_.position.set(0.59, 1.45, 0); kapiPivot.add(cam_);
  const kol = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.12), L('#d2d8df')); kol.position.set(0.59, 1.0, 0); kapiPivot.add(kol);
  scene.add(kapiPivot);
  // park edilmiş arabalar (hafif sürüm)
  const oto = Lg.otoLod.scene;
  for (const [ax, az, ry, rr] of [[-40, Z - 3.05, Math.PI, '#b8322a'], [-30, Z - 3.05, Math.PI, '#2c3e66'], [22, Z - 3.05, Math.PI, '#d9d4c7'], [-66, Z - 3.05, Math.PI, '#3a7d5c'], [9.8, DZ + 1.0, 0, '#f2c14e'], [5.2, DZ + 1.0, Math.PI, '#5f6b7a']]) {
    oto.position.set(ax, 0, az); oto.rotation.y = ry; oto.updateMatrixWorld(true);
    SOKAK_ENGEL.push(Math.abs(Math.sin(ry)) > 0.5 ? [ax - 1.0, ax + 1.0, az - 2.25, az + 2.25] : [ax - 2.25, ax + 2.25, az - 0.95, az + 0.95]);
    oto.traverse(c => { if (c.isMesh) kova(c.material.name === 'oto_boya' ? L(rr) : lamb(c.material), c.geometry, c.matrixWorld); });
  }
  // oyuncunun arabası (hareketli)
  araba = Lg.otomobil.scene.clone(true); araba.traverse(c => { if (c.isMesh) { c.material = lamb(c.material); c.castShadow = true; } });
  araba.position.set(0.6, 0, DZ + 1.0); araba.rotation.y = 0; scene.add(araba);
  // dağıtım minibüsü (sokak için hareketli kopya)
  van = Lg.minibus.scene.clone(true); van.traverse(c => { if (c.isMesh) { c.material = lamb(c.material); c.castShadow = true; } });
  const mlogo = tabelaMat(MARKA_YAZI, P.tur, 2.3, 0.46, { pw: 512, ph: 102, parla: 0.1 });
  const serit = L(P.tur, { ad: 'turuncu' });
  for (const s of [1, -1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.46), mlogo); d.position.set(-0.95, 1.42, s * 0.905); if (s < 0) d.rotation.y = Math.PI; van.add(d);
    const sr = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.1), serit); sr.position.set(-0.2, 0.86, s * 0.94); if (s < 0) sr.rotation.y = Math.PI; van.add(sr);
  }
  van.visible = false; scene.add(van);
  // otobüs durakları + şehir otobüsü
  const dk = Lg.durak.scene, durakCam = new GercekMat({ color: '#d6ecf8', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  for (const D of [DURAK1, DURAK2]) {
    dk.position.set(D.x, 0.14, D.z); dk.rotation.y = Math.PI; dk.updateMatrixWorld(true);
    dk.traverse(c => { if (c.isMesh) kova(c.material.name === 'durak_cam' ? durakCam : lamb(c.material), c.geometry, c.matrixWorld); });
    SOKAK_ENGEL.push([D.x - 1.5, D.x + 1.5, D.z + 0.12, D.z + 0.72], [D.x - 2.1, D.x - 1.9, D.z - 0.5, D.z - 0.3]);
    const t = tabela('OTOBÜS DURAĞI', P.laci, 1.5, 0.3, { parla: 0.3 }); t.position.set(D.x, 2.35, D.z - 0.62); t.rotation.y = Math.PI;
  }
  otobus = Lg.otobus.scene; otobus.traverse(c => { if (c.isMesh) { c.material = lamb(c.material); c.castShadow = true; } });
  const hat = tabelaMat('12 · ŞUBE', '#1b1b1b', 1.5, 0.24, { pw: 256, ph: 42, parla: 0.6 });
  const hm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.24), hat); hm.position.set(6.09, 2.95, 0); hm.rotation.y = Math.PI / 2; otobus.add(hm);
  otobus.visible = false; scene.add(otobus);
  hayatKur(Lg);
  // kamera binalara girmesin
  kamDuvar(150, 30, -25, 15, FZ - 0.05, 0, Math.PI);
}
function kapiGuncelle(dt) {
  if (!kapiPivot) return;
  if (kapiT > 0) kapiT -= dt;
  kapiPivot.rotation.y = lerp(kapiPivot.rotation.y, kapiT > 0 ? 1.45 : 0, Math.min(1, dt * 5));
}

/* ---------- yemekhane + gişe ---------- */
function yemekhaneKur(Lg) {
  const m = Lg.masa.scene; m.position.set(MASA.x, 0, MASA.z); m.updateMatrixWorld(true); nesne(m);
  engel(MASA.x - 1.35, MASA.x + 1.35, MASA.z - 0.92, MASA.z + 0.92); statik([2.6, 0.8, 1.8], [MASA.x, 0.4, MASA.z]);
  const t = tabela('YEMEKHANE', '#c9653a', 1.6, 0.36, { parla: 0.2 }); t.position.set(MASA.x, 2.3, DZ - 0.05); t.rotation.y = Math.PI;
  // tepsiler: hepsi birleşik, sadece öğlede görünür
  tepsiler = new THREE.Group(); tepsiler.visible = false; scene.add(tepsiler);
  const gruplar = new Map();
  const tp = Lg.tepsi.scene; tp.updateMatrixWorld(true);
  for (const [x, z, yon] of KOLTUK) {
    const mx = M4(x, 0.768, MASA.z + (z - MASA.z) * 0.42, 0, yon, 0);
    tp.traverse(c => { if (!c.isMesh) return; const mat = lamb(c.material); const g = f32(c.geometry); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(mx, c.matrixWorld)); if (!gruplar.has(mat)) gruplar.set(mat, []); gruplar.get(mat).push(g); });
  }
  for (const [mat, gs] of gruplar) tepsiler.add(new THREE.Mesh(mergeGeometries(gs, false), mat));
  // eldeki çay bardağı
  cayBardak = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.021, 0.08, 10), new GercekMat({ color: '#e8f1f6', transparent: true, opacity: 0.55 }));
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.06, 10), L('#a8351a'));
  b2.position.y = -0.008; cayBardak.add(b1, b2); cayBardak.visible = false;
}
function giseKur(Lg) {
  const b = Lg.banko.scene; b.position.set(BANKO.x, 0, BANKO.z); b.rotation.y = Math.PI; b.updateMatrixWorld(true); nesne(b);
  engel(BANKO.x - 1.18, BANKO.x + 1.18, BANKO.z - 0.38, BANKO.z + 0.38); statik([2.3, 1.1, 0.7], [BANKO.x, 0.55, BANKO.z]);
  for (const yon of [0, Math.PI]) { const t = tabela('MÜŞTERİ HİZMETLERİ', P.laci, 2.2, 0.42, { parla: 0.25 }); t.position.set(BANKO.x, 2.5, BANKO.z + (yon ? -0.01 : 0.01)); t.rotation.y = yon; }
  const ec = document.createElement('canvas'); ec.width = 256; ec.height = 150; ekran2Ctx = ec.getContext('2d');
  ekran2Tex = new THREE.CanvasTexture(ec); ekran2Tex.colorSpace = THREE.SRGBColorSpace;
  const ek = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.29), new THREE.MeshBasicMaterial({ map: ekran2Tex, toneMapped: false }));
  ek.position.set(BANKO.x + 0.4, 1.33, BANKO.z - 0.106); ek.rotation.y = Math.PI; scene.add(ek);
  ekran2Yaz(null);
  // dışarıdaki palet (giriş yolunda) kaldırıldı; su sebili yanında bekleme sandalyeleri
}
function ekran2Yaz(k, ek = '') {
  if (!ekran2Ctx) return;
  const g = ekran2Ctx, W = 256, H = 150;
  g.fillStyle = '#0f1a33'; g.fillRect(0, 0, W, H);
  g.fillStyle = P.tur; g.fillRect(0, 0, W, 26); g.fillStyle = '#fff'; g.font = FONT(900, 15); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(FIRMA() + ' · SORGULAMA', 10, 14);
  if (!k) { g.fillStyle = '#8fa3c7'; g.font = FONT(700, 15); g.fillText(ek || 'Takip numarası bekleniyor…', 12, 80); }
  else {
    g.fillStyle = '#9fb3d6'; g.font = FONT(700, 13); g.fillText('TAKİP NO', 12, 44);
    g.fillStyle = '#fff'; g.font = FONT(900, 26); g.fillText(String(k.no), 12, 68);
    g.fillStyle = ILCE[k.ilce].renk; g.fillRect(12, 88, 232, 40);
    g.fillStyle = '#fff'; g.font = FONT(900, 19); g.fillText('RAF: ' + BUYUK(ILCE[k.ilce].ad), 22, 109);
  }
  ekran2Tex.needsUpdate = true;
}

/* ---------- çalışma arkadaşları ---------- */
const CALISAN_TANIM = [
  { id: 'hasan', g: 'isci1', c: 'm', ad: 'Hasan Usta', kolt: 2, rota: [[-9.6, -6.0, -Math.PI / 2, 'Belge', 9], [-3.0, -2.5, 0.4, 'Etraf', 3], [8.3, -3.4, 0, 'Idle', 0], [8.3, -6.6, Math.PI, 'Belge', 8], [8.3, -3.4, 0, 'Idle', 0], [-0.5, 2.6, -Math.PI / 2, 'Konus', 5]] },
  { id: 'zeynep', g: 'isci3', c: 'f', ad: 'Zeynep', kolt: 3, rota: [[4.6, 7.35, 0, 'Ic', 7], [5.6, 4.0, 0, 'Idle', 0], [8.0, 3.85, 0, 'Belge', 9], [3.0, 2.8, Math.PI / 2, 'Dinle', 4]] },
  { id: 'murat', g: 'isci2', c: 'm', ad: 'Murat', kolt: 4, rota: [[-2.6, 5.5, 0, 'Idle', 0], [BANKO.x - 0.5, BANKO.z - 0.62, 0, 'Calis', 16], [-2.6, 5.5, 0, 'Idle', 0], [-2.0, 7.2, 0, 'Belge', 6]] },
];
const MUSTERI_TANIM = [['mus1', 'm', 'Ahmet Bey'], ['mus3', 'f', 'Elif Hanım'], ['mus2', 'm', 'Selim Bey'], ['mus4', 'f', 'Nur Hanım']];
function calisanlariKur() {
  for (const t of CALISAN_TANIM) {
    if (!LG[t.g]) continue;
    const k = new Kisi(LG[t.g], t.c, t.ad);
    const r = t.rota[t.id === 'murat' ? 1 : 0];
    k.kok.position.set(r[0], 0, r[1]); k.yon = r[2];
    calisanlar.push({ ...t, k, i: t.id === 'murat' ? 1 : 0, durum: 'is', t: rnd(2, r[4] || 2), selam: false, cikis: [] });
  }
  for (const [g, c, ad] of MUSTERI_TANIM) {
    if (!LG[g]) continue;
    const k = new Kisi(LG[g], c, ad); k.kok.visible = false; k.blob.visible = false;
    musteriler.push(k);
  }
}
function kisiRota(k, liste, dt, hiz = 1.35) {
  while (liste.length && kisiGit(k, liste[0][0], liste[0][1], hiz, dt)) liste.shift();
  return !liste.length;
}
function ogleRota(k, si) {
  const [x, z, yon] = KOLTUK[si], p = k.kok.position, r = [];
  if (p.z < -3.3) r.push([p.x, 0.8]);
  if (yon === 0) r.push([x, z - 0.75]);
  else if (p.z > 6.9) r.push([x, z + 0.75]);
  else r.push([-0.9, 3.6], [-0.9, 7.35], [x, z + 0.75]);
  return r;
}
function oturGuncelle(k, si, dt) { // true: oturdu
  const [x, z, yon] = KOLTUK[si];
  if (!k.ot) { k.ot = 1; k.rota = ogleRota(k, si); }
  if (k.ot === 1) { if (kisiRota(k, k.rota, dt, 1.5)) { k.ot = 2; k.otT = 0; k.otBas = k.kok.position.clone(); } return false; }
  const hx = x - Math.sin(yon) * OTUR_GERI, hz = z - Math.cos(yon) * OTUR_GERI;
  if (k.ot === 2) {
    k.otT += dt; const u = clamp(k.otT / 0.6, 0, 1);
    k.kok.position.set(lerp(k.otBas.x, hx, u), 0, lerp(k.otBas.z, hz, u));
    yonDon(k, yon, dt, 12); k.oynat('Otur', 0.55);
    if (u >= 1) k.ot = 3;
    return false;
  }
  k.kok.position.set(hx, 0, hz); yonDon(k, yon, dt, 12); k.oynat('Otur', 0.5);
  return true;
}
function oturAni(k, si) { const [x, z, yon] = KOLTUK[si]; k.ot = 3; k.yon = yon; k.kok.position.set(x - Math.sin(yon) * OTUR_GERI, 0, z - Math.cos(yon) * OTUR_GERI); k.oynat('Otur', 0); }
function kalk(k, si) {
  const [x, z, yon] = KOLTUK[si];
  k.ot = 0; k.kok.position.set(x, 0, z + (yon === 0 ? -0.75 : 0.75));
  return yon === 0 ? [] : [[-0.9, 7.35], [-0.9, 3.6]];
}
const ogleMi = () => G && (G.ogleBekle || G.faz === 'ogle');
function calisanlarGuncelle(dt) {
  const o = oyuncu.kok.position;
  for (const w of calisanlar) {
    const k = w.k;
    if (ogleMi()) oturGuncelle(k, w.kolt, dt);
    else if (w.cikis.length) kisiRota(k, w.cikis, dt);
    else {
      let rota = w.rota;
      if (w.id === 'murat' && G && G.asama === 'gise') rota = [[-2.0, 7.2, 0, 'Belge', 30]];
      const r = rota[w.i % rota.length];
      if (w.durum === 'git') { if (kisiGit(k, r[0], r[1], w.c === 'f' ? 1.25 : 1.35, dt)) { w.durum = 'is'; w.t = r[4] * rnd(0.8, 1.3); } }
      else {
        yonDon(k, r[2], dt); k.oynat(k.konusT > 0 && k.a.Konus ? 'Konus' : r[3], 0.45); w.t -= dt;
        if (w.t <= 0) { w.i = (w.i + 1) % rota.length; w.durum = 'git'; }
      }
      // selam: oyuncu yaklaşınca bir kez konuşur
      const d = Math.hypot(o.x - k.kok.position.x, o.z - k.kok.position.z);
      if (!w.selam && d < 2.2 && G && G.faz === 'oyun' && !balonAktif()) { w.selam = true; konus(w.id, null, k); }
    }
    k.kok.rotation.y = k.yon; k.guncelle(dt);
  }
}
function ogleBitir() {
  for (const w of calisanlar) { w.cikis = kalk(w.k, w.kolt); w.durum = 'git'; w.i = (w.i + 1) % w.rota.length; }
  mudur.cikis = kalk(mudur, 1); mudur.cikis.push([-8.7, 5.2]);
  if (ayse) { ayse.cikis = kalk(ayse, 5); ayse.durum = 'don'; ayse.t = 0; }
  kalk(oyuncu, 0);
}

/* ---------- 1) sabah: ev ---------- */
/* ---------- 2) arabayla işe ---------- */
const YOL = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-70, 0, SOKAK_Z + 1.8), new THREE.Vector3(-40, 0, SOKAK_Z + 1.8), new THREE.Vector3(-14, 0, SOKAK_Z + 1.7),
  new THREE.Vector3(-7, 0, SOKAK_Z - 0.6), new THREE.Vector3(-3.0, 0, DZ + 1.7), new THREE.Vector3(0.6, 0, DZ + 1.0),
]);
function yolBasla() {
  G.faz = 'yol'; G.dkH = 455; G.dk = 455;
  oyuncu.kok.visible = false;
  araba.visible = true;
  const L_ = YOL.getLength(), SURE = 9.5;
  const yer = u => { const p = YOL.getPointAt(u), t = YOL.getTangentAt(u); araba.position.copy(p); araba.rotation.y = Math.atan2(-t.z, t.x); };
  yer(0);
  kamYumusak(araba.position.x - 8, 3.2, araba.position.z + 3, araba.position.x, 1, araba.position.z, 0);
  setTimeout(() => perde(false), 150);
  hikaye('07:35 · ARABAYLA İŞE', 'Otobüs beklemek yok artık!', 2.6);
  ses('korna', 0.25, 1.3);
  let motor = 0;
  senaryo([
    { g: (dt, t) => {
      const u = clamp(t / SURE, 0, 1), e = u < 0.15 ? u * u / 0.3 : u > 0.75 ? 1 - Math.pow(1 - u, 2) / 0.5 * 0.5 : u;
      yer(clamp(e, 0, 1));
      G.dkH = 455 + t * 3;
      motor -= dt; if (motor <= 0) { motor = 0.09; bip(55 + (1 - Math.abs(u - 0.5) * 2) * 30, 0.08, 'sawtooth', 0.012); }
      const f = new THREE.Vector3(Math.cos(araba.rotation.y), 0, -Math.sin(araba.rotation.y));
      kamYumusak(araba.position.x - f.x * 7 - 1.5, 3.4 + (u > 0.7 ? (u - 0.7) * 5 : 0), Math.min(araba.position.z - f.z * 7 - 3.2, SOKAK_Z - 1.0), araba.position.x + f.x * 4, 0.9, araba.position.z + f.z * 4, dt, 2.5);
      return u >= 1;
    } },
    { sure: 0.5, g: dt => kamYumusak(-9.5, 2.6, DZ + 5.5, -4.2, 1.1, DZ + 0.8, dt, 2) },
  ], () => girisBasla(), () => { yer(1); });
}

/* ---------- 3) şubeye giriş: Kemal Abi ve arkadaşlar ---------- */
function girisBasla(kapidan) {
  G.faz = 'giris'; G.dkH = 488; G.dk = Math.max(G.dk, 485);
  araba.visible = !!S.yuk.araba; if (S.yuk.araba) { araba.position.set(0.6, 0, DZ + 1.0); araba.rotation.y = 0; }
  oyuncu.kok.visible = true; oyuncu.tasHedef = 0;
  if (!kapidan) { oyuncu.kok.position.set(-1.9, 0, DZ + 1.75); oyuncu.yon = -Math.PI / 2; } else oyuncu.kok.position.y = 0;
  perde(false);
  senaryo([
    ...([{ g: (dt) => { kamYumusak(-9.5, 2.6, DZ + 5.5, oyuncu.kok.position.x, 1.2, oyuncu.kok.position.z, dt, 2); return kisiGit(oyuncu, KAPI_X, DZ + 0.9, 1.4, dt); }, son: () => { kapiT = 2.2; ses('dusme', 0.2, 0.7); } }]),
    { g: (dt) => { kamYumusak(KAPI_X - 1.8, 2.3, DZ + 3.6, oyuncu.kok.position.x, 1.2, oyuncu.kok.position.z, dt, 2); return kisiGit(oyuncu, KAPI_X, DZ - 1.0, 1.4, dt); } },
    { g: (dt) => { kamYumusak(-2.2, 2.6, 3.0, oyuncu.kok.position.x, 1.3, oyuncu.kok.position.z, dt, 2.2); return kisiGit(oyuncu, -6.0, 7.3, 1.4, dt); } },
    { g: (dt) => { kamYumusak(-6.4, 2.1, 2.6, oyuncu.kok.position.x - 0.5, 1.3, oyuncu.kok.position.z, dt, 2.2); return kisiGit(oyuncu, -7.3, 5.9, 1.4, dt); },
      son: () => { const m = calisanlar.find(w => w.id === 'murat'); if (m && m.k.a.ElSalla) { m.k.oynat('ElSalla', 0.3); m.t = Math.max(m.t, 3); } } },
    { bas: () => { konus('gunaydin', { n: G.n }); mudur.konusT = 3; }, sure: 3.6, g: (dt) => { yonDon(oyuncu, Math.atan2(mudur.kok.position.x - oyuncu.kok.position.x, mudur.kok.position.z - oyuncu.kok.position.z), dt); oyuncu.yuru(0); kamYumusak(-6.5, 2.0, 2.7, -8.0, 1.45, 5.55, dt, 2); } },
    { bas: () => konus('rampa'), sure: 3.2, g: (dt) => { oyuncu.yuru(0); kamYumusak(-6.5, 2.0, 2.7, -8.0, 1.45, 5.55, dt, 2); } },
    { bas: () => perde(true), sure: 0.5 },
  ], () => yanastirBasla(), () => perde(true));
}

/* ---------- 4) kamyonu rampaya yanaştır (mini oyun) ---------- */
const RAMPA_Z = -DZ - 0.05; // kasanın arka kapısı buraya oturur
function yanastirBasla() {
  G.faz = 'yanastir'; G.t = 0; G.dkH = 500; G.dk = Math.max(G.dk, 498);
  oyuncu.kok.visible = false;
  G.yn = { x: rnd(-3.2, 3.2), z: RAMPA_Z - 21, b: rnd(-0.32, 0.32), v: 0, carp: 0, bip: 0, bitti: 0, kep: 0 };
  if (Math.abs(G.yn.x) < 1) G.yn.x = 1.6 * Math.sign(G.yn.x || 1);
  kepenk.position.y = KAPI_H / 2;
  perde(false);
  hikaye('08:20 · RAMPA', 'Kamyonu sen yanaştır.', 2.4);
  balonT = 0;
  setTimeout(() => G && G.faz === 'yanastir' && mesaj(MOBIL ? 'Sol tarafta sürükle: <b>yukarı = geri gel</b>, sağ/sol = direksiyon' : '<b>W / ↑</b> geri gel · <b>A D / ← →</b> direksiyon · <b>S</b> ileri çek', '', 6), 2600);
  $('atla').textContent = 'Kemal Abi yanaştırsın ›'; $('atla').hidden = false;
  ses('korna', 0.5);
  yanastirKonum();
  const Y = G.yn, fx = -Math.sin(Y.b), fz = -Math.cos(Y.b);
  kamYumusak(kamyon.position.x + fx * 11, 6.8, kamyon.position.z + fz * 11, Y.x, 0, Y.z + 5, 0);
}
function yanastirKonum() {
  const Y = G.yn; // Y.x,Y.z: kasanın arka ortası; b: arka yönü (0 = rampaya bakar)
  kamyon.position.set(Y.x - Math.sin(Y.b) * 3.5, T_DUR.y, Y.z - Math.cos(Y.b) * 3.5);
  kamyon.rotation.y = Math.PI / 2 + Y.b;
}
function yanastirGuncelle(dt) {
  const Y = G.yn; G.t += dt;
  // kepenk açılır
  Y.kep = Math.min(1, Y.kep + dt / 1.8); kepenk.position.y = KAPI_H / 2 + Y.kep * (KAPI_H - 0.25);
  let ix = joy.x, iy = joy.y;
  if (tus.KeyW || tus.ArrowUp) iy -= 1; if (tus.KeyS || tus.ArrowDown) iy += 1;
  if (tus.KeyA || tus.ArrowLeft) ix -= 1; if (tus.KeyD || tus.ArrowRight) ix += 1;
  ix = clamp(ix, -1, 1); iy = clamp(iy, -1, 1);
  if (Y.bitti) {
    Y.bitti += dt; const u = Math.min(1, Y.bitti / 0.6);
    Y.x = lerp(Y.x, 0, u * 0.3); Y.b = lerp(Y.b, 0, u * 0.3); Y.z = lerp(Y.z, RAMPA_Z, u * 0.3);
    yanastirKonum();
    if (Y.bitti > 1.4) { yanastirBitti(true); return; }
  } else {
    const gaz = -iy;
    Y.v = lerp(Y.v, gaz * 3.0, Math.min(1, dt * 2.2));
    Y.b -= Y.v * ix * 0.2 * dt;
    Y.b = clamp(Y.b, -0.9, 0.9);
    Y.x += Math.sin(Y.b) * Y.v * dt; Y.z += Math.cos(Y.b) * Y.v * dt;
    Y.x = clamp(Y.x, -11, 11); Y.z = clamp(Y.z, RAMPA_Z - 28, RAMPA_Z);
    if (Y.z > RAMPA_Z - 0.35) {
      if (Math.abs(Y.x) < 0.45 && Math.abs(Y.b) < 0.13) { Y.bitti = 0.001; Y.v = 0; ses('hit', 0.6, 0.6); sarsinti = 0.1; }
      else { Y.z = RAMPA_Z - 1.1; Y.v = -0.6; Y.carp++; sarsinti = 0.25; ses('hit', 0.8, 0.5); ses('lose', 0.3); mesaj('Hizalı değil! <b>İleri çek</b>, düzelt.', 'kotu', 2.6); }
    }
    yanastirKonum();
    if (Y.v > 0.3) { Y.bip -= dt; if (Y.bip <= 0) { Y.bip = 0.42; bip(1150, 0.16, 'square', 0.03); } }
  }
  // kılavuz
  const d = Math.max(0, Y.z < RAMPA_Z ? RAMPA_Z - Y.z : 0), hiza = Math.abs(Y.x) < 0.45 && Math.abs(Y.b) < 0.13;
  const yonY = Math.abs(Y.x) < 0.45 ? (Math.abs(Y.b) < 0.13 ? '' : Y.b > 0 ? ' · ‹ sola kır' : ' · sağa kır ›') : Y.x > 0 ? ' · sağa ›' : ' · ‹ sola';
  $('rehber').innerHTML = `Rampaya <b>${d.toFixed(1)} m</b> · Hiza ${hiza ? '<b class="ok">✓</b>' : '<b class="no">✗</b>'}${yonY}`;
  $('rehber').hidden = false;
  // kamera: kabinin arkasından rampaya bakar
  const fx = -Math.sin(Y.b), fz = -Math.cos(Y.b), uz = innerWidth < innerHeight ? 13.5 : 10.5;
  kamYumusak(kamyon.position.x + fx * uz, 6.2 + (innerWidth < innerHeight ? 1.5 : 0), kamyon.position.z + fz * uz, Y.x * 0.6, -0.4, Y.z + 4, dt, 3);
}
function yanastirBitti(oyuncuYanastirdi) {
  $('rehber').hidden = true;
  $('atla').textContent = 'Geç ›';
  if (oyuncuYanastirdi) {
    const Y = G.yn;
    const usta = Y.carp === 0;
    const od = usta ? 25 : 10;
    S.kasa += od; G.kazanc += 0; xpEkle(usta ? 25 : 10);
    G.yanastirOdul = od;
    mesaj(usta ? `<b>Usta şoför!</b> +${od} ₺` : `Yanaştı · +${od} ₺`, '', 2.6);
    ses('good', 0.5); ses('coin', 0.6);
  }
  oyuncu.kok.visible = true;
  oyuncu.kok.position.set(0, 0, -4.2); oyuncu.yon = Math.PI; kamYaw = 0; kamPitch = 0.42;
  kamyon.position.set(0, T_DUR.y, T_DUR.z); kamyon.rotation.y = Math.PI / 2;
  oyunaGec();
  konus(oyuncuYanastirdi ? 'yanasti' : 'basla');
}

/* ---------- 5) öğle arası ---------- */
function ogleKontrol() {
  if (!G || G.asama !== 'bosalt' || G.ogleOldu || G.ogleBekle || G.faz !== 'oyun' || G.bitti) return;
  const b = koliler.filter(k => k.bitti).length;
  if (b < Math.ceil(G.n / 2) || b >= G.n) return;
  if (ayse && ayse.durum !== 'bekle') return;
  G.ogleBekle = true;
  for (const w of calisanlar) w.k.ot = 0;
  mudur.ot = 0; if (ayse) ayse.ot = 0;
  [0, 0.25, 0.5].forEach(t => setTimeout(() => bip(1320, 0.35, 'sine', 0.06), t * 1000));
  konus('ogle');
  mesaj('🍽 <b>Öğle arası!</b> Yemekhaneye git.', '', 3.5);
}
function ogleBasla() {
  G.faz = 'ogle'; G.ogleBekle = false; G.dkH = 750; G.dk = Math.max(G.dk, 750);
  if (elde) birak('yer');
  oyuncu.tasHedef = 0;
  tepsiler.visible = true;
  oturAni(oyuncu, 0);
  for (const w of calisanlar) oturAni(w.k, w.kolt);
  oturAni(mudur, 1); if (ayse) oturAni(ayse, 5);
  const kam = (dt, t) => kamYumusak(MASA.x + 2.9 - t * 0.05, 1.9, MASA.z - 2.2 + t * 0.03, MASA.x - 0.1, 0.9, MASA.z, dt, 1.8);
  const kisi = id => (calisanlar.find(w => w.id === id) || {}).k || mudur;
  const sohbet = SOHBET[(S.gun - 1) % SOHBET.length];
  hikaye('12:30 · ÖĞLE ARASI', 'Pilav, köfte, salata.', 2.6);
  ses('cay', 0.5, 0.8);
  const adim = sohbet.map(([kim, soz]) => ({ bas: () => { const k = kim === 'kemal' ? mudur : kim === 'sen' ? oyuncu : kisi(kim); konus(soz, null, k); if (k === mudur) mudur.konusT = 2.5; }, sure: 2.4 + soz.length * 0.05, g: kam }));
  senaryo([
    { sure: 1.2, g: kam },
    ...adim,
    { bas: () => { konus('Çaylar benden! Sonra işin başına.', null, mudur); tepsiler.visible = false; }, sure: 2.2, g: kam },
    { bas: () => { kalk(oyuncu, 0); oyuncu.yon = Math.PI; oyuncu.oynat('Ic', 0.5); elCay(true); ses('cay', 0.8); }, sure: 3.4, g: (dt, t) => kamYumusak(oyuncu.kok.position.x + 1.2, 1.7, oyuncu.kok.position.z - 1.6, oyuncu.kok.position.x, 1.45, oyuncu.kok.position.z, dt, 2) },
  ], () => ogleSon(), () => {});
}
function elCay(on) {
  if (on) { oyuncu.k.FistR.add(cayBardak); cayBardak.position.set(0.09, 0.02, 0.05); cayBardak.rotation.set(0, 0, Math.PI / 2); cayBardak.scale.setScalar(100); }
  cayBardak.visible = on;
}
function ogleSon() {
  elCay(false); tepsiler.visible = false;
  G.faz = 'oyun'; G.ogleOldu = true;
  ogleBitir();
  oyuncu.oynat('Idle', 0.3);
  cayT = 60; G.say.cay++; xpEkle(10); gorevKontrol();
  pop('☕ Çay enerjisi: 60 sn hız!', oyuncu.kok.position.clone().setY(2.1), 'sari');
  mesaj('☕ Karnın doydu: <b>60 sn hızlısın</b>', '', 3);
  kamYaw = 0; kamPitch = 0.42;
}

/* ---------- 6) öğleden sonra: gişe veya dağıtım ---------- */
function ogledenSonraBasla() {
  if (!G || G.asama !== 'bosalt' || G.bitti) return;
  G.kalan = Math.max(0, Math.round(G.sure));
  const uygun = koliler.filter(k => k.bitti && k.dogru && !k.kirik);
  const gise = S.gun % 2 === 1;
  G.servis = 0;
  if (!uygun.length) { gunSonu(); return; }
  if (gise) {
    G.asama = 'gise'; G.servisN = Math.min(uygun.length, S.gun <= 2 ? 2 : S.gun < 6 ? 3 : 4);
    G.musSira = uygun.sort(() => Math.random() - 0.5).slice(0, G.servisN);
    konus('gise');
    mesaj('Müşteri gelince <b>bilgisayardan</b> sorgula.', '', 4);
    setTimeout(musteriGetir, 2200);
  } else {
    const il = sec(uygun).ilce;
    let liste = uygun.filter(k => k.ilce === il);
    if (liste.length < 3) liste = uygun;
    dagitimHazirla(liste);
  }
  hud();
}
// gişe müşterileri
let aktifMus = null;
function musteriGetir() {
  if (!G || G.asama !== 'gise' || G.bitti) return;
  const koli = G.musSira.shift();
  if (!koli) { setTimeout(() => gunSonu(), 900); return; }
  const k = musteriler[G.servis % musteriler.length];
  if (!k) { gunSonu(); return; }
  k.kok.visible = true; k.blob.visible = S.kalite === 0; k.tasHedef = 0; k.tasW = 0;
  k.kok.position.set(KAPI_X, 0, DZ + 1.6); k.yon = Math.PI;
  aktifMus = { k, koli, durum: 'gel', t: 0, sorgu: false };
  kapiT = 2.5; ses('dusme', 0.2, 0.7);
  ekran2Yaz(null, 'Müşteri geliyor…');
}
function musteriGuncelle(dt) {
  const c = aktifMus; if (!c) return;
  const k = c.k; c.t += dt;
  if (c.durum === 'gel') { if (kisiGit(k, KAPI_X, BANKO.z + 0.72, 1.25, dt)) { c.durum = 'bekle'; c.t = 0; konus('musteri', { no: c.koli.no }, k); ekran2Yaz(null, 'Takip no: ' + c.koli.no + ' — sorgula'); } }
  else if (c.durum === 'bekle' || c.durum === 'al') {
    yonDon(k, Math.PI, dt); k.oynat(c.durum === 'al' ? 'Idle' : (k.a.Bekle && c.t > 8 ? 'Bekle' : 'Idle'), 0.4);
    if (c.durum === 'bekle' && c.t > 40 && !c.sitem) { c.sitem = true; konus('Biraz acelem var da…', null, k); }
    if (c.durum === 'al' && c.koli.tutan === k && !c.koli.tween) { const b = c.koli.body; k.eller(_v3); b.position.set(_v3.x, _v3.y, _v3.z); _q.setFromAxisAngle(UP, k.yon); b.quaternion.set(_q.x, _q.y, _q.z, _q.w); }
  } else if (c.durum === 'git') {
    if (!c.koli.tween) { const b = c.koli.body; k.eller(_v3); b.position.set(_v3.x, _v3.y, _v3.z); _q.setFromAxisAngle(UP, k.yon); b.quaternion.set(_q.x, _q.y, _q.z, _q.w); }
    if (Math.hypot(k.kok.position.x - KAPI_X, k.kok.position.z - DZ) < 1.2) kapiT = 1.2;
    if (kisiGit(k, KAPI_X, DZ + 1.8, 1.3, dt)) {
      k.kok.visible = false; k.blob.visible = false; k.tasHedef = 0;
      const kk = c.koli; scene.remove(kk.mesh); world.removeBody(kk.body); kk.teslim = true; kk.tutan = null;
      aktifMus = null; G.servis++; hud();
      setTimeout(musteriGetir, 1800);
    }
  }
  k.kok.rotation.y = k.yon; k.guncelle(dt);
}
function sorgula() {
  const c = aktifMus; if (!c || c.sorgu) return;
  c.sorgu = true; kilit = 1.3;
  oyuncu.yon = 0; oyuncu.oynat('Calis', 0.3);
  ses('tick', 0.6, 1.4); setTimeout(() => ses('tick', 0.6, 1.7), 300); setTimeout(() => ses('tick', 0.6, 1.2), 600);
  setTimeout(() => {
    ekran2Yaz(c.koli); c.koli.hedef = true;
    mesaj(`Takip ${c.koli.no} → <b style="color:${ILCE[c.koli.ilce].renk}">${ILCE[c.koli.ilce].ad}</b> rafında. Parlayan koliyi getir!`, '', 5);
    oyuncu.oynat('Idle', 0.3);
  }, 1100);
}
function teslimEt() {
  const c = aktifMus, k = elde; if (!c || !k || k !== c.koli) return;
  elde = null; oyuncu.tasHedef = 0; kilit = 0.6;
  tweenBasla(k, new THREE.Vector3(BANKO.x, 1.1 + k.h / 2, BANKO.z), 0.3, 0, null, new THREE.Quaternion());
  k.hedef = false; c.durum = 'al';
  setTimeout(() => {
    c.k.genis = k.w; c.k.derin = k.d; c.k.agir = k.agir; c.k.tasHedef = 1; k.tutan = c.k;
    tweenBasla(k, null, 0.35, 0, c.k);
    const bek = c.t, tip = Math.max(8, Math.round(35 - bek * 0.4));
    G.bahsis = (G.bahsis || 0) + tip; S.kasa += tip; xpEkle(15);
    pop('+' + tip + ' ₺ bahşiş', c.k.kok.position.clone().setY(2.2), 'yesil'); ses('coin', 0.7); ses('kasa', 0.5);
    konus('tesekkur', null, c.k);
    ekran2Yaz(null, 'Teslim edildi ✓');
    setTimeout(() => { if (aktifMus === c) { c.durum = 'git'; kapiT = 0; } }, 1500);
    kaydet(); hud();
  }, 450);
}
// minibüse yükleme → dağıtım
/* ================= v9: uzak dağıtım · minibüsü sen sür · gerçek kargocu iş akışı ================= */
// Şube → sahil yolu → iki uzak mahalle. Her mahalle: iki paralel sokak + üstte birleştiren sokak (döngü).
const VAN_KAPI = { x: 8.6, z: 4.0 };
const YOL_X1 = 960;
const MAHALLE = [{ xa: 152, xb: 216, L: 72 }, { xa: 388, xb: 452, L: 72 }, { xa: 624, xb: 688, L: 72 }, { xa: 864, xb: 928, L: 72 }];
const MAH_AD = [['Moda', 'Göztepe', 'Fenerbahçe', 'Caddebostan'], ['Bebek', 'Etiler', 'Arnavutköy', 'Levent'], ['Balat', 'Sultanahmet', 'Fener', 'Aksaray'], ['Kuzguncuk', 'Çengelköy', 'Beylerbeyi', 'Altunizade'], ['Nişantaşı', 'Mecidiyeköy', 'Teşvikiye', 'Bomonti']];
const SK_AD = [['Lale Sk.', 'Çınar Sk.', 'Park Sk.'], ['Akasya Sk.', 'Menekşe Sk.', 'Bahar Sk.'], ['Leylak Sk.', 'Söğüt Sk.', 'Deniz Sk.'], ['Gül Sk.', 'Ihlamur Sk.', 'Yıldız Sk.']];
// hikâye ilerledikçe açılan mahalleler
const acikMahalle = () => S.gun < 4 ? [0] : S.gun < 7 ? [0, 1] : S.gun < 10 ? [0, 1, 2] : [0, 1, 2, 3];
const AD_M = ['Ahmet Yılmaz', 'Mehmet Kaya', 'Mustafa Demir', 'Hasan Çelik', 'Emre Şahin', 'Burak Aydın', 'Kerem Öztürk', 'Selim Arslan'];
const AD_F = ['Ayşe Koç', 'Elif Yıldız', 'Zeynep Kurt', 'Fatma Özdemir', 'Nur Aksoy', 'Esra Polat', 'Merve Doğan', 'Hülya Erdem'];
const YOLLAR = [], KALDIRIMLI = [], MBINA = [], SURUS_ENGEL = [], DUGUM = [], KENAR = [];
const DEPO_PARK = { x: -4, z: SOKAK_Z - 2.3 }; // dönüşte şube önünde yol kenarı
const RADAR_X = 300;
let vanStop = null, haritaCtx = null;

function birlestirGrup(g, P = 60) { // KOVA'yı P metrelik parçalara bölerek birleştir: görünmeyen parça çizilmez, gölgeye girmez
  for (const [mat, gs] of KOVA) {
    const kova2 = new Map();
    for (const x of gs) { x.computeBoundingBox(); const b = x.boundingBox, k = Math.floor((b.min.x + b.max.x) / 2 / P) + ',' + Math.floor((b.min.z + b.max.z) / 2 / P); if (!kova2.has(k)) kova2.set(k, []); kova2.get(k).push(x); }
    for (const parca of kova2.values()) {
      const m = new THREE.Mesh(mergeGeometries(parca, false), mat);
      m.castShadow = !mat.userData.golgesiz; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
      g.add(m);
    }
    gs.forEach(x => x.dispose());
  }
  KOVA.clear();
}
// bina sırası: O başlangıç (cephe çizgisi), u sokak boyunca, n binadan sokağa doğru
function binaSirasi(Lg, M, O, u, n, uzun, no0, sokak, renkK) {
  const VAR = [['apt1', 8.0], ['apt2', 9.6], ['apt3', 7.2], ['apt4', 7.6]];
  const renk = ['#d9b98f', '#c98f7c', '#b3c2b2', '#e6d6bd', '#bfa6a6', '#a9b8c6', '#d8c07f', '#d3cdc1', '#ece6da'];
  const tente = ['#a8392e', '#2b6a4a', '#2a3d63', '#b2562a'];
  const ry = Math.atan2(-n.x, -n.z), lx = Math.cos(ry), lz = -Math.sin(ry);
  let s = 0.6, i = 0, no = no0;
  while (true) {
    const [ad, w] = VAR[(i * 3 + renkK + (i >> 1)) % 4];
    if (s + w > uzun - 0.4) break;
    const cx = O.x + u.x * (s + w / 2), cz = O.z + u.z * (s + w / 2);
    aptKoy(Lg[ad], cx, cz, ry, renk[(i + renkK) % renk.length], tente[(i + renkK) % 4]);
    const kx = cx + lx * (w / 2 - 1.25), kz = cz + lz * (w / 2 - 1.25);
    // kapı yönü: yerel +x dünyada u ile aynı yönde değilse kapı diğer uçta kalır; sorun değil, kapı noktası gerçek
    MBINA.push({ x: kx, z: kz, nx: n.x, nz: n.z, ux: u.x, uz: u.z, no, sokak, mah: M.i, w });
    s += w + 0.06; i++; no += 2;
  }
  kamDuvar(uzun, 30, O.x + u.x * uzun / 2 - n.x * 0.15, 15, O.z + u.z * uzun / 2 - n.z * 0.15, 0, Math.atan2(n.x, n.z));
}
function mahalleKur(Lg, mi) {
  const M = MAHALLE[mi], Z = SOKAK_Z, z0 = Z + 4, z1 = Z + 4 + M.L, zt = z1 - 3.5;
  M.i = mi; M.zt = zt; M.z1 = z1; M.cx = (M.xa + M.xb) / 2;
  const asfalt = L('#5b5e64', { cast: false, ad: 'asfalt' }), kaldirim = L('#cfcac0', { ad: 'kaldirim' }), bordur = L('#9d988f', { ad: 'bordur' }), cizgi = L('#f2efe8', { cast: false, ad: 'yol_cizgi' });
  const ilk = MBINA.length;
  for (const X of [M.xa, M.xb]) {
    duzlem(asfalt, 7, z1 - 7 - z0, X, 0.004, (z0 + z1 - 7) / 2, -Math.PI / 2, 0);
    for (let i = 0; i < 6; i++) duzlem(cizgi, 0.5, 2.6, X - 2.6 + i * 1.04, 0.008, z0 + 2.2, -Math.PI / 2, 0); // yaya geçidi
    YOLLAR.push([X - 3.5, X + 3.5, Z - 4, z1]); KALDIRIMLI.push([X - 5.9, X + 5.9, Z - 4, z1 + 2.4]);
    DUGUM.push({ x: X, z: Z }, { x: X, z: zt });
  }
  duzlem(asfalt, M.xb - M.xa + 7, 7, M.cx, 0.004, zt, -Math.PI / 2, 0);
  YOLLAR.push([M.xa - 3.5, M.xb + 3.5, z1 - 7, z1]); KALDIRIMLI.push([M.xa - 5.9, M.xb + 5.9, z1 - 9.4, z1 + 2.4]);
  const d = DUGUM.length; // son 4 düğüm: A0 A1 B0 B1
  KENAR.push([d - 4, d - 3], [d - 3, d - 1], [d - 1, d - 2]);
  // kaldırımlar (dış taraf boydan boya, iç taraf blok önü)
  const kald = (x0, x1, za, zb) => { kutu(kaldirim, x1 - x0, 0.14, zb - za, (x0 + x1) / 2, 0.07, (za + zb) / 2); };
  // (ana caddenin kaldırımı z0..z0+2.6 şeridini zaten kaplar)
  kald(M.xa - 6.6, M.xa - 3.5, z0 + 2.6, z1); kald(M.xb + 3.5, M.xb + 6.6, z0 + 2.6, z1);
  kald(M.xa + 3.5, M.xa + 6.6, z0 + 2.6, z1 - 7); kald(M.xb - 6.6, M.xb - 3.5, z0 + 2.6, z1 - 7);
  kald(M.xa + 6.6, M.xb - 6.6, z1 - 10.1, z1 - 7); kald(M.xa - 6.6, M.xb + 6.6, z1, z1 + 3.1);
  // bordür taşları
  for (const [x, za, zb] of [[M.xa - 3.55, z0 + 0.1, z1], [M.xb + 3.55, z0 + 0.1, z1], [M.xa + 3.55, z0 + 0.1, z1 - 7], [M.xb - 3.55, z0 + 0.1, z1 - 7]]) kutu(bordur, 0.2, 0.16, zb - za, x, 0.08, (za + zb) / 2);
  kutu(bordur, M.xb - M.xa + 7, 0.16, 0.2, M.cx, 0.08, z1 + 0.05); kutu(bordur, M.xb - M.xa - 7, 0.16, 0.2, M.cx, 0.08, z1 - 7.05);
  // binalar: dört cephe sırası + üst sıra
  const SK = SK_AD[mi];
  binaSirasi(Lg, M, { x: M.xa - 6.6, z: z0 + 2.9 }, { x: 0, z: 1 }, { x: 1, z: 0 }, z1 + 0.6 - z0, 1, SK[0], mi * 3);
  binaSirasi(Lg, M, { x: M.xa + 6.6, z: z1 - 10.4 }, { x: 0, z: -1 }, { x: -1, z: 0 }, z1 - 10.4 - z0 - 3.4, 2, SK[0], mi * 3 + 1);
  binaSirasi(Lg, M, { x: M.xb - 6.6, z: z0 + 3.4 }, { x: 0, z: 1 }, { x: 1, z: 0 }, z1 - 10.4 - z0 - 3.4, 2, SK[1], mi * 3 + 2);
  binaSirasi(Lg, M, { x: M.xb + 6.6, z: z1 + 2.5 }, { x: 0, z: -1 }, { x: -1, z: 0 }, z1 + 2.5 - z0 - 2.9, 1, SK[1], mi * 3 + 3);
  binaSirasi(Lg, M, { x: M.xa - 6.0, z: z1 + 3.1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, M.xb - M.xa + 12, 1, SK[2], mi * 3 + 4);
  // kapı numaraları: tek atlas
  const ben = MBINA.slice(ilk), NA = 8, NB = Math.ceil(ben.length / NA);
  const atlas = tuval(NA * 96, NB * 48, g => ben.forEach((b, k) => {
    const cx = (k % NA) * 96, cy = Math.floor(k / NA) * 48;
    g.fillStyle = '#1e3566'; g.fillRect(cx, cy, 96, 48); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(cx + 3, cy + 3, 90, 42);
    g.fillStyle = '#fff'; g.font = FONT(900, 30); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('No ' + b.no, cx + 48, cy + 26);
  }));
  const plakaM = new GercekMat({ map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0.35, roughness: 0.5 }); plakaM.userData.yuzey = 'tabela';
  ben.forEach((b, k) => atlasDortgen(plakaM, k, NA, NB, b.x + b.nx * 0.1, 2.78, b.z + b.nz * 0.1, Math.atan2(b.nx, b.nz), 0.6, 0.3));
  // sokak tabelaları (köşelerde)
  const direk = L('#3a3f48');
  for (const [x, z, ad, ry] of [[M.xa - 4.2, z0 + 0.6, SK[0], Math.PI / 2], [M.xb + 4.2, z0 + 0.6, SK[1], -Math.PI / 2], [M.xa - 4.2, z1 + 0.6, SK[2], Math.PI]]) {
    silindir(direk, 0.045, 2.9, x, 1.45, z); SURUS_ENGEL.push([x - 0.1, x + 0.1, z - 0.1, z + 0.1]);
    const t = tabela(BUYUK(ad), '#1f4fa3', 1.3, 0.28, { parla: 0.25 }); t.position.set(x, 2.75, z); t.rotation.y = ry; M.grup.add(t);
  }
  // park etmiş arabalar (yalnız iç sıralar), ağaçlar, lambalar
  const oto = Lg.otoLod.scene, RENK = ['#b8322a', '#2c3e66', '#d9d4c7', '#3a7d5c', '#1b1d22', '#8a8f96', '#e8e4da', '#6b2737'];
  let ri = mi * 3;
  for (const X of [M.xa + 2.45, M.xb - 2.45]) for (let z = z0 + 9; z < z1 - 12; z += 6.2 + ((ri * 7) % 5)) {
    if ((ri++ % 3) === 1) continue;
    oto.position.set(X, 0, z); oto.rotation.y = X < M.cx ? -Math.PI / 2 : Math.PI / 2; oto.updateMatrixWorld(true);
    const r = RENK[ri % RENK.length];
    oto.traverse(c => { if (c.isMesh) kova(c.material.name === 'oto_boya' ? L(r) : lamb(c.material), c.geometry, c.matrixWorld); });
    SURUS_ENGEL.push([X - 1.0, X + 1.0, z - 2.3, z + 2.3]);
  }
  let ai = mi;
  for (let z = z0 + 6; z < z1 - 4; z += 15) for (const x of [M.xa - 5.2, M.xb + 5.2]) agacKoy(ai++ % 2 ? Lg.agac2 : Lg.agac1, x, z, z + x);
  const lamba = L('#fff4c9', { e: 0.6 });
  for (let z = z0 + 13; z < z1 - 8; z += 22) for (const x of [M.xa + 3.9, M.xb - 3.9]) {
    silindir(direk, 0.07, 5.5, x, 2.75, z); const yx = x < M.cx ? 0.45 : -0.45; SURUS_ENGEL.push([x - 0.12, x + 0.12, z - 0.12, z + 0.12]);
    kutu(direk, 0.9, 0.08, 0.12, x - yx, 5.45, z); kutu(lamba, 0.5, 0.05, 0.2, x - yx * 1.9, 5.38, z);
  }
}
function anaYolKur(Lg) {
  const Z = SOKAK_Z;
  const asfalt = L('#5b5e64', { cast: false, ad: 'asfalt' }), kaldirim = L('#cfcac0', { ad: 'kaldirim' }), bordur = L('#9d988f', { ad: 'bordur' }), cizgi = L('#f2efe8', { cast: false, ad: 'yol_cizgi' });
  const x0 = 50, x1 = YOL_X1 + 4, w = x1 - x0, cx = (x0 + x1) / 2;
  duzlem(asfalt, w, 8, cx, 0.002, Z, -Math.PI / 2, 0);
  for (let x = x0 + 2; x < x1; x += 6) duzlem(cizgi, 2.6, 0.14, x, 0.006, Z, -Math.PI / 2, 0);
  // kuzey kaldırımı (sokak ağızları açık)
  const agiz = MAHALLE.flatMap(M => [M.xa, M.xb]).sort((a, b) => a - b);
  let k0 = 46;
  for (const X of [...agiz, x1 + 3.5]) { if (X - 3.5 > k0) { kutu(kaldirim, X - 3.5 - k0, 0.14, 2.6, (k0 + X - 3.5) / 2, 0.07, Z + 5.3); kutu(bordur, X - 3.5 - k0, 0.16, 0.2, (k0 + X - 3.5) / 2, 0.08, Z + 4.05); } k0 = X + 3.5; }
  // kuzey: park ve çim (mahalleler arası)
  duzlem(L('#b3ad9f', { cast: false, ad: 'apt_zemin' }), x1 - 46 + 20, 150, (x1 + 46 + 20) / 2, 0.0, Z + 6.6 + 75, -Math.PI / 2, 0);
  const cim = L('#6d8a45', { cast: false });
  for (const [a, b] of MAHALLE.map((M, i) => [i ? MAHALLE[i - 1].xb + 6.6 : 46, M.xa - 6.6])) {
    duzlem(cim, b - a, 60, (a + b) / 2, 0.02, Z + 36.6, -Math.PI / 2, 0);
    let i = 0;
    for (let x = a + (a > 50 ? 14 : 5); x < b - 14; x += 17) agacKoy(i++ % 2 ? Lg.agac1 : Lg.agac2, x, Z + 9 + ((x * 13) % 7), x * 3);
    for (let x = a + 14; x < b - 10; x += 34) { kutu(L('#7a5a3a'), 1.8, 0.08, 0.45, x, 0.45, Z + 7.2); kutu(L('#3a3f48'), 1.8, 0.45, 0.06, x, 0.65, Z + 7.45); }
  }
  // güney: sahil (kordon, korkuluk, deniz)
  kutu(kaldirim, w + 4, 0.14, 3.0, cx - 2, 0.07, Z - 5.5); kutu(bordur, w + 4, 0.16, 0.2, cx - 2, 0.08, Z - 4.05);
  kutu(L('#8f8a80', { ad: 'bordur' }), w + 4, 1.6, 0.5, cx - 2, -0.72, Z - 7.2);
  const korkuluk = L('#2f3a45');
  kutu(korkuluk, w + 4, 0.06, 0.06, cx - 2, 1.0, Z - 6.85); kutu(korkuluk, w + 4, 0.04, 0.04, cx - 2, 0.55, Z - 6.85);
  for (let x = x0 - 3; x < x1; x += 2.5) kutu(korkuluk, 0.05, 1.0, 0.05, x, 0.5, Z - 6.85);
  const deniz = new GercekMat({ color: '#1b4656', roughness: 0.07, metalness: 0.0 }); deniz.userData.yuzey = 'yok'; deniz.userData.golgesiz = 1;
  duzlem(deniz, 1240, 420, 47 + 620, -0.75, Z - 7.4 - 210, -Math.PI / 2, 0);
  kutu(L('#8f8a80', { ad: 'bordur' }), 0.5, 1.6, 140, 47, -0.72, Z - 7.4 - 70);
  // lambalar
  const direk = L('#3a3f48'), lamba = L('#fff4c9', { e: 0.6 });
  for (let x = x0 + 6; x < x1; x += 28) for (const [z, s] of [[Z - 4.4, -1], [Z + 4.4, 1]]) {
    if (agiz.some(X => Math.abs(X - x) < 6)) continue;
    silindir(direk, 0.07, 6, x, 3, z); SURUS_ENGEL.push([x - 0.12, x + 0.12, z - 0.12, z + 0.12]); kutu(direk, 0.12, 0.08, 1.1, x, 5.95, z - s * 0.5); kutu(lamba, 0.2, 0.05, 0.5, x, 5.88, z - s * 0.95);
  }
  // mahalle yön tabelaları (yazısı günün ilçesine göre değişir) + radar levhası
  for (const M of MAHALLE) {
    silindir(direk, 0.08, 4.6, M.xa - 22, 2.3, Z + 5.2); SURUS_ENGEL.push([M.xa - 22.15, M.xa - 21.85, Z + 5.05, Z + 5.35]);
    M.yonM = tabela(' ', '#1f4fa3', 3.0, 0.85); M.yonM.position.set(M.xa - 22.1, 4.2, Z + 5.2); M.yonM.rotation.y = -Math.PI / 2;
  }
  silindir(direk, 0.06, 2.8, RADAR_X - 30, 1.4, Z + 4.5); SURUS_ENGEL.push([RADAR_X - 30.12, RADAR_X - 29.88, Z + 4.38, Z + 4.62]);
  const rd = tabela('RADAR 50', '#ffffff', 1.1, 0.5, { yazi: '#c0392b', kenar: '#c0392b', parla: 0.2 }); rd.position.set(RADAR_X - 30, 2.75, Z + 4.45); rd.rotation.y = -Math.PI / 2;
  YOLLAR.push([-96, YOL_X1, Z - 4, Z + 4], [-13, 13, DZ - 0.1, Z]);
  KALDIRIMLI.push([-96, 50, Z - 5.6, Z + 6.2], [44, YOL_X1, Z - 6.5, Z + 6.2], [-13, 13, DZ - 0.1, Z]);
}
function haritaKur(Lg) {
  for (const M of MAHALLE) M.grup = new THREE.Group();
  anaYolKur(Lg);
  const ana = new THREE.Group(); ana.name = 'harita'; scene.add(ana); birlestirGrup(ana);
  MAHALLE.forEach((M, i) => { mahalleKur(Lg, i); scene.add(M.grup); birlestirGrup(M.grup); });
  // ana yol düğümleri: batı ucu, mahalle ağızları, doğu ucu
  const ana0 = DUGUM.length; DUGUM.push({ x: -96, z: SOKAK_Z }, { x: YOL_X1, z: SOKAK_Z });
  const anaD = DUGUM.map((d, i) => i).filter(i => Math.abs(DUGUM[i].z - SOKAK_Z) < 0.01).sort((a, b) => DUGUM[a].x - DUGUM[b].x);
  for (let i = 1; i < anaD.length; i++) KENAR.push([anaD[i - 1], anaD[i]]);
  // dağıtım minibüsü: fren lambası ayrı malzeme (dörtlüler ve fren için)
  van.traverse(c => { if (c.isMesh && c.material.name === 'stop') { if (!vanStop) { vanStop = c.material.clone(); vanStop.userData.bizim = 1; vanStop.color.set('#6e0a08'); vanStop.emissive.set('#ff2410'); } c.material = vanStop; } });
  haritaCtx = $('harita').getContext('2d');
  // fazla trafik: sahil yolunda da araç olsun
  const kl = (g, renk) => trafikArac(Lg, g, renk);
  for (const [g, r, yon, x] of [[Lg.otomobil, '#8a8f96', -1, 120], [Lg.taksi, null, 1, 170], [Lg.otomobil, '#1b1d22', -1, 250], [Lg.otomobil, '#6b2737', 1, 300], [Lg.taksi, null, -1, 380], [Lg.otomobil, '#d9d4c7', 1, 430], [Lg.otomobil, '#3a7d5c', -1, 560], [Lg.taksi, null, 1, 640], [Lg.otomobil, '#2c5d8a', -1, 760], [Lg.otomobil, '#b8322a', 1, 880]]) {
    const m = kl(g, r), z = yon < 0 ? SOKAK_Z - 1.4 : SOKAK_Z + 1.5;
    m.position.set(x, 0, z); m.rotation.y = yon < 0 ? Math.PI : 0;
    TRAFIK.push({ m, yon, z, v: 7, vMax: 8 + Math.random() * 3, korna: 0 });
  }
}

/* ---------- yol bulma (GPS) ---------- */
function kenarBul(x, z) {
  let en = null, ed = 1e9;
  KENAR.forEach(([a, b], k) => {
    const A = DUGUM[a], B = DUGUM[b], dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz;
    const t = clamp(((x - A.x) * dx + (z - A.z) * dz) / L2, 0, 1), px = A.x + dx * t, pz = A.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < ed) { ed = d; en = { k, a, b, x: px, z: pz }; }
  });
  return en;
}
function rotaBul(ax, az, bx, bz, h = null) { // h: aracın yönü (arkada kalan düğüme gitmek = U dönüşü, cezalı)
  const ea = kenarBul(ax, az), eb = kenarBul(bx, bz);
  if (ea.k === eb.k) return [[ax, az], [bx, bz]];
  const n = DUGUM.length, dist = new Array(n).fill(1e9), onceki = new Array(n).fill(-1), bitti = new Array(n).fill(false);
  const uz = (i, x, z) => Math.hypot(DUGUM[i].x - x, DUGUM[i].z - z);
  dist[ea.a] = uz(ea.a, ea.x, ea.z); dist[ea.b] = uz(ea.b, ea.x, ea.z);
  if (h !== null) for (const i of [ea.a, ea.b]) { const dx = DUGUM[i].x - ax, dz = DUGUM[i].z - az; if (dx * Math.cos(h) - dz * Math.sin(h) < 0 && Math.hypot(dx, dz) > 6) dist[i] += 90; }
  for (let it = 0; it < n; it++) {
    let u = -1; for (let i = 0; i < n; i++) if (!bitti[i] && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] >= 1e9) break; bitti[u] = true;
    for (const [a, b] of KENAR) { const v = a === u ? b : b === u ? a : -1; if (v < 0) continue; const d = dist[u] + uz(v, DUGUM[u].x, DUGUM[u].z); if (d < dist[v]) { dist[v] = d; onceki[v] = u; } }
  }
  let son = dist[eb.a] + uz(eb.a, eb.x, eb.z) < dist[eb.b] + uz(eb.b, eb.x, eb.z) ? eb.a : eb.b;
  const yol = []; for (let i = son; i >= 0; i = onceki[i]) yol.unshift([DUGUM[i].x, DUGUM[i].z]);
  return [[ax, az], ...yol, [eb.x, eb.z], [bx, bz]].filter((p, i, A) => i === 0 || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 0.5);
}
const rotaUzun = r => r.reduce((s, p, i) => i ? s + Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) : 0, 0);

/* ---------- günün rotası ---------- */
function durakPlan(n) {
  const mah = MAH_AD[G.yukIlce] || MAH_AD[0];
  const sec2 = (mi, adet) => {
    const aday = MBINA.filter(b => b.mah === mi).sort(() => Math.random() - 0.5), al = [];
    for (const b of aday) if (al.length < adet && al.every(x => Math.hypot(x.x - b.x, x.z - b.z) > 14)) al.push(b);
    return al;
  };
  const acik = acikMahalle(), en = acik[acik.length - 1];
  const ikili = acik.length === 1 ? [0, 0] : [acik[Math.floor(Math.random() * (acik.length - 1))], en]; // en yeni mahalle + öncekilerden biri
  const yakinN = Math.ceil(n / 2), secilen = ikili[0] === ikili[1] ? sec2(ikili[0], n) : [...sec2(ikili[0], yakinN), ...sec2(ikili[1], n - yakinN)];
  // en yakın komşu sırası (şubeden başlayarak)
  const sira = []; let px = DEPO_PARK.x, pz = DEPO_PARK.z;
  while (secilen.length) { let bi = 0, bd = 1e9; secilen.forEach((b, i) => { const d = rotaUzun(rotaBul(px, pz, b.x, b.z)); if (d < bd) { bd = d; bi = i; } }); const b = secilen.splice(bi, 1)[0]; sira.push(b); px = b.x; pz = b.z; }
  const kullanilan = new Set();
  const oz = (GUN_HIKAYE[S.gun] || {}).durak;
  const liste = sira.map((b, i) => {
    const mus = musteriler.length ? musteriler[i % musteriler.length] : null;
    const havuz = mus && mus.cins === 'f' ? AD_F : AD_M;
    let ad = sec(havuz); while (kullanilan.has(ad)) ad = sec(havuz); kullanilan.add(ad);
    const yok = S.gun > 2 ? Math.random() < 0.3 : i === sira.length - 1 && S.gun === 2;
    const odeme = (i === 0 && S.gun === 2) || Math.random() < 0.35 ? Math.round(rnd(9, 69)) * 10 - 1 : 0;
    return { b, mus, ad, mahAd: mah[b.mah], durum: yok ? 'yok' : 'evde', tel: Math.random() < 0.6 && !odeme ? 'komsu' : 'acmadi', odeme, kod: String(1000 + Math.floor(Math.random() * 9000)), sonuc: null };
  });
  if (oz && liste.length) { // hikâyenin özel teslimatı: rotanın son durağı
    const d = oz.tip === 'acil' ? liste[0] : liste[liste.length - 1]; // acil koli ilk durak
    Object.assign(d, { ad: oz.ad, ozel: oz, durum: 'evde', odeme: 0 });
    if (oz.cins && d.mus && d.mus.cins !== oz.cins) { const m = musteriler.find(x => x.cins === oz.cins); if (m) d.mus = m; }
  }
  return liste;
}
/* kendi rekorunla yarış: aynı durak sayısı ve bölümde en hızlı dağıtımın ara süreleri */
const rekorAnahtar = () => `${G.duraklar.length}-${bolumNo(S.gun)}`;
const rekorAl = () => (S.rekorDag || {})[rekorAnahtar()];
const dkS = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function araKaydet() {
  G.ara = G.ara || []; G.ara.push(G.dagT);
  const r = rekorAl(), i = G.ara.length - 1;
  if (r && r.ara[i] != null) {
    const f = G.dagT - r.ara[i];
    setTimeout(() => pop(f <= 0 ? `🏁 Rekorundan ${dkS(-f)} öndesin` : `🏁 Rekorunun ${dkS(f)} gerisindesin`, oyuncu.kok.position.clone().setY(3.1), f <= 0 ? 'yesil' : 'sari'), 1300);
  }
}
function rekorSonuc() { // devir teslimde: tümü teslim edildiyse rekoru karşılaştır
  const D = G.duraklar, ara = G.ara || [];
  if (ara.length !== D.length) return '';
  const top = ara[ara.length - 1], r = rekorAl();
  if (!r || top < r.top) {
    S.rekorDag = S.rekorDag || {}; S.rekorDag[rekorAnahtar()] = { top, ara: ara.slice() }; kaydet();
    if (r) { ses('win', 0.6); return `<div class="rekor">🏆 Yeni rekor! <b>${dkS(top)}</b> <small>(eski ${dkS(r.top)})</small></div>`; }
    return `<div class="rekor">🏁 İlk rekorun: <b>${dkS(top)}</b> <small>Bir dahakine bunu geç!</small></div>`;
  }
  return `<div class="rekor gri">⏱ Bugün ${dkS(top)} · rekorun <b>${dkS(r.top)}</b> <small>(${dkS(top - r.top)} geride)</small></div>`;
}
const adresYaz = d => `${d.mahAd} Mah., ${d.b.sokak} No ${d.b.no}`;
function zimmetHTML() {
  return `<h2>📟 El terminali · Zimmet</h2><p class="kucuk">Bu koliler artık senin sorumluluğunda. Rota sırası:</p>
  <div class="satirlar">${G.duraklar.map((d, i) => `<div><span><b>${i + 1}.</b> ${d.ad}<br><small>${adresYaz(d)}</small></span><b>${d.ozel ? (d.ozel.tip === 'acil' ? '⏱ Acil' : d.ozel.tip === 'kirilacak' ? '⚠ Kırılacak' : '⭐ Özel') : d.odeme ? '💵 ' + d.odeme + ' ₺' : '✓ Ödendi'}</b></div>`).join('')}</div>
  <p class="kucuk">Kurala uy: <b>son durağın kolisi en dibe</b>. Yani ters sırayla yükle (${G.duraklar.length} → 1). Kapıda koli aramazsın.</p>
  <button class="btn" id="kDevam">Zimmeti onayla</button>`;
}
function secim(html, secenekler, esit = false) {
  const k = $('kart');
  k.innerHTML = '<div class="kutu">' + html + secenekler.map((s, i) => `<button class="btn${i || esit ? ' ikinci' : ''}" id="sc${i}" style="margin-top:8px">${s.ad}</button>`).join('') + '</div>';
  k.hidden = false; durdu = true;
  secenekler.forEach((s, i) => { $('sc' + i).onclick = () => { k.hidden = true; durdu = false; bip(600, 0.06); s.f(); }; });
}

/* ---------- yükleme (şubede) ---------- */
function dagitimHazirla(liste) {
  G.asama = 'yukle';
  G.servisN = Math.min(liste.length, S.gun <= 2 ? 3 : S.gun < 6 ? 4 : 5);
  G.yukListe = liste.slice(0, G.servisN);
  G.yukIlce = G.yukListe[0].ilce;
  G.duraklar = durakPlan(G.servisN);
  G.yukListe.forEach((k, i) => { k.hedef = true; k.durak = i; });
  G.yuklenen = 0; G.sirasiz = 0; G.hasar = 0; G.tahsilat = 0; G.iade = 0; G.ceza = 0; G.teslimPrim = 0; G.km = 0; G.dagT = 0; G.ozelOdul = 0; G.ara = []; G.ekspresCeza = 0;
  konus('dagitim', { n: G.servisN });
  kart(zimmetHTML(), () => ekspresSor(() => mesaj(`Önce <b>${G.servisN}. durağın</b> kolisini yükle. Parlayan koliyi al.`, '', 4)));
}
/* risk ve ödül: isteğe bağlı ekspres koli (hikâye teslimatı olmayan günlerde, 3. günden sonra) */
const EKSPRES_SURE = 420;
function ekspresSor(sonra) {
  const D = G.duraklar, d = D[0];
  if (S.gun < 3 || !d || D.some(x => x.ozel) || /[?&]ekspressiz/.test(location.search) || (!/[?&]ekspres/.test(location.search) && Math.random() > 0.45)) return sonra();
  const odul = Math.min(180, 90 + S.gun * 8), ceza = 30;
  secim(`<h2>⚡ Ekspres koli</h2><p>Kemal Abi: <i>“${d.ad} kolisini acil bekliyor. Alırsan <b>ilk durak</b> o olur ve <b>${EKSPRES_SURE / 60} dakikada</b> teslim etmen lazım.”</i></p>
   <div class="satirlar"><div><span>Zamanında teslim</span><b class="ok">+${odul} ₺ ekspres primi</b></div><div><span>Geç kalırsan</span><b class="no">prim yok, −${ceza} ₺</b></div><div><span>Almazsan</span><b>normal gün, risk yok</b></div></div>`, [
    { ad: '⚡ Ekspresi al', f: () => { Object.assign(d, { durum: 'evde', odeme: 0, ozel: { tip: 'acil', ekspres: true, sure: EKSPRES_SURE, odul, ceza, kapi: 'Ekspres koli bu mu? Çok beklemiştim!', tesekkur: 'Tam zamanında, harikasınız! Bir dahaki ekspresi de sizden isterim.', gec: 'Ekspres diye ödedim ama geç geldi… Neyse, teşekkürler.' } }); mesaj('⚡ Ekspres koli ilk durak: <b>7 dk</b> sayaç minibüs yola çıkınca işler.', 'iyi', 3.5); setTimeout(sonra, 3600); } },
    { ad: 'Hayır, normal rota', f: sonra },
  ], true);
}
const siradaki = () => G.yukListe.filter(k => k.hedef && !k.teslim && !k.tween).sort((a, b) => b.durak - a.durak)[0];
function minibuseYukle() {
  const k = elde; if (!k) return;
  const bek = siradaki();
  if (bek && bek !== k && k.durak < bek.durak) { G.sirasiz++; mesaj(`Sıra karıştı: <b>${k.durak + 1}. durak</b> kolisi öne geldi. Kapıda arayacaksın.`, 'kotu', 3); ses('lose', 0.25); }
  elde = null; oyuncu.tasHedef = 0; kilit = 0.5; k.hedef = false;
  tarayiciFlas = 0.3; bip(1900, 0.05, 'square', 0.04);
  tweenBasla(k, new THREE.Vector3(8.6, 1.0, 5.0), 0.3, 0, null, new THREE.Quaternion());
  setTimeout(() => { scene.remove(k.mesh); world.removeBody(k.body); k.teslim = true; }, 360);
  G.yuklenen++; ses('dusme', 0.4, 0.9);
  pop(`📟 ${k.durak + 1}. durak · ${G.yuklenen}/${G.servisN}`, new THREE.Vector3(8.6, 2.2, 4.4), 'sari');
  if (G.yuklenen >= G.servisN) setTimeout(dagitimBasla, 900);
}

/* ---------- sürüş ---------- */
const SV = { x: 0, z: 0, h: 0, v: 0, d: 0, kh: 0, fren: 0, dort: false, carpT: 0, radar: false };
const VMAX = 15.3, VGERI = 4.2;
function dagitimBasla() {
  G.faz = 'surus'; G.asama = 'dagit'; G.servis = 0; G.durak = 0; G.donus = false;
  perde(true);
  setTimeout(() => {
    oyuncu.kok.visible = false; elde = null;
    SV.x = -6; SV.z = SOKAK_Z + 2.0; SV.h = 0; // şube önünde, doğuya giden şeritte SV.v = 0; SV.d = 0; SV.kh = 0; SV.dort = false; SV.radar = false;
    vanYerlestir(); van.visible = true;
    kamYumusak(SV.x - 8, 3.6, SV.z, SV.x + 4, 1.2, SV.z, 0);
    setTimeout(() => perde(false), 120);
    hikaye('15:30 · DAĞITIM', `${G.duraklar.length} adres · ${G.duraklar[0].mahAd} ve ${G.duraklar[G.duraklar.length - 1].mahAd}`, 3.2);
    setTimeout(() => G.faz === 'surus' && mesaj(MOBIL ? 'Sol parmak: <b>yukarı = gaz</b>, aşağı = fren/geri, sağ-sol = direksiyon' : '<b>W</b> gaz · <b>S</b> fren/geri · <b>A D</b> direksiyon · <b>E</b> park et', '', 6), 1800);
    yonTabelaYaz(); motor(true);
  }, 650);
}
function yonTabelaYaz() {
  const mah = MAH_AD[G.yukIlce] || MAH_AD[0];
  MAHALLE.forEach((M, i) => { const e = M.yonM.material; M.yonM.material = tabelaMat('↱ ' + mah[i], '#1f4fa3', 3.0, 0.85, { alt: ILCE[G.yukIlce].ad + ' · ' + (M.xa / 1000).toFixed(1).replace('.', ',') + ' km', kenar: '#ffffff', parla: 0.3 }); if (e.map) e.map.dispose(); e.dispose(); });
}
function vanYerlestir() { van.position.set(SV.x, 0, SV.z); van.rotation.y = SV.h; }
function surusHedef() {
  if (G.donus) return { x: DEPO_PARK.x, z: DEPO_PARK.z, ad: firmaAd() + ' şubesi' };
  const d = G.duraklar[G.durak], b = d.b;
  const hx = d.komsu ? d.komsu.x : b.x, hz = d.komsu ? d.komsu.z : b.z;
  return { x: hx + b.nx * 6.3, z: hz + b.nz * 6.3, ad: adresYaz(d) };
}
function daireIcinde(x, z, r, liste = KALDIRIMLI) { // minibüsü 3 daireyle temsil et
  for (const R of liste) if (x > R[0] + r && x < R[1] - r && z > R[2] + r && z < R[3] - r) return true;
  return false;
}
function kaldirimda(x, z, h) { const fx = Math.cos(h), fz = -Math.sin(h); for (const o of [-1.55, 0, 1.55]) if (!daireIcinde(x + fx * o, z + fz * o, 0.6, YOLLAR)) return true; return false; }
const _carp = (cx, cz, r, R) => { const dx = Math.max(R[0] - cx, 0, cx - R[1]), dz = Math.max(R[2] - cz, 0, cz - R[3]); return dx * dx + dz * dz < r * r; };
function vanSerbest(x, z, h) {
  const fx = Math.cos(h), fz = -Math.sin(h);
  for (const o of [-1.55, 0, 1.55]) {
    const cx = x + fx * o, cz = z + fz * o, r = 0.98;
    if (!daireIcinde(cx, cz, r)) return 'yol';
    for (const R of SURUS_ENGEL) if (_carp(cx, cz, r, R)) return 'arac';
    for (const R of SOKAK_ENGEL) if (_carp(cx, cz, r, R)) return 'direk';
    for (const c of TRAFIK) if (c.m.visible) { const p = c.m.position; if (_carp(cx, cz, r, [p.x - 2.25, p.x + 2.25, p.z - 0.95, p.z + 0.95])) return 'trafik'; }
    if (araba && araba.visible) { const p = araba.position; if (_carp(cx, cz, r, [p.x - 2.25, p.x + 2.25, p.z - 0.95, p.z + 0.95])) return 'arac'; }
    for (const y of YAYA) if (y.k.kok.visible && Math.hypot(y.k.kok.position.x - cx, y.k.kok.position.z - cz) < r + 0.35) return 'yaya';
  }
  return null;
}
function surusGuncelle(dt) {
  G.dagT = (G.dagT || 0) + dt;
  let ix = joy.x, iy = joy.y;
  if (tus.KeyW || tus.ArrowUp) iy -= 1; if (tus.KeyS || tus.ArrowDown) iy += 1;
  if (tus.KeyA || tus.ArrowLeft) ix -= 1; if (tus.KeyD || tus.ArrowRight) ix += 1;
  ix = clamp(ix, -1, 1); iy = clamp(iy, -1, 1);
  const gaz = SV.dort ? 0 : -iy;
  let a;
  if (gaz > 0.05) a = SV.v < -0.2 ? 10 * gaz : 4.6 * gaz * (1 - SV.v / VMAX);
  else if (gaz < -0.05) a = SV.v > 0.2 ? 10 * gaz : 3.2 * gaz * (1 + SV.v / VGERI);
  else a = -Math.sign(SV.v) * Math.min(Math.abs(SV.v) / Math.max(dt, 1e-3), 1.4);
  SV.fren = (gaz < -0.05 && SV.v > 0.2) || (gaz > 0.05 && SV.v < -0.2) ? 1 : 0;
  SV.v = clamp(SV.v + a * dt, -VGERI, VMAX);
  SV.d += (ix - SV.d) * Math.min(1, dt * 5);
  const maxS = 0.72 / (1 + SV.v * SV.v / 140);
  const nh = SV.h - SV.v * Math.tan(maxS * SV.d) / 2.9 * dt;
  const nx = SV.x + Math.cos(nh) * SV.v * dt, nz = SV.z - Math.sin(nh) * SV.v * dt;
  // zaten sıkıştıysa (ör. trafik aracı üstüne geldiyse) yavaşça kurtulmasına izin ver; bina içine giremez
  const simdi = vanSerbest(SV.x, SV.z, SV.h);
  let c;
  if (simdi) { c = daireIcinde(nx, nz, 0.3) ? null : 'yol'; if (!c) SV.v = clamp(SV.v, -2, 2); }
  else c = vanSerbest(nx, nz, nh);
  if (!c) {
    G.km += Math.hypot(nx - SV.x, nz - SV.z); SV.x = nx; SV.z = nz; SV.h = nh;
    const kd = kaldirimda(SV.x, SV.z, SV.h); // kaldırıma çıktı: sarsıl, yavaşla
    if (kd && !SV.kald) { sarsinti = Math.max(sarsinti, 0.08 + Math.abs(SV.v) * 0.012); ses('dusme', 0.25, 0.55); }
    if (kd && Math.abs(SV.v) > 3) SV.v *= 1 - Math.min(1, dt * 3);
    SV.kald = kd;
  }
  else {
    const hiz = Math.abs(SV.v);
    if (!vanSerbest(SV.x, SV.z, nh)) SV.h = nh;
    SV.v = -SV.v * 0.25;
    if (hiz > 1.5 && SV.carpT <= 0) {
      SV.carpT = 0.6; sarsinti = Math.min(0.35, hiz * 0.03); ses('hit', Math.min(1, 0.3 + hiz * 0.06), 0.6);
      if (hiz > 4.5) {
        const zarar = Math.round(hiz * (c === 'trafik' ? 8 : 4));
        G.hasar += zarar; mesaj(`${c === 'trafik' || c === 'arac' ? 'Araca' : c === 'yol' ? 'Binaya' : c === 'yaya' ? 'Yayaya' : 'Direğe'} çarptın! Hasar <b>−${zarar} ₺</b>`, 'kotu', 2.4); ses('lose', 0.3);
        if (c === 'trafik') ses('korna', 0.6);
      }
    }
  }
  if (SV.carpT > 0) SV.carpT -= dt;
  vanYerlestir();
  // radar: 50 km/h üstü ceza
  if (!SV.radar && Math.abs(SV.x - RADAR_X) < 3 && Math.abs(SV.z - SOKAK_Z) < 5) {
    SV.radar = true;
    if (Math.abs(SV.v) * 3.6 > 52) { const c2 = 60; G.ceza += c2; mesaj(`📸 Radar! ${Math.round(Math.abs(SV.v) * 3.6)} km/s · Ceza <b>−${c2} ₺</b>`, 'kotu', 3); ses('lose', 0.4); flas(); }
  } else if (Math.abs(SV.x - RADAR_X) > 10) SV.radar = false;
  // fren / dörtlü lambaları
  if (vanStop) vanStop.emissiveIntensity = SV.dort ? (performance.now() % 800 < 400 ? 2.2 : 0.1) : SV.fren ? 2.4 : 0.55;
  motor(true, SV.v, gaz);
  // hedef, GPS
  const H = surusHedef(), rota = rotaBul(SV.x, SV.z, H.x, H.z, SV.v < -0.5 ? null : SV.h), kalan = rotaUzun(rota);
  const parkta = Math.hypot(SV.x - H.x, SV.z - H.z) < 6.5;
  eylem = parkta && Math.abs(SV.v) < 1.2 ? (G.donus ? { t: 'parkSube', ad: 'Şubeye park et', ikon: 'minibus', renk: P.tur } : { t: 'park', ad: 'Park et · dörtlüleri yak', ikon: 'minibus', renk: P.tur }) : null;
  eylemArayuz();
  let yon = '';
  const p2i = rota.findIndex((p, i) => i > 1 && Math.hypot(p[0] - rota[1][0], p[1] - rota[1][1]) > 4);
  if (p2i > 0 && Math.hypot(rota[1][0] - SV.x, rota[1][1] - SV.z) > 2) {
    const p0 = rota[0], p1 = rota[1], p2 = rota[p2i], ax = p1[0] - p0[0], az = p1[1] - p0[1], bx = p2[0] - p1[0], bz = p2[1] - p1[1];
    const cr = (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) + 1e-6), m = Math.hypot(ax, az);
    yon = Math.abs(cr) < 0.3 ? '' : (m < 14 ? 'Şimdi ' : Math.round(m / 10) * 10 + ' m sonra ') + (cr > 0 ? 'sağa dön ↱' : 'sola dön ↰');
  } else if (rota.length > 1 && !parkta) {
    const fx = Math.cos(SV.h), fz = -Math.sin(SV.h), hx = H.x - SV.x, hz = H.z - SV.z;
    yon = (fx * hz - fz * hx > 0 ? 'Hedef sağda' : 'Hedef solda') + (Math.abs(SV.v) > 6 ? ' · yavaşla' : '');
  } else if (parkta) yon = Math.abs(SV.v) < 1.2 ? 'Buraya park et' : '<b class="no">Dur, park et</b>';
  const kmh = Math.round(Math.abs(SV.v) * 3.6);
  const acil = G.duraklar.find(d => d.ozel && d.ozel.tip === 'acil' && !d.sonuc);
  const kalanS = acil ? Math.max(0, Math.ceil(acil.ozel.sure - G.dagT)) : 0;
  const rk = rekorAl(), ri = (G.ara || []).length; let rs = '';
  if (rk && !G.donus && rk.ara[ri] != null) { const f = Math.round(rk.ara[ri] - G.dagT); rs = f >= 0 ? ` · 🏁 <b>${dkS(f)}</b>` : ` · 🏁 <b class="no">+${dkS(-f)}</b>`; }
  const no = (G.donus ? '↩ Şubeye dönüş' : `📍 ${G.durak + 1}/${G.duraklar.length} · ${H.ad}`) + rs + (acil ? ` · <b class="${kalanS < 60 ? 'no' : ''}">⏱ ${Math.floor(kalanS / 60)}:${String(kalanS % 60).padStart(2, '0')}</b>` : '');
  const r = `${no}<br>${yon || 'Düz devam'} · <b>${kalan < 1000 ? Math.round(kalan / 10) * 10 + ' m' : (kalan / 1000).toFixed(1) + ' km'}</b> · <b class="${kmh > 50 ? 'no' : ''}">${kmh} km/s</b>`;
  if ($('rehber').dataset.r !== r) { $('rehber').innerHTML = r; $('rehber').dataset.r = r; }
  $('rehber').hidden = false;
  // yer işareti
  halka.visible = okIsaret.visible = true;
  halka.position.set(H.x, 0.03, H.z); const s = 4.2 + Math.sin(performance.now() / 200) * 0.25; halka.scale.set(s, s, s);
  halka.material.color.set(P.tur); okIsaret.material.color.set(P.tur);
  okIsaret.position.set(H.x, 3.4 + Math.sin(performance.now() / 330) * 0.25, H.z); okIsaret.scale.setScalar(3); okIsaret.rotation.y += dt * 2;
  haritaCiz(rota, H);
  // kamera: arkadan takip, hızla genişleyen görüş, hafif sarsıntı ve viraja yatma
  let kd = SV.h - SV.kh; kd = Math.atan2(Math.sin(kd), Math.cos(kd)); SV.kh += kd * Math.min(1, dt * 2.6);
  const dik = innerWidth < innerHeight, uz = dik ? 9.4 : 7.4, yk = dik ? 4.3 : 3.3;
  const bx = SV.x - Math.cos(SV.kh) * uz, bz = SV.z + Math.sin(SV.kh) * uz;
  tmp.set(SV.x, 1.6, SV.z); yonV.set(bx - SV.x, yk - 1.6, bz - SV.z); const ul = yonV.length(); yonV.normalize();
  ray.set(tmp, yonV); ray.far = ul; const hit = ray.intersectObjects(kamEngel, false)[0];
  const m = hit ? Math.max(2.5, hit.distance - 0.4) : ul;
  kamHedef.copy(tmp).addScaledVector(yonV, m);
  cam.position.lerp(kamHedef, Math.min(1, dt * 5));
  const v01 = Math.min(1, Math.abs(SV.v) / VMAX);
  if (v01 > 0.25) { const t = performance.now() / 1000; cam.position.y += Math.sin(t * 23) * 0.012 * v01; cam.position.x += Math.sin(t * 17.3) * 0.01 * v01; }
  if (sarsinti > 0) { sarsinti = Math.max(0, sarsinti - dt); cam.position.x += (Math.random() - 0.5) * sarsinti; cam.position.y += (Math.random() - 0.5) * sarsinti * 0.6; }
  cam.lookAt(SV.x + Math.cos(SV.h) * 4, 1.1, SV.z - Math.sin(SV.h) * 4);
  cam.rotateZ(clamp(SV.d * SV.v * 0.0045, -0.05, 0.05));
  kamFov(58 + v01 * 12);
  // HUD sayacı
  $('hSure').textContent = G.servis + '/' + G.duraklar.length; $('sEt').textContent = 'TESLİMAT';
}
function kamFov(f) { if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * 0.1; cam.updateProjectionMatrix(); } }
function flas() { const p = $('perde'); p.style.background = '#fff'; p.classList.add('kapali'); setTimeout(() => { p.classList.remove('kapali'); setTimeout(() => (p.style.background = ''), 400); }, 90); }
// motor sesi: testere dişi + alçak geçiren süzgeç
let motorN = null;
function motor(acik, v = 0, gaz = 0) {
  if (!AC) return;
  if (acik && !motorN) {
    const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(ana || AC.destination); o.start(); o2.start();
    motorN = { o, o2, f, g };
  }
  if (!motorN) return;
  if (!acik) { motorN.g.gain.setTargetAtTime(0, AC.currentTime, 0.15); const m = motorN; motorN = null; setTimeout(() => { try { m.o.stop(); m.o2.stop(); } catch (e) {} }, 800); return; }
  const dev = 38 + Math.abs(v) * 5.5 + Math.max(0, gaz) * 14 - (Math.abs(v) > 8 ? 18 : 0);
  motorN.o.frequency.setTargetAtTime(dev, AC.currentTime, 0.08); motorN.o2.frequency.setTargetAtTime(dev * 0.5, AC.currentTime, 0.08);
  motorN.f.frequency.setTargetAtTime(220 + Math.max(0, gaz) * 260 + Math.abs(v) * 14, AC.currentTime, 0.1);
  motorN.g.gain.setTargetAtTime(S.ses ? 0.035 + Math.max(0, gaz) * 0.02 : 0, AC.currentTime, 0.1);
}
function haritaCiz(rota, H) {
  const c = haritaCtx; if (!c) return;
  const W = c.canvas.width, ol = W / 180; // yarıçap 90 m
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, W);
  c.save(); c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 2, 0, 7); c.clip();
  c.fillStyle = '#e9e4da'; c.fillRect(0, 0, W, W);
  c.translate(W / 2, W / 2); c.rotate(SV.h - Math.PI / 2); c.scale(ol, ol); c.translate(-SV.x, -SV.z);
  c.fillStyle = '#9fc2d8'; c.fillRect(46, SOKAK_Z - 400, 1240, 393); // deniz
  c.fillStyle = '#ffffff'; for (const R of YOLLAR) c.fillRect(R[0], R[2], R[1] - R[0], R[3] - R[2]);
  c.strokeStyle = P.tur; c.lineWidth = 3.2; c.lineJoin = 'round'; c.beginPath(); rota.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
  c.fillStyle = P.laci; c.fillRect(-DX, -DZ, DX * 2, DZ * 2);
  G.duraklar.forEach((d, i) => { if (d.sonuc) return; c.beginPath(); c.arc(d.b.x + d.b.nx * 6.3, d.b.z + d.b.nz * 6.3, i === G.durak && !G.donus ? 6 : 4, 0, 7); c.fillStyle = i === G.durak && !G.donus ? P.tur : '#7b88a6'; c.fill(); });
  c.restore();
  // minibüs oku (ortada, hep yukarı bakar)
  c.setTransform(1, 0, 0, 1, W / 2, W / 2); c.fillStyle = P.laci; c.strokeStyle = '#fff'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fill(); c.stroke();
}

/* ---------- durakta: park → arkadan koli → zil → kod → tahsilat → teslim (foto) ---------- */
function parkEt() {
  SV.v = 0; SV.dort = true; eylem = null; motor(false);
  okIsaret.scale.setScalar(1); cam.fov = 58; cam.updateProjectionMatrix();
  ses('dusme', 0.3, 0.6); bip(900, 0.05, 'square', 0.03);
  const d = G.duraklar[G.durak], b = d.komsu || d.b;
  teslimBasla(d, b);
}
function teslimBasla(d, b) {
  G.faz = 'teslim'; G.tt = 0; G.yanlisKapi = 0; G.kapiMus = null;
  G.ts = d.komsu ? 'yuru' : 'arka';
  // yürünebilir bölge: sokak boyunca ±14 m, cepheden sokak ortasının biraz ötesine
  G.bolge = { b, s0: -15, s1: 15, t0: 0.35, t1: 9.5 };
  G.kapilar = MBINA.filter(x => x.sokak === b.sokak && x.mah === b.mah && Math.abs((x.x - b.x) * b.ux + (x.z - b.z) * b.uz) < 15 && x.nx === b.nx && x.nz === b.nz);
  oyuncu.kok.visible = true; oyuncu.tasHedef = 0; oyuncu.tasW = 0; elde = null;
  // sürücü kapısından in: binaya yakın taraf, olmazsa diğer taraf
  const rx = Math.sin(SV.h), rz = Math.cos(SV.h), yanB = (rx * b.nx + rz * b.nz) > 0 ? -1 : 1;
  let px = SV.x + rx * 1.45 * yanB, pz = SV.z + rz * 1.45 * yanB;
  if (!teslimSerbest(px, pz, 0.3)) { px = SV.x - rx * 1.45 * yanB; pz = SV.z - rz * 1.45 * yanB; }
  if (!teslimSerbest(px, pz, 0.3)) { px = SV.x - Math.cos(SV.h) * 3.3; pz = SV.z + Math.sin(SV.h) * 3.3; }
  oyuncu.kok.position.set(px, 0, pz); oyuncu.yon = Math.atan2(-b.nx, -b.nz);
  kamYaw = Math.atan2(b.nx, b.nz) + 0.5; kamPitch = 0.42; ovx = ovz = 0;
  if (!G.tasiMesh) { G.tasiMesh = new THREE.Mesh(koliGeo, koliMat(G.yukIlce, 0)); scene.add(G.tasiMesh); }
  G.tasiMesh.visible = !!d.komsu; G.tasiMesh.scale.set(0.46, 0.34, 0.4);
  if (d.komsu) { oyuncu.genis = 0.46; oyuncu.derin = 0.4; oyuncu.agir = false; oyuncu.tasHedef = 1; oyuncu.tasW = 1; G.tasiDurum = 'el'; }
  G.adres = { no: b.no, ad: d.komsu ? d.komsuAd : d.ad };
  teslimRehber();
  if (!d.komsu) mesaj('Minibüsün <b>arka kapısına</b> git, koliyi al.', '', 3);
}
function teslimRehber() {
  const d = G.duraklar[G.durak];
  const adim = { arka: 'Minibüsün kapısından koliyi al', yuru: `Kapıyı bul: <b>No ${G.adres.no}</b>`, cal: 'Zil çalıyor…', kod: 'Teslim kodunu sor', odeme: 'Ödemeyi tahsil et', ver: 'Koliyi teslim et', yok: 'Kimse yok', don: 'Minibüse dön', bitti: '' }[G.ts] || '';
  $('rehber').innerHTML = `📦 <b>${G.adres.ad}</b> · ${d.mahAd}, ${d.b.sokak} No ${G.adres.no}${d.odeme && !d.odendi ? ` · 💵 ${d.odeme} ₺` : ''}<br>${adim}`;
  $('rehber').dataset.r = ''; $('rehber').hidden = false;
}
function teslimSerbest(x, z, RAD) {
  const B = G.bolge; if (!B) return true; const b = B.b;
  const s = (x - b.x) * b.ux + (z - b.z) * b.uz, t = (x - b.x) * b.nx + (z - b.z) * b.nz;
  if (s < B.s0 || s > B.s1 || t < B.t0 || t > B.t1) return false;
  const fx = Math.cos(SV.h), fz = -Math.sin(SV.h);
  for (const o of [-1.6, 0, 1.6]) if (Math.hypot(x - (SV.x + fx * o), z - (SV.z + fz * o)) < 1.0 + RAD) return false;
  for (const R of SURUS_ENGEL) if (x > R[0] - RAD && x < R[1] + RAD && z > R[2] - RAD && z < R[3] + RAD) return false;
  for (const R of SOKAK_ENGEL) if (x > R[0] - RAD && x < R[1] + RAD && z > R[2] - RAD && z < R[3] + RAD) return false;
  return true;
}
// arka kapı: arkası duvara/ağaca dayanırsa yan sürgülü kapı, o da kapalıysa en yakın yürünebilir nokta (yoksa koli alınamıyordu)
function vanArka() {
  const c = Math.cos(SV.h), sn = Math.sin(SV.h), x = SV.x - c * 2.85, z = SV.z + sn * 2.85;
  if (!G || G.faz !== 'teslim') return { x, z };
  const k = `${SV.x.toFixed(2)},${SV.z.toFixed(2)},${SV.h.toFixed(2)}`;
  if (vanArka.k === k) return vanArka.v;
  const bos = (px, pz) => teslimSerbest(px, pz, 0.4);
  // sağ/sol normal: ileri (c, -sn) → yan (sn, c)
  const aday = [{ x, z }, { x: SV.x + sn * 1.75 - c * 0.4, z: SV.z + c * 1.75 + sn * 0.4 }, { x: SV.x - sn * 1.75 - c * 0.4, z: SV.z - c * 1.75 + sn * 0.4 }];
  let en = aday.find(p => bos(p.x, p.z)) || null;
  if (!en) { let ed = 1e9;
    for (let r = 0.3; r <= 4.5 && !en; r += 0.3) for (let a = 0; a < 32; a++) {
      const px = x + Math.cos(a / 32 * Math.PI * 2) * r, pz = z + Math.sin(a / 32 * Math.PI * 2) * r;
      if (!bos(px, pz)) continue; const d = Math.hypot(px - x, pz - z); if (d < ed) { ed = d; en = { x: px, z: pz }; }
    } }
  vanArka.k = k; vanArka.v = en || { x, z }; return vanArka.v;
}
function teslimGuncelle(dt) { // guncelle() içinden çağrılır
  G.tt += dt; G.dagT = (G.dagT || 0) + dt;
  const o = oyuncu.kok.position, B = G.bolge;
  if (B) { const t = (o.x - B.b.x) * B.b.nx + (o.z - B.b.z) * B.b.nz; o.y = lerp(o.y, t < 3.05 ? 0.14 : 0, Math.min(1, dt * 12)); }
  if (vanStop) vanStop.emissiveIntensity = performance.now() % 800 < 400 ? 2.2 : 0.1;
  const m = G.tasiMesh; if (!m) return;
  if (G.tasiDurum === 'el') { oyuncu.eller(_v3); m.position.copy(_v3); m.quaternion.setFromAxisAngle(UP, oyuncu.yon); }
  else if (G.tasiDurum === 'mus' && G.kapiMus) { const k = G.kapiMus.k; k.eller(_v3); m.position.copy(_v3); m.quaternion.setFromAxisAngle(UP, k.yon); }
  const c = G.kapiMus;
  if (c) {
    const k = c.k, b = c.b;
    if (c.durum === 'cik') { if (kisiGit(k, b.x + b.nx * 0.45, b.z + b.nz * 0.45, 1.1, dt)) { c.durum = 'dur'; } }
    else if (c.durum === 'dur') { yonDon(k, Math.atan2(b.nx, b.nz), dt); k.oynat(c.dogru ? 'Idle' : 'Konus', 0.4); }
    else if (c.durum === 'gir') { if (kisiGit(k, b.x - b.nx * 0.9, b.z - b.nz * 0.9, 1.1, dt)) { k.kok.visible = false; k.tasHedef = 0; G.kapiMus = null; c.bitti && c.bitti(); } }
    k.kok.position.y = 0.14; k.kok.rotation.y = k.yon; k.guncelle(dt);
  }
}
function teslimEylem() {
  const d = G.duraklar[G.durak];
  if (G.ts === 'arka') { const a = vanArka(); return yakin(a.x, a.z, 1.5) ? { t: 'arka', ad: 'Minibüsten koliyi al', ikon: 'al', renk: P.tur } : null; }
  if (G.ts === 'yuru') { // yan yana kapılarda en yakını seç; hedef kapı menzildeyse o öncelikli
    const o = oyuncu.kok.position, hd = G.duraklar[G.durak], hb = hd.komsu || hd.b; let en = null, ed = 1e9;
    for (const b of G.kapilar) { if (!yakin(b.x + b.nx * 0.75, b.z + b.nz * 0.75, 1.05)) continue; const m = Math.hypot(o.x - b.x - b.nx * 0.75, o.z - b.z - b.nz * 0.75) - (b === hb ? 0.6 : 0); if (m < ed) { ed = m; en = b; } }
    return en ? { t: 'kapi', b: en, ad: 'Zile bas · No ' + en.no, ikon: 'kapi', renk: P.laci } : null; }
  if (G.ts === 'kod') return { t: 'kod', ad: 'Teslim kodunu sor', ikon: 'konus', renk: P.laci };
  if (G.ts === 'odeme') return { t: 'tahsil', ad: `Tahsil et · ${d.odeme} ₺`, ikon: 'teslim', renk: '#b5401c' };
  if (G.ts === 'ver') return { t: 'ver', ad: d.komsu ? 'Komşuya teslim et' : 'Koliyi teslim et', ikon: 'teslim', renk: P.yesil };
  if (G.ts === 'don') { const fx = Math.cos(SV.h), fz = -Math.sin(SV.h); for (const o of [-1.6, 0, 1.6]) if (yakin(SV.x + fx * o, SV.z + fz * o, 2.3)) return { t: 'bin', ad: 'Minibüse bin', ikon: 'minibus', renk: P.tur }; return null; }
  return null;
}
function teslimHedef() {
  if (G.ts === 'arka') { const a = vanArka(); return new THREE.Vector3(a.x, 0, a.z); }
  if (G.ts === 'yuru') { const b = G.duraklar[G.durak].komsu || G.duraklar[G.durak].b; return new THREE.Vector3(b.x + b.nx * 0.75, 0.14, b.z + b.nz * 0.75); }
  if (G.ts === 'don') return new THREE.Vector3(SV.x, 0, SV.z);
  return null;
}
function arkadanAl() {
  if (G.ts !== 'arka') return;
  const d = G.duraklar[G.durak], ara = G.sirasiz > 0 && G.durak > 0 && Math.random() < 0.7;
  G.ts = 'yuru-bekle'; kilit = ara ? 2.6 : 1.0;
  oyuncu.oynat('PickUp'); ses('dusme', 0.25, 1.2);
  if (ara) mesaj('Koliler karışmış… doğru koliyi arıyorsun.', 'kotu', 2.4);
  setTimeout(() => {
    G.tasiMesh.visible = true; oyuncu.genis = 0.46; oyuncu.derin = 0.4; oyuncu.agir = false; oyuncu.tasHedef = 1; oyuncu.tasW = 1; G.tasiDurum = 'el';
    tarayiciFlas = 0.3; bip(1900, 0.05, 'square', 0.04);
    pop('📟 Okundu · dağıtımda', oyuncu.kok.position.clone().setY(2.3), 'sari');
    G.ts = 'yuru'; teslimRehber();
  }, (ara ? 2.4 : 0.8) * 1000);
}
function kisiCikar(k, b, dogru, ad) {
  k.adi = ad; k.kok.visible = true; k.tasHedef = 0; k.tasW = 0;
  k.kok.position.set(b.x - b.nx * 0.6, 0.14, b.z - b.nz * 0.6); k.yon = Math.atan2(b.nx, b.nz);
  G.kapiMus = { k, b, durum: 'cik', dogru };
}
function zileBas(b) {
  if (G.ts !== 'yuru') return;
  const d = G.duraklar[G.durak], hedefB = d.komsu || d.b;
  G.ts = 'cal'; kilit = 2.2; teslimRehber();
  const o = oyuncu.kok.position;
  oyuncu.yon = Math.atan2(-b.nx, -b.nz); oyuncu.oynat('Kapi', 0.25);
  [0.3, 0.75].forEach(t => setTimeout(() => { bip(880, 0.25, 'sine', 0.06); setTimeout(() => bip(660, 0.35, 'sine', 0.06), 260); }, t * 1000 + 200));
  const dogru = b === hedefB;
  const k0 = d.mus || musteriler[0];
  if (!k0) { setTimeout(() => { G.ts = 'ver'; teslimRehber(); }, 1500); return; }
  if (dogru && d.durum === 'yok' && !d.komsu) {
    setTimeout(() => {
      oyuncu.oynat('Idle', 0.3); bip(880, 0.25, 'sine', 0.06); setTimeout(() => bip(660, 0.35, 'sine', 0.06), 260);
      setTimeout(() => { G.ts = 'yok'; teslimRehber(); mesaj('Kimse açmadı.', 'kotu', 2.2); setTimeout(evdeYok, 1400); }, 1600);
    }, 1900);
    return;
  }
  setTimeout(() => {
    oyuncu.oynat('Idle', 0.3);
    const k = dogru ? k0 : musteriler.find(x => x !== k0 && !x.kok.visible) || k0;
    kisiCikar(k, b, dogru, dogru ? (d.komsu ? d.komsuAd : d.ad) : (k.cins === 'f' ? 'Komşu teyze' : 'Komşu amca'));
    if (dogru) {
      setTimeout(() => {
        if (d.komsu) { konus(`Tabii, ${d.ad} için bırakın, ben veririm.`, null, k); G.ts = 'ver'; }
        else { konus(d.ozel ? d.ozel.kapi : 'kapi', null, k); G.ts = 'kod'; }
        teslimRehber();
      }, 900);
    } else {
      G.yanlisKapi++;
      setTimeout(() => {
        konus(`Ben bir şey beklemiyordum. ${G.adres.ad} No ${G.adres.no}'da oturuyor.`, null, k);
        mesaj(`Yanlış kapı! Adres <b>No ${G.adres.no}</b>.`, 'kotu', 3.5); ses('lose', 0.3);
        setTimeout(() => { if (G.kapiMus) G.kapiMus.durum = 'gir'; G.ts = 'yuru'; teslimRehber(); }, 2600);
      }, 900);
    }
  }, 1700);
}
function kodSor() {
  if (G.ts !== 'kod') return;
  const d = G.duraklar[G.durak], k = G.kapiMus && G.kapiMus.k;
  G.ts = 'kod-bekle'; kilit = 2.6;
  konus(`Telefonuma SMS geldi: kod ${d.kod.split('').join(' ')}`, null, k);
  setTimeout(() => {
    const yanlis = new Set(); while (yanlis.size < 2) { const y = String(1000 + Math.floor(Math.random() * 9000)); if (y !== d.kod) yanlis.add(y); }
    const sec3 = [d.kod, ...yanlis].sort(() => Math.random() - 0.5);
    secim(`<h2>📟 Teslim kodu</h2><p>${d.ad} hangi kodu söyledi?</p>`, sec3.map(c => ({ ad: c.split('').join(' '), f: () => {
      if (c === d.kod) { ses('good', 0.4); tarayiciFlas = 0.3; G.ts = d.odeme && !d.odendi ? 'odeme' : 'ver'; mesaj('Kod doğru ✓', 'iyi', 1.6); }
      else { G.kodHata = (G.kodHata || 0) + 1; ses('lose', 0.3); mesaj('Kod yanlış! Tekrar sor.', 'kotu', 2.2); G.ts = 'kod'; }
      teslimRehber();
    } })), true);
  }, 2300);
}
function tahsilEt() {
  if (G.ts !== 'odeme') return;
  const d = G.duraklar[G.durak];
  d.odendi = true; G.tahsilat += d.odeme; G.ts = 'ver'; kilit = 1.0;
  ses('kasa', 0.6); bip(1500, 0.05, 'square', 0.03);
  pop(`💵 ${d.odeme} ₺ tahsil edildi`, oyuncu.kok.position.clone().setY(2.3), 'yesil');
  teslimRehber();
}
function koliVer() {
  if (G.ts !== 'ver') return;
  G.ts = 'bitti'; kilit = 1.5;
  const d = G.duraklar[G.durak], k = G.kapiMus && G.kapiMus.k;
  oyuncu.oynat('PickUp');
  setTimeout(() => {
    if (k) { k.genis = 0.46; k.derin = 0.4; k.agir = false; k.tasHedef = 1; G.tasiDurum = 'mus'; }
    else G.tasiMesh.visible = false;
    flas(); bip(2400, 0.04, 'square', 0.03); // teslim fotoğrafı
    const tip = d.komsu || d.odeme ? 0 : Math.max(0, Math.round(rnd(0, 1) < 0.55 ? 20 + rnd(0, 20) - G.yanlisKapi * 10 - G.tt * 0.15 : 0));
    const prim = 15;
    G.teslimPrim += prim; G.servis++; xpEkle(20);
    if (tip > 0) { G.bahsis = (G.bahsis || 0) + tip; S.kasa += tip; }
    let ozSoz = null;
    if (d.ozel) { // hikâye teslimatı
      const o = d.ozel; let od = o.odul;
      if (o.tip === 'acil' && G.dagT > o.sure) {
        od = o.ekspres ? 0 : Math.round(o.odul / 3); ozSoz = o.gec;
        if (o.ekspres) { const c = Math.min(o.ceza, Math.max(0, S.kasa)); S.kasa -= c; G.ekspresCeza = c; setTimeout(() => pop(`⚡ Ekspres gecikti −${c} ₺`, oyuncu.kok.position.clone().setY(2.7), 'kirmizi'), 900); }
      }
      else if (o.tip === 'kirilacak' && G.hasar > 0) { od = 0; ozSoz = o.kirik; }
      else ozSoz = o.tesekkur;
      G.ozelOdul = od; S.kasa += od;
      if (od) setTimeout(() => pop(`⭐ Özel teslimat +${od} ₺`, oyuncu.kok.position.clone().setY(2.7), 'sari'), 900);
    }
    d.sonuc = d.komsu ? 'komsu' : 'teslim'; araKaydet();
    pop(`📸 Teslim edildi · +${prim} ₺${tip ? ' +' + tip + ' ₺ bahşiş' : ''}`, (k ? k.kok.position : oyuncu.kok.position).clone().setY(2.3), 'yesil'); ses('coin', 0.7);
    if (k) { konfeti(k.kok.position.clone().setY(1.6), [P.tur, P.sari, '#ffffff'], 24); konus(ozSoz || 'tesekkur', null, k); }
    kaydet(); hud();
    setTimeout(() => {
      if (G.kapiMus) { G.kapiMus.durum = 'gir'; G.kapiMus.bitti = () => { G.tasiMesh.visible = false; }; }
      G.ts = 'don'; teslimRehber();
    }, 1600);
  }, 450);
}
function evdeYok() {
  const d = G.duraklar[G.durak];
  secim(`<h2>🔔 Alıcı evde yok</h2><p><b>${d.ad}</b> kapıyı açmadı. Gerçek kargocu ne yapar?</p>`, [
    { ad: '📞 Alıcıyı ara', f: aliciAra },
    { ad: '📝 Bilgi notu bırak, koliyi şubeye geri götür', f: notBirak },
  ]);
}
function aliciAra() {
  const d = G.duraklar[G.durak];
  kilit = 3; mesaj('📞 Aranıyor…', '', 2.6);
  for (let i = 0; i < 3; i++) setTimeout(() => { bip(440, 0.4, 'sine', 0.04); bip(480, 0.4, 'sine', 0.03); }, i * 900);
  setTimeout(() => {
    if (d.tel === 'komsu') {
      const kom = G.kapilar.filter(b => b !== d.b).sort((a, b) => Math.hypot(a.x - d.b.x, a.z - d.b.z) - Math.hypot(b.x - d.b.x, b.z - d.b.z))[0];
      if (!kom) { notBirak(); return; }
      d.komsu = kom; const ks = musteriler.find(x => x !== d.mus) || d.mus;
      d.komsuAd = ks && ks.cins === 'f' ? sec(['Nermin Hanım', 'Sevim Hanım', 'Gül Teyze']) : sec(['Kemal Bey', 'Rıza Amca', 'Orhan Bey']);
      d.komsuMus = ks;
      mesaj(`${d.ad}: “İşteyim, komşum <b>${d.komsuAd}</b>'a bırakır mısınız? <b>No ${kom.no}</b>.”`, '', 5);
      ses('good', 0.3);
      d.musEski = d.mus; d.mus = ks;
      G.adres = { no: kom.no, ad: d.komsuAd }; G.ts = 'yuru'; teslimRehber();
    } else { mesaj('Telefon açılmadı.', 'kotu', 2.4); setTimeout(notBirak, 1200); }
  }, 2800);
}
function notBirak() {
  const d = G.duraklar[G.durak], b = d.b;
  kilit = 1.2; oyuncu.oynat('Kapi', 0.25);
  const not = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2), L('#ffe26a'));
  not.position.set(b.x + b.nx * 0.07, 1.45, b.z + b.nz * 0.07); not.rotation.y = Math.atan2(b.nx, b.nz); scene.add(not);
  G.notlar = (G.notlar || []); G.notlar.push(not);
  d.sonuc = 'iade'; G.iade++; araKaydet();
  mesaj('📝 Not bırakıldı. Koli <b>iade</b> olarak şubeye dönecek.', '', 3.2);
  G.ts = 'don'; teslimRehber();
}
function minibuseBin() {
  if (G.ts !== 'don') return;
  oyuncu.tasHedef = 0; oyuncu.tasW = 0; G.tasiDurum = null; if (G.tasiMesh) G.tasiMesh.visible = false;
  const d = G.duraklar[G.durak]; if (d.musEski) d.mus = d.musEski;
  ses('dusme', 0.3, 0.7);
  oyuncu.kok.visible = false; G.bolge = null;
  G.durak++;
  if (G.durak >= G.duraklar.length) { G.donus = true; hikaye('17:10 · DÖNÜŞ', 'Şubeye dön, devir teslim yap.', 2.6); $('atla').textContent = 'Şubeye dön ›'; $('atla').hidden = false; }
  else mesaj(`Sıradaki: <b>${adresYaz(G.duraklar[G.durak])}</b>`, '', 3);
  G.faz = 'surus'; SV.dort = false; motor(true);
}
function subeyeVar() {
  if (G.subede) return; G.subede = true;
  $('atla').hidden = true; $('atla').textContent = 'Geç ›';
  motor(false); SV.v = 0; durdu = true;
  perde(true);
  setTimeout(() => {
    durdu = false; G.faz = 'oyun'; G.asama = 'devir'; cam.fov = 58; cam.updateProjectionMatrix(); okIsaret.scale.setScalar(1);
    van.visible = false; $('rehber').hidden = true;
    (G.notlar || []).forEach(n => scene.remove(n)); G.notlar = [];
    oyuncu.kok.visible = true; oyuncu.tasHedef = 0; oyuncu.tasW = 0; oyuncu.kok.position.set(8.0, 0, 3.4); oyuncu.yon = Math.PI; kamYaw = 0; kamPitch = 0.42;
    perde(false);
    hikaye('17:40 · ŞUBE', 'Devir teslim: Kemal Abi\'ye hesabı ver.', 2.8);
  }, 650);
}
function devirTeslim() {
  const D = G.duraklar, tes = D.filter(d => d.sonuc === 'teslim').length, kom = D.filter(d => d.sonuc === 'komsu').length;
  S.kasa += G.teslimPrim - G.hasar - G.ceza; kaydet(); hud();
  ses('kasa', 0.5);
  kart(`<h2>🧾 Devir teslim</h2>
   <div class="satirlar">${D.map((d, i) => `<div><span>${i + 1}. ${d.ad}<br><small>${adresYaz(d)}</small></span><b>${d.sonuc === 'teslim' ? '✓ Teslim' : d.sonuc === 'komsu' ? '✓ Komşuya' : '↩ İade'}</b></div>`).join('')}</div>
   <div class="ozet"><div><span>Teslim</span><b>${tes + kom}/${D.length}</b></div><div><span>Kasaya tahsilat</span><b>${TR(G.tahsilat)} ₺</b></div><div><span>Yol</span><b>${(G.km / 1000).toFixed(1)} km</b></div></div>
   ${rekorSonuc()}
   <div class="satirlar">
    <div><span>Teslim primi</span><b>+${G.teslimPrim} ₺</b></div>
    ${G.hasar ? `<div><span>Araç hasarı</span><b>−${G.hasar} ₺</b></div>` : ''}
    ${G.ceza ? `<div><span>Radar cezası</span><b>−${G.ceza} ₺</b></div>` : ''}
    ${G.ozelOdul ? `<div><span>${G.duraklar.some(d => d.ozel && d.ozel.ekspres) ? '⚡ Ekspres primi' : 'Özel teslimat'}</span><b>+${G.ozelOdul} ₺ (kasaya girdi)</b></div>` : ''}
    ${G.ekspresCeza ? `<div><span>Ekspres gecikme</span><b>−${G.ekspresCeza} ₺ (kasadan düştü)</b></div>` : ''}
    ${G.iade ? `<div><span>İade koli</span><b>${G.iade} · rafa geri</b></div>` : ''}
   </div>
   <p class="kucuk">Kemal Abi: “${G.tahsilat ? 'Para tam, ' : ''}${G.iade ? 'iadeleri yarın tekrar çıkarırız. ' : ''}${G.hasar ? 'Minibüse dikkat et evladım!' : (G.tahsilat || G.iade ? 'eline sağlık!' : 'Eline sağlık!')}”</p>
   <button class="btn" id="kDevam">Mesaiyi bitir</button>`, () => gunSonu());
}

/* ---------- 7) akşam: eve dönüş ---------- */
function aksamGecis(sonra) {
  perde(true);
  hikaye('18:00 · MESAİ BİTTİ', S.yuk.araba ? 'Arabanla eve dönüş…' : 'Otobüsle eve dönüş…', 2.2);
  setTimeout(() => { sonra(); }, 1900);
}

function sahneGuncelle(dt) {
  if (kilit > 0) kilit -= dt;
  if (mesajT > 0) { mesajT -= dt; if (mesajT <= 0) $('mesaj').hidden = true; }
  if (cayT > 0 && G.faz !== 'ogle') cayT -= dt;
  tweenGuncelle(dt); world.step(1 / 60, dt, 3); koliSenk(dt);
  oyuncu.kok.rotation.y = oyuncu.yon; oyuncu.guncelle(dt);
  mudurGuncelle(dt); if (ayse) ayseGuncelle(dt); kedi.guncelle(dt);
  calisanlarGuncelle(dt); musteriGuncelle(dt); kapiGuncelle(dt); saatGuncelle(dt); hayatGuncelle(dt);
  if (kayisTex) kayisTex.offset.x -= dt * BANT.hiz / 5 * 14;
  if (G.faz !== 'surus') { halka.visible = okIsaret.visible = false; eylem = null; eylemArayuz(); }
}
/* ================= v6: oynanabilir sabah · otobüs · araba hedefi ================= */
const ARABA_FIYAT = 7500, BILET = 15;
// ev içi engeller (EV'e göre yerel x0,x1,z0,z1)
const EV_ENGEL = [[-1.35, 0.15, 0.0, 2.15], [0.22, 0.68, 1.62, 2.1], [-3.1, -1.9, -0.55, 0.05], [1.45, 2.45, 1.6, 2.2], [-1.65, 0.05, -2.45, -1.8]];
const EV_TEL = { x: 1.95, z: 1.86 }, EV_TEZGAH = { x: -0.8, z: -2.0 }, EV_KAPI = { x: 2.6, z: -1.3 };
const DURAK1 = { x: -52.5, z: SOKAK_Z + 5.35 }, DURAK2 = { x: -21, z: SOKAK_Z + 5.35 };
const OTOBUS_Z = SOKAK_Z + 2.3, TRAFIK_Z = SOKAK_Z - 1.4;
const SOKAK_ENGEL = [];
let otobus = null, ovx = 0, ovz = 0;
function evBina() { let b = BINA[0], d = 1e9; for (const x of BINA) { const e = Math.abs(x.kapiX + 61); if (e < d && Math.abs(x.kapiX - DURAK1.x) > 3.5) { d = e; b = x; } } return b; }
function yuzDon(x, z) { const p = oyuncu.kok.position; oyuncu.yon = Math.atan2(x - p.x, z - p.z); }
// başka insanların içinden geçme: yumuşakça kenara it
function insanItme(o) {
  const it = k => {
    if (!k || k === oyuncu || !k.kok.visible) return;
    const p = k.kok.position, dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.56 && d > 0.001 && Math.abs(p.y - o.y) < 1) { const f = 0.56 - d, nx = o.x + dx / d * f, nz = o.z + dz / d * f; if (serbest(nx, nz)) { o.x = nx; o.z = nz; } }
  };
  it(mudur); it(ayse); for (const c of calisanlar) it(c.k); for (const m of musteriler) it(m);
}

/* ---------- 1) ev: oyuncu kendisi kalkar, alarmı kapatır ---------- */
function evBasla() {
  G.faz = 'ev'; G.dkH = 420; G.dk = 420;
  G.alarm = true; G.yatakta = true; G.alarmT = 0; G.alarmSure = 0; G.kahvalti = false; G.bilet = false; G.cikiyor = false;
  oyuncu.kok.visible = true; oyuncu.tasHedef = 0; ovx = ovz = 0;
  oyuncu.ekDus = 0.11; oyuncu.kok.position.set(EV.x + EV_OTUR.x, 0, EV.z + EV_OTUR.z); oyuncu.yon = Math.PI / 2; oyuncu.kok.rotation.y = oyuncu.yon;
  oyuncu.oynat('Sandalye', 0);
  kamYaw = 2.25; kamPitch = 0.42;
  cam.position.set(EV.x + 2.0, 1.9, EV.z - 1.2);
  setTimeout(() => perde(false), 120);
  hikaye(`${S.gun}. GÜN · 07:00`, 'Alarm çalıyor…', 2.4);
  if (S.gun === 1) setTimeout(() => G.faz === 'ev' && mesaj('Kalk, <b>masadaki telefona</b> git.', '', 4), 2200);
}
function evGuncelle(dt) {
  if (G.kalk) { const k = G.kalk; k.t = Math.min(1, k.t + dt / 0.8); const e = k.t * k.t * (3 - 2 * k.t); oyuncu.kok.position.x = k.x0 + (k.x1 - k.x0) * e; if (k.t >= 1) G.kalk = null; }
  G.dkH = Math.min(440, G.dkH + dt * 0.5);
  const lx = oyuncu.kok.position.x - EV.x, lz = oyuncu.kok.position.z - EV.z;
  if (!G.alarm && !G.cikiyor && kilit <= 0 && lx > 2.12 && Math.abs(lz - EV_KAPI.z) < 0.5) evCik();
  if (!G.alarm) return;
  G.alarmT -= dt; G.alarmSure += dt;
  if (G.alarmT <= 0) { G.alarmT = 0.62; bip(1760, 0.07, 'square', 0.04); setTimeout(() => G && G.alarm && bip(1760, 0.07, 'square', 0.04), 140); }
  evNes.tel.visible = Math.floor(G.alarmSure * 4) % 2 === 0;
  if (G.alarmSure > 24 && !G.alarmUyari) { G.alarmUyari = true; konus('gecKal', null, oyuncu); }
}
function yataktanKalk() {
  if (!G.yatakta) return;
  G.yatakta = false; kilit = 1.9;
  // yataktan yavaşça kalk: ışınlanma yerine 0,8 sn'de yatağın kenarından öne kay, animasyon yumuşak geçsin
  G.kalk = { t: 0, x0: oyuncu.kok.position.x, x1: EV.x + EV_KALK_X }; oyuncu.ekDus = 0;
  oyuncu.oynat('Gerin', 0.8);
  ses('dusme', 0.15, 0.6);
}
function alarmKapat() {
  G.alarm = false; evNes.tel.visible = true; kilit = 1.3;
  yuzDon(EV.x + EV_TEL.x, EV.z + EV_TEL.z);
  oyuncu.oynat('Belge', 0.3); bip(900, 0.05);
  setTimeout(() => konus('uyan', null, oyuncu), 700);
}
function kahvalti() {
  G.kahvalti = true; kilit = 3.0; yuzDon(EV.x + EV_TEZGAH.x, EV.z + EV_TEZGAH.z);
  oyuncu.oynat('Ic', 0.3); ses('cay', 0.7);
  setTimeout(() => konus('kahvalti', null, oyuncu), 1400);
}
function evCik() { if (G.cikiyor) return; G.cikiyor = true; kilit = 2; kapiT = 0; ses('dusme', 0.2, 0.7); perde(true); setTimeout(() => (S.yuk.araba ? yolBasla() : sokakBasla()), 550); }

/* ---------- 2) sokak: durağa yürü, otobüse bin ---------- */
function sokakBasla() {
  G.faz = 'sokak'; G.sk = 'durak'; G.dkH = 445; G.dk = Math.max(G.dk || 0, 440);
  const b = evBina();
  oyuncu.kok.visible = true; oyuncu.kok.position.set(b.kapiX, 0.14, SOKAK_Z + 6.15); oyuncu.yon = Math.PI; ovx = ovz = 0;
  kamYaw = -2.4; kamPitch = 0.36;
  cam.position.set(b.kapiX - 3, 2.2, SOKAK_Z + 3.4);
  otobus.visible = false;
  G.trafik = null; araba.visible = !!S.yuk.araba;
  perde(false);
  hikaye('07:30 · ÜSKÜDAR', 'Otobüse bin ya da şubeye yürü.', 2.6);
  if (S.gun === 1) setTimeout(() => G.faz === 'sokak' && mesaj('Araban yok… şimdilik. <b>Para biriktir, araba al!</b>', '', 4), 3000);
}
const kaldirimY = z => (z > SOKAK_Z + 4.05 ? 0.14 : 0);
function sokakGuncelle(dt) {
  const o = oyuncu.kok.position;
  o.y = lerp(o.y, kaldirimY(o.z), Math.min(1, dt * 14));
  if (G.sk === 'durak') G.dkH = Math.min(452, G.dkH + dt * 0.5); else if (G.sk === 'varis') G.dkH = Math.min(487, G.dkH + dt * 0.5);
  // şube kapısı: yaklaşınca açılır, içinden geçince girersin (otobüsle de yürüyerek de)
  const kd = Math.hypot(o.x - KAPI_X, o.z - DZ);
  if (G.sk !== 'bekle' && kd < 3) kapiT = Math.max(kapiT, 0.4);
  if (G.sk !== 'bekle' && kd < 1.0 && kilit <= 0) subeyeGir();
  if (otobus.visible && G.sk === 'varis') { otobus.position.x += dt * 9; if (otobus.position.x > 70) otobus.visible = false; }
}
function biletOde() { if (G.bilet) return; G.bilet = true; S.kasa -= BILET; kaydet(); hud(); }
function otobusBekle() {
  G.sk = 'bekle'; kilit = 99;
  const dur1 = DURAK1.x - 4.0, dur2 = DURAK2.x - 4.0, kx = bx => bx + 4.6;
  otobus.visible = true; otobus.position.set(-115, 0, OTOBUS_Z); otobus.rotation.y = 0;
  const o = oyuncu.kok.position;
  let motor = 0;
  const motorSes = (dt, v) => { motor -= dt; if (motor <= 0) { motor = 0.1; bip(48 + v * 4, 0.09, 'sawtooth', 0.012); } };
  const kam1 = dt => kamYumusak(DURAK1.x + 6.5, 2.0, DURAK1.z - 3.4, o.x - 1.5, 1.3, o.z - 0.6, dt, 2);
  senaryo([
    { g: (dt, t) => { // durakta bekle, otobüs gelir
      let vardi = kisiGit(oyuncu, DURAK1.x + 0.6, DURAK1.z - 0.35, 1.3, dt);
      if (vardi) { yonDon(oyuncu, -Math.PI / 2, dt, 4); oyuncu.yuru(0); }
      o.y = kaldirimY(o.z);
      const u = clamp(t / 6, 0, 1), e = 1 - Math.pow(1 - u, 2.2);
      otobus.position.x = lerp(-115, dur1, e); motorSes(dt, 10 * (1 - u));
      kamYumusak(DURAK1.x + 6.5, 2.0, DURAK1.z - 3.4, lerp(otobus.position.x + 4, o.x, u), 1.4, lerp(OTOBUS_Z, o.z, u), dt, 2);
      G.dkH = 445 + t;
      return u >= 1 && vardi;
    }, son: () => { ses('dusme', 0.25, 0.5); bip(300, 0.15, 'sine', 0.03); } },
    { g: dt => { kam1(dt); const v = kisiGit(oyuncu, kx(dur1), OTOBUS_Z + 1.7, 1.4, dt); o.y = kaldirimY(o.z); return v; } },
    { g: dt => { kam1(dt); const v = kisiGit(oyuncu, kx(dur1), OTOBUS_Z + 0.7, 1.2, dt); o.y = 0.2; return v; },
      son: () => { oyuncu.kok.visible = false; biletOde(); bip(1320, 0.06, 'sine', 0.05); setTimeout(() => bip(1760, 0.08, 'sine', 0.05), 90); pop('İstanbulkart −' + BILET + ' ₺', new THREE.Vector3(kx(dur1), 2.4, OTOBUS_Z + 1.3), 'kirmizi'); } },
    { bas: () => hikaye('07:45 · OTOBÜSTE', 'Şubeye iki durak var.', 2.6),
      g: (dt, t) => {
        const u = clamp(t / 9, 0, 1), e = u * u * (3 - 2 * u);
        otobus.position.x = lerp(dur1, dur2, e); motorSes(dt, 12 * Math.sin(u * Math.PI));
        G.dkH = 455 + t * 2.6;
        kamYumusak(otobus.position.x - 8 + u * 3, 3.4, OTOBUS_Z - 7.5, otobus.position.x + 2, 1.6, OTOBUS_Z, dt, 2.2);
        return u >= 1;
      }, son: () => { bip(300, 0.15, 'sine', 0.03); ses('dusme', 0.25, 0.5); } },
    { bas: () => { oyuncu.kok.visible = true; o.set(kx(dur2), 0.2, OTOBUS_Z + 0.9); oyuncu.yon = 0; },
      g: dt => { kamYumusak(DURAK2.x + 5, 2.0, DURAK2.z - 3.4, o.x, 1.2, o.z, dt, 2); const v = kisiGit(oyuncu, kx(dur2) + 0.4, DURAK2.z - 0.7, 1.4, dt); o.y = kaldirimY(o.z); return v; } },
    { sure: 1.0, g: dt => { oyuncu.yuru(0); otobus.position.x += dt * 3; kamYumusak(DURAK2.x + 5, 2.0, DURAK2.z - 3.4, o.x, 1.2, o.z, dt, 2); } },
  ], () => varisBasla(), () => { oyuncu.kok.visible = true; o.set(kx(dur2) + 0.4, 0.14, DURAK2.z - 0.7); otobus.position.x = dur2 + 2; biletOde(); });
}
function varisBasla() {
  G.sk = 'varis'; kilit = 0; ovx = ovz = 0;
  oyuncu.yon = Math.PI * 0.9; kamYaw = -1.57; kamPitch = 0.42;
  G.dkH = 482;
  if (S.gun === 1) mesaj('Yaya geçidinden geç, <b>şube kapısına</b> git.', '', 4.5);
}
function subeyeGir() { if (G.faz !== 'sokak') return; kilit = 5; ovx = ovz = 0; G.sk = 'icerde'; girisBasla(true); }
function arabaHTML() {
  if (S.yuk.araba) return '<div class="hedefK"><div><b>🚗 Araban var!</b><small>İşe arabanla gidiyorsun</small></div></div>';
  const o = clamp(S.kasa / ARABA_FIYAT, 0, 1);
  return `<div class="hedefK"><div><b>🚗 Hedef: kendi araban</b><small>${TR(Math.max(0, S.kasa))} / ${TR(ARABA_FIYAT)} ₺</small></div><div class="xpIz"><div style="transform:scaleX(${o})"></div></div>${S.kasa >= ARABA_FIYAT ? '<button class="btn" id="arabaAl" style="margin-top:9px;min-height:46px;font-size:16px">Arabayı satın al</button>' : ''}</div>`;
}
function arabaBagla() {
  const b = document.getElementById('arabaAl'); if (!b) return;
  b.onclick = () => {
    if (S.yuk.araba || S.kasa < ARABA_FIYAT) return;
    S.kasa -= ARABA_FIYAT; S.yuk.araba = 1; kaydet(); ses('win', 0.7); ses('kasa', 0.7);
    const y = document.getElementById('arabaYer'); if (y) y.innerHTML = arabaHTML();
    const k = document.getElementById('kasaYaz'); if (k) k.textContent = TR(S.kasa) + ' ₺';
    hud();
  };
}

/* ================= v7: canlı sokak (trafik, yayalar, martılar, rüzgâr) ================= */
const ruzgar = { value: 0 };
const TRAFIK = [], YAYA = [], MARTI = [];
// yaprak malzemesi: tepe kısmı rüzgârda hafifçe sallanır (birleştirilmiş geometride dünya koordinatıyla)
const yaprakMat = {};
function sallanan(m) {
  const ad = m.name;
  if (yaprakMat[ad]) return yaprakMat[ad];
  const n = lamb(m).clone(); n.userData.bizim = 1;
  n.onBeforeCompile = sh => {
    gercekOnce(n, sh);
    sh.uniforms.uZ = ruzgar;
    sh.vertexShader = 'uniform float uZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float rh = max(0.0, position.y - 2.3);
      transformed.x += sin(uZ * 1.7 + position.x * 0.35 + position.z * 0.21) * 0.05 * rh;
      transformed.z += cos(uZ * 1.3 + position.x * 0.27 + position.y) * 0.035 * rh;`);
  };
  n.customProgramCacheKey = () => 'yaprak' + gercekAnahtar(n);
  return (yaprakMat[ad] = n);
}
function agacKoy(g, x, z, ry = 0) {
  const s = g.scene; s.position.set(x, 0, z); s.rotation.y = ry; s.scale.setScalar(0.9 + Math.abs(Math.sin(x * 12.9)) * 0.25); s.updateMatrixWorld(true);
  s.traverse(c => { if (c.isMesh) kova(/yaprak/.test(c.material.name) ? sallanan(c.material) : lamb(c.material), c.geometry, c.matrixWorld); });
  SOKAK_ENGEL.push([x - 0.25, x + 0.25, z - 0.25, z + 0.25]);
}
function aptKoy(g, x, z, ry, renk, tenteR) {
  const s = g.scene; s.position.set(x, 0, z); s.rotation.y = ry; s.updateMatrixWorld(true);
  s.traverse(c => { if (c.isMesh) kova(c.material.name === 'apt_cephe' ? L(renk) : c.material.name === 'apt_tente' ? L(tenteR) : lamb(c.material), c.geometry, c.matrixWorld); });
}
function atlasDortgen(mat, k, NA, NB, x, y, z, ry, w, h) {
  const g = new THREE.PlaneGeometry(1, 1), uv = g.getAttribute('uv');
  const u0 = (k % NA) / NA, v1 = 1 - Math.floor(k / NA) / NB, u1 = u0 + 1 / NA, v0 = v1 - 1 / NB;
  for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) ? u1 : u0, uv.getY(j) ? v1 : v0);
  kova(mat, g, M4(x, y, z, 0, ry, 0, w, h, 1));
}
function trafikArac(Lg, g, renk) { // yakında detaylı, 26 m ötede hafif model
  const yap = gg => { const a = gg.scene.clone(true); a.traverse(c => { if (c.isMesh) { c.material = c.material.name === 'oto_boya' && renk ? L(renk) : lamb(c.material); c.castShadow = true; } }); return a; };
  const lod = new THREE.LOD(); lod.addLevel(yap(g), 0); lod.addLevel(yap(g === Lg.taksi ? Lg.taksiLod : Lg.otoLod), 26);
  scene.add(lod); return lod;
}
function hayatKur(Lg) {
  const kl = (g, renk) => trafikArac(Lg, g, renk);
  const tanim = [[Lg.taksi, null, -1, 10], [Lg.otomobil, '#b8322a', -1, -28], [Lg.otomobil, '#2c5d8a', -1, -64], [Lg.taksi, null, 1, -84], [Lg.otomobil, '#e8e4da', 1, -36], [Lg.taksi, null, 1, 18], [Lg.otomobil, '#3a7d5c', -1, 40]];
  for (const [g, r, yon, x] of tanim) {
    const m = kl(g, r), z = yon < 0 ? SOKAK_Z - 1.4 : SOKAK_Z + 1.5;
    m.position.set(x, 0, z); m.rotation.y = yon < 0 ? Math.PI : 0;
    TRAFIK.push({ m, yon, z, v: 7, vMax: 6.5 + Math.random() * 2.5, korna: 0 });
  }
  for (let i = 0; i < 7; i++) {
    const m = Lg.marti.scene.clone(true); m.traverse(c => { if (c.isMesh) c.material = lamb(c.material); });
    m.scale.setScalar(1.4); scene.add(m);
    MARTI.push({ m, ks: m.getObjectByName('marti_kanat_sol'), kg: m.getObjectByName('marti_kanat_sag'), cx: -78 + i * 14 + rnd(-4, 4), cz: SOKAK_Z + rnd(-5, 7), r: rnd(7, 13), h: rnd(11, 17), a: rnd(0, 6.28), w: rnd(0.3, 0.5) * (i % 2 ? -1 : 1), t: rnd(0, 5) });
  }
}
function yayaKur() {
  for (const [g, c, ad] of MUSTERI_TANIM) {
    if (!LG[g]) continue;
    const k = new Kisi(LG[g], c, ad), i = YAYA.length, yon = i % 2 ? -1 : 1;
    const y = { k, yon, z: SOKAK_Z + (yon > 0 ? 3.95 : 5.0), hiz: rnd(1.0, 1.3), bekle: 0 };
    k.kok.visible = false; k.kok.position.set(-72 + i * 21, 0.14, y.z); k.yon = yon > 0 ? Math.PI / 2 : -Math.PI / 2;
    YAYA.push(y);
  }
}
function hayatGuncelle(dt) {
  ruzgar.value += dt;
  if (!G || !oyuncu) return;
  const faz = G.faz;
  const disari = faz === 'sokak' || faz === 'yol' || faz === 'surus' || faz === 'teslim';
  const kuzeyKapali = faz === 'yol';
  // uzaktaki mahalleyi çizme
  for (const M of MAHALLE) if (M.grup) M.grup.visible = Math.abs(cam.position.x - M.cx) < 175;
  const o = oyuncu.kok.position, oGor = oyuncu.kok.visible;
  // trafik: önündeki insana, arabaya, otobüse göre yavaşlar / durur
  for (const c of TRAFIK) {
    const gizle = c.yon > 0 && kuzeyKapali;
    c.m.visible = !gizle;
    if (gizle || !disari) continue;
    const p = c.m.position;
    const onde = (x, z, gen) => { const d = (x - p.x) * c.yon; return Math.abs(z - c.z) < gen && d > 0 ? d : 0; };
    let hedef = c.vMax;
    const d = oGor ? onde(o.x, o.z, 1.7) : 0;
    if (d && d < 10) { hedef = d < 3.6 ? 0 : Math.min(hedef, (d - 3.6) * 1.2); if (c.korna <= 0 && d < 7 && faz === 'sokak') { c.korna = 6; ses('korna', 0.28, 0.95 + Math.random() * 0.3); } }
    for (const b of TRAFIK) if (b !== c && b.yon === c.yon) { const e = onde(b.m.position.x, b.z, 1); if (e && e < 10) hedef = Math.min(hedef, e < 5.6 ? 0 : b.v); }
    if (van && van.visible) { const e = onde(van.position.x, van.position.z, 2.0); if (e && e < 14) { hedef = Math.min(hedef, e < 6.6 ? 0 : (e - 6.6) * 1.3); if (e < 8 && c.korna <= 0 && faz === 'surus' && Math.abs(SV.v) < 0.5) { c.korna = 7; ses('korna', 0.3, 0.9 + Math.random() * 0.3); } } }
    if (otobus && otobus.visible) { const e = onde(otobus.position.x, otobus.position.z, 1.9); if (e && e < 13) hedef = Math.min(hedef, e < 8.6 ? 0 : 3); }
    c.v += clamp(hedef - c.v, -14 * dt, 3.5 * dt);
    p.x += c.v * c.yon * dt;
    if (c.yon < 0 && p.x < -102) p.x = YOL_X1 + 4; if (c.yon > 0 && p.x > YOL_X1 + 4) p.x = -102;
    if (c.korna > 0) c.korna -= dt;
  }
  // kaldırımda yürüyen insanlar
  const yayaGor = faz === 'sokak' || faz === 'yol' || faz === 'surus';
  for (const y of YAYA) {
    const k = y.k, p = k.kok.position;
    k.kok.visible = yayaGor;
    if (!yayaGor) continue;
    let dur = y.bekle > 0;
    if (dur) y.bekle -= dt;
    const dx = o.x - p.x, dz = o.z - p.z;
    if (oGor && Math.hypot(dx, dz) < 1.2 && dx * y.yon > 0) dur = true;
    if (van && van.visible && Math.abs(van.position.z - p.z) < 3 && (van.position.x - p.x) * y.yon > 0 && Math.abs(van.position.x - p.x) < 4.5) dur = true;
    if (!dur) {
      p.x += y.yon * y.hiz * dt; k.yuru(y.hiz);
      if (Math.random() < dt * 0.015) y.bekle = rnd(2, 5);
      if ((y.yon > 0 && p.x > 12) || (y.yon < 0 && p.x < -80)) { y.yon *= -1; y.z = SOKAK_Z + (y.yon > 0 ? 3.95 : 5.0); }
    } else k.yuru(0);
    p.z = lerp(p.z, y.z, Math.min(1, dt * 2)); p.y = 0.14;
    yonDon(k, y.yon > 0 ? Math.PI / 2 : -Math.PI / 2, dt, 4); k.kok.rotation.y = k.yon; k.guncelle(dt);
  }
  // martılar: daire çizerek süzülür, arada kanat çırpar
  for (const g of MARTI) {
    g.m.visible = disari;
    if (!disari) continue;
    g.a += g.w * dt * 8 / g.r; g.t += dt;
    const x = g.cx + Math.cos(g.a) * g.r, z = g.cz + Math.sin(g.a) * g.r, sg = Math.sign(g.w);
    g.m.position.set(x, g.h + Math.sin(g.a * 3) * 0.5, z);
    g.m.rotation.set(-sg * 0.28, Math.atan2(-Math.cos(g.a) * sg, -Math.sin(g.a) * sg), 0, 'YXZ');
    const fl = (g.t % 5.5) < 1.5 ? Math.sin(g.t * 13) * 0.65 : 0.1;
    if (g.ks) g.ks.rotation.x = fl; if (g.kg) g.kg.rotation.x = -fl;
  }
}
// iPhone'da telefon araması / arka plana geçiş sesi keser: dönüşte sesi yeniden aç
function sesUyandir() {
  if (!AC) return;
  if (AC.state !== 'running') { AC.resume().catch(() => {}); setTimeout(() => { if (AC && AC.state !== 'running' && !document.hidden) acYenile(); }, 700); }
  if (muzikEl && muzikEl.paused && S.muzik) muzikEl.play().catch(() => {});
  else if (!muzikEl && S.muzik && AC) muzikDene(); // iOS çalmayı reddettiyse bir sonraki dokunuşta yeniden dene
}
function acYenile() {
  try { AC.close(); } catch (e) {}
  AC = null; for (const k in cozuldu) delete cozuldu[k];
  if (muzikEl) { try { muzikEl.pause(); } catch (e) {} muzikEl = null; muzikG = null; }
  ortam = null;
  acHazir(); ortamSes(); muzikDene();
}
for (const e of ['touchend', 'pointerup', 'keydown']) addEventListener(e, sesUyandir, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sesUyandir(); } else if (muzikEl) muzikEl.pause(); });
addEventListener('pageshow', sesUyandir);

// sahne yansımasında oyuncu ve yakındaki hareketli şeyler görünmesin
gorsel.dinamik = () => [oyuncu && oyuncu.kok, kedi && kedi.kok, ayse && ayse.kok, mudur && mudur.kok, ...calisanlar.map(c => c.k && c.k.kok), ...musteriler.map(k => k.kok),
  ...YAYA.map(y => y.k.kok), ...TRAFIK.map(c => c.m), van, araba, otobus, G && G.tasiMesh, kamyon];
/* ================= döngü ================= */
function boyut() {
  const w = innerWidth, h = innerHeight;
  R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 72 : 56; cam.updateProjectionMatrix();
}
addEventListener('resize', boyut);
const saat = new THREE.Clock();
let fpsOlc = /[?&]sabit/.test(location.search) ? null : { bas: 0, n: 0 }; // ?sabit: yalnızca test (kalite kendiliğinden düşmesin)
function dongu() {
  const dt = Math.min(0.05, saat.getDelta());
  if (oyuncu && G) {
    if (SN && !durdu) { snGuncelle(dt); sahneGuncelle(dt); }
    else if (G.faz === 'yanastir' && !durdu) { yanastirGuncelle(dt); sahneGuncelle(dt); }
    else if (G.faz === 'surus' && !durdu) { sahneGuncelle(dt); surusGuncelle(dt); }
    else if (G.faz === 'gelis' && !durdu) {
      gelisGuncelle(dt); oyuncu.oynat('Idle'); sahneGuncelle(dt);
    } else if (!durdu || (G.faz !== 'oyun' && G.faz !== 'teslim' && G.faz !== 'surus')) guncelle(durdu ? 0 : dt);
    if (hikayeT > 0) { hikayeT -= dt; if (hikayeT <= 0) $('hikaye').hidden = true; }
    document.body.classList.toggle('sinema', !!SN || G.faz === 'yanastir' || G.faz === 'gelis');
    document.body.classList.toggle('disari', G.faz === 'ev' || G.faz === 'sokak' || G.faz === 'yol' || G.faz === 'giris');
    document.body.classList.toggle('surus', G.faz === 'surus' || G.faz === 'teslim');
    $('harita').hidden = G.faz !== 'surus';
    konfetiGuncelle(dt); popGuncelle(dt); balonGuncelle(durdu ? 0 : dt);
  }
  gorsel.ciz(dt);
  if (fpsOlc && G && !durdu && !document.hidden && $('kart').hidden) {
    const simdi = performance.now();
    if (!fpsOlc.bas) { fpsOlc.bas = simdi; fpsOlc.n = 0; }
    fpsOlc.n++;
    const sn = (simdi - fpsOlc.bas) / 1000;
    if (sn > 5) { const fps = fpsOlc.n / sn; fpsOlc.bas = simdi; fpsOlc.n = 0; if (fps < 32 && S.kalite > 0) { S.kalite--; kaydet(); kaliteKur(); } }
  } else if (fpsOlc) fpsOlc.bas = 0;
  requestAnimationFrame(dongu);
}
boyut();
dongu();
{
  const odul = seriKontrol();
  if (S.gun > 1 || S.xp) {
    const bn = bolumNo(S.gun);
    $('girisMetin').innerHTML = `Tekrar hoş geldin! <b>${S.gun}. gün</b> vardiyası seni bekliyor.<br><small>${bn <= 4 ? `Bölüm ${bn}/4 · ${BOLUM[bn - 1]}` : 'Hikâye tamamlandı · Serbest vardiya'}</small>`;
    $('adimlar').hidden = true;
    $('girisOzet').innerHTML = `<div><span>Rütbe</span><b>${RUTBE[rutbeI(S.xp)][0]}</b></div><div><span>Kasa</span><b>${TR(S.kasa)} ₺</b></div><div><span>Kupa</span><b>🏆 ${S.kupa || 0}</b></div>`;
    $('girisOzet').hidden = false;
  }
  if (odul) { $('seri').innerHTML = `🔥 <b>${S.seri} günlük seri</b> · giriş ödülü +${odul} ₺<small>Her gün gel, ödül büyüsün (7. günden sonra her gün 105 ₺)</small>`; $('seri').hidden = false; }
  rutbeYaz();
  $('girisOzet').insertAdjacentHTML('afterend', S.gun > 1 ? arabaHTML().replace(/<button[^>]*>.*?<\/button>/, '') : '');
  if (S.gun > 1) $('ipucu').hidden = true;
}
function emekHTML() {
  return `<h2>Emeği geçenler</h2>
  <p><b>İstanbul Kargo</b><br>Tasarım ve yapım: Yaylacı Games</p>
  <div class="satirlar" style="font-size:13px">
   <div><span>Karakterler ve animasyonlar</span><b>Microsoft Rocketbox (MIT)</b></div>
   <div><span>Ağaçlar, doku fotoğrafları</span><b>Poly Haven (CC0)</b></div>
   <div><span>Araçlar, şube, sokaklar</span><b>Blender ile bu oyun için</b></div>
   <div><span>Müzik ve sesler</span><b>ElevenLabs ile bu oyun için</b></div>
   <div><span>3D motor · fizik</span><b>three.js · cannon-es (MIT)</b></div>
   <div><span>Model sıkıştırma</span><b>meshoptimizer (MIT)</b></div>
   <div><span>Yazı tipi</span><b>Archivo (SIL OFL)</b></div>
  </div>
  <p class="kucuk">Microsoft Rocketbox lisansı: Copyright (c) 2020 Microsoft. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, to deal in the Software without restriction, subject to the condition that the copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.</p>
  <p class="kucuk">Gizlilik: Oyun hiçbir kişisel veri toplamaz, internete bağlanmaz; ilerlemen yalnızca bu cihazda saklanır.</p>
  <button class="btn" id="kDevam">Kapat</button>`;
}
$('mEmek').onclick = () => { $('menu').hidden = true; const d = durdu; kart(emekHTML(), () => { $('menu').hidden = false; durdu = true; }); };
/* firma adı: giriş ekranı ve menü */
function firmaTemizle(v) { return String(v || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18); }
function firmaArayuz() {
  $('firmaYaz').textContent = FIRMA(); $('firmaLogo').textContent = firmaKisa();
  $('firmaLogo').style.fontSize = firmaKisa().length > 3 ? '11px' : '14px';
}
function firmaKaydet(v) {
  const t = firmaTemizle(v); S.firma = t || FIRMA_VARSAYILAN; kaydet();
  markaYenile(); firmaArayuz(); return S.firma;
}
function firmaFormAc(ac) {
  $('firmaForm').hidden = !ac; $('firmaSatir').hidden = ac;
  if (ac) { $('firmaGir').value = S.firma || ''; if (!MOBIL) setTimeout(() => $('firmaGir').focus(), 50); }
}
$('firmaDegis').onclick = () => { bip(600, 0.05); firmaFormAc(true); };
$('firmaKaydet').onclick = () => { firmaKaydet($('firmaGir').value || $('firmaGir').placeholder); firmaFormAc(false); ses('good', 0.4); };
$('firmaGir').onchange = () => { if (!$('firmaForm').hidden) $('firmaKaydet').click(); };
firmaArayuz(); firmaFormAc(S.firma == null);
$('mFirma').onclick = () => {
  $('menu').hidden = true;
  kart(`<h2>Firma adı</h2><p>Şube tabelasında, minibüste ve kolilerde bu ad yazar.</p>
    <input id="mFirmaGir" maxlength="18" autocomplete="off" spellcheck="false" value="${firmaAd()}" style="width:100%;box-sizing:border-box;font:inherit;font-size:18px;font-weight:800;padding:12px;border-radius:12px;border:2px solid #ffcfa8;color:#1e3566;margin:4px 0 12px">
    <button class="btn" id="kDevam">Kaydet</button>`, () => { firmaKaydet($('mFirmaGir').value); mesaj(`Firmanın yeni adı: <b>${firmaAd()}</b>`, '', 3); $('menu').hidden = false; durdu = true; });
};
$('basla').onclick = () => {
  if (!$('firmaForm').hidden) { firmaKaydet($('firmaGir').value || FIRMA_VARSAYILAN); firmaFormAc(false); } acHazir(); ortamSes(); muzikDene(); $('giris').hidden = true; bip(600, 0.06); baslat(); };
$('perde').classList.add('kapali');
kur().catch(e => { $('yukleniyor').textContent = 'Yüklenemedi: ' + e.message; console.error(e); });
window.__oyun = {
  get G() { return G; }, S, get oyuncu() { return oyuncu; }, eylemYap, get eylem() { return eylem; }, raflar, get koliler() { return koliler; },
  set yaw(v) { kamYaw = v; }, set pitch(v) { kamPitch = v; }, BANT, oyunaGec, cam, scene, get elde() { return elde; }, world, R,
  testBosalt() { G.ogleOldu = true; for (const k of koliler) { if (k.bitti) continue; k.okundu = true; etiketYenile(k); const r = raflar.find(r => r.ilce === k.ilce); const y = rafYeri(r, k); if (y) tweenBasla(k, y, 0.1, 0, null, r.q); } },
  TRAFIK, YAYA, gorsel, get SV() { return SV; }, MBINA, MAHALLE, YOLLAR, surusHedef, vanArka, rotaBul, KALDIRIMLI, testDagitim(n = 3) { G.yukIlce = 0; G.servisN = n; G.duraklar = durakPlan(n); G.yuklenen = 0; G.sirasiz = 0; G.hasar = 0; G.tahsilat = 0; G.iade = 0; G.ceza = 0; G.teslimPrim = 0; G.km = 0; dagitimBasla(); }, get musteriler2() { return musteriler; },
  get ayse() { return ayse; }, MARKA, markaYenile, hedefBul, sureBitti, get G2() { return { durdu, elde: !!elde, kilit }; }, get kedi() { return kedi; }, get mudur() { return mudur; }, ayseKur, konus, sansCark, xpEkle, ligTablo, get calisanlar() { return calisanlar; }, get musteriler() { return musteriler; }, get aktifMus() { return aktifMus; }, BINA, KOLTUK, gunSonu, sokakBasla, otobusBekle, get otobus() { return otobus; }, kalk, DURAK1, DURAK2, EV, serbest, set OTUR_GERI(v) { OTUR_GERI = v; }, evBasla, yolBasla, girisBasla, yanastirBasla, ogleBasla, ogledenSonraBasla, dagitimBasla, snAtla, get SN() { return SN; }, araba, get van() { return van; }, elCay, get cayBardak() { return cayBardak; }, perde, kamyon: () => kamyon,
};
