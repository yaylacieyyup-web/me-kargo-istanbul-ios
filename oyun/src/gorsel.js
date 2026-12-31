/* ================= gerçekçi görüntü (yalnızca görüntü: yerleşim, hareket, oyun kuralı değişmez) =================
   Adımlar (?adim=N ile test için kısılabilir, varsayılan: hepsi):
   1 tek güneş · 2 gökyüzü + ortam ışığı + sis aynı kaynaktan · 3 kademeli gölge + AO
   4 sahne yansıması (küp harita) · 5 yüzey ayrıntısı (malzemeler) · 8 renk ve mercek (ACES, bloom, gren, vinyet)
*/
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CSM } from 'three/addons/csm/CSM.js';

const q = new URLSearchParams(location.search);
export const ADIM = q.has('adim') ? +q.get('adim') : 99;

/* ---------- güneş: alçak, sıcak, caddenin ekseninden 18° yana ---------- */
const YUKSEKLIK = 24, YAN = 18;
export const GUNES_YON = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - YUKSEKLIK), THREE.MathUtils.degToRad(90 - YAN));
const GUNES_RENK = new THREE.Color(1.0, 0.85, 0.66);
const ortakU = {
  gunesYon: { value: GUNES_YON.clone() },
  gunesRenk: { value: new THREE.Color() },
  tGurultu: { value: null },
};
const CSMU = { CSM_cascades: { value: [] }, cameraNear: { value: 0.08 }, shadowFar: { value: 140 } };

/* ---------- döşenebilir gürültü dokusu (R: geniş lekeler, G: orta, B: ince tane, A: çatlak hücreleri) ---------- */
function gurultuDokusu() {
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 1234567; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const kafes = P => { const a = new Float32Array(P * P); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const vn = (a, P, x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (i, j) => a[(((j % P) + P) % P) * P + (((i % P) + P) % P)];
    const a0 = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * sx, a1 = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * sx;
    return a0 + (a1 - a0) * sy;
  };
  const fbm = (taban, okt) => { const kat = []; for (let o = 0; o < okt; o++) kat.push(kafes(taban << o)); return (u, v) => { let t = 0, am = 0.5, w = 0; for (let o = 0; o < okt; o++) { const P = taban << o; t += am * vn(kat[o], P, u * P, v * P); w += am; am *= 0.5; } return t / w; }; };
  const fR = fbm(4, 5), fG = fbm(16, 3), fB = fbm(64, 2);
  const C = 9, nokta = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) nokta.push([(i + 0.15 + rnd() * 0.7) / C, (j + 0.15 + rnd() * 0.7) / C]);
  const ham = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, k = y * N + x;
    ham[0][k] = fR(u, v); ham[1][k] = fG(u, v); ham[2][k] = fB(u, v);
    const ci = Math.floor(u * C), cj = Math.floor(v * C); let f1 = 9, f2 = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, p = nokta[((jj + C) % C) * C + ((ii + C) % C)];
      const px = p[0] + Math.floor(ii / C) * 1 + (ii < 0 ? 0 : 0), py = p[1] + Math.floor(jj / C);
      const dx = u - (px + (ii < 0 ? 0 : 0)), dy = v - py, dd = Math.hypot(dx, dy);
      if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
    }
    ham[3][k] = (f2 - f1) * C; // hücre sınırında 0
  }
  for (let c = 0; c < 4; c++) {
    let mn = 1e9, mx = -1e9; for (const v of ham[c]) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (let k = 0; k < N * N; k++) d[k * 4 + c] = Math.round(255 * (ham[c][k] - mn) / (mx - mn));
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/* ---------- fotoğraf dokuları (Poly Haven, CC0): _r renk (sRGB), _e = R kabartı, G pürüz, B ortam gölgesi ---------- */
const FOTO_ORT = { asfalt: [0.1112, 0.1095, 0.0969], kilit: [0.1406, 0.115, 0.0874], siva: [0.4445, 0.3996, 0.3415], tas: [0.2705, 0.2349, 0.1636], beton: [0.2623, 0.2291, 0.158] };
const FOTO = {};
const fotoYukle = ad => {
  if (FOTO[ad]) return FOTO[ad];
  const L = new THREE.TextureLoader();
  const ayar = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return (FOTO[ad] = { r: { value: ayar(L.load(`assets/doku/${ad}_r.jpg`), 1) }, e: { value: ayar(L.load(`assets/doku/${ad}_e.jpg`), 0) } });
};

/* ---------- yüzey türleri ---------- */
// V: renk dalgası · P: parça parça renk kayması · K: alt kir / toz · C: çatlak · B: kabartı (m) · DS: desen
const TUR = {
  genel: { V: 0.10, P: 0.05, K: 0.7, C: 0.0, B: 0.0025 },
  zemin: { V: 0.14, P: 0.04, K: 0.0, C: 0.25, B: 0.003 },
  asfalt: { V: 0.12, P: 0.0, K: 0.0, C: 0.3, B: 0.004, F: 'asfalt', FS: 3.0, FK: 1.05, FH: 1.6 },
  cizgi: { V: 0.1, P: 0.0, K: 0.0, C: 0.75, B: 0.003, DS: 4 },
  kaldirim: { V: 0.08, P: 0.0, K: 0.0, C: 0.0, B: 0.004, F: 'kilit', FS: 1.92, FK: 1.55, FD: 0.55, FH: 3.0 },
  bordur: { V: 0.08, P: 0.0, K: 0.6, C: 0.0, B: 0.003, F: 'beton', FS: 2.16, FK: 1.5, FD: 0.6, FH: 1.5 },
  siva: { V: 0.08, P: 0.05, K: 1.0, C: 0.0, B: 0.003, F: 'siva', FS: 2.0, FT: 1, FH: 1.2 },
  tas: { V: 0.08, P: 0.0, K: 1.0, C: 0.0, B: 0.005, F: 'tas', FS: 1.6, FK: 1.15, FD: 0.75, FH: 3.0 },
  duvar: { V: 0.12, P: 0.06, K: 1.0, C: 0.0, B: 0.003 },
  boya: { V: 0.04, P: 0.0, K: 1.0, C: 0.0, B: 0.0006, S: 1.0 },
  metal: { V: 0.05, P: 0.0, K: 0.5, C: 0.0, B: 0.0008 },
  ahsap: { V: 0.16, P: 0.08, K: 0.3, C: 0.0, B: 0.002, DS: 3 },
  kumas: { V: 0.08, P: 0.0, K: 0.2, C: 0.0, B: 0.0015 },
  yaprak: { V: 0.22, P: 0.0, K: 0.0, C: 0.0, B: 0.003, S: 0.85 },
  kabuk: { V: 0.2, P: 0.0, K: 0.3, C: 0.0, B: 0.006 },
  yaprakF: { V: 0.12, P: 0.0, K: 0.0, C: 0.0, B: 0.002, S: 0.9 },
  tabela: { V: 0.03, P: 0.0, K: 0.3, C: 0.0, B: 0.0, S: 1.0 },
  pencere: {}, vitrin: {}, cam: {}, yok: {},
};
const KURAL = [
  [/^apt_cam$/, { yuzey: 'pencere' }], [/^apt_vitrin$/, { yuzey: 'vitrin' }],
  [/(^|_)cam$|^cam_|durak_cam/, { yuzey: 'cam', r: 0.06 }],
  [/^(oto_boya|otobus_boya|kasa_boya|turuncu|laci|taksi_siyah|otobus_serit|bant_sari|motor)$/, { yuzey: 'boya', r: 0.42, cc: 1 }],
  [/^(raf_dikme|raf_kiris|bant_govde|banko|apt_demir|sasi|ev_metal|apt_klima|siyah)$/, { yuzey: 'boya', r: 0.5 }],
  [/^krom$/, { yuzey: 'metal', r: 0.16, m: 1 }], [/^(jant|celik|durak_celik|raf_tel|gobek)$/, { yuzey: 'metal', r: 0.32, m: 1 }],
  [/^lastik$|^kayis$/, { yuzey: 'genel', r: 0.92 }],
  [/agac_yaprak/, { yuzey: 'yaprak', r: 0.7 }], [/agac_govde|agac_dal/, { yuzey: 'kabuk', r: 0.95 }],
  [/ahsap|palet|masa_ayak|^bank$|durak_bank|parke/, { yuzey: 'ahsap', r: 0.68 }],
  [/carsaf|yastik|yorgan|hali|apt_perde|apt_tente|kumas/, { yuzey: 'kumas', r: 0.93 }],
  [/^apt_zemin$/, { yuzey: 'tas', r: 0.85 }], [/^apt_cati$/, { yuzey: 'duvar', r: 0.8 }],
  [/^(asfalt)$/, { yuzey: 'asfalt', r: 0.88 }], [/^yol_cizgi$/, { yuzey: 'cizgi', r: 0.7 }], [/^kaldirim$/, { yuzey: 'kaldirim', r: 0.8 }], [/^bordur$/, { yuzey: 'bordur', r: 0.85 }], [/^(apt_cephe|apt_silme)$/, { yuzey: 'siva', r: 0.88 }], [/^depo_zemin$/, { yuzey: 'zemin', r: 0.55 }],
  [/^apt_isik$/, { yuzey: 'pencere', yanik: 1 }],
  [/^depo_lamba$/, { yuzey: 'yok', r: 0.3, isik: 9 }], [/^depo_pencere$/, { yuzey: 'yok', r: 0.1, isik: 1.15 }],
  [/^(far|stop|sinyal|led|pc_ekran|saat_ekran|kedi_goz)$/, { yuzey: 'yok', r: 0.3 }],
  [/^(plaka|hat_tabela|durak_tabela)$/, { yuzey: 'tabela', r: 0.5 }],
  [/^kedi_|^marti_/, { yuzey: 'yok', r: 0.95 }],
];
const TUM = new Set();
let LGOK = 0;
export function yuzeyAyarla(m, ad = m.name || '') {
  for (const [re, a] of KURAL) if (re.test(ad)) {
    m.userData.yuzey = a.yuzey; if (a.r != null) m.roughness = a.r; if (a.m) m.metalness = a.m;
    if (a.yanik) m.userData.yanik = 1;
    // ışık kaynağı: parlaklık gökyüzünün ortalama parlaklığına göre (pencere = gökyüzü, lamba = birkaç katı)
    if (a.isik && LGOK) { m.emissiveIntensity = a.isik * LGOK; m.color.multiplyScalar(0.3); }
    if (a.cc && m.isMeshPhysicalMaterial) { m.clearcoat = 1; m.clearcoatRoughness = 0.05; }
    return m;
  }
  return m;
}
export const fizikliMi = ad => /^(oto_boya|otobus_boya|kasa_boya|taksi_siyah)$/.test(ad || '');

/* ---------- malzeme sınıfı: Lambert yerine fiziksel tabanlı + yüzey ayrıntısı ---------- */
const GLSL_ORTAK = /* glsl */`
uniform sampler2D tGurultu; uniform vec3 gunesYon; uniform vec3 gunesRenk;
varying vec3 vYP; varying vec3 vYN;
float gHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
// baskın eksene göre düzlemsel izdüşüm (3 yerine 1 okuma)
vec4 gOku(vec3 p, vec3 n, float s) {
  vec3 a = abs(n);
  vec2 uv = a.y > a.x && a.y > a.z ? p.xz : (a.x > a.z ? p.zy : p.xy);
  return texture2D(tGurultu, uv * s);
}
`;
function detayGLSL(t) {
  const T = TUR[t] || TUR.genel;
  const f = x => (+x || 0).toFixed(4);
  if (t === 'yok' || t === 'cam' || t === 'pencere' || t === 'vitrin') return '';
  return /* glsl */`
  {
    vec3 gN = normalize(vYN); vec3 gP = vYP;
    float gYer = smoothstep(0.55, 0.8, gN.y);
    float gDik = 1.0 - smoothstep(0.35, 0.6, abs(gN.y));
    float zeminW = gYer * (1.0 - smoothstep(0.25, 0.5, gP.y));
    #ifdef GUCUZ
      vec4 nB = gOku(gP, gN, 0.23), nA = nB.gbar, nC = nB.barg;
    #else
      vec4 nA = gOku(gP, gN, 0.045), nB = gOku(gP, gN, 0.23), nC = gOku(gP, gN, 1.4);
    #endif
    vec3 alb = vec3(1.0);
    alb *= mix(1.0 - ${f(T.V)}, 1.0 + ${f(T.V)}, nA.r) * mix(0.96, 1.04, nB.g);
    float hh = gHash(floor(gP / 3.7 + 0.01));
    alb *= 1.0 + (hh - 0.5) * ${f(T.P)};
    float gRk = mix(0.9, 1.1, nB.g);
    float gH = nC.b * 0.6 + nB.g * 0.4;
    ${T.F ? fotoGLSL(T) : ''}
    ${t === 'yaprakF' ? `{
      // gerçek yaprak kartı: yandan bakınca ince şerit görünmesin diye kenar açısında söner; biraz koyulaşır
      vec3 kn = normalize(cross(dFdx(vYP), dFdy(vYP)));
      float ed = abs(dot(kn, normalize(cameraPosition - vYP)));
      diffuseColor.a *= smoothstep(0.1, 0.38, ed);
      alb *= 0.55 * mix(0.8, 1.1, nB.r);
    }` : ''}
    ${t === 'yaprak' ? `alb *= 0.62 * mix(vec3(0.78, 1.0, 0.82), vec3(1.15, 1.0, 0.72), smoothstep(0.25, 0.75, gOku(gP, vec3(0, 1, 0), 0.018).r)) * mix(0.75, 1.15, nB.r);` : ''}
    ${T.DS === 1 ? /* kaldırım taşı 40x40, şaşırtmalı */ `{
      vec2 k = gP.xz / 0.4; k.x += step(1.0, mod(floor(k.y), 2.0)) * 0.5;
      vec2 fk = fract(k); float ek = min(min(fk.x, 1.0 - fk.x), min(fk.y, 1.0 - fk.y));
      float derz = 1.0 - smoothstep(0.015, 0.05, ek);
      float ht = gHash(vec3(floor(k), 3.0));
      alb *= mix(1.0, 0.86 + ht * 0.22, gYer) * mix(1.0, 0.62, derz * gYer);
      gH -= derz * 2.0 * gYer; gRk *= mix(1.0, 1.08, derz);
    }` : ''}
    ${T.DS === 2 ? /* taş kaplama, şaşırtmalı sıra */ `{
      vec2 a2 = vec2(abs(gN.x) > abs(gN.z) ? gP.z : gP.x, gP.y);
      vec2 k = a2 / vec2(0.62, 0.31); k.x += step(1.0, mod(floor(k.y), 2.0)) * 0.5;
      vec2 fk = fract(k); float ek = min(min(fk.x, 1.0 - fk.x) * 0.62, min(fk.y, 1.0 - fk.y) * 0.31);
      float derz = 1.0 - smoothstep(0.006, 0.018, ek);
      alb *= (0.88 + gHash(vec3(floor(k), 7.0)) * 0.24) * mix(1.0, 0.7, derz);
      gH -= derz * 2.5;
    }` : ''}
    ${T.DS === 3 ? /* ahşap lifi */ `{
      vec2 a3 = abs(gN.y) > 0.5 ? gP.xz : vec2(abs(gN.x) > abs(gN.z) ? gP.z : gP.x, gP.y);
      float lif = texture2D(tGurultu, vec2(a3.x * 0.08, a3.y * 2.2)).g;
      alb *= mix(0.86, 1.1, lif); gH += lif * 0.8;
    }` : ''}
    ${T.DS === 4 ? /* yol boyası: tekerlek ve zamanla aşınmış, altından asfalt görünür */ `{
      float as = smoothstep(0.66, 0.9, nB.g * 0.5 + nC.b * 0.25 + nA.r * 0.35) * 0.55 + smoothstep(0.75, 0.95, nC.b) * 0.25;
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, vec3(0.085, 0.088, 0.092), as);
      gRk *= mix(0.9, 1.15, as);
    }` : ''}
    ${T.DS === 5 ? /* asfalt agregası: ince açık/koyu taneler */ `{
      #ifdef GUCUZ
        vec4 nD = nC;
      #else
        vec4 nD = gOku(gP, gN, 5.0);
      #endif
      float tane = nD.b;
      alb *= mix(0.82, 1.2, smoothstep(0.25, 0.85, tane));
      alb *= 1.0 + 0.35 * smoothstep(0.86, 0.97, nD.g);
      gH += tane * 0.7;
    }` : ''}
    // zemin: leke, yama, taşçık, çatlak, aşınma
    float leke = smoothstep(0.58, 0.85, nA.g) * zeminW;
    alb *= 1.0 - 0.2 * leke; gRk *= 1.0 - 0.18 * leke;
    float tasc = smoothstep(0.8, 0.95, nC.b) * zeminW;
    alb *= 1.0 + 0.18 * tasc * (nB.r - 0.4); gH += tasc;
    float catlak = (1.0 - smoothstep(0.0, 0.03, nB.a)) * smoothstep(0.45, 0.65, nA.b) * zeminW * ${f(T.C)};
    alb *= 1.0 - 0.38 * catlak; gH -= catlak * 1.2;
    gRk *= mix(1.0, 0.86, smoothstep(0.45, 0.75, nA.r) * zeminW);
    // duvar: dikey kir izleri, dipte kir
    vec2 dk = vec2(dot(gP.xz, normalize(vec2(-gN.z, gN.x) + 1e-4)), gP.y);
    #ifdef GUCUZ
      float iz = 0.0;
    #else
      float iz = smoothstep(0.52, 0.86, texture2D(tGurultu, vec2(dk.x * 0.11, dk.y * 0.012)).g) * (0.55 + 0.45 * nA.r);
    #endif
    alb *= 1.0 - 0.15 * iz * gDik * ${f(T.K)};
    float dip = 1.0 - smoothstep(0.0, 0.85, gP.y);
    alb = mix(alb, alb * vec3(0.8, 0.76, 0.7), dip * 0.55 * ${f(T.K)} * (gDik + (1.0 - gYer) * 0.5));
    gRk *= 1.0 + dip * 0.12 * ${f(T.K)};
    diffuseColor.rgb *= alb;
    float gL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(vec3(gL), diffuseColor.rgb, ${f(T.S ?? 0.8)});
    diffuseColor.rgb *= min(1.0, 0.82 / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 1e-3)));
    gDetayR = gRk; gDetayH = gH * ${f(T.B)};
  }`;
}
function fotoGLSL(T) {
  const f = x => (+x || 0).toFixed(4), o = FOTO_ORT[T.F];
  return /* glsl */`{
      vec3 fa = abs(gN);
      vec2 fuv = (fa.y > fa.x && fa.y > fa.z ? gP.xz : (fa.x > fa.z ? gP.zy : gP.xy)) / ${f(T.FS)};
      vec3 fr = texture2D(tFotoR, fuv).rgb; vec3 fe = texture2D(tFotoE, fuv).rgb;
      #ifndef GUCUZ
        // tekrar eden deseni kırmak için ikinci, kaydırılmış örnek; büyük ölçekli gürültüyle karışır
        ${T.FD ? '' : `float fw = smoothstep(0.35, 0.65, nA.r);
        vec2 fuv2 = fuv * 0.79 + vec2(0.37, 0.61);
        fr = mix(fr, texture2D(tFotoR, fuv2).rgb, fw); fe = mix(fe, texture2D(tFotoE, fuv2).rgb, fw);`}
      #endif
      vec3 fn = fr / vec3(${o.map(f).join(',')});
      ${T.FT ? `alb *= mix(vec3(1.0), fn, 0.85);
      // yıpranma: dibe yakın kir ve pencere altlarından inen yağmur izleri (dikey uzatılmış doku)
      float yIz = texture2D(tFotoE, vec2((gP.x + gP.z) * 0.37, gP.y * 0.021)).g;
      alb *= (1.0 - 0.16 * smoothstep(0.5, 0.85, yIz)) * (1.0 - 0.2 * (1.0 - smoothstep(0.1, 1.5, gP.y)));` : `
      vec3 fc = fr * ${f(T.FK || 1)};
      float fl = dot(fc, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb = mix(fc, vec3(fl), ${f(T.FD || 0)});`}
      alb *= mix(1.0, fe.b, 0.6);
      gRk *= 0.7 + 0.6 * fe.g;
      gH += (fe.r - 0.5) * ${f(T.FH || 1)};
    }`;
}
// pencerenin arkasında sahte oda (iç mekân haritalama)
const PENCERE_GLSL = /* glsl */`
  {
    vec3 n = normalize(vYN); vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n) + 1e-5);
    vec3 rd = normalize(vYP - cameraPosition);
    vec3 lo = vec3(dot(vYP, t), vYP.y, dot(vYP, n)), ld = vec3(dot(rd, t), rd.y, dot(rd, n));
    #ifdef GVITRIN
      float W = 4.5, D = 5.0, yb = 0.0, yt = 3.1, kat = 0.0;
    #else
      float W = 3.3, D = 4.0, kat = vYP.y < 3.4 ? 0.0 : floor((vYP.y - 3.4) / 3.0) + 1.0;
      float yb = kat < 0.5 ? 0.0 : 3.4 + (kat - 1.0) * 3.0, yt = kat < 0.5 ? 3.4 : yb + 3.0;
      yb += 0.05; yt -= 0.05;
    #endif
    float cx = floor(lo.x / W), xl = cx * W, xr = xl + W;
    float tz = D / max(-ld.z, 1e-3);
    float tx = ld.x > 0.0 ? (xr - lo.x) / ld.x : (xl - lo.x) / min(ld.x, -1e-4);
    float ty = ld.y > 0.0 ? (yt - lo.y) / ld.y : (yb - lo.y) / min(ld.y, -1e-4);
    float tm = min(tz, min(tx, ty));
    vec3 h = lo + ld * tm;
    float oda = gHash(vec3(cx, kat, floor(lo.z * 0.3 + 0.5)));
    vec3 duvarR = mix(vec3(0.78, 0.72, 0.62), vec3(0.62, 0.68, 0.66), fract(oda * 7.3));
    vec3 c;
    float derin = clamp((lo.z - h.z) / D, 0.0, 1.0);
    if (tm == ty && ld.y < 0.0) c = mix(vec3(0.36, 0.24, 0.15), vec3(0.5, 0.4, 0.3), fract(oda * 3.1)) * (0.85 + 0.15 * sin(h.x * 9.0));
    else if (tm == ty) c = vec3(0.86, 0.84, 0.8);
    else if (tm == tx) c = duvarR * 0.8;
    else {
      c = duvarR * 0.92;
      // arka duvarda dolap / koltuk / tablo silueti
      float u = fract((h.x - xl) / W), v = (h.y - yb) / (yt - yb);
      if (fract(oda * 13.7) > 0.45 && u > 0.18 && u < 0.62 && v < 0.33) c = mix(vec3(0.25, 0.2, 0.17), vec3(0.32, 0.36, 0.42), fract(oda * 5.9));
      if (fract(oda * 17.1) > 0.5 && u > 0.6 && u < 0.82 && v > 0.45 && v < 0.7) c = vec3(0.55, 0.4, 0.3);
    }
    float isik = mix(1.0, 0.45, derin) * (1.0 - 0.35 * smoothstep(0.6, 1.0, (h.y - yb) / (yt - yb)) * step(tm, ty - 1e-3));
    float yanik = step(0.86, fract(oda * 23.3));
    #ifdef GYANIK
      yanik = 1.0;
    #endif
    vec3 ic = c * isik * (0.16 + yanik * 0.22 * vec3(1.0, 0.82, 0.6));
    #ifdef GVITRIN
      ic *= 1.6;
    #endif
    totalEmissiveRadiance = ic * gIcGuc;
    diffuseColor.rgb = vec3(0.015);
  }
`;
const ortakOnce = (sh, m) => {
  const y = m.userData.yuzey || 'genel';
  sh.uniforms.tGurultu = ortakU.tGurultu; sh.uniforms.gunesYon = ortakU.gunesYon; sh.uniforms.gunesRenk = ortakU.gunesRenk;
  sh.uniforms.gIcGuc = gIcGuc;
  Object.assign(sh.uniforms, CSMU);
  sh.vertexShader = 'varying vec3 vYP; varying vec3 vYN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vYP = position; vYN = normal;');
  const Tf = TUR[y] && TUR[y].F;
  if (Tf && ADIM >= 5) { const F = fotoYukle(Tf); sh.uniforms.tFotoR = F.r; sh.uniforms.tFotoE = F.e; }
  let fs = GLSL_ORTAK + 'uniform float gIcGuc;\n' + (Tf && ADIM >= 5 ? 'uniform sampler2D tFotoR; uniform sampler2D tFotoE;\n' : '') + sh.fragmentShader;
  const detay = ADIM >= 5 ? detayGLSL(y) : '';
  fs = fs.replace('void main() {', 'void main() {\n  float gDetayR = 1.0; float gDetayH = 0.0;');
  if (detay) fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n' + (KALITE === 0 ? '#define GUCUZ\n' : '') + detay);
  fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor * gDetayR, 0.04, 1.0);');
  if (detay) fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (gDetayH != 0.0) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    vec3 grad = sign(det) * (dFdx(gDetayH) * r1 + dFdy(gDetayH) * r2);
    normal = normalize(abs(det) * normal - grad);
  }`);
  // yaprak kartı: dışa bakan yumuşak normal ile kartın kendi (rastgele) yönü karışır; tüm yapraklar güneşe dönük olmasın
  if (ADIM >= 5 && y === 'yaprakF') fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 kv = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (dot(kv, vViewPosition) > 0.0) kv = -kv;
    normal = normalize(normal * 0.45 + kv * 0.55);
  }`);
  // yaprak: ince, mat yüzey; güneşe karşı bakınca beyaz parlama yapmasın
  if (ADIM >= 5 && y === 'yaprakF') fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor *= 0.35; material.specularF90 = 0.25;');
  if (ADIM >= 5 && (y === 'pencere' || y === 'vitrin')) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (y === 'vitrin' ? '#define GVITRIN\n' : '') + (m.userData.yanik ? '#define GYANIK\n' : '') + PENCERE_GLSL);
  if (ADIM >= 5 && (y === 'yaprak' || y === 'yaprakF')) fs = fs.replace('#include <opaque_fragment>', `
  {
    vec3 V = normalize(cameraPosition - vYP);
    float gec = pow(clamp(dot(-V, gunesYon), 0.0, 1.0), 4.0);
    outgoingLight += ${y === "yaprakF" ? "diffuseColor.rgb * diffuseColor.rgb * 3.0 * gunesRenk * gec * 0.3" : "diffuseColor.rgb * gunesRenk * gec * 0.35"};
  }
  #include <opaque_fragment>`);
  sh.fragmentShader = fs;
};
const gIcGuc = { value: 1 };
let KALITE = 2;
const anahtar = m => 'g' + (m.userData.yuzey || 'genel') + (m.userData.yanik ? 'y' : '') + ADIM + (KALITE === 0 ? 'u' : '');
function ortakKurucu(m) {
  m.defines = m.defines || {};
  m.defines.USE_CSM = 1; m.defines.CSM_CASCADES = csmSayi;
  m.userData.yuzey = m.userData.yuzey || 'genel';
  TUM.add(m);
}
export class GercekMat extends THREE.MeshStandardMaterial {
  constructor(p) { super(); this.roughness = 0.82; this.metalness = 0; if (p) this.setValues(p); ortakKurucu(this); }
  onBeforeCompile(sh) { ortakOnce(sh, this); }
  customProgramCacheKey() { return anahtar(this); }
}
export class GercekFizik extends THREE.MeshPhysicalMaterial {
  constructor(p) { super(); this.roughness = 0.42; this.metalness = 0; if (p) this.setValues(p); ortakKurucu(this); }
  onBeforeCompile(sh) { ortakOnce(sh, this); }
  customProgramCacheKey() { return anahtar(this); }
}
export const gercekOnce = (m, sh) => ortakOnce(sh, m);
export const gercekAnahtar = m => anahtar(m);

/* ---------- sis: gökyüzünden, bakış yönünde ufka yakın bulanık örnek ---------- */
function sisParcalari(renkler, yogunluk) {
  const dizi = renkler.map(c => `vec3(${c.map(v => v.toFixed(4)).join(',')})`).join(',');
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vSisYon;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vSisYon = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vSisYon;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  const vec3 SIS_R[16] = vec3[16](${dizi});
  vec3 sisRenk(vec3 d) {
    float a = (atan(d.z, d.x) / 6.2831853 + 0.5) * 16.0;
    int i0 = int(floor(a)) % 16; int i1 = (i0 + 1) % 16;
    return mix(SIS_R[i0], SIS_R[i1], fract(a));
  }
#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, sisRenk( normalize( vSisYon ) ), fogFactor );
#endif`;
  return new THREE.FogExp2('#ffffff', yogunluk);
}

/* ---------- tam ekran geçişleri ---------- */
const DUZ_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const tamEkran = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
tamEkran.frustumCulled = false;
const tamKam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const gecis = (R, mat, hedef) => { tamEkran.material = mat; R.setRenderTarget(hedef); R.render(tamEkran, tamKam); };
const SM = (fs, u, def) => new THREE.ShaderMaterial({ vertexShader: DUZ_V, fragmentShader: fs, uniforms: u, defines: def || {}, depthTest: false, depthWrite: false });

const AO_FS = /* glsl */`
uniform sampler2D tDerinlik; uniform mat4 pInv; uniform mat4 proj; uniform vec2 boyut; uniform vec2 tam; uniform float yaricap; uniform float guc;
varying vec2 vUv;
vec3 vp(vec2 uv) { uv = (floor(uv * tam) + 0.5) / tam; float d = texture2D(tDerinlik, uv).x; vec4 v = pInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float d0 = texture2D(tDerinlik, vUv).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vp(vUv);
  vec2 px = 1.0 / boyut;
  vec3 Pr = vp(vUv + vec2(px.x, 0.0)), Pl = vp(vUv - vec2(px.x, 0.0)), Pu = vp(vUv + vec2(0.0, px.y)), Pd = vp(vUv - vec2(0.0, px.y));
  vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
  vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
  vec3 N = normalize(cross(dx, dy));
  float rUv = yaricap * proj[1][1] / max(-P.z, 0.1) * 0.5;
  rUv = clamp(rUv, 3.0 * px.y, 0.25);
  float a0 = ign(gl_FragCoord.xy) * 6.2831853, top = 0.0, r2 = yaricap * yaricap;
  for (int i = 0; i < ORN; i++) {
    float f = (float(i) + 0.5) / float(ORN);
    float a = a0 + float(i) * 2.3999632;
    vec2 o = vec2(cos(a), sin(a)) * f * rUv * vec2(boyut.y / boyut.x, 1.0);
    vec3 v = vp(vUv + o) - P;
    float vv = dot(v, v), vn = dot(v, N);
    float fall = max(r2 - vv, 0.0);
    top += fall * fall * fall * max((vn - (0.012 * yaricap + 0.0025 * -P.z)) / (vv + 0.02 * r2), 0.0);
  }
  float ao = max(0.0, 1.0 - guc * 5.0 * top / (r2 * r2 * r2 * float(ORN)));
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}`;
const AO_BULANIK_FS = /* glsl */`
uniform sampler2D tAO; uniform sampler2D tDerinlik; uniform vec2 boyut; uniform vec2 yon; uniform float near; uniform float far;
varying vec2 vUv;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
void main() {
  float z0 = lin(texture2D(tDerinlik, vUv).x), top = 0.0, w = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + yon * float(i) / boyut;
    float z = lin(texture2D(tDerinlik, uv).x);
    float k = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(z - z0) / (0.03 * z0 + 0.05));
    top += texture2D(tAO, uv).r * k; w += k;
  }
  gl_FragColor = vec4(top / max(w, 1e-4), 0.0, 0.0, 1.0);
}`;
const ASAGI_FS = /* glsl */`
uniform sampler2D tKaynak; uniform vec2 piksel; uniform float ilk;
varying vec2 vUv;
vec3 k(vec2 o) { vec3 c = texture2D(tKaynak, vUv + o * piksel).rgb; return ilk > 0.5 ? c / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))) : c; }
void main() {
  vec3 c = (k(vec2(-1.0, -1.0)) + k(vec2(1.0, -1.0)) + k(vec2(-1.0, 1.0)) + k(vec2(1.0, 1.0))) * 0.25;
  if (ilk > 0.5) c = c / max(1.0 - dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
  gl_FragColor = vec4(c, 1.0);
}`;
const YUKARI_FS = /* glsl */`
uniform sampler2D tAlt; uniform sampler2D tBu; uniform vec2 piksel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tAlt, vUv + vec2(-1.0, -1.0) * piksel).rgb + texture2D(tAlt, vUv + vec2(1.0, -1.0) * piksel).rgb
         + texture2D(tAlt, vUv + vec2(-1.0, 1.0) * piksel).rgb + texture2D(tAlt, vUv + vec2(1.0, 1.0) * piksel).rgb
         + 2.0 * (texture2D(tAlt, vUv + vec2(-1.0, 0.0) * piksel).rgb + texture2D(tAlt, vUv + vec2(1.0, 0.0) * piksel).rgb
         + texture2D(tAlt, vUv + vec2(0.0, -1.0) * piksel).rgb + texture2D(tAlt, vUv + vec2(0.0, 1.0) * piksel).rgb)
         + 4.0 * texture2D(tAlt, vUv).rgb;
  gl_FragColor = vec4(c / 16.0 + texture2D(tBu, vUv).rgb, 1.0);
}`;
const SON_FS = /* glsl */`
uniform sampler2D tSahne; uniform sampler2D tAO; uniform sampler2D tBloom;
uniform float pozlama; uniform float aoGuc; uniform float bloomAg; uniform float zaman; uniform vec2 boyut; uniform float bloomBol;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 gir = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 cik = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c /= 0.6; c = gir * c; c = RRTAndODTFit(c); c = cik * c; return clamp(c, 0.0, 1.0);
}
vec3 notr(vec3 c) {
  const float bas = 0.8 - 0.04, ds = 0.15; float x = min(c.r, min(c.g, c.b)); float o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o;
  float p = max(c.r, max(c.g, c.b)); if (p < bas) return c; float d = 1.0 - bas; float yp = 1.0 - d * d / (p + d - bas); c *= yp / p; float g = 1.0 - 1.0 / (ds * (p - yp) + 1.0); return mix(c, vec3(yp), g);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float hs(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec3 c = texture2D(tSahne, vUv).rgb;
  float ao = texture2D(tAO, vUv).r;
  float lum = dot(c * pozlama, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(1.0, ao, aoGuc * (1.0 - smoothstep(0.35, 1.4, lum)));
  #ifdef SON_SINEMA
    vec3 bl = texture2D(tBloom, vUv).rgb / bloomBol;
    c = mix(c, bl, bloomAg);
    c = aces(c * pozlama);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(vec3(0.975, 0.99, 1.035), vec3(1.025, 1.0, 0.965), smoothstep(0.1, 0.75, l));
    vec2 vv = (vUv - 0.5) * vec2(boyut.x / boyut.y, 1.0);
    c *= mix(1.0, 0.8, smoothstep(0.45, 1.25, length(vv)));
    c = srgb(clamp(c, 0.0, 1.0));
    c += (hs(gl_FragCoord.xy + fract(zaman) * 517.0) - 0.5) * 0.022;
  #else
    c = srgb(clamp(notr(c * pozlama), 0.0, 1.0));
  #endif
  #ifdef AO_GOR
    c = vec3(ao);
  #endif
  gl_FragColor = vec4(c, 1.0);
}`;

/* ---------- kurulum ---------- */
let csmSayi = 4;
export function gorselKur(R, scene, cam) {
  ortakU.tGurultu.value = gurultuDokusu();
  ortakU.gunesRenk.value.copy(GUNES_RENK);
  const pmrem = new THREE.PMREMGenerator(R);
  const durum = { kalite: 2, csm: null, son: null, ao: null, kup: null, sayac: 0, dinamik: () => [], pozlama: 1, gunesI: 3 };

  // gökyüzü: Rayleigh + Mie saçılımı ve bulutlar, bir kez küp dokuya (HDR)
  const gok = new Sky(); gok.scale.setScalar(1000); gok.frustumCulled = false;
  const gu = gok.material.uniforms;
  gu.sunPosition.value.copy(GUNES_YON); gu.rayleigh.value = 1.25; gu.mieCoefficient.value = 0.0045; gu.mieDirectionalG.value = 0.78;
  gu.cloudCoverage.value = 0.38; gu.cloudDensity.value = 0.45; gu.cloudElevation.value = 0.55;
  const gokSahne = new THREE.Scene(); gokSahne.add(gok);
  const gokRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const gokSizRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const gokKam = new THREE.CubeCamera(1, 3000, gokRT);
  gu.showSunDisc.value = 1; gokKam.update(R, gokSahne);
  gokKam.renderTarget = gokSizRT; gu.showSunDisc.value = 0; gokKam.update(R, gokSahne);
  const gokEnv = pmrem.fromCubemap(gokSizRT.texture);

  // gökyüzünü örnekle: ufuk halkası (sis) + yarım küre ortalaması (pozlama)
  const ORNEK_W = 16, ORNEK_H = 5;
  const ornekRT = new THREE.WebGLRenderTarget(ORNEK_W, ORNEK_H);
  const ornekM = SM(/* glsl */`
    uniform samplerCube tKup; varying vec2 vUv;
    void main() {
      float az = (vUv.x - 0.5) * 6.2831853;
      float el = vUv.y < 0.2 ? 0.05 : (vUv.y - 0.2) / 0.8 * 1.5707;
      vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
      vec3 c = textureLod(tKup, d, 4.5).rgb;
      gl_FragColor = vec4(c / (1.0 + c), 1.0);
    }`, { tKup: { value: gokSizRT.texture } });
  gecis(R, ornekM, ornekRT);
  const px = new Uint8Array(ORNEK_W * ORNEK_H * 4); R.readRenderTargetPixels(ornekRT, 0, 0, ORNEK_W, ORNEK_H, px); R.setRenderTarget(null);
  const coz = (i) => { const v = [px[i], px[i + 1], px[i + 2]].map(x => Math.min(x, 254) / 255); return v.map(e => e / (1 - e)); };
  const ufuk = []; for (let i = 0; i < 16; i++) ufuk.push(coz(i * 4));
  // vUv.x = (i+.5)/16 → az; parçalardaki dizin, atan(d.z,d.x) ile aynı sıraya gelsin
  const sisR = []; for (let k = 0; k < 16; k++) { const az = (k / 16 - 0.5) * Math.PI * 2; const u = az / (Math.PI * 2) + 0.5; const i = Math.min(15, Math.floor(u * 16)); sisR.push(ufuk[i]); }
  let Lgok = 0, wt = 0;
  for (let y = 1; y < ORNEK_H; y++) for (let x = 0; x < ORNEK_W; x++) { const c = coz((y * ORNEK_W + x) * 4); const el = ((y + 0.5) / ORNEK_H - 0.2) / 0.8 * 1.5707; const w = Math.sin(Math.max(el, 0.01)) * Math.cos(el); Lgok += (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * w; wt += w; }
  Lgok /= wt;
  durum.Lgok = Lgok; LGOK = ADIM >= 2 ? Lgok : 0;
  gIcGuc.value = 1.6 * Math.max(Lgok, 0.05);
  // güneş şiddeti: gölgedeki yatay yüzey, güneşteki yüzeyin ~%30'u kadar parlak olsun (gökyüzü dolgusu)
  durum.gunesI = ADIM >= 2 ? 2.3 * Lgok * Math.PI / Math.sin(THREE.MathUtils.degToRad(YUKSEKLIK)) : 3.0;
  ortakU.gunesRenk.value.copy(GUNES_RENK).multiplyScalar(durum.gunesI / Math.PI);
  // pozlama: güneşteki en açık yüzey (beyaz ~0.85, yatay) yanmasın: ACES çıkışı ~0.8 (doğrusal)
  const beyaz = 0.85 * (durum.gunesI * Math.sin(THREE.MathUtils.degToRad(YUKSEKLIK)) / Math.PI + (ADIM >= 2 ? Lgok : 0));
  const acesF = x => { const v = x / 0.6; return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081); };
  let lo = 0.01, hi = 100; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (acesF(m) < 0.62) lo = m; else hi = m; }
  durum.pozlama = ADIM >= 8 ? lo / beyaz : 0.82 / beyaz;

  const sh = new THREE.SphericalHarmonics3(), taban = new Array(9).fill(0).map(() => 0), _d = new THREE.Vector3(), _b = [];
  for (let i = 0; i < 9; i++) _b.push(0);
  const shEkle = (d, c, w) => { THREE.SphericalHarmonics3.getBasisAt(d, _b); for (let i = 0; i < 9; i++) sh.coefficients[i].add(new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(_b[i] * w)); };
  let topW = 0;
  for (let y = 1; y < ORNEK_H; y++) for (let x = 0; x < ORNEK_W; x++) {
    const el = ((y + 0.5) / ORNEK_H - 0.2) / 0.8 * 1.5707, az = ((x + 0.5) / ORNEK_W - 0.5) * Math.PI * 2;
    _d.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const w = Math.cos(el) * (2 * Math.PI / ORNEK_W) * (1.5707 / (ORNEK_H - 1)); shEkle(_d, coz((y * ORNEK_W + x) * 4), w); topW += w;
  }
  const Ey = (ADIM >= 2 ? 2.3 * Lgok * Math.PI / Math.sin(THREE.MathUtils.degToRad(YUKSEKLIK)) : 3) * Math.sin(THREE.MathUtils.degToRad(YUKSEKLIK)) / Math.PI + Lgok;
  const yer = [0.2 * Ey * 1.0, 0.2 * Ey * 0.9, 0.2 * Ey * 0.78];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
    const el = -((y + 0.5) / 4) * 1.5707, az = ((x + 0.5) / 16 - 0.5) * Math.PI * 2;
    _d.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    shEkle(_d, yer, Math.cos(el) * (2 * Math.PI / 16) * (1.5707 / 4));
  }
  const sonda = new THREE.LightProbe(sh, 1); sonda.visible = false; scene.add(sonda);
  durum.sonda = sonda;
  if (ADIM >= 2) {
    scene.background = gokRT.texture;
    scene.environment = gokEnv.texture; scene.environmentIntensity = 1;
    scene.fog = sisParcalari(sisR, 0.0062);
  } else {
    scene.background = new THREE.Color('#9cc7ee');
  }

  /* gölgeler */
  function csmKur(k) {
    if (durum.csm) { durum.csm.remove(); durum.csm.dispose(); }
    const ayar = ADIM >= 3 ? (k >= 2 ? { n: 4, b: [3, 12, 40, 140], ms: 2048 } : k === 1 ? { n: 3, b: [5, 22, 140], ms: 1024 } : { n: 1, b: [32], ms: 1024 })
      : { n: 1, b: [140], ms: k >= 2 ? 2048 : 1024 };
    const csm = new CSM({
      maxFar: 140, cascades: ayar.n, mode: 'custom', parent: scene, shadowMapSize: ayar.ms, lightDirection: GUNES_YON.clone().negate(),
      camera: cam, lightIntensity: durum.gunesI, lightMargin: 60, shadowBias: -0.0002,
      customSplitsCallback: (n, near, far, br) => { for (let i = 0; i < n; i++) br.push(ayar.b[i] / far); },
    });
    csm.fade = false;
    csm.lights.forEach((l, i) => { l.color.copy(GUNES_RENK); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.6 * ayar.b[i] * 2.0 / ayar.ms * 4; l.castShadow = k > 0 || ADIM >= 3; });
    if (ADIM < 3) { csm.lights.forEach((l, i) => { if (i > 0) l.visible = false; }); }
    // ADIM<3: tek ışık, eski gibi oyuncunun etrafına oturan sabit gölge kutusu yerine tek kademe
    if (k === 0) csm.lights.forEach((l, i) => { l.visible = i === 0; });
    durum.csm = csm;
    if (csmSayi !== ayar.n) { csmSayi = ayar.n; for (const m of TUM) { m.defines.CSM_CASCADES = csmSayi; m.needsUpdate = true; } }
    csm.updateFrustums();
    csm._getExtendedBreaks(CSMU.CSM_cascades.value);
  }

  /* son işlem hedefleri */
  const rt = {};
  function hedefler() {
    const v = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, v.x), h = Math.max(1, v.y);
    for (const k in rt) rt[k].dispose();
    const dt = new THREE.DepthTexture(w, h, THREE.FloatType);
    rt.sahne = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: dt });
    const aw = Math.ceil(w / 2), ah = Math.ceil(h / 2);
    rt.ao1 = new THREE.WebGLRenderTarget(aw, ah); rt.ao2 = new THREE.WebGLRenderTarget(aw, ah);
    for (let i = 1; i <= 5; i++) {
      const bw = Math.max(1, Math.ceil(w / (2 ** i))), bh = Math.max(1, Math.ceil(h / (2 ** i)));
      rt['a' + i] = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType });
      rt['y' + i] = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType });
    }
    durum.w = w; durum.h = h;
  }
  const aoM = SM(AO_FS, { tDerinlik: { value: null }, pInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, boyut: { value: new THREE.Vector2() }, tam: { value: new THREE.Vector2() }, yaricap: { value: 0.55 }, guc: { value: 0.65 } }, { ORN: 12 });
  const aoBM = SM(AO_BULANIK_FS, { tAO: { value: null }, tDerinlik: { value: null }, boyut: { value: new THREE.Vector2() }, yon: { value: new THREE.Vector2() }, near: { value: 0.08 }, far: { value: 140 } });
  const asagiM = SM(ASAGI_FS, { tKaynak: { value: null }, piksel: { value: new THREE.Vector2() }, ilk: { value: 0 } });
  const yukariM = SM(YUKARI_FS, { tAlt: { value: null }, tBu: { value: null }, piksel: { value: new THREE.Vector2() } });
  const sonM = SM(SON_FS, { tSahne: { value: null }, tAO: { value: null }, tBloom: { value: null }, pozlama: { value: 1 }, aoGuc: { value: 0 }, bloomAg: { value: 0.04 }, zaman: { value: 0 }, boyut: { value: new THREE.Vector2() }, bloomBol: { value: 5 } }, Object.assign(ADIM >= 8 ? { SON_SINEMA: 1 } : {}, q.has('aogor') ? { AO_GOR: 1 } : {}));
  const beyazDoku = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); beyazDoku.needsUpdate = true;

  /* sahne yansıması: kameranın biraz önünden küp, pürüzlülüğe göre bulanık */
  function kupKur(k) {
    if (durum.kup) { durum.kup.rt.dispose(); durum.kup.p[0]?.dispose(); durum.kup.p[1]?.dispose(); }
    durum.kup = null;
    // kalite 0: ortam ışığı aynı gökyüzünden ama ucuz yoldan (SH sonda), yansıma haritası yok
    // hafif ayar da gökyüzü ortam ışığını kullanır (tek doku okuması, ucuz): yoksa gölgedeki duvarlar kapkara kalıyordu
    durum.sonda.visible = false;
    if (k === 0) { if (ADIM >= 2) scene.environment = gokEnv.texture; return; }
    // adım 4 geri alındı: sahne küpü resmi bulandırıyordu (k9 karşılaştırması); ?kup=1 ile denenir
    if (ADIM < 4 || !q.has('kup')) { if (ADIM >= 2) scene.environment = gokEnv.texture; return; }
    const boy = k >= 2 ? 256 : 128;
    const krt = new THREE.WebGLCubeRenderTarget(boy, { type: THREE.HalfFloatType, generateMipmaps: false });
    const kk = new THREE.CubeCamera(0.1, k >= 2 ? 140 : 60, krt);
    durum.kup = { rt: krt, kam: kk, p: [null, null], sira: 0, yuz: 0, adimYuz: k >= 2 ? 3 : 1, aralik: k >= 2 ? 1 : 2 };
  }
  const _v = new THREE.Vector3();
  function kupGuncelle() {
    const K = durum.kup; if (!K) return;
    if (K.yuz === 0) { cam.getWorldDirection(_v); K.kam.position.copy(cam.position).addScaledVector(_v, 1.2); K.kam.updateMatrixWorld(true); }
    const gizli = [];
    for (const o of durum.dinamik()) if (o && o.visible && o.position && o.getWorldPosition(_v).distanceTo(K.kam.position) < 8) { o.visible = false; gizli.push(o); }
    const bg = scene.background, au = R.shadowMap.autoUpdate, ac = R.autoClear;
    scene.background = gokSizRT.texture; R.shadowMap.autoUpdate = false;
    if (K.kam.coordinateSystem !== R.coordinateSystem) { K.kam.coordinateSystem = R.coordinateSystem; K.kam.updateCoordinateSystem(); }
    const kameralar = K.kam.children;
    for (let n = 0; n < K.adimYuz && K.yuz < 6; n++, K.yuz++) { R.setRenderTarget(K.rt, K.yuz); R.render(scene, kameralar[K.yuz]); }
    R.setRenderTarget(null);
    scene.background = bg; R.shadowMap.autoUpdate = au; R.autoClear = ac;
    for (const o of gizli) o.visible = true;
    if (K.yuz >= 6) {
      K.yuz = 0; K.sira ^= 1;
      K.p[K.sira] = pmrem.fromCubemap(K.rt.texture, K.p[K.sira]);
      scene.environment = K.p[K.sira].texture;
    }
  }

  function kaliteAyarla(k) {
    durum.kalite = k; KALITE = k;
    R.shadowMap.enabled = k > 0 || ADIM >= 3; R.shadowMap.type = THREE.PCFShadowMap;
    // hafif ayar: tek kademe yakın gölge, her karede değil 3 karede bir hesaplanır (saklanan gölge)
    R.shadowMap.autoUpdate = k > 0; durum.golgeSay = 0;
    csmKur(k);
    kupKur(k);
    durum.son = k > 0 && ADIM >= 3;
    aoM.defines.ORN = k >= 2 ? 12 : 8; aoM.needsUpdate = true;
    R.toneMapping = durum.son ? THREE.NoToneMapping : (ADIM >= 8 ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping);
    R.toneMappingExposure = ADIM >= 8 ? durum.pozlama : durum.pozlama * 1.0;
    for (const m of TUM) m.needsUpdate = true;
    if (durum.son) hedefler();
  }

  let zaman = 0;
  function ciz(dt) {
    zaman += dt;
    // hafif ayar: gölge çerçevesi ve gölge haritası birlikte, 3 karede bir yenilenir (arada eski haritayla tutarlı kalır)
    if (durum.kalite !== 0) durum.csm.update();
    else if (durum.golgeSay++ % 3 === 0) { durum.csm.update(); R.shadowMap.needsUpdate = true; }
    CSMU.cameraNear.value = cam.near; CSMU.shadowFar.value = Math.min(cam.far, 140);
    if (durum.kup && (++durum.sayac % durum.kup.aralik === 0)) kupGuncelle();
    if (!durum.son) { R.setRenderTarget(null); R.render(scene, cam); return; }
    const v = R.getDrawingBufferSize(_v2);
    if (v.x !== durum.w || v.y !== durum.h) hedefler();
    R.setRenderTarget(rt.sahne); R.render(scene, cam);
    // AO (yarım çözünürlük)
    aoM.uniforms.tDerinlik.value = rt.sahne.depthTexture;
    aoM.uniforms.pInv.value.copy(cam.projectionMatrixInverse); aoM.uniforms.proj.value.copy(cam.projectionMatrix);
    aoM.uniforms.boyut.value.set(rt.ao1.width, rt.ao1.height); aoM.uniforms.tam.value.set(durum.w, durum.h);
    gecis(R, aoM, rt.ao1);
    aoBM.uniforms.tDerinlik.value = rt.sahne.depthTexture; aoBM.uniforms.boyut.value.set(rt.ao1.width, rt.ao1.height);
    aoBM.uniforms.near.value = cam.near; aoBM.uniforms.far.value = cam.far;
    aoBM.uniforms.tAO.value = rt.ao1.texture; aoBM.uniforms.yon.value.set(1, 0); gecis(R, aoBM, rt.ao2);
    aoBM.uniforms.tAO.value = rt.ao2.texture; aoBM.uniforms.yon.value.set(0, 1); gecis(R, aoBM, rt.ao1);
    // bloom zinciri
    if (ADIM >= 8) {
      let kay = rt.sahne.texture;
      for (let i = 1; i <= 5; i++) {
        asagiM.uniforms.tKaynak.value = kay; asagiM.uniforms.ilk.value = i === 1 ? 1 : 0;
        const kw = i === 1 ? durum.w : rt['a' + (i - 1)].width, kh = i === 1 ? durum.h : rt['a' + (i - 1)].height;
        asagiM.uniforms.piksel.value.set(1 / kw, 1 / kh);
        gecis(R, asagiM, rt['a' + i]); kay = rt['a' + i].texture;
      }
      let alt = rt.a5.texture;
      for (let i = 4; i >= 1; i--) {
        yukariM.uniforms.tAlt.value = alt; yukariM.uniforms.tBu.value = rt['a' + i].texture;
        yukariM.uniforms.piksel.value.set(1 / rt['a' + (i + 1)].width, 1 / rt['a' + (i + 1)].height);
        gecis(R, yukariM, rt['y' + i]); alt = rt['y' + i].texture;
      }
      sonM.uniforms.tBloom.value = rt.y1.texture;
    }
    sonM.uniforms.tSahne.value = rt.sahne.texture; sonM.uniforms.tAO.value = ADIM >= 3 ? rt.ao1.texture : beyazDoku;
    sonM.uniforms.aoGuc.value = 0.9;
    sonM.uniforms.pozlama.value = durum.pozlama; sonM.uniforms.zaman.value = zaman; sonM.uniforms.boyut.value.set(durum.w, durum.h);
    gecis(R, sonM, null);
  }
  const _v2 = new THREE.Vector2();

  // yeni eklenen nesneler de gölge alsın (yalnızca görüntü)
  function golgeAlsin() {
    scene.traverse(o => { if (o.isMesh && o.material && (o.material.isMeshStandardMaterial) && !o.material.transparent) o.receiveShadow = true; });
  }
  setInterval(golgeAlsin, 2000);

  return {
    durum, ciz, kalite: kaliteAyarla, golgeAlsin,
    set dinamik(f) { durum.dinamik = f; },
  };
}
