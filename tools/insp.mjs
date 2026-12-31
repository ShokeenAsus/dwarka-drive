import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {getBounds} from '@gltf-transform/functions';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
for(const f of process.argv.slice(2)){const d=await io.read(f);console.log('==',f);for(const m of d.getRoot().listMaterials()){const t=m.getBaseColorTexture();console.log(' M',m.getName(),m.getBaseColorFactor().map(v=>+v.toFixed(2)).join(),m.getMetallicFactor().toFixed(2),m.getRoughnessFactor().toFixed(2),m.getAlphaMode(),t?t.getName()+t.getSize():'',m.listExtensions().map(e=>e.extensionName.slice(14)).join())}
for(const n of d.getRoot().listNodes()){if(!n.getMesh())continue;const b=getBounds(n),tr=n.getMesh().listPrimitives().reduce((s,p)=>s+(p.getIndices()?.getCount()||0)/3,0);const c=b.min.map((v,i)=>((v+b.max[i])/2).toFixed(2)),s=b.min.map((v,i)=>(b.max[i]-v).toFixed(2));console.log(' ',n.getName().slice(0,38),'|',n.getMesh().listPrimitives().map(p=>p.getMaterial()?.getName()).join('+'),'|',tr,'c',c.join(),'s',s.join())}}
