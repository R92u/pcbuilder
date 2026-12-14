import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {catalog,demoBuild} from '../dist/catalog.js';
import {caseLayout} from '../dist/layout.js';
import {aioMount} from '../dist/aio.js';
import {fanMounts,fanMountRails} from '../dist/fan-layout.js';

const threeURL=new URL('../dist/vendor/three.module.js',import.meta.url).href;
registerHooks({resolve(name,context,next){return next(name==='three'?threeURL:name,context);}});
const {PCScene}=await import('../dist/scene.js');
const {makeChassis}=await import('../dist/case-model.js');
const {Box2,Box3,Group,Vector3,Raycaster,RepeatWrapping}=await import(threeURL);
const canvasContext=new Proxy({
 createLinearGradient:()=>({addColorStop(){}}),
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
},{get:(target,key)=>target[key]??(()=>{})});
globalThis.document={createElement:()=>({getContext:()=>canvasContext})};

function chassis(part,cooler=demoBuild.cooler){
 const scene=Object.create(PCScene.prototype);
 Object.assign(scene,{root:new Group(),fans:[],currentBuild:{...demoBuild,case:part.id,cooler}});
 const shell=makeChassis.call(scene,part);
 shell.updateWorldMatrix(true,true);
 return {scene,shell};
}

function checkShell(part,cooler){
 const {scene,shell}=chassis(part,cooler);
 const faces=[],frame=caseLayout(part);
 const rails=fanMountRails(frame,fanMounts(scene.currentBuild));
 for(const rail of rails)scene.box(shell,...rail.size,...rail.position,0x353e44);
 shell.updateWorldMatrix(true,true);
 let filters=0;
 shell.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const {geometry,material}=mesh;
  if(material.map?.wrapS===RepeatWrapping){
   filters++;
   assert.equal(material.transparent,true);
   assert.equal(material.depthWrite,false);
   assert.equal(material.alphaTest,0);
   assert.ok(mesh.renderOrder<scene.glass.renderOrder);
   const bounds=new Box3().setFromObject(mesh);
   if(bounds.min.z>frame.front)for(const rail of rails.filter(r=>r.wall==='front'))
    assert.ok(bounds.min.z>rail.position[2]+rail.size[2]/2,'front mesh intersects fan rail');
  }
  if(geometry.type==='ExtrudeGeometry'){
   const shape=geometry.parameters.shapes;
   const bounds=new Box2().setFromPoints(shape.getPoints());
   for(const hole of shape.holes)for(const p of hole.getPoints())
    assert.ok(bounds.containsPoint(p),`opening outside panel at ${p.toArray()}`);
  }
  if(geometry.type!=='BoxGeometry'||mesh.rotation.x||mesh.rotation.y||mesh.rotation.z)return;
  const box=new Box3().setFromObject(mesh),lo=box.min.toArray(),hi=box.max.toArray();
  // Compare only same-facing outer planes. Abutting edges and opposite
  // faces at a mounting surface are normal, unlike duplicate painted faces.
  for(let axis=0;axis<3;axis++)for(const side of ['min','max']){
   const pos=(side==='min'?lo:hi)[axis];
   for(const f of faces){
    if(f.axis!==axis||f.side!==side||Math.abs(f.pos-pos)>.0001)continue;
    const span=j=>Math.max(0,Math.min(f.hi[j],hi[j])-Math.max(f.lo[j],lo[j]));
    const area=span((axis+1)%3)*span((axis+2)%3);
    assert.ok(area<.0015,`coplanar faces on ${'xyz'[axis]}=${pos} at ${f.lo} and ${lo}`);
   }
   faces.push({axis,side,pos,lo,hi});
  }
 });
 assert.ok(filters>=2);
 const x=(frame.side+frame.back)/2;
 const covered=(y,z)=>new Raycaster(new Vector3(x,y,z),new Vector3(0,0,-1),0,1.03).intersectObject(shell).length>0;
 if(part.family==='focus-g')assert.ok(covered(3.57,frame.front+1),'gap under the drive bays');
 if(part.id.startsWith('pop-air'))assert.ok(covered(1.28,frame.front+1),'gap above the lower door');
}

for(const part of catalog.case){
 test(`${part.id} has clean panels, open filters and intact cutouts`,()=>checkShell(part));
 const radiators=new Map();
 for(const cooler of catalog.cooler){
  const mount=aioMount({case:part,cooler});
  if(mount)radiators.set(mount.size,cooler.id);
 }
 for(const [size,id] of radiators)
  test(`${part.id} radiator rails clear the fascia with a ${size} mm AIO`,()=>checkShell(part,id));
}

test('CC560 reflected light follows the front fans and the off switch',()=>{
 const {scene}=chassis(catalog.case.find(p=>p.id==='cc560'));
 Object.assign(scene,{invalidateShadows(){},renderFanMarkers(){},makeCaseFlows(){}});
 scene.setFanLayout();
 const reflections=()=>scene.caseFans.children.find(mesh=>mesh.isInstancedMesh&&mesh.userData.ignoreInspect);
 const glow=reflections();
 assert.equal(glow.count,6);
 scene.setLighting({mode:'off'});glow.onBeforeRender();
 assert.equal(glow.material.opacity,0);
 scene.setLighting({mode:'color'});glow.onBeforeRender();
 assert.ok(glow.material.opacity>0);
 scene.setFanLayout(scene.fanLayout.filter(f=>f.slot==='rear-1'));
 assert.equal(reflections(),undefined);
});

test('shared fan housings follow only the grabbed fan and return exactly on cancel',async()=>{
 const {PerspectiveCamera}=await import(threeURL);
 for(const part of catalog.case){
  const {scene}=chassis(part);
  Object.assign(scene,{invalidateShadows(){},renderFanMarkers(){},makeCaseFlows(){},controls:{},
   camera:new PerspectiveCamera(38,1,.1,80),fanMarkers:[],container:{getBoundingClientRect:()=>({left:0,top:0,width:500,height:500})}});
  scene.camera.position.set(6,5,8);scene.camera.lookAt(0,2,0);scene.camera.updateMatrixWorld();
  scene.root.rotation.y=.72;scene.root.scale.setScalar(.76);
  scene.setFanLayout();
  const shells=scene.caseFans.children.filter(m=>m.userData.fanIds);
  if(part.id==='cc560')assert.ok(shells.length>=3);
  const old=shells.map(m=>m.instanceMatrix.array.slice());
  for(const spec of scene.fanLayout){
   const f=scene.caseFanMeshes.get(spec.id),origin=f.position.clone();
   const btn={setPointerCapture(){},hasPointerCapture(){return false;},classList:{add(){}}};
   scene.bindFanDrag(btn,spec);
   const p={pointerId:6,button:0,clientX:223,clientY:157,stopPropagation(){},preventDefault(){}};
   btn.onpointerdown(p);btn.onpointermove(p);
   assert.ok(origin.distanceTo(f.position)<1e-6,'grabbing an edge should not shift the hub');
   btn.onpointermove({...p,clientX:278,clientY:219});
   const delta=f.position.clone().sub(origin);assert.ok(delta.length()>.1);
   shells.forEach(({instanceMatrix,userData},n)=>{
    for(const [i,id] of userData.fanIds.entries()){
     const shift=new Vector3().fromArray(instanceMatrix.array,i*16+12).sub(new Vector3().fromArray(old[n],i*16+12));
     if(id===spec.id)assert.ok(shift.distanceTo(delta)<1e-6);else assert.equal(shift.lengthSq(),0);
    }
   });
   btn.onpointercancel(p);assert.deepEqual(f.position,origin);
   shells.forEach((m,n)=>assert.deepEqual(m.instanceMatrix.array,old[n]));
  }
 }
});
