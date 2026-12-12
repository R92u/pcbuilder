import {writeBlocks,geometryAccelerated} from './geometry-kernel.js';
import {makeRetailFront} from './case-fascia.js';
import {connectorType} from './peripheral-connections.js';
import {makeAIO} from './aio-model.js';
import {printedPlane} from './surface-details.js';
import * as THREE from 'three';
import {hardwareFinish} from './surfaces.js';
import {portsFor} from './wiring.js';
import {GPU_TOP,PSU_REAR,TRAY_X,M2_MOUNT,psuFront,boardBottom} from './layout.js';
import {makeChassis} from './case-model.js';
import {makeTowerCooler} from './cooler-model.js';
import {makeDetailedGPU} from './gpu-model.js';

const black=0x131619,steel=0x353b40,silver=0x899296,pcb=0x151b19;
const material=(color,metalness=.3,roughness=.5)=>hardwareFinish(new THREE.MeshStandardMaterial({color,metalness,roughness}));

// Only immutable boxes collected inside batchSolids factories can omit individual meshes.
const blocks=new WeakMap(),blockColor=new THREE.Color();
export function batchSolids(group){
 group.updateWorldMatrix(true,true);
 const groups=new Map(),inverse=group.matrixWorld.clone().invert();
 function bucket(type,segments,m,cast,receive){
  const key=[type,segments,m.metalness,m.roughness,m.side,m.roughnessMap?.id,m.bumpMap?.id,m.bumpScale,cast,receive].join(':');
  if(!groups.has(key))groups.set(key,{material:m,items:[],type,segments,cast,receive,rows:[],count:0});
  return groups.get(key);
 }
 group.traverse(mesh=>{
  const pending=blocks.get(mesh);
  if(pending){
   const matrix=inverse.clone().multiply(mesh.matrixWorld);
   for(const [rough,values] of pending){
    const material=hardwareFinish(new THREE.MeshStandardMaterial({roughness:rough,metalness:.4}));
    const target=bucket('BoxGeometry',0,material,true,true);
    target.rows.push({values,matrix});target.count+=values.length/9;
   }
   blocks.delete(mesh);
  }
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.children.length||mesh.name)return;
  const m=mesh.material,type=mesh.geometry.type,p=mesh.geometry.parameters;
  if(!m.isMeshStandardMaterial||m.map||m.transparent||m.userData.lighting||m.emissive.getHex()!==0)return;
  for(let parent=mesh;parent&&parent!==group;parent=parent.parent){
   if(parent.userData.animated||parent.userData.ignoreInspect||!parent.visible)return;
  }
  let dimensions,segments=0;
  if(type==='BoxGeometry')dimensions=[p.width,p.height,p.depth];
  else if(type==='CylinderGeometry'&&p.radiusTop===p.radiusBottom&&!p.openEnded&&p.thetaLength===Math.PI*2){
   dimensions=[p.radiusTop,p.height,p.radiusBottom];segments=p.radialSegments;
  }else if(type==='CircleGeometry'&&p.thetaLength===Math.PI*2){
   dimensions=[p.radius,p.radius,1];segments=p.segments;
  }else return;
  if((type==='CircleGeometry'&&p.radius<.045)||(type==='CylinderGeometry'&&p.radiusTop<.045&&p.height<.065))mesh.userData.detail=true;
  const matrix=inverse.clone().multiply(mesh.matrixWorld).scale(new THREE.Vector3(...dimensions));
  if(matrix.determinant()<=0)return;
  bucket(type,segments,m,mesh.castShadow,mesh.receiveShadow).items.push({mesh,matrix});
 });
 for(const {material:source,items,type,segments,cast,receive,rows,count} of groups.values()){
  if(!count&&items.length<2)continue;
  const geo=type==='BoxGeometry'?new THREE.BoxGeometry():type==='CircleGeometry'?new THREE.CircleGeometry(1,segments):new THREE.CylinderGeometry(1,1,1,segments);
  const instance=new THREE.InstancedMesh(geo,source.clone(),items.length+count);
  instance.userData.detail=!count&&items.every(({mesh})=>mesh.userData.detail);
  instance.material.color.set(0xffffff);
  instance.castShadow=cast;instance.receiveShadow=receive;
  items.forEach(({mesh,matrix},i)=>{
   instance.setMatrixAt(i,matrix);instance.setColorAt(i,mesh.material.color);
   mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
  });
  let offset=items.length;
  if(count&&!offset)instance.setColorAt(0,blockColor);
  for(const {values,matrix} of rows){
   if(!writeBlocks(instance,offset,matrix,values)){
    for(let i=0;i<values.length;i+=9){
     const scale=new THREE.Vector3().fromArray(values,i);
     const local=new THREE.Matrix4().makeScale(...scale.toArray()).setPosition(new THREE.Vector3().fromArray(values,i+3));
     instance.setMatrixAt(offset+i/9,local.premultiply(matrix));instance.setColorAt(offset+i/9,blockColor.fromArray(values,i+6));
    }
   }
   offset+=values.length/9;
  }
  instance.computeBoundingSphere();group.add(instance);
 }
}

function boardTexture(name,aorus=false){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const c=canvas.getContext('2d');c.scale(512/1536,512/1800);
 c.fillStyle='#151b19';c.fillRect(0,0,1536,1800);
 let seed=913;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 // Deterministic etched traces, solder-mask weave, silkscreen and test pads.
 for(let i=0;i<2200;i++){c.fillStyle=rand()>.5?'#1b211f':'#121714';c.fillRect(rand()*1536,rand()*1800,1,rand()*18+2);}
 for(let i=0;i<230;i++){
  const x=Math.round(rand()*150)*10,y=Math.round(rand()*160)*10,d=rand()>.5?1:-1,len=40+rand()*200;
  c.strokeStyle=i%5===0?'#52604a':'#303c31';c.lineWidth=i%3===0?2:1;c.beginPath();c.moveTo(x,y);c.lineTo(x+len,y);c.lineTo(x+len+24*d,y+24);c.lineTo(x+len+24*d,y+70+rand()*130);c.stroke();
  c.fillStyle='#8b9272';c.beginPath();c.arc(x,y,2.7,0,Math.PI*2);c.fill();
 }
 c.strokeStyle='#818780';c.lineWidth=2;
 for(let i=0;i<90;i++){const x=35+rand()*1460,y=35+rand()*1730;c.strokeRect(x,y,14+rand()*24,7+rand()*17);c.fillStyle='#b2b6a9';c.font='10px monospace';c.fillText((i%2?'R':'C')+(100+i),x,y-4);}
 if(aorus){
  // Muted diagonal silkscreen, rather than luminous text floating above the PCB.
  c.save();c.beginPath();c.rect(55,520,1420,790);c.clip();
  for(let i=0;i<4;i++){c.strokeStyle=i===0?'#818784':'#555e5d';c.lineWidth=i===0?22:8;c.beginPath();c.moveTo(120+i*48,650);c.lineTo(1270+i*48,1240);c.stroke();}c.restore();
 }
 c.fillStyle='#b9bdb6';c.font='bold 30px Arial';c.fillText(name,90,1010);c.font='17px monospace';
 for(const [label,x,y] of [['PCI_E1',110,1260],['M2_1 · PCIe',175,840],['HD AUDIO',70,1755],['JUSB1',780,1755],['JFP1',1280,1755],['DDR / DUAL CHANNEL',1210,300],['ATX_PWR1',1390,780],['CORE BOOST',360,380],['CPU_PWR1',270,75],['SYS_FAN',1320,1130]])c.fillText(label,x,y);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=2;return tex;
}

// Cut-outs in a small alpha texture keep the front filters light to render.
function frontFilter(kind,white=false){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const c=canvas.getContext('2d');
 c.fillStyle=white?'#c2c8ca':'#41484c';c.fillRect(0,0,512,512);
 if(kind==='pop'){
  for(let row=0;row<14;row++)for(let col=0;col<8;col++){
   const x=col*64+(row%2?32:0),y=row*38;
   c.fillStyle=(white?['#a6afb4','#c6cccf','#d4d9dc']:['#343b3e','#42494c','#50565a'])[(row+col)%3];c.beginPath();c.moveTo(x-32,y);c.lineTo(x+32,y);c.lineTo(x,y+38);c.closePath();c.fill();
  }
 }
 c.globalCompositeOperation='destination-out';
 if(kind==='triangle'){
  for(let row=0;row<32;row++)for(let col=0;col<14;col++){
   const x=col*36+4,y=row*16+2,flip=(row+col)%2;c.beginPath();c.moveTo(x,flip?y+12:y);c.lineTo(x+28,flip?y+12:y);c.lineTo(x+14,flip?y:y+12);c.closePath();c.fill();
  }
 }else for(let row=0;row<100;row++)for(let col=0;col<70;col++){c.beginPath();c.arc(col*7.5+(row%2?3.75:0),row*5.2,1.8,0,Math.PI*2);c.fill();}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=2;return map;
}

export const modelMethods={
 fixedBox(parent,w,h,d,x,y,z,color,rough=.5){
  if(!geometryAccelerated()||w<=0||h<=0||d<=0)return this.box(parent,w,h,d,x,y,z,color,rough);
  if(!blocks.has(parent))blocks.set(parent,new Map());
  const group=blocks.get(parent);
  if(!group.has(rough))group.set(rough,[]);
  blockColor.set(color);
  group.get(rough).push(w,h,d,x,y,z,blockColor.r,blockColor.g,blockColor.b);
 },
 makeConceptFront(g,p){
  const color=p.color==='white'?0xbec6cf:0x313940;
  for(const x of [-1.02,1.02])this.box(g,.12,4.24,.15,x,2.48,2.18,color);
  for(const y of [.43,4.52])this.box(g,2.10,.12,.16,0,y,2.18,color);
  if(p.concept==='compact'){
   for(let i=0;i<17;i++){const bar=this.box(g,1.89,.026,.04,0,.66+i*.217,2.23,0x657071);bar.rotation.z=.06;}
   for(const x of [-.98,.98])this.lightStrip(g,.02,3.65,.02,x,2.58,2.27,0xf0a66b);
  }else{
   if(p.concept!=='panorama'){const panel=new THREE.Mesh(new THREE.PlaneGeometry(1.92,3.94),new THREE.MeshStandardMaterial({map:frontFilter('mesh',p.color==='white'),transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));panel.position.set(0,2.48,2.24);g.add(panel);}
   if(p.concept==='panorama')this.lightStrip(g,1.92,.025,.015,0,.58,2.27);
   if(p.concept==='dual')for(const x of [-.85,.85])this.box(g,.055,3.75,.09,x,2.49,2.29,color);
  }
  this.text(g,'PCmaker / '+p.short,.96,.07,0,.47,2.27);
 },
 makeCaseFront:makeRetailFront,
 rod(g,a,b,r,color=steel){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),12),material(color,.65,.35));mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());g.add(mesh);return mesh;},
 screw(g,x,y,z,axis='x',radius=.033){
  const head=this.cylinder(g,radius,.018,x,y,z,0x798287);if(axis==='x')head.rotation.z=Math.PI/2;if(axis==='z')head.rotation.x=Math.PI/2;
  if(axis==='x'){this.box(g,.005,.008,radius*1.2,x+.012,y,z,0x181b1d);this.box(g,.005,radius*1.2,.008,x+.013,y,z,0x181b1d);}
  else if(axis==='y'){this.box(g,radius*1.2,.005,.008,x,y+.012,z,0x181b1d);this.box(g,.008,.005,radius*1.2,x,y+.013,z,0x181b1d);}
  else{this.box(g,radius*1.2,.008,.005,x,y,z-.013,0x181b1d);this.box(g,.008,radius*1.2,.005,x,y,z-.012,0x181b1d);}
 },
 headerSocket(g,id,rows,cols,spacing=.049){
  const port=portsFor(this.currentBuild||{})[id],socket=new THREE.Group();g.add(socket);g=socket;socket.position.set(...port.position);
  const lower=port.axis==='-y';
  if(port.axis==='y'||lower)socket.rotation.z=lower?-Math.PI/2:Math.PI/2;
  if(port.axis==='z')socket.rotation.y=-Math.PI/2;
  if(lower)spacing=.0254;
  const [x,y,z]=[0,0,0],w=cols*spacing+(lower?.010:.045),h=rows*spacing+.035;
  // Soldered header pedestal reaches the PCB; the housing cannot float above it.
  if(!port.axis){const back=-.909-port.position[0],front=-.105;this.fixedBox(g,front-back,w,h+.055,(back+front)/2,y,z-.025,black);}
  if(port.axis==='z'){
   const board=port.position[0]+.915;
   if(board>h/2)this.fixedBox(g,.10,w,board-h/2,-.05,0,(board+h/2)/2,black);
  }
  this.fixedBox(g,.13,w,h,x-.04,y,z,black);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   if(['usb3','usb2','audio','panel'].includes(id)&&row===rows-1&&col===cols-1)continue;
   const py=y+(col-(cols-1)/2)*spacing,pz=z+(row-(rows-1)/2)*spacing;
   const opening=Math.min(.035,spacing*.82);
   this.fixedBox(g,.008,opening,opening,x+.031,py,pz,0x020404);
   this.fixedBox(g,.012,.010,.010,x+.038,py,pz,0x8d8660);
  }
  this.fixedBox(g,.035,.07,.025,x+.035,y,z+h/2,steel);
 },
 externalAnchor(g,type,x,y,z=-2.20){const protocol=connectorType(type);if(!protocol)return;const anchor=new THREE.Object3D();anchor.position.set(x,y,z);anchor.userData.externalPort=protocol;g.add(anchor);return anchor;},
 rearPort(g,type,x,y,width=.20,height=.12,color=0x19252d,label=''){
  this.externalAnchor(g,label||type,x,y);
  const z=-2.145;
  if(type==='round'){
   const ring=new THREE.Mesh(new THREE.TorusGeometry(width/2,.014,8,20),material(color,.65,.32));ring.position.set(x,y,z-.022);g.add(ring);
   const hole=new THREE.Mesh(new THREE.CircleGeometry(width/2-.014,20),material(0x030506));hole.position.set(x,y,z-.023);hole.rotation.y=Math.PI;g.add(hole);
  }else{
   this.fixedBox(g,width+.03,height+.03,.045,x,y,z,0x878e8e);this.fixedBox(g,width,height,.05,x,y,z-.015,0x030505);
   if(type==='usb'){this.fixedBox(g,width*.76,height*.27,.012,x,y-.02,z-.045,color);for(let n=0;n<4;n++)this.fixedBox(g,.012,.014,.01,x-width*.30+n*width*.2,y+.008,z-.048,0xb3a777);}
   if(type==='lan'){this.fixedBox(g,width*.42,height*.18,.008,x,y-height*.36,z-.045,0x303735);for(let n=0;n<8;n++)this.fixedBox(g,.009,.03,.009,x-width*.32+n*width*.09,y+.012,z-.045,0xbaae79);this.fixedBox(g,.025,.015,.01,x-width*.40,y+height*.37,z-.05,0x8cb55a);}
   if(type==='video'){this.fixedBox(g,width*.77,height*.24,.009,x,y,z-.045,0x262e31);for(let n=0;n<10;n++)this.fixedBox(g,.007,.015,.008,x-width*.33+n*width*.073,y-.012,z-.047,0xb8aa78);}
  }
  if(label)this.text(g,label,Math.min(.213,width+.08),.049,x,y-height/2-.05,z-.06,[0,Math.PI,0],'#a2adae');
 },
 makeCase(p){const g=makeChassis.call(this,p);for(const cover of this.slotCovers)batchSolids(cover);batchSolids(g);},
 makeMotherboard(p){
  const aorus=p.id==='b550m-aorus-elite',entry=p.slots===2||p.id==='b760m-p-ddr4';
  const pale=['prime-b550m-a','b650-gaming-plus-wifi','pro-b650-p-wifi','b760-p-wifi','b650-eagle-ax'].includes(p.id);
  const dark=/TOMAHAWK|TUF|GAMING EDGE/i.test(p.name),sink=pale?0x9b9fa4:dark?0x22262a:0x343b3e;
  const accent=pale?0xd4d8da:p.id==='tuf-b650-plus-wifi'?0xb69853:dark?0x464c50:0x636b70;
  const g=new THREE.Group(),bottom=boardBottom(p),height=4.215-bottom,cy=(4.215+bottom)/2,small=p.form==='Micro-ATX';this.fixedBox(g,.055,height,2.42,-.94,cy,-.62,pcb);
  const surface=new THREE.Mesh(printedPlane(2.42,height),new THREE.MeshStandardMaterial({map:boardTexture((p.brand||'MSI')+' / '+p.short,aorus),roughness:.63,metalness:.20}));surface.rotation.y=Math.PI/2;surface.position.set(-.909,cy,-.62);g.add(surface);
  this.fixedBox(g,.131,.60,.68,-.85,3.44,-.55,0x242b2c);this.fixedBox(g,.02,.50,.58,-.774,3.44,-.55,0x7d8586);
  this.fixedBox(g,.01,.425,.475,-.76,3.44,-.55,0x1b2421);this.rod(g,[-.724,3.14,-.88],[-.724,3.69,-.88],.016,0xaab0b1);
  for(const z of [-1.40,-.05])for(const y of [3.10,3.78]){this.rod(g,[-.913,y,z],[-.738,y,z],.037,0x51595c);this.screw(g,-.73,y,z);}
  // VRM MOSFETs, chokes and solid capacitors surrounding the socket.
  for(let i=0;i<10;i++){const y=2.76+i*.135;this.fixedBox(g,.14,.084,.13,-.844,y,-1.16,0x363e3f);this.fixedBox(g,.022,.065,.085,-.902,y,-.98,0x111416);this.text(g,'R22',.07,.04,-.763,y,-1.16,[0,Math.PI/2,Math.PI/2],'#9ca3a0');}
  for(let i=0;i<14;i++){const y=2.79+i*.095,cap=this.cylinder(g,.033,.138,-.848,y,-1.31,0x929a96);cap.rotation.z=Math.PI/2;this.fixedBox(g,.006,.004,.044,-.777,y,-1.31,0x343a36);}
  // Sculpted VRM heatsink fins and I/O cover.
  if(aorus){
   const outline=new THREE.Shape();outline.moveTo(-.23,-.65);outline.lineTo(.14,-.65);outline.lineTo(.23,-.49);outline.lineTo(.23,.64);outline.lineTo(-.15,.64);outline.lineTo(-.23,.48);outline.closePath();
   const cover=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.18,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1,steps:1}),material(0x24282c,.38,.55));cover.rotation.y=Math.PI/2;cover.position.set(-.87,3.50,-1.57);cover.castShadow=true;cover.receiveShadow=true;g.add(cover);
   for(let i=0;i<6;i++)this.fixedBox(g,.018,.038,.35,-.668,3.01+i*.045,-1.57,0x3c4448);
   this.text(g,'AORUS',.55,.10,-.665,3.60,-1.56,[0,Math.PI/2,Math.PI/2],'#b9bcb8');
   // The orange stripe is printed paint, not RGB illumination.
   for(let i=0;i<2;i++){const stripe=this.box(g,.008,.33,.012,-.665,3.92,-1.69+i*.025,0xa56328);stripe.rotation.x=.25;}
   for(let i=0;i<5;i++)this.fixedBox(g,.075,.10,.10,-.84,4.04,-.99+i*.18,0x3c4243);
  }else if(!entry){
   this.fixedBox(g,.25,1.44,.32,-.79,3.42,-1.59,sink);
   for(let i=0;i<6;i++)this.fixedBox(g,.025,.022,.31,-.655,2.74+i*.05,-1.59,accent);
   for(const y of [3.1,3.17,3.24]){
    const stripe=this.box(g,.009,.019,.286,-.661,y,-1.59,accent);stripe.rotation.x=.45;
   }
   this.text(g,p.brand||'MSI',.42,.112,-.661,3.57,-1.59,[0,Math.PI/2,Math.PI/2],pale?'#303235':'#c7cace');
   this.fixedBox(g,.098,.16,.60,-.861,4.05,-.62,sink);
   for(let i=0;i<8;i++)this.fixedBox(g,.083,.012,.59,-.772,3.98+i*.02,-.62,accent);
  }
  for(let i=0;i<(p.slots||4);i++){const z=(p.slots===2?.18:0.03)+i*(p.slots===2?.30:.15);this.fixedBox(g,.163,1.34,.073,-.8325,3.43,z,0x0a0d0e);this.fixedBox(g,.008,1.23,.022,-.744,3.43,z,0x736e42);for(const y of [2.76,4.10])this.fixedBox(g,.13,.08,.084,-.82,y,z,0x434d4d);}
  for(let i=0;i<(small?2:3);i++){const y=GPU_TOP-.055-i*.31;this.fixedBox(g,.139,.079,1.30,-.8435,y,-.72,i===0?0x919c9f:0x242b2a);this.fixedBox(g,.016,.029,1.20,-.764,y,-.72,0x060a08);this.fixedBox(g,.09,.13,.08,-.80,y,-.03,0x7c8787);}
  for(const [y,z] of [[bottom+.31,-1.61],[bottom+.31,-.35]]){
   if(small&&z>-.5)continue;
   this.fixedBox(g,.02,.135,.17,-.901,y,z,0x080d0d);
   for(let k=0;k<6;k++)this.fixedBox(g,.013,.011,.027,-.902,y-.055+k*.022,z-.095,0x979e8c);
  }
  for(let i=0;i<75;i++){const y=bottom+.12+(i%11)*(small?.10:.15),z=-1.71+Math.floor(i/11)*.28;if(y>=2.65||z>-.13||z<-1.62&&y<bottom+.20)continue;this.fixedBox(g,.025,.026,.048,-.9,y,z,0x655f43);this.fixedBox(g,.029,.018,.016,-.896,y,z+.031,0xa6aaa0);}
  for(const y of [bottom+.14,2.6,4.12])for(const z of [-1.72,.55]){
   this.rod(g,[TRAY_X+.0175,y,z],[-.9675,y,z],.035,0x938768);
   this.screw(g,-.906,y,z,'x',.038);
  }
  // Chassis and card ends of the M.2 slot meet the motherboard and the SSD.
  const m=M2_MOUNT;
  this.fixedBox(g,.144,.256,.075,-.842,m.y,m.connectorZ-.018,0x242c29);
  this.rod(g,[-.913,m.y,m.screwZ],[m.x-.0145,m.y,m.screwZ],.029,0xa1946a);
  // Stacked rear I/O housings span the PCB edge to the metal shield.
  this.fixedBox(g,.38,1.47,.38,-.725,3.42,-1.94,0x535d60);
  if(aorus){
   this.fixedBox(g,.161,.36,.43,-.8355,2.10,.24,0x242a2d);this.fixedBox(g,.022,.30,.36,-.744,2.10,.24,0x363e42);
   this.text(g,'AORUS',.28,.07,-.731,2.10,.24,[0,Math.PI/2,0],'#a6aaa7');
   // Third expansion slot is physically x1; the other two retain their full length.
   this.fixedBox(g,.10,.065,.28,-.83,2.22,-1.23,0x202625);this.fixedBox(g,.012,.022,.23,-.774,2.22,-1.23,0x050807);
   this.fixedBox(g,.085,.06,.13,-.872,1.98,-.24,0x171d1b);this.screw(g,-.905,1.98,-1.04,'x',.025);
  }else{
   const y=small?2.135:1.98;
   this.fixedBox(g,.148,.34,.385,-.838,y,.205,sink);
   for(let i=0;i<3;i++)this.fixedBox(g,.020,.019,.322,-.756,y-.135+i*.031,.205,accent);
   this.text(g,p.brand||'MSI',.30,.09,-.76,y+.045,.205,[0,Math.PI/2,0],pale?'#393a3b':'#c0c5c3');
  }
  const cradle=this.cylinder(g,.108,.038,-.894,Math.max(bottom+.15,1.75),-1.35,0x242b2b);cradle.rotation.z=Math.PI/2;
  const battery=this.cylinder(g,.095,.024,-.864,Math.max(bottom+.15,1.75),-1.35,0xc4c6c2);battery.rotation.z=Math.PI/2;this.text(g,'CR2032',.14,.035,-.842,Math.max(bottom+.15,1.75),-1.35,[0,Math.PI/2,0],'#444b4c');
  for(let i=0;i<(p.sataPorts??(p.id==='b650'?4:6));i++){const y=aorus?bottom+.12:Math.max(bottom+.18,1.67)+(i%4)*.109,z=aorus?-.90+i*.19:.46+Math.floor(i/4)*.085;this.fixedBox(g,.15,.08,.077,-.84,y,z,0x181f1f);this.fixedBox(g,.008,.043,.058,-.763,y,z,0x050706);}
  for(const [id,rows,cols] of [['atx',2,12],['eps',2,(p.cpuPowerPinCounts?.[0]||8)/2],['cpuFan',1,4],['pump',1,4],['frontFan',1,4],['rearFan',1,4],['usb3',2,10],['usb2',2,5],['audio',2,5],['panel',2,5]])this.headerSocket(g,id,rows,cols,id==='atx'?.038:.042);
  if((p.epsConnectors??(p.id==='b650'?2:1))>1)this.headerSocket(g,'eps2',2,(p.cpuPowerPinCounts?.[1]||8)/2,.042);if(p.usbCHeader)this.headerSocket(g,'usbC',2,10,.02);
  this.makeRearIO(g,p);batchSolids(g);return g;
 },
 makeRearIO(g,p){
  const panel=new THREE.Group();g.add(panel);g=panel;panel.scale.y=.86;panel.position.y=.65;
  // Port counts follow the catalog motherboard; placement remains a schematic.
  this.fixedBox(g,.52,2.06,.038,-.64,3.39,-2.12,0x3a4246);
  const x=-.64;
  if(p.ports?.length){
   const entries=p.ports.filter(port=>typeof port==='object'&&port.location==='rear'),rows=Math.ceil(entries.reduce((n,port)=>n+(port.count||1),0)/2),spacing=Math.min(.20,1.70/Math.max(1,rows-1));let index=0;
   for(const port of entries)for(let n=0;n<(port.count||1);n++){const xx=x+(index%2-.5)*.24,yy=4.20-Math.floor(index/2)*spacing;index++;const type=/audio|jack|antenna|wifi|ps2/i.test(port.type)?'round':/lan|ethernet|rj45/i.test(port.type)?'lan':/hdmi|display|dp|vga|dvi/i.test(port.type)?'video':'usb';this.rearPort(g,type,xx,yy,type==='round'?.07:port.type==='spdif'?.09:.17,type==='lan'?.13:.065,0x43535e,port.type); }
   return;
  }
  if(p.id==='b550')this.rearPort(g,'round',x,4.21,.13,.13,0x75638f,'PS/2');
  else this.text(g,'PRO B650-S WIFI',.32,.05,x,4.29,-2.18,[0,Math.PI,0],'#b3bfc0');
  for(const [i,label] of ['DP','HDMI'].entries())this.rearPort(g,'video',x,4.03-i*.17,.25,.075,0,label);
  for(let i=0;i<7;i++){const column=i%2,row=Math.floor(i/2),color=p.id==='b650'?(i<4?0x39799c:0xa6403b):(i<4?0x212726:i<6?0x39799c:0xa6403b);this.rearPort(g,'usb',x+(column-.5)*.25,3.62-row*.16,.16,.08,color);}
  this.rearPort(g,'usb',x+.12,3.14,.115,.052,0x181d21,'USB-C');
  this.rearPort(g,'lan',x,2.95,.17,.16,0,'LAN');
  for(let i=0;i<6;i++)this.rearPort(g,'round',x-.11+(i%2)*.22,2.75-Math.floor(i/2)*.12,.074,.074,[0x577ab5,0x353a3d,0x7aad72,0xc9bd97,0xc26d76,0xa58854][i]);
  if(p.id==='b650')for(const xx of [x-.11,x+.11]){this.rearPort(g,'round',xx,2.36,.060,.06,0xa6965a);this.text(g,'Wi-Fi',.16,.047,xx,2.29,-2.19,[0,Math.PI,0],'#b9b4a1');}
  this.fixedBox(g,.05,.035,.025,-.44,4.24,-2.17,0x929a9c);this.text(g,'FLASH BIOS',.25,.045,-.61,4.4,-2.17,[0,Math.PI,0],'#b1babb');
 },
 makeCPU(p){
  const g=new THREE.Group(),intel=p.brand==='Intel',height=intel?.62:.49;
  this.box(g,.045,height,.49,-.747,3.44,-.55,intel?0x18524d:0x294234);
  if(p.socket==='AM5'){
   const outline=new THREE.Shape();
   for(let i=0;i<4;i++){
    const angle=-Math.PI*i/2;
    for(const [u,v] of [[-.218,.218],[-.139,.218],[-.139,.156],[-.073,.156],[-.073,.218],[.073,.218],[.073,.156],[.139,.156],[.139,.218]]){
     const x=u*Math.cos(angle)-v*Math.sin(angle),y=u*Math.sin(angle)+v*Math.cos(angle);
     if(i===0&&u===-.218)outline.moveTo(x,y);else outline.lineTo(x,y);
    }
    for(const u of [-.106,.106])for(const v of [.175,.199]){
     const x=u*Math.cos(angle)-v*Math.sin(angle),y=u*Math.sin(angle)+v*Math.cos(angle);
     this.fixedBox(g,.010,.015,.015,-.720,3.44+y,-.55-x,0xc3b485);
    }
   }
   outline.closePath();
   const lid=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.027,bevelThickness:.002,bevelSize:.003,bevelSegments:1}),material(0xb9bebe,.4,.27));
   lid.rotation.y=Math.PI/2;lid.position.set(-.725,3.44,-.55);lid.castShadow=true;lid.receiveShadow=true;g.add(lid);
  }else this.box(g,.04,height-.065,.405,-.716,3.44,-.55,0xb9bebe,.27);
  for(const y of [3.44-height/2,3.44+height/2])for(let i=0;i<9;i++)this.box(g,.009,.018,.014,-.721,y,-.74+i*.047,0x9b8c50);
  this.text(g,p.brand,.19,.060,-.694,3.56,-.55,[0,Math.PI/2,0],'#333b39');this.text(g,p.short,.36,.08,-.694,3.45,-.55,[0,Math.PI/2,0],'#313b3a');this.text(g,p.socket,.27,.028,-.694,3.36,-.55,[0,Math.PI/2,0],'#596361');
  batchSolids(g);return g;
 },
 makeRAM(p){
  const g=new THREE.Group(),height=(p.height||34)/100,edge=-.84+height,center=-.84+height/2;
  const bare=p.heatspreader===false||/^mem-(ntbs|ks|kvr|psd|dgm|au)/.test(p.id);
  const green=/^mem-(kvr|psd4[48]g)/.test(p.id),white=/-dtwh|wh$/.test(p.id);
  const silver=/silver/i.test(p.name)||/^(mem-(kf432c16rb|pvs)|viper-steel)/.test(p.id);
  const rgb=/RGB/i.test(p.name)||/-(dtlabr|dclar)/.test(p.id);
  const brand=p.brand==='Kingston'?'FURY':p.brand==='ADATA'?'XPG':/viper/i.test(p.name)?'VIPER':p.brand;
  for(let i=0;i<p.modules;i++){const z=p.modules>2?.03+i*.15:.18+i*.30;
   const board=this.box(g,height,1.29,.045,center,3.43,z,bare?0x1c2323:0x17231c);
   if(green)board.material.color.set(0x225838);
   for(let j=0;j<30;j++)this.box(g,.059,.018,.048,-.83,2.84+j*.038,z,0xb5a661);
   if(bare){
    for(let j=0;j<8;j++)this.fixedBox(g,.16,.108,.020,center,2.90+j*.151,z+.032,0x0b1010);
    this.label(g,p,.49,.185,center,3.74,z+.045,[0,0,-Math.PI/2],true);
   }else{
    const paint=white?0xe2e4e6:silver?0x979e9f:0x22272b,ink=white||silver?'#21282d':'#d9dcde';
    this.fixedBox(g,height-.055,1.27,.087,center+.019,3.43,z,paint);
    for(const sign of [-1,1])for(let n=0;n<3;n++){
     const bar=this.box(g,height*.61,.038,.010,center+.034,3.43+sign*(.39+n*.077),z+.046,white?0xbcc4cc:silver?0x3c4447:0x3c4144);
     bar.rotation.z=sign*.39;
    }
    if(rgb)this.lightStrip(g,.034,1.24,.069,edge-.002,3.43,z);
    else for(let j=0;j<8;j++)this.fixedBox(g,.031,.090,.079,edge-.004,2.91+j*.147,z,paint);
    this.text(g,brand,.44,.144,center+.042,3.43,z+.046,[0,0,-Math.PI/2],ink);
    this.text(g,p.memory,.216,.038,center-.049,3.43,z+.046,[0,0,-Math.PI/2],ink);
   }
  }batchSolids(g);return g;
 },
 makeGPU(p){const g=makeDetailedGPU.call(this,p);batchSolids(g);return g;},
 makeCooler(p){const g=(p.type==='aio'?makeAIO:makeTowerCooler).call(this,p);batchSolids(g);return g;},
 makeStorage(p){
  const g=new THREE.Group(),m=M2_MOUNT,blue=/^nv[23]|ssd-snv/.test(p.id);
  const board=this.box(g,.029,.22,m.screwZ-m.connectorZ,m.x,m.y,(m.connectorZ+m.screwZ)/2,0x1d3026);
  board.material.color.set(blue?0x274670:0x1e2224);
  for(let i=0;i<3;i++)this.box(g,.022,.16,.17,-.771,2.62,-1.15+i*.23,0x121819);
  const light=blue||/agammixs(60|70)|sleg-860|smar-980|p320|p300|r3mp30|aleg-960m-1t|agi1t/.test(p.id);
  const tone=/sleg-860/.test(p.id)?'#bdab93':/aleg-710|nx-1tb/.test(p.id)?'#214478':/sleg-900/.test(p.id)?'#504638':null;
  const stripe=/^(980|990)|mz-v9|nv2000|vp4300/.test(p.id)?0xd03e3b:/nv3000|nv7000/.test(p.id)?0x477aaa:
   /^ssd-ap/.test(p.id)?0x4eab62:/hsa4300|aleg-960m-2/.test(p.id)?0xba9852:blue?0x28528b:null;
  this.label(g,p,.65,.19,-.757,2.62,-.92,[0,Math.PI/2,0],light,tone);
  if(stripe)this.fixedBox(g,.003,.18,.027,-.755,2.62,-1.219,stripe);
  for(let i=0;i<9;i++)this.box(g,.035,.012,.035,-.787,2.536+i*.020,-1.301,0xb4a168);
  this.screw(g,m.x+.021,m.y,m.screwZ,'x',.027);batchSolids(g);return g;
 },
 makePSU(p){
  const g=new THREE.Group(),front=psuFront(p),length=front-PSU_REAR,center=(front+PSU_REAR)/2;this.box(g,1.46,.68,length,.10,.72,center,0x151c20);
  this.label(g,p,Math.min(1.16,length-.12),.46,.832,.75,center);this.text(g,(p.certification||p.efficiency||'80 PLUS')+' / '+p.watts+' W',.91,.047,.834,.46,center,[0,Math.PI/2,0],'#8a8e78');
  // IEC C14 inlet, rocker switch and rear exhaust grille.
  this.box(g,.36,.24,.055,.48,.72,-2.12,0x343d41);this.box(g,.29,.18,.062,.48,.72,-2.135,0x060a0b);
  for(const [x,y] of [[.40,.68],[.56,.68],[.48,.77]])this.box(g,.018,.051,.072,x,y,-2.154,0xa6aa9d);
  this.box(g,.11,.15,.042,.18,.73,-2.146,0x080c0e);this.text(g,'I  O',.10,.047,.18,.74,-2.174,[0,Math.PI,0],'#d1d6d2');
  for(let i=0;i<11;i++)for(let j=0;j<5;j++)this.box(g,.029,.028,.007,-.57+i*.046,.52+j*.083,PSU_REAR-.007,0x020708);
  for(const x of [-.58,.76])for(const y of [.44,.99])this.screw(g,x,y,PSU_REAR-.009,'z',.026);
  const radius=.474;
  this.cylinder(g,radius,.009,.10,.378,center,0x070b0d);
  for(let i=-12;i<=12;i++){
   const dz=i*radius/13;
   this.fixedBox(g,2*Math.sqrt(radius*radius-dz*dz),.013,.018,.10,.370,center+dz,0x343a3d);
  }
  this.cylinder(g,.120,.021,.10,.359,center,p.id==='ai1300p'?0x9a7946:0x20262b);
  this.text(g,p.brand||p.name.split(' ')[0],.18,.047,.10,.345,center,[Math.PI/2,0,0],'#c4cbcc');
  if(p.modular||p.id==='a850'){
   for(let i=0;i<7;i++){const x=-.42+(i%4)*.30,y=.61+Math.floor(i/4)*.22;this.box(g,.22,.13,.055,x,y,front+.012,0x303a3d);this.box(g,.17,.08,.012,x,y,front+.043,0x020606);for(let j=0;j<4;j++)this.box(g,.017,.012,.015,x-.058+j*.04,y,front+.05,0x998d61);}
   this.text(g,'MB / CPU / PCIe',1.18,.08,.08,.97,front+.052,[0,0,0],'#9caaaa');
   if(p.connector16pin){this.box(g,.18,.073,.036,.50,.84,front+.018,0x080d0e);for(let i=0;i<6;i++)this.box(g,.010,.011,.013,.443+i*.023,.84,front+.046,0xa59966);this.text(g,'16 PIN',.22,.037,.50,.905,front+.047,[0,0,0],'#a8b1aa');}
  }else{this.box(g,.22,.20,.06,.31,.72,front+.025,0x070b0b);}
  batchSolids(g);return g;
 }
};
