import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {demoBuild,catalog,resolve} from '../dist/catalog.js';
import {plugSet,plugRotation} from '../dist/cable-plugs.js';
import {cablesFor,portsFor} from '../dist/wiring.js';
import {harnessGeometry,installedHarness,selectHarness,splineTube,previewTube,routeTube} from '../dist/cable-geometry.js';
import {geometryAccelerated,useGeometryKernel} from '../dist/geometry-kernel.js';
import {batchDetails} from '../dist/static-batch.js';
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,Vector3,Matrix4} from '../dist/vendor/three.module.js';

const three=new URL('../dist/vendor/three.module.js',import.meta.url).href;
const hooks=registerHooks({resolve(name,context,next){return next(name==='three'?three:name,context);}});
const {PCScene}=await import('../dist/scene.js');
const {packMarkings}=await import('../dist/surface-details.js');
hooks.deregister();
const wasm=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../dist/geometry.wasm',import.meta.url))));
test.afterEach(()=>useGeometryKernel(null));

function compare(generate){
 useGeometryKernel(null);
 const js=generate();
 useGeometryKernel(wasm);
 const rust=generate();
 assert.ok(geometryAccelerated());
 assert.equal(rust.type,'BufferGeometry');
 assert.deepEqual(rust.index.array,js.index.array);
 for(const [name,attr] of Object.entries(js.attributes)){
  const result=rust.attributes[name].array;
  assert.equal(result.length,attr.array.length);
  assert.ok(result.every((n,i)=>Math.abs(attr.array[i]-n)<1e-5),name);
 }
 js.dispose();rust.dispose();
}

test('Both backends preserve the full routing, stripes and end rings of installed cables',()=>{
 for(const build of [demoBuild,{...demoBuild,case:'h7-flow',gpu:'rx7900xtx-pulse',cooler:'aio-le360-v2'}]){
  for(const cable of cablesFor(build))compare(()=>harnessGeometry(cable));
 }
 const path=[[0,0,0],[0,0,0],[1,0,0],[1,2,0],[1,2,-3]];
 compare(()=>routeTube(path,.044,8,.22));
 assert.throws(()=>routeTube([[1,1,1],[1,1,1]],.03),RangeError);
});

test('Catmull-Rom tubing, plug orientation and reusable drag buffers match Three.js',()=>{
 const path=[[.47,.73,-.21],[.67,.66,-.08],[.73,.65,.52],[.55,.69,1.3]];
 compare(()=>splineTube(path,26,.026,8));
 compare(()=>splineTube(path.map(p=>new Vector3(...p)),22,.04,5));
 const [lead]=cablesFor(demoBuild),a=new Vector3(),b=new Vector3();
 compare(()=>previewTube(lead.points,.018,geometryAccelerated()?b:a));
 assert.ok(a.distanceTo(b)<1e-6);
 const first=previewTube(path,.03,a);
 first.computeBoundingSphere();
 const next=previewTube(lead.points,.03,b,first);
 assert.equal(first,next);
 assert.equal(next.boundingSphere,null);
 const snapshot=next.attributes.position.array.slice();
 harnessGeometry(lead);
 assert.deepEqual(next.attributes.position.array,snapshot);
});

test('Static batches retain nonuniform transforms, normals and colors and exclude RGB, named and hidden meshes',()=>{
 useGeometryKernel(wasm);
 const root=new Group();
 for(let i=0;i<5;i++){
  const m=new Mesh(new BoxGeometry(),new MeshStandardMaterial({color:i===0?0xff0000:0x00ff00}));
  m.position.set(i,2,-3);m.rotation.set(.4,.23,.7);m.scale.set(1,2,3);
  if(i===2)m.visible=false;
  if(i===3)m.material.userData.lighting={};
  if(i===4)m.name='port';
  root.add(m);
 }
 const [a,b,...reserved]=root.children;
 batchDetails(root);
 assert.equal(root.children.length,4);
 assert.ok(reserved.every(m=>m.parent===root));
 const combined=root.children.at(-1),geo=combined.geometry;
 assert.equal(geo.index.count,a.geometry.index.count*2);
 for(const [i,mesh] of [a,b].entries()){
  const ref=mesh.geometry.clone().applyMatrix4(mesh.matrix);
  for(const key of ['position','normal','uv']){
   const attr=ref.attributes[key].array;
   assert.ok(attr.every((v,n)=>Math.abs(geo.attributes[key].array[attr.length*i+n]-v)<1e-6));
  }
  assert.deepEqual(new Vector3().fromBufferAttribute(geo.attributes.color,i*24).toArray(),mesh.material.color.toArray());
 }
});

test('Pin arrays and heatsink fins keep the same transforms, colors and triangle counts',()=>{
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(s,k)=>s[k]??(()=>{})});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 function snapshot(instance,key,part,build){
  useGeometryKernel(instance);
  const scene=Object.assign(Object.create(PCScene.prototype),{root:new Group(),fans:[],currentBuild:build});
  const group=scene['make'+key](resolve(build)[part])||scene.caseGroup;
  packMarkings(group);batchDetails(group);
  assert.equal(geometryAccelerated(),!!instance);
  const rows=[];let triangles=0,lights=0,anchors=0;
  group.traverse(mesh=>{
   if(mesh.userData.externalPort)anchors++;
   if(mesh.material?.userData.lighting)lights++;
   if(!mesh.isMesh)return;
   triangles+=(mesh.geometry.index||mesh.geometry.attributes.position).count/3*(mesh.isInstancedMesh?mesh.count:1);
   if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return;
   const matrix=new Matrix4();
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    rows.push([...matrix.elements,...(mesh.instanceColor?new Vector3().fromBufferAttribute(mesh.instanceColor,i):mesh.material.color).toArray()].map(n=>Math.round(n*1e5)).join(','));
   }
  });
  return {rows:rows.sort(),triangles,lights,anchors};
 }
 try{
  for(const [part,key] of [['motherboard','Motherboard'],['gpu','GPU'],['cooler','Cooler'],['case','Case']]){
   for(const item of catalog[part]){
    const build={...demoBuild,[part]:item.id};
    if(item.type==='aio')build.case='h7-flow';
    const slow=snapshot(null,key,part,build),fast=snapshot(wasm,key,part,build);
    assert.deepEqual(fast,slow,item.id);
   }
  }
 }finally{delete globalThis.document;}
});
test('Moving a shared PSU lead hides just its fitted end and restores every instance',()=>{
 for(const b of [demoBuild,{...demoBuild,motherboard:'b450m-hdv-r4',psu:'exegate-400ppe',storage:'cbr-bs24b-128'}]){
  const list=cablesFor(b),targets=portsFor(b),batch=plugSet(list,targets);
  const original=batch.instanceMatrix.array.slice(),colors=batch.instanceColor.array.slice();
  const total=batch.count;
  for(const c of list){
   const t=targets[c.id],direction=new Vector3(1,0,0).applyQuaternion(plugRotation(c.id,t.axis));
   const last=c.points.at(-1),end=new Vector3(...c.points.at(-2)).sub(new Vector3(...last)).normalize();
   assert.ok(direction.dot(end)>.99,c.id+' faces out of socket');
   batch.hidePlug(c.id);assert.ok(batch.count<total);
  }
  batch.hidePlug(null);
  assert.equal(batch.count,total);
  assert.deepEqual(batch.instanceColor.array,colors);
  assert.deepEqual(batch.instanceMatrix.array,original);
  batch.dispose();batch.geometry.dispose();batch.material.dispose();
 }
});

test('Welding a sleeve preserves every indexed position, normal and stripe in both backends',()=>{
 for(const kernel of [null,wasm]){
  useGeometryKernel(kernel);
  const cables=cablesFor({...demoBuild,storage:'netac-sa500-120',cooler:'aio-le240-v2'});
  const combined=installedHarness(cables);
  let before=0;
  for(const cable of cables){
   const source=harnessGeometry(cable),{start,count}=combined.userData.ranges.get(cable.id);
   before+=Object.values(source.attributes).reduce((sum,a)=>sum+a.array.byteLength,source.index.array.byteLength);
   assert.equal(source.index.count,count);
   for(const name of ['position','normal','color']){
    const a=combined.attributes[name].array,b=source.attributes[name].array;
    let err=0;
    for(let i=0;i<count;i++){
     const x=3*combined.index.array[start+i],y=3*source.index.array[i];
     for(let k=0;k<3;k++)err=Math.max(err,Math.abs(a[x+k]-b[y+k]));
    }
    assert.ok(err<1e-6,cable.id+' '+name+' changed by '+err);
   }
   source.dispose();
  }
  const bytes=Object.values(combined.attributes).reduce((sum,a)=>sum+a.array.byteLength,combined.index.array.byteLength);
  assert.ok(bytes<.80*before);
  combined.dispose();
 }
});

test('Cable batching preserves geometry, colors and picking when only some leads change',()=>{
 const list=cablesFor({...demoBuild,storage:'netac-sa500-120'});
 const combined=installedHarness(list);
 assert.deepEqual(combined.groups,[{start:0,count:combined.index.count,materialIndex:0}]);
 const partial=list.filter((_,i)=>i%2===1).reverse();
 const old=installedHarness(partial,combined);
 const rebuilt=installedHarness(partial);
 for(const [name,attr] of Object.entries(rebuilt.attributes))assert.deepEqual(old.attributes[name].array,attr.array);
 assert.deepEqual(old.index.array,rebuilt.index.array);
 for(const {id} of partial){
  const {start,count}=old.userData.ranges.get(id);
  selectHarness(old,id);
  assert.deepEqual(old.groups.filter(g=>g.materialIndex),[{start,count,materialIndex:1}]);
  assert.ok(old.groups.length<=3);
  assert.ok(old.groups.find(g=>g.materialIndex)?.count>0);
  assert.equal(old.groups.reduce((n,g)=>n+g.count,0),old.index.count);
  selectHarness(old,id,true);
  assert.equal(old.groups.reduce((n,g)=>n+g.count,0),old.index.count-count);
  assert.ok(old.groups.every(g=>g.start+g.count<=start||g.start>=start+count));
 }
 selectHarness(old,'missing');
 assert.equal(old.groups.length,1);
 const repeated=Array.from({length:Math.ceil(65536/combined.attributes.position.count)},(_,i)=>list.map(c=>({...c,id:c.id+i}))).flat();
 const large=installedHarness(repeated);
 assert.ok(large.index.array instanceof Uint32Array);
 assert.equal(large.index.array[large.index.count-1],combined.index.array.at(-1)+large.attributes.position.count-combined.attributes.position.count);
 for(const geo of [old,rebuilt,large,combined])geo.dispose();
});
