import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {boardPorts} from '../dist/rear-io.js';
import {connectorType} from '../dist/peripheral-connections.js';
import {catalog,demoBuild} from '../dist/catalog.js';
import {portsFor} from '../dist/wiring.js';
import {boardLayout,gpuOffset,dimmHeight,dimmPositions,DIMM_SEAT,REAR_OPENINGS,gpuLayout,gpuSlots,slotCenter,SLOT_PITCH,caseLayout,CPU_CENTER,coolerLayout} from '../dist/layout.js';
import {aioPlacement} from '../dist/aio.js';

const threeURL=new URL('../dist/vendor/three.module.js',import.meta.url).href;
registerHooks({resolve(name,context,next){return next(name==='three'?threeURL:name,context);}});
const {fitSlotCovers}=await import('../dist/case-model.js');
const {PCScene}=await import('../dist/scene.js');
const {Box3,Group,Vector3}=await import(threeURL);
// Rendering materials use canvas for decals; transforms, geometry and batching are real.
const canvasContext=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{
 get(state,key){return state[key]??(()=>{});}
});
globalThis.document={createElement:()=>({getContext:()=>canvasContext})};

function fixture(build=demoBuild){
 const scene=Object.create(PCScene.prototype);
 Object.assign(scene,{root:new Group(),fans:[],currentBuild:build});
 return scene;
}
const close=(a,b)=>Math.abs(a-b)<1e-5;
test('refreshing prices preserves a cable flight; replacing its hardware stops it',()=>{
 const build={cpu:demoBuild.cpu},scene=fixture(build),cpu=new Group();
 cpu.userData.signature=build.cpu;scene.root.add(cpu);
 Object.assign(scene,{renderer:{shadowMap:{}},parts:{cpu},transitions:[],rearPanel:{},setFanLayout(){},collectLights(){},guides:{setBuild(){}},
  cableFlight:{active:true,cancel(){this.active=false;}}});
 scene.setBuild({...build});
 assert.equal(scene.cableFlight.active,true);
 scene.setBuild({cpu:null});
 assert.equal(scene.cableFlight.active,false);
});
function boxBounds(scene){
 const calls=[];
 scene.box=function(parent,w,h,d,x,y,z,color,...args){
  calls.push({parent,color,lo:[x-w/2,y-h/2,z-d/2],hi:[x+w/2,y+h/2,z+d/2]});
  return PCScene.prototype.box.call(this,parent,w,h,d,x,y,z,color,...args);
 };
 return calls;
}

test('Physical geometry is finite for every catalog component',()=>{
 const methods={case:'makeCase',motherboard:'makeMotherboard',gpu:'makeGPU',ram:'makeRAM',psu:'makePSU',cooler:'makeCooler',cpu:'makeCPU',storage:'makeStorage'};
 for(const [category,method] of Object.entries(methods))for(const part of catalog[category]){
  const scene=fixture({...demoBuild,[category]:part.id});
  const group=scene[method](part)||scene.caseGroup,bounds=new Box3().setFromObject(group);
  assert.ok(!bounds.isEmpty()&&[...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite),part.id);
  group.traverse(node=>{node.geometry?.dispose();node.material?.map?.dispose();node.material?.dispose();});
 }
});

test('View 270 front and side glazing meet above the wrapped plinth',()=>{
 for(const chassis of catalog.case.filter(c=>c.family==='view-270')){
  const scene=fixture({...demoBuild,case:chassis.id});
  scene.makeCase(chassis);
  const panes=[];
  scene.caseGroup.traverse(node=>{
   if(node.isMesh&&node.material.isMeshPhysicalMaterial&&node.material.transparent)panes.push(node);
  });
  assert.equal(panes.length,2,chassis.id);
  const side=new Box3().setFromObject(scene.glass);
  const front=new Box3().setFromObject(panes.find(node=>node!==scene.glass));
  assert.ok(Math.abs(side.max.z-front.max.z)<.012,chassis.id+' open front seam');
  assert.ok(Math.abs(side.max.x-front.max.x)<.025,chassis.id+' detached front window');
  assert.ok(side.min.y>1.20&&front.min.y>1.20,chassis.id+' pane overlaps plinth');
 }
});

test('Micro-ATX and ATX screw pillars land on the actual PCB and the M.2 tail has support',()=>{
 for(const board of catalog.motherboard){
  const scene=fixture({...demoBuild,motherboard:board.id});
  const rods=[],boxes=boxBounds(scene);
  scene.rod=function(group,a,b,r,color){rods.push({a,b,color});return PCScene.prototype.rod.call(this,group,a,b,r,color);};
  scene.makeMotherboard(board);
  const pcb=boxes.find(b=>b.color===0x151b19);
  const {standOffs}=boardLayout(board);
  assert.equal(standOffs.length,6);
  for(const [y,z] of standOffs){
   assert.ok(y-.035>pcb.lo[1]&&y+.035<pcb.hi[1]&&z-.035>pcb.lo[2]&&z+.035<pcb.hi[2],board.id+' support outside PCB');
   assert.ok(rods.some(({a,b})=>a[0]<pcb.lo[0]&&close(b[0],pcb.lo[0])&&close(b[1],y)&&close(b[2],z)),board.id);
  }
  const m=boardLayout(board).m2;
  const ssd=fixture({...demoBuild,motherboard:board.id}),ssdBoxes=boxBounds(ssd);ssd.makeStorage(catalog.storage[0]);
  const card=ssdBoxes.find(b=>b.color===0x1d3026);
  assert.ok(rods.some(({b})=>close(b[0],card.lo[0])&&close(b[1],m.y)&&close(b[2],m.direction>0?card.hi[2]:card.lo[2])));
  const [lower,upper]=boxes.filter(b=>b.color===0x242c29);
  assert.ok(close(lower.lo[0],pcb.hi[0])&&lower.hi[0]<=card.lo[0]&&upper.lo[0]>=card.hi[0]);
  for(const socket of [lower,upper])assert.ok(socket.lo[2]<m.connectorZ&&socket.hi[2]>m.connectorZ);
  assert.ok(upper.lo[0]-lower.hi[0]<card.hi[0]-card.lo[0]+.004);
 }
});

test('Board sockets clear each other and the PCB, PCIe rails, screws, VRMs and M.2 drive',()=>{
 for(const board of catalog.motherboard){
  const scene=fixture({...demoBuild,motherboard:board.id}),ports=portsFor(scene.currentBuild);
  const headers=new Map(),fixed=[];
  let active=fixed;
  scene.headerSocket=function(g,id,...args){
   active=[];headers.set(id,active);
   PCScene.prototype.headerSocket.call(this,g,id,...args);active=fixed;
  };
  for(const name of ['box','cylinder'])scene[name]=function(parent,...args){
   const mesh=PCScene.prototype[name].call(this,parent,...args);
   mesh.updateWorldMatrix(true,false);active.push(new Box3().setFromObject(mesh));return mesh;
  };
  scene.makeMotherboard(board);scene.makeStorage(catalog.storage.find(p=>!p.sata));
  const size=new Vector3(),overlap=new Box3();
  for(const [id,boxes] of headers){
   assert.ok(boxes.some(box=>box.containsPoint(new Vector3(...ports[id].position))),board.id+' '+id+' detached');
   for(const box of boxes)for(const other of fixed){
    if(!box.intersectsBox(other))continue;
    overlap.copy(box).intersect(other).getSize(size);
    assert.ok(Math.min(size.x,size.y,size.z)<.0008||size.x*size.y*size.z<1e-7,board.id+' '+id+' overlaps nearby hardware');
   }
   fixed.push(...boxes);
  }
  if(board.systemFanHeaders===1){
   assert.equal(ports.frontFan.split,'SYS_FAN');
   assert.equal(ports.rearFan.split,ports.frontFan.split);
   assert.equal(ports.cpuFan.split,'CPU_FAN');
   assert.equal(ports.pump.split,ports.cpuFan.split);
   assert.notDeepEqual(ports.frontFan.position,ports.rearFan.position);
  }
 }
});

test('GPU tongues and I/O metalwork reach both mounting interfaces including compact cards',()=>{
 for(const card of [catalog.gpu.find(p=>p.modelStyle==='compact-budget'),catalog.gpu.find(p=>p.modelStyle!=='compact-budget')]){
  const scene=fixture({...demoBuild,gpu:card.id}),boxes=boxBounds(scene);
  scene.makeGPU(card);
  const bracket=boxes.find(b=>b.color===0x606a6b),tongue=boxes.find(b=>b.color===0x28362a),edge=boxes.find(b=>b.color===0x192923);
  assert.ok(tongue.lo[0]<-.764&&tongue.hi[0]>-.72&&tongue.lo[1]<=2.375&&tongue.hi[1]>=2.375);
  assert.ok(edge.lo[2]<=bracket.hi[2]&&edge.hi[2]>=-1.80);
  for(const shell of boxes.filter(b=>b.color===0x646c6c)){
   assert.ok(shell.lo[2]<=bracket.hi[2]&&shell.hi[2]>=edge.lo[2]&&shell.hi[1]>=edge.lo[1]);
   assert.ok(shell.lo[0]>=edge.lo[0]-1e-5&&shell.hi[0]<=edge.hi[0]+1e-5);
  }
 }
});

test('Changing the PCIe row moves the card and the 3D power sockets exactly once',()=>{
 for(const card of catalog.gpu.filter(p=>p.connectors||p.connectorType==='16pin')){
  const build={...demoBuild,gpu:card.id},scene=fixture(build);
  const boxes=boxBounds(scene),group=scene.makeGPU(card);
  const plugs=boxes.filter(b=>b.color===0x131619&&close(b.hi[0]-b.lo[0],.13));
  const keys=card.connectorType==='16pin'?['gpu16']:Array.from({length:card.connectors},(_,i)=>'gpu'+(i+1));
  assert.equal(plugs.length,keys.length,card.id);
  for(const board of catalog.motherboard){
   const targets=portsFor({...build,motherboard:board.id});
   group.position.y=gpuOffset(board);
   for(const [i,key] of keys.entries()){
    const origin=plugs[i].parent.getWorldPosition(new Vector3());
    assert.ok(origin.distanceTo(new Vector3(...targets[key].position))<1e-6,card.id+'/'+board.id+' '+key);
   }
  }
 }
});

test('Tower fins, heat spreaders and fan frames clear installed DIMMs',()=>{
 for(const board of catalog.motherboard)for(const cooler of catalog.cooler){
  if(cooler.type==='aio'||cooler.topDown||!cooler.sockets.includes(board.socket))continue;
  const b=boardLayout(board);
  for(const ram of catalog.ram){
   if(ram.memory!==board.memory||ram.modules>board.slots)continue;
   if(!cooler.adjustableFrontFan&&ram.height>cooler.ramClearance)continue;
   const l=coolerLayout(cooler,ram,board.socket);
   const blocks=l.towers.map(z=>[z,l.finDepth/2,l.finStart]);
   for(const [i,z] of l.fanZ.entries())blocks.push([z,l.fanDepth/2+.006,l.fanCenters[i]-(l.sizes[i]||l.size)/2]);
   for(const pos of dimmPositions(board,ram.modules))for(const [z,d,base] of blocks){
    if(Math.abs(pos-b.dz-z)>=d+(ram.width||8)/200)continue;
    assert.ok(DIMM_SEAT+dimmHeight(ram)/100<=base+.0001,[board.id,cooler.id,ram.id].join('/'));
   }
  }
 }
});

test('AIO cold plate touches the CPU lid; radiator and fan frames meet the front wall or roof',()=>{
 const cpuScene=fixture(),cpuBoxes=boxBounds(cpuScene);cpuScene.makeCPU(catalog.cpu[0]);
 const lid=cpuBoxes.find(b=>b.color===0xb9bebe);
 for(const cooler of catalog.cooler.filter(p=>p.type==='aio'))for(const chassis of catalog.case){
  const parts={case:chassis,cooler},frame=caseLayout(chassis,undefined,cooler),a=aioPlacement(parts,frame);
  if(!a)continue;
  const scene=fixture({case:chassis.id,cooler:cooler.id}),boxes=boxBounds(scene);
  scene.makeCooler(cooler);
  const coldPlate=boxes.find(b=>b.color===0xaa8261);
  assert.ok(Math.abs(coldPlate.lo[0]-lid.hi[0])<=.0021&&close(coldPlate.hi[0],-.63)&&coldPlate.lo[1]<CPU_CENTER.y);
  const axis=a.wall==='top'?1:2,wall=a.wall==='top'?4.62:frame.front+(chassis.id==='cc560'?.08:0);
  const radiatorBox=boxes.find(b=>close(b.hi[1]-b.lo[1],cooler.radiatorDimensions[2]/100)&&close(b.hi[2]-b.lo[2],a.length));
  assert.ok(radiatorBox);
  const caseScene=fixture({case:chassis.id,cooler:cooler.id}),rails=boxBounds(caseScene);
  caseScene.makeCase(chassis);
  for(const sign of [-1,1]){
   const x=a.position[0]+sign*.56;
   assert.ok(rails.some(b=>b.lo[0]<x&&b.hi[0]>x&&close(b.lo[axis],wall)),chassis.id+' radiator support');
  }
  const radiatorFace=a.position[axis]+radiatorBox.hi[1];
  if(a.wall==='top'&&a.size===360){
   assert.ok(close(radiatorFace,4.49));
   for(const sign of [-1,1]){
    const x=a.position[0]+sign*.56;
    const supports=rails.filter(b=>b.lo[0]<x&&b.hi[0]>x&&close(b.lo[1],radiatorFace)&&close(b.hi[1],wall));
    assert.equal(supports.length,3,chassis.id+' raised rail must support the radiator');
   }
  }else assert.ok(close(radiatorFace,wall),chassis.id+'/'+cooler.id);
  for(const fan of scene.fans){
   const frameBox=boxes.find(b=>b.parent===fan.rotor.parent&&close(b.hi[2]-b.lo[2],cooler.fanThickness/100));
   assert.ok(frameBox&&close(fan.rotor.parent.position.toArray()[axis]+frameBox.hi[2],a.position[axis]+radiatorBox.lo[1]));
   const normal=new Vector3(0,0,1).applyQuaternion(fan.rotor.parent.quaternion);
   assert.ok(close(normal.toArray()[axis],a.wall==='top'?-1:1));
  }
 }
});
test('Air coolers seat on the lid and every fan touches the adjacent tower',()=>{
 for(const cooler of catalog.cooler.filter(p=>p.type!=='aio')){
  const scene=fixture({...demoBuild,cooler:cooler.id}),boxes=boxBounds(scene);scene.makeCooler(cooler);
  const base=boxes.find(b=>close(b.hi[1]-b.lo[1],.42)&&close(b.hi[2]-b.lo[2],.45));
  const caps=boxes.filter(b=>close(b.hi[0]-b.lo[0],.035)&&close(b.hi[2]-b.lo[2],coolerLayout(cooler).capDepth));
  assert.ok(base&&Math.abs(base.lo[0]-CPU_CENTER.x)<.002,cooler.id);
  for(const {rotor} of scene.fans){
   const frame=rotor.parent;
   if(cooler.topDown){
    const l=coolerLayout(cooler);
    assert.ok(close(l.finStart,base.hi[0])&&close(l.finEnd,frame.position.x-l.depth/2),cooler.id);
    assert.ok(close(l.top,frame.position.x+l.depth/2),cooler.id);
    assert.ok(close(new Vector3(0,0,1).applyQuaternion(frame.quaternion).x,1),cooler.id);
    continue;
   }
   const side=boxes.find(b=>b.parent===frame&&close(b.hi[2]-b.lo[2],.25));
   const z=frame.position.z;
   assert.ok(caps.some(b=>close(b.hi[2],z+side.lo[2])||close(b.lo[2],z+side.hi[2])),cooler.id);
   const normal=new Vector3(0,0,1).applyQuaternion(frame.quaternion);
   assert.ok(close(normal.z,1),cooler.id);
  }
 }
});

test('All PSU enclosures touch the floor pads and DIMMs enter actual slot housings',()=>{
 const chassis=fixture(),caseBoxes=boxBounds(chassis);chassis.makeCase(catalog.case[0]);
 const pads=caseBoxes.filter(b=>b.color===0x202628);assert.equal(pads.length,2);
 for(const part of catalog.psu){
  const scene=fixture({...demoBuild,psu:part.id}),boxes=boxBounds(scene);scene.makePSU(part);
  const housing=boxes.find(b=>b.color===0x151c20);
  assert.ok(pads.every(b=>close(b.hi[1],housing.lo[1])&&b.lo[0]>housing.lo[0]&&b.hi[0]<housing.hi[0]&&b.lo[2]>=housing.lo[2]&&b.hi[2]<=housing.hi[2]),part.id);
 }
 const boards=[...new Map(catalog.motherboard.map(p=>[boardLayout(p).slots.join(),p])).values()];
 for(const board of boards){
  const scene=fixture({...demoBuild,motherboard:board.id}),boxes=boxBounds(scene);scene.makeMotherboard(board);
  const slots=boxes.filter(b=>b.color===0x0a0d0e);
  for(const part of catalog.ram.filter(p=>p.modules<=board.slots)){
   const ramScene=fixture({...demoBuild,motherboard:board.id}),ramBoxes=boxBounds(ramScene);ramScene.makeRAM(part);
   const cards=ramBoxes.filter(b=>[0x1c2323,0x17231c].includes(b.color));
   assert.equal(cards.length,part.modules);
   assert.equal(slots.length,2*board.slots);
   for(const card of cards){
    const walls=slots.filter(b=>card.lo[0]>=b.lo[0]&&card.lo[0]<b.hi[0]);
    const gap=(a,b)=>a>b&&a-b<.012;
    assert.ok(walls.some(b=>gap(card.lo[2],b.hi[2]))&&walls.some(b=>gap(b.lo[2],card.hi[2])),board.id+'/'+part.id);
    assert.ok(!walls.some(b=>card.lo[2]<b.hi[2]&&card.hi[2]>b.lo[2]),part.id+' intersects a slot wall');
   }
  }
 }
});

test('Tilt is local to each blade and stays inside the fan duct',()=>{
 for(const size of [.80,.92,1.03,1.20,1.40]){
  const scene=fixture(),fan=scene.fan(scene.root,size,0,0,0,[0,0,0],'cpu');
  const rotor=scene.fans[0].rotor;
  const blades=rotor.children.find(m=>m.isInstancedMesh);
  const pos=blades.geometry.attributes.position;
  for(let n=0;n<blades.count;n++){
   const matrix=blades.matrix.clone();blades.getMatrixAt(n,matrix);
   const reference=matrix.clone();blades.getMatrixAt(0,reference);
   for(let i=0;i<pos.count;i++){
    const v=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(matrix);
    assert.ok(close(v.z,new Vector3().fromBufferAttribute(pos,i).applyMatrix4(reference).z));
    assert.ok(Math.hypot(v.x,v.y)<size*.408);
    assert.ok(Math.abs(rotor.position.z+v.z)<.115);
   }
  }
  assert.equal(rotor.parent,fan);
 }
});

test('All monitor shells are continuous and stand on their support plane',async()=>{
 const {monitor}=await import('../dist/workplace-scene-v4.js');
 const {peripherals}=await import('../dist/peripherals.js');
 for(const product of peripherals.filter(p=>p.category==='monitor')){
  const group=monitor(product),bounds=new Box3().setFromObject(group);
  assert.ok(close(bounds.min.y,0),product.id);
  const screen=group.children.find(g=>g.children.some(o=>o.userData.monitorDisplay));
  const shell=screen.children.find(m=>m.geometry?.parameters?.depth===.16);
  const vertices=shell.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
   const bend=product.curved?15-Math.sqrt(15**2-vertices.getX(i)**2):0;
   assert.ok(close(Math.abs(vertices.getZ(i)-bend),.08),product.id);
  }
  for(const p of Object.values(group.userData.cableStarts))assert.ok(p.every(Number.isFinite));
 }
});

test('Decals share one local atlas, preserve UV separation and leave lit artwork independent',async()=>{
 const {packMarkings,updateDetail}=await import('../dist/surface-details.js');
 const scene=fixture(),g=new Group();
 const make=(name,lit=false)=>scene.text(g,name,.4,.06,0,0,0,[0,0,0],'#ffffff',null,lit);
 const a=make('CPU'),b=make('RAM'),c=make('CPU'),lit=make('GPU',true);
 packMarkings(g);
 assert.equal(a.material.map,b.material.map);
 assert.equal(c.material.map,a.material.map);
 assert.notEqual(lit.material.map,a.material.map);
 assert.deepEqual(a.geometry.attributes.uv.array,c.geometry.attributes.uv.array);
 assert.ok(a.geometry.attributes.uv.getY(2)>b.geometry.attributes.uv.getY(0));
 scene.details=[a,b,c];scene.profile={detail:400};scene.viewportHeight=720;
 scene.camera={position:new Vector3(30,2.38,0),fov:36};
 updateDetail(scene);assert.equal(a.visible,false);assert.equal(lit.visible,true);
 scene.camera.position.x=5;updateDetail(scene);assert.equal(a.visible,true);
});
test('All motherboard I/O shields fit their openings, without breaking saved cable IDs',()=>{
 const io=REAR_OPENINGS.io;
 for(const board of catalog.motherboard){
  const sockets=boardPorts(board);
  const expected=board.ports?.filter(p=>p.location==='rear').flatMap(p=>Array(p.count||1).fill(connectorType(p.type))).filter(Boolean)||
    ['dp','hdmi',...Array(7).fill('usbA'),'usbC'];
  const anchors=[];
  const g=fixture({...demoBuild,motherboard:board.id}).makeMotherboard(board);
  g.traverse(o=>{if(o.userData.externalPort)anchors.push(o);});
  assert.deepEqual(anchors.map(o=>o.userData.externalPort),expected,board.id);
  for(const [i,s] of sockets.entries()){
   assert.ok(Math.abs(s.x-io.x)+s.h/2<io.w/2&&Math.abs(s.y-io.y)+s.w/2<io.h/2,board.id);
   for(const t of sockets.slice(i+1)){
    assert.ok(Math.abs(s.x-t.x)>(s.h+t.h)/2||Math.abs(s.y-t.y)>(s.w+t.w)/2,board.id+' '+s.type+'/'+t.type);
   }
   if(!connectorType(s.type))continue;
   const node=anchors.find(a=>a.position.x===s.x&&a.position.y===s.y);
   assert.equal(node.userData.vertical,s.vertical);
   assert.equal(node.userData.externalPort,connectorType(s.type));
  }
 }
});
test('Changing the first x16 row in a built case moves only the intended metal blanks',()=>{
 const scene=fixture();
 scene.makeCase(catalog.case.find(p=>p.id==='cc560'));
 const stack=scene.slotStack;
 const rows=stack.userData.rows;
 const blank=stack.children.find(m=>m.geometry?.type==='BoxGeometry');
 assert.ok(blank);
 const groupSize=blank.instanceMatrix.count/rows;
 const unique=new Set();
 for(const board of catalog.motherboard){
  const b=boardLayout(board);
  unique.add(b.row);
  for(const name of ['rtx3090','gt710-afox-1gb','rtx4060','rtx5090-ventus3x-oc',null]){
   const card=catalog.gpu.find(g=>g.id===name);
   fitSlotCovers(stack,board,card);
   const covered=card?gpuSlots(card):0;
   const wanted=Array.from({length:rows},(_,i)=>i).filter(i=>i<b.row||i>=b.row+covered).map(slotCenter);
   const visible=[];
   for(let i=0;i<blank.count;i+=groupSize)visible.push(blank.instanceMatrix.array[i*16+13]);
   assert.equal(visible.length,wanted.length,board.id);
   for(const y of wanted)assert.ok(visible.some(v=>close(y,v)),board.id+'/'+name+' missing blind at '+y);
   if(card)assert.ok(close(slotCenter(b.row)+SLOT_PITCH/2,gpuLayout(card,board).top+.04));
  }
 }
 assert.equal(unique.size,3);
});
