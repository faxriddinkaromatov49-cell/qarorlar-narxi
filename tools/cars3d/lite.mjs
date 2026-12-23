// Low-detail sedan for crowds (js/stage/cars.js, loadLite): node lite.mjs in.glb out.glb targetTriangles
// Needs: npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer (in a scratch folder), then pack with
// npx gltfpack -i out.glb -o ../../3d/lite.glb -kn -km -vp 12 -vn 8 -vc 8
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const [,,inp,out,target='520']=process.argv;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const doc=await io.read(inp), root=doc.getRoot();
const mat4=(n)=>n.getWorldMatrix();
const LAMP={lens:0.5,'lamp-led':0.5,headlight:0.5,taillight:1,'tail-red':1,'tail-led':1}, DROP=/^(plates|mirrors)$/;
let P=[],C=[],I=[]; const wheels=[];
for (const n of root.listNodes()) {
  if (/^cobalt/.test(n.getName())) n.setScale([1,1,1]);
}
for (const n of root.listNodes()) {
  if (/^wheel-/.test(n.getName())) wheels.push(n.getTranslation());
  const m=n.getMesh(); if(!m||/^(tire|rim)-/.test(n.getName())||DROP.test(n.getName())) continue;
  const w=mat4(n);
  for (const p of m.listPrimitives()) { const pos=p.getAttribute('POSITION'), idx=p.getIndices(), key=p.getMaterial().getName(), o=P.length/3, v=[0,0,0];
    for(let i=0;i<pos.getCount();i++){ pos.getElement(i,v); const x=w[0]*v[0]+w[4]*v[1]+w[8]*v[2]+w[12], y=w[1]*v[0]+w[5]*v[1]+w[9]*v[2]+w[13], z=w[2]*v[0]+w[6]*v[1]+w[10]*v[2]+w[14]; P.push(x,y,z); C.push(key==='paint'?1:0, LAMP[key]||0, /glass/.test(key)?1:0); }
    for(let i=0;i<idx.getCount();i++) I.push(idx.getScalar(i)+o); } }
// weld by position+class so that material borders stay sharp but the surface is connected
const map=new Map(), P2=[],C2=[],re=[]; for(let i=0;i<P.length/3;i++){ const k=[P[i*3],P[i*3+1],P[i*3+2]].map(v=>Math.round(v*500)).join()+'|'+C.slice(i*3,i*3+3).join(); let j=map.get(k); if(j===undefined){ j=P2.length/3; map.set(k,j); P2.push(P[i*3],P[i*3+1],P[i*3+2]); C2.push(C[i*3],C[i*3+1],C[i*3+2]); } re.push(j); }
let idx=new Uint32Array(I.map(i=>re[i])); const pos=new Float32Array(P2), col=new Float32Array(C2);
const [si,err]=MeshoptSimplifier.simplifyWithAttributes(idx,pos,3,col,3,[1.2,0.4,1.2],null,Math.floor(+target*3),0.2,['Permissive']);
console.log('body tris',idx.length/3,'->',si.length/3,'error',err.toFixed(4),'wheels',wheels.length);
// flat-ish shading would sparkle at this size: smooth normals by area, split at hard angles is not needed
const used=new Map(), VP=[],VC=[],VI=[]; for(const i of si){ let j=used.get(i); if(j===undefined){ j=VP.length/3; used.set(i,j); VP.push(pos[i*3],pos[i*3+1],pos[i*3+2]); VC.push(col[i*3],col[i*3+1],col[i*3+2]); } VI.push(j); }
const R=0.316, W=0.2, S=9; for(const [x,y,z] of wheels){ const s=Math.sign(x), o=VP.length/3; VP.push(x+s*W/2,y,z); VC.push(0,0,0.5); for(let i=0;i<S;i++){ const a=i/S*2*Math.PI; VP.push(x+s*W/2,y+R*Math.sin(a),z+R*Math.cos(a)); VC.push(0,0,0); VP.push(x-s*W/2,y+R*Math.sin(a),z+R*Math.cos(a)); VC.push(0,0,0); }
  for(let i=0;i<S;i++){ const a=o+1+i*2, b=o+1+((i+1)%S)*2; const f=s>0?[[o,b,a],[a,b,a+1],[b,b+1,a+1]]:[[o,a,b],[a,a+1,b],[b,a+1,b+1]]; f.forEach(t=>VI.push(...t)); } }
const n=VP.length/3, N=new Float32Array(n*3); for(let t=0;t<VI.length;t+=3){ const [a,b,c]=[VI[t],VI[t+1],VI[t+2]].map(i=>i*3), u=[0,1,2].map(k=>VP[b+k]-VP[a+k]), v=[0,1,2].map(k=>VP[c+k]-VP[a+k]), q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; [a,b,c].forEach(i=>{ for(let k=0;k<3;k++) N[i+k]+=q[k]; }); }
for(let i=0;i<n;i++){ const l=Math.hypot(N[i*3],N[i*3+1],N[i*3+2])||1; for(let k=0;k<3;k++) N[i*3+k]/=l; }
// colour = [paint, occlusion, lamp]; occlusion from height and the underside
const CC=new Float32Array(n*3); for(let i=0;i<n;i++){ const y=VP[i*3+1], t=Math.min(1,Math.max(0,(y-0.12)/0.5)); CC[i*3]=VC[i*3]; CC[i*3+1]=Math.min(1,(0.35+0.65*t)*(N[i*3+1]<-0.3?0.4:1)); CC[i*3+2]=VC[i*3+1]; }
const d=new Document(), buf=d.createBuffer(), acc=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);
const prim=d.createPrimitive().setAttribute('POSITION',acc('VEC3',new Float32Array(VP))).setAttribute('NORMAL',acc('VEC3',N)).setAttribute('COLOR_0',acc('VEC3',CC)).setIndices(acc('SCALAR',new Uint16Array(VI))).setMaterial(d.createMaterial('lite'));
d.createScene('lite').addChild(d.createNode('lite').setMesh(d.createMesh('lite').addPrimitive(prim)));
await new NodeIO().write(out,d); console.log('tris',VI.length/3,'verts',n);
