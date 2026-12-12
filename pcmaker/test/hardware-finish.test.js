import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {catalog,demoBuild} from '../dist/catalog.js';

const threeURL=new URL('../dist/vendor/three.module.js',import.meta.url).href;
registerHooks({resolve(name,context,next){return next(name==='three'?threeURL:name,context);}});
const {PCScene}=await import('../dist/scene.js');
const {Group,Matrix4,Vector3}=await import(threeURL);
const canvasContext=new Proxy({
 createLinearGradient:()=>({addColorStop(){}}),
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
},{get(state,key){return state[key]??(()=>{});}});
globalThis.document={createElement:()=>({getContext:()=>canvasContext})};

function fixture(category,part){
 const scene=Object.create(PCScene.prototype);
 Object.assign(scene,{root:new Group(),fans:[],currentBuild:{...demoBuild,[category]:part.id}});
 return scene;
}

// Compare parallel, same-facing surfaces after batching. Opposing faces touching
// at an assembly seam are expected, as are tiny floating-point errors at edges.
function checkFaces(group,id){
 group.updateMatrixWorld(true);
 const boxes=[];
 group.traverse(mesh=>{
  if(mesh.geometry?.type!=='BoxGeometry')return;
  mesh.geometry.computeBoundingBox();
  for(let i=0;i<(mesh.count??1);i++){
   const matrix=new Matrix4();
   if(mesh.isInstancedMesh)mesh.getMatrixAt(i,matrix);
   matrix.premultiply(mesh.matrixWorld);
   if(matrix.elements.slice(0,12).filter(n=>Math.abs(n)>1e-6).length>3)continue;
   const box=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
   boxes.push({min:box.min.toArray(),max:box.max.toArray()});
  }
 });
 assert.ok(boxes.length,id);
 for(let axis=0;axis<3;axis++)for(const face of ['min','max']){
  boxes.sort((a,b)=>a[face][axis]-b[face][axis]);
  const u=(axis+1)%3,v=(axis+2)%3;
  for(let i=0;i<boxes.length;i++){
   const a=boxes[i];
   for(let j=i+1;j<boxes.length;j++){
    const b=boxes[j];
    if(b[face][axis]-a[face][axis]>1e-5)break;
    const du=Math.min(a.max[u],b.max[u])-Math.max(a.min[u],b.min[u]);
    const dv=Math.min(a.max[v],b.max[v])-Math.max(a.min[v],b.min[v]);
    if(du>0&&dv>0&&du*dv>=.000015)assert.fail(id+' overlapping '+face+' faces on '+'xyz'[axis]+' at '+a[face][axis]);
   }
  }
 }
}

test('No overlapping coplanar box faces in internal hardware across the catalog',()=>{
 const methods={motherboard:'makeMotherboard',gpu:'makeGPU',cooler:'makeCooler',cpu:'makeCPU',ram:'makeRAM',storage:'makeStorage',psu:'makePSU'};
 for(const [category,method] of Object.entries(methods))for(const part of catalog[category]){
  const group=fixture(category,part)[method](part);
  checkFaces(group,part.id);
  group.traverse(node=>{node.geometry?.dispose();node.material?.map?.dispose();node.material?.dispose();});
 }
});

test('GPU shroud sizing keeps rotors circular and leaves passive cards fanless',()=>{
 for(const part of catalog.gpu){
  const scene=fixture('gpu',part);
  scene.makeGPU(part).updateMatrixWorld(true);
  assert.equal(scene.fans.length,part.fans,part.id);
  for(const {rotor} of scene.fans){
   const scale=rotor.getWorldScale(new Vector3());
   assert.ok(Math.abs(scale.x-scale.y)<1e-5,part.id);
   if(part.color==='#e6e8eb')assert.equal(rotor.children.find(m=>m.isInstancedMesh).material.color.getHex(),0xe6ebed);
  }
 }
});

test('Lower headers on Micro-ATX boards clear the RX 9070 XT shroud',()=>{
 const board=catalog.motherboard.find(p=>p.id==='b760m-p-ddr4');
 const card=catalog.gpu.find(p=>p.id==='rx9070xt-pulse');
 const scene=fixture('motherboard',board);
 scene.currentBuild.gpu=card.id;
 scene.root.add(scene.makeMotherboard(board),scene.makeGPU(card));
 checkFaces(scene.root,board.id+'/'+card.id);
});
