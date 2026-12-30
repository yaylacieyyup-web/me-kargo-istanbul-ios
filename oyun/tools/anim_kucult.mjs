// Animasyon paketini küçült: sadece dönüşler (+pelvis konumu), yüz kemiklerini at, yeniden örnekle, meshopt ile sıkıştır
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { resample, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const [giris, cikis] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(giris);
const SIL = (process.env.SIL || '').split(',').filter(Boolean), MAKS = +(process.env.MAKS || 12);
for (const anim of doc.getRoot().listAnimations()) if (SIL.includes(anim.getName())) { for (const ch of anim.listChannels()) ch.dispose(); for (const s of anim.listSamplers()) s.dispose(); anim.dispose(); }
const YUZ = /Eye|Jaw|Lip|Tongue|Mouth|Masseter|Caninus|Cheek|Eyebrow|Nose|Nub|Footsteps|Finger[0-4][12]/;
let sil = 0;
for (const anim of doc.getRoot().listAnimations()) {
  for (const ch of anim.listChannels()) {
    const n = ch.getTargetNode(), yol = ch.getTargetPath(), ad = n ? n.getName() : '';
    const tut = n && yol === 'rotation' ? !YUZ.test(ad) : (yol === 'translation' && ad === 'Bip01 Pelvis');
    if (!tut) { const s = ch.getSampler(); ch.dispose(); s.dispose(); sil++; }
  }
}
// 30 fps'e indir (her ikinci kare)
for (const anim of doc.getRoot().listAnimations()) for (const s of anim.listSamplers()) {
  const inp = s.getInput(), out = s.getOutput(); const n = inp.getCount(); if (n < 4) continue;
  const es = out.getElementSize(), ti = inp.getArray(), to = out.getArray();
  const idx = []; for (let i = 0; i < n && ti[i] <= MAKS; i += 2) idx.push(i); if (ti[n - 1] <= MAKS && idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const ni = new Float32Array(idx.length), no = new Float32Array(idx.length * es);
  idx.forEach((k, j) => { ni[j] = ti[k]; for (let e = 0; e < es; e++) no[j * es + e] = to[k * es + e]; });
  s.setInput(doc.createAccessor().setType('SCALAR').setArray(ni).setBuffer(inp.getBuffer()));
  s.setOutput(doc.createAccessor().setType(out.getType()).setArray(no).setBuffer(out.getBuffer()));
}
await doc.transform(resample({ tolerance: 0.0015 }), dedup(), prune({ keepLeaves: true }));
if (process.env.SIKISTIR !== '0') doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(cikis, doc);
console.log('silinen kanal', sil);
