import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {catalog,demoBuild,resolve} from '../dist/catalog.js';
import {caseLayout,frontIOPosition} from '../dist/layout.js';
import {plugSet} from '../dist/cable-plugs.js';
import {cablesFor,portsFor} from '../dist/wiring.js';
import {beginCableDrag,cableDragPoint,cablePreviewPoints,previewTube} from '../dist/cable-geometry.js';
import {peripheralById} from '../dist/peripherals.js';
import {deskPlacement,DESK_Y,routeError} from '../dist/peripheral-connections.js';
import {Group,PerspectiveCamera,Vector2,Vector3,Mesh,Matrix4} from '../dist/vendor/three.module.js';

const threeURL=new URL('../dist/vendor/three.module.js',import.meta.url).href;
const hooks=registerHooks({resolve(name,context,next){return next(name==='three'?threeURL:name,context);}});
const {createCaseRoot,PCScene}=await import('../dist/scene.js');
const {WorkplaceScene}=await import('../dist/workplace-scene-v4.js');
const {PeripheralCables}=await import('../dist/peripheral-cables.js');
const {CameraControls}=await import('../dist/camera-controls.js');
const {packMarkings}=await import('../dist/surface-details.js');
hooks.deregister();

const context=new Proxy({
 createLinearGradient:()=>({addColorStop(){}}),
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
},{get:(target,key)=>target[key]??(()=>{})});
globalThis.document={createElement:()=>({getContext:()=>context})};

function fixture(desk){
 const root=createCaseRoot(),camera=new PerspectiveCamera(36,1.5,.1,220);
 if(desk){
  root.rotation.y=-Math.PI/2;
  root.position.set(6,DESK_Y-.045,-.6);
 }
 camera.position.set(8,5,-8);
 const pc=Object.create(desk?WorkplaceScene.prototype:PCScene.prototype);
 Object.assign(pc,{root,camera,controls:new CameraControls(camera,null),currentBuild:{...demoBuild},
  scene:new Group(),peripheralRoot:new Group(),fans:[],rearPanel:{},workplaceReady:desk,
  cableFlight:{cancel(){}},reduceMotion:{matches:true},endCableDrag(){},updateMarkers(){},updateFanMarkers(){},invalidateShadows(){}});
 pc.scene.add(root,pc.peripheralRoot);
 return pc;
}

for(const desk of [false,true]){
 const mode=desk?'workplace':'builder';
 test(`${mode} frames the glass to the left of the fascia and faces the requested wall`,()=>{
  const pc=fixture(desk),{camera,root}=pc;
  const project=(...xyz)=>root.localToWorld(new Vector3(...xyz)).project(camera);
  for(const part of catalog.case){
   pc.currentBuild.case=part.id;
   const f=caseLayout(part),cx=(f.side+f.back)/2;
   for(const aspect of [1.6,.68]){
    camera.aspect=aspect;camera.updateProjectionMatrix();pc.view('assembly');camera.updateMatrixWorld();
    assert.ok(project(f.side,2.4,f.centerZ).x<project(cx,2.4,f.front).x,part.id);
    for(const x of [f.side,f.back])for(const y of [f.feet,f.roof])for(const z of [f.rear-.085,f.front+.202]){
     const point=project(x,y,z);
     assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<1,part.id);
    }
   }
   for(const [wall,axis,sign] of [['front','z',1],['rear','z',-1],['top','y',1],['left','x',-1],['right','x',1]]){
    pc.viewFanWall(wall);camera.updateMatrixWorld();
    const local=root.worldToLocal(camera.position.clone()).sub(new Vector3(cx,2.4,f.centerZ)).normalize();
    assert.ok(local[axis]*sign>.8,part.id+' '+wall);
    if(part.id==='matrexx55-mesh'&&wall==='front'){
     const [x,y,z]=frontIOPosition(part,f,'panel');
     assert.ok(project(x,y,z).x>project(cx,y,z).x,'MATREXX 55 controls must be on the right');
    }
   }
  }
 });

 test(`${mode} plug follows the drag and faces its own cable under the reflected root`,()=>{
  const pc=fixture(desk),{root,camera}=pc;
  pc.view('assembly');camera.updateMatrixWorld();
  pc.looseCable=new Group();root.add(pc.looseCable);
  pc.looseTargets=portsFor(pc.currentBuild);
  pc.looseTube=new Mesh();pc.looseCable.add(pc.looseTube);
  for(const spec of cablesFor(pc.currentBuild)){
   const source=new Vector3(...spec.points[0]),world=root.localToWorld(source.clone());
   const screen=world.clone().project(camera),pointer=new Vector2(screen.x,screen.y);
   const drag=beginCableDrag(camera,world,pointer);
   pointer.add(new Vector2(.12,-.08));
   const end=root.worldToLocal(cableDragPoint(camera,pointer,drag));
   pc.plug=plugSet([spec]);pc.looseCable.add(pc.plug);
   Object.assign(pc,{looseSpec:spec,sourcePosition:source,looseEnd:end,dragging:drag});
   pc.drawLooseCable();
   const pos=pc.plug.getWorldPosition(new Vector3()),projected=pos.clone().project(camera);
   assert.ok(Math.hypot(projected.x-pointer.x,projected.y-pointer.y)<1e-8,spec.id);
   const guide=new Vector3();
   previewTube(cablePreviewPoints(spec,end),.03,guide).dispose();
   const expected=root.localToWorld(guide).sub(pos).normalize();
   const tail=new Matrix4();
   pc.plug.getMatrixAt(1,tail);
   const strainRelief=()=>pc.plug.localToWorld(new Vector3().setFromMatrixPosition(tail));
   assert.ok(strainRelief().sub(pos).normalize().dot(expected)>.999,spec.id);
   pc.dragging.snapped=true;
   pc.looseEnd.set(...spec.points.at(-1));pc.drawLooseCable();
   const socket=pc.looseTargets[spec.id],outward=({'-y':[0,-1,0],z:[0,0,1]})[socket.axis]||[1,0,0];
   const fitted=root.localToWorld(new Vector3(...socket.position));
   assert.ok(pc.plug.getWorldPosition(new Vector3()).distanceTo(fitted)<1e-8);
   assert.ok(strainRelief().sub(fitted).normalize().dot(new Vector3(...outward).transformDirection(root.matrixWorld))>.999,spec.id);
   pc.plug.removeFromParent();pc.plug.geometry.dispose();pc.plug.material.dispose();pc.plug.dispose();
  }
 });
}

test('Printed names and serial labels read left to right after atlas packing',()=>{
 const pc=fixture(false),{root,camera}=pc;
 pc.view('assembly');camera.updateMatrixWorld();
 const labels=[pc.text(root,'CPU',.4,.15,0,2,0,[0,Math.PI/2,0]),pc.label(root,resolve(demoBuild).psu,.5,.25,0,2.5,0)];
 packMarkings(root);
 assert.equal(labels[0].material.map,labels[1].material.map);
 for(const mesh of labels){
  const {uv,position}=mesh.geometry.attributes;
  const x=i=>mesh.localToWorld(new Vector3().fromBufferAttribute(position,i)).project(camera).x;
  assert.ok((x(1)-x(0))*(uv.getX(1)-uv.getX(0))>0);
 }
});

test('Desk leads and USB receivers approach the actual rear ports from outside the case',()=>{
 const pc=fixture(true),parts=resolve(demoBuild);
 pc.makeCase(parts.case);
 pc.parts={motherboard:pc.makeMotherboard(parts.motherboard),gpu:pc.makeGPU(parts.gpu)};
 pc.root.add(...Object.values(pc.parts));
 for(const product of [peripheralById.a27i,peripheralById.fizz,peripheralById.king]){
  const group=new Group();group.userData.productId=product.id;group.position.set(...deskPlacement(product));
  pc.peripheralRoot.add(group);
 }
 const links=Object.assign(Object.create(PeripheralCables.prototype),{scene:pc,wires:new Group(),connections:{},
  modes:{monitor:'hdmi',keyboard:'usb',mouse:'usb'},save(){},renderPanel(){},rebuildMarkers(){},say(msg){assert.fail(msg);}});
 links.refresh();
 const ports=[links.ports.find(p=>p.part==='gpu'&&p.type==='hdmi'),...links.ports.filter(p=>p.type==='usbA').slice(0,2)];
 const bounds=links.footprint();
 for(const [i,key] of ['monitor','keyboard','mouse'].entries()){
  assert.ok(links.connect(key,ports[i].id));
  const path=links.paths[key],port=links.target(ports[i]);
  assert.deepEqual(path.at(-1),port.toArray());
  assert.ok(path.at(-2)[0]<bounds.minX&&path.at(-2)[0]<port.x,key);
  assert.equal(routeError(path.slice(2,-2),links.obstacles()),'',key);
 }
 links.modes.mouse='receiver';
 assert.ok(links.connect('mouse',ports[2].id));
 const receiver=links.wires.children.at(-1);
 assert.ok(Math.abs(receiver.position.x+receiver.geometry.parameters.width/2-links.target(ports[2]).x)<1e-6);
});
