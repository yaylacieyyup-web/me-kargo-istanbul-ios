import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const d = await io.read(f); const r = d.getRoot();
  const mats = r.listMaterials().map(m => m.getName() + ':' + m.getBaseColorFactor().slice(0,3).map(v=>v.toFixed(2)).join(','));
  let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9];
  for (const me of r.listMeshes()) for (const p of me.listPrimitives()) { const a=p.getAttribute('POSITION'); const lo=a.getMin([]), hi=a.getMax([]); for(let i=0;i<3;i++){mn[i]=Math.min(mn[i],lo[i]);mx[i]=Math.max(mx[i],hi[i]);} }
  console.log(f, 'meshes', r.listMeshes().length, 'nodes', r.listNodes().map(n=>n.getName()).join('|').slice(0,200), '\n  ', mats.join(' '), '\n   bb', mn.map(v=>v.toFixed(2)), mx.map(v=>v.toFixed(2)));
}
