import {writeBlocks,geometryAccelerated} from './geometry-kernel.js';
import {makeRetailFront} from './case-fascia.js';
import {makeRearIO} from './rear-io.js';
import {connectorType} from './peripheral-connections.js';
import {makeAIO} from './aio-model.js';
import {dimmPrint,processorEtch} from './hardware-print.js';
import {printedPlane} from './surface-details.js';
import * as THREE from 'three';
import {hardwareFinish} from './surfaces.js';
import {resolve} from './catalog.js';
import {portsFor} from './wiring.js';
import {GPU_TOP,SLOT_PITCH,PCIE_X16,PSU_REAR,TRAY_X,psuFront,PSU_CENTER_X,psuCenterY,caseLayout,CPU_CENTER,BOARD_REAR,boardLayout,DIMM_SEAT,dimmHeight,dimmPositions,sataHeaders,REAR_OPENINGS,SATA_MOUNT} from './layout.js';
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

function boardTexture(p,layout,ports){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const c=canvas.getContext('2d');c.scale(512/1536,512/1800);
 c.fillStyle=p.brand==='ASRock'?'#161518':p.brand==='ASUS'?'#191a20':'#181c20';c.fillRect(0,0,1536,1800);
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
 const hdv=p.layout==='asrock-hdv',prime=p.id==='prime-b550m-a',aorus=p.id==='b550m-aorus-elite';
 const gaming=p.id==='b650-gaming-plus-wifi',tuf=p.id==='tuf-b650-plus-wifi',eagle=p.id==='b650-eagle-ax';
 const stripe=(x,y,x2,y2,w,paint)=>{
  c.strokeStyle=paint;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
 };
 if(prime||hdv||aorus||eagle||gaming||p.id==='a520m-a-pro'){
  const bands=prime?[[110,880,1270,-300,16],[50,1570,1670,-20,11],[430,2020,1730,720,7]]:
   hdv?[[160,-10,835,623,15],[945,796,1680,1450,17],[-250,1190,513,1910,12]]:
   aorus?[[125,673,1330,1225,5],[109,436,1154,910,3]]:
   eagle?[[0,320,946,1090,6],[805,1310,1510,1720,9]]:
   [[0,880,1770,1550,5],[520,2080,1690,860,5]];
  for(const [x,y,x2,y2,n] of bands){
   for(let i=0;i<n;i++){
    const d=i*(prime?21:17),bold=(i%7===0);
    stripe(x,y+d,x2,y2+d,bold?19:i%3===0?10:4,
     prime||hdv?(bold?'#d8dadd':'#b1b5b6'):gaming?'#69717b':aorus?'#62656a':'#555e65');
   }
  }
  if(hdv)for(let i=0;i<62;i++){
   const s=6+rand()*39,x=950+rand()*580,y=1150+rand()*153;
   c.fillStyle=i%2?'#aaaeb1':'#202326';c.fillRect(x,y,s,s);
  }
 }
 if(tuf||prime||p.id.includes('tomahawk')){
  const dye=tuf?'#ca9734':prime?'#a78354':'#565f5f';
  stripe(56,1120,56,1510,8,dye);stripe(56,1510,142,1596,8,dye);stripe(142,1596,142,1800,8,dye);
  for(let i=0;i<14;i++)stripe(1054+i*25,1387,1092+i*25,1350,8,dye);
 }
 // Very small SMD packages are printed once in the solder mask texture.
 for(let i=0;i<224;i++){
  const x=37+Math.floor(rand()*29)*51,y=22+Math.floor(rand()*65)*27;
  c.fillStyle='#998c76';c.fillRect(x,y,24,9);
  c.fillStyle=i%3?'#333536':'#544b3d';c.fillRect(x+5,y,14,9);
 }
 for(let i=0;i<7;i++){
  const x=54+i*192,y=1510+(i%3)*49;
  c.fillStyle='#101317';c.fillRect(x,y,76,53);
  c.fillStyle='#adb0aa';for(let j=0;j<8;j++){c.fillRect(x+j*9+4,y-8,4,8);c.fillRect(x+j*9+4,y+53,4,8);}
 }
 const py=y=>(layout.top-y)*1800/layout.h;
 c.fillStyle='#d2d3cc';c.font='bold 34px Arial';c.fillText(p.short.replace(/ \(rev.+/i,''),168,py(layout.m2.y)+104,801);
 c.font='18px monospace';
 const px=z=>(z-BOARD_REAR)*1536/layout.w;
 c.fillText('PCI_E1',102,py(GPU_TOP+(1-layout.row)*SLOT_PITCH)+42);
 c.fillText('M2_1',px(layout.m2.connectorZ)+14,py(layout.m2.y)-86);
 for(const [id,label,dx,dy] of [
  ['audio','HD AUDIO',-44,-69],['usb2','USB 2.0',-60,-69],['panel',p.brand==='MSI'?'JFP1':'PANEL',-51,-69],
  ['atx','ATX_PWR',-130,0],['eps','CPU_PWR',-47,74],['cpuFan','CPU_FAN',-44,58],['rearFan','SYS_FAN',-45,49]
 ]){
  const [,y,z]=ports[id].position;
  c.fillText(label,Math.min(1447,Math.max(7,px(z)+dx)),py(y)+dy);
 }
 for(const [i,z] of layout.slots.entries())c.fillText('DIMM'+(i+1),px(z)-18,py(layout.dimmY-.750),44);
 if(hdv){
  c.save();c.translate(1100,620);c.rotate(-Math.PI/2);c.font='bold 52px Arial';
  c.fillText('ASRock',0,0);c.font='bold 31px Arial';c.fillText(p.short,0,45);c.restore();
 }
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
 headerSocket(g,id,rows,cols,spacing=.049,targets=this.mountedPorts||portsFor(this.currentBuild||{})){
  const port=targets[id],socket=new THREE.Group();g.add(socket);g=socket;socket.position.set(...port.position);
  const lower=port.axis==='-y',card=port.axis==='x';
  if(card||id.startsWith('eps'))socket.rotation.x=Math.PI/2;
  if(port.axis==='y'||lower)socket.rotation.z=lower?-Math.PI/2:Math.PI/2;
  if(lower)socket.rotateX(Math.PI/2);
  if(port.axis==='z')socket.rotation.y=-Math.PI/2;
  if(lower||['audio','usb2','panel'].includes(id)||/Fan|pump/.test(id))spacing=.0254;
  if(id==='usb3')spacing=.020;
  if(id==='usbC')spacing=.013;
  const [x,y,z]=[0,0,0],fan=/Fan|pump/.test(id),w=cols*spacing+(lower||port.axis==='z'&&id==='usb2'?.010:fan?.014:.045);
  const h=lower?.084:rows*spacing+.035;
  // Soldered header pedestal reaches the PCB; the housing cannot float above it.
  if(port.split){
   if(id==='frontFan'||id==='cpuFan'){
    this.fixedBox(g,.051,.113,.055,-.1435,-.067,0,black);
    this.fixedBox(g,.013,.265,.076,-.1115,-.067,0,0x21342f);
   }
  }else if(!port.axis||card&&!id.startsWith('gpu')){
   const back=-.913-port.position[0],front=-.105;
   if(front>back)this.fixedBox(g,front-back,w,h,(back+front)/2,0,0,black);
  }
  if(port.axis==='z'){
   const board=port.position[0]+.913;
   if(board>h/2)this.fixedBox(g,.10,w,board-h/2,-.05,0,(board+h/2)/2,black);
  }
  this.fixedBox(g,lower?.08:.13,w,h,lower?-.015:x-.04,y,z,black);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   if(['usb3','usb2','audio','panel'].includes(id)&&row===rows-1&&col===cols-1)continue;
   const py=y+(col-(cols-1)/2)*spacing,pz=z+(row-(rows-1)/2)*spacing;
   const opening=Math.min(.035,spacing*.82);
   this.fixedBox(g,.008,opening,opening,x+.022,py,pz,0x020404);
   this.fixedBox(g,.012,.010,.010,x+.032,py,pz,0x8d8660);
  }
  this.fixedBox(g,.030,.057,.020,x-.005,y,z+(port.axis==='z'||lower?-1:1)*(h/2+.010),steel);
 },
 externalAnchor(g,type,x,y,z=-2.20){const protocol=connectorType(type);if(!protocol)return;const anchor=new THREE.Object3D();anchor.position.set(x,y,z);anchor.userData.externalPort=protocol;g.add(anchor);return anchor;},
 rearPort(g,type,x,y,width,height,color,label){
  this.externalAnchor(g,label,x,y);
  this.fixedBox(g,width+.03,height+.03,.045,x,y,-2.145,0x878e8e);
  this.fixedBox(g,width,height,.05,x,y,-2.16,0x030505);
  this.fixedBox(g,width*.77,height*.24,.009,x,y,-2.19,0x262e31);
  for(let n=0;n<10;n++)this.fixedBox(g,.007,.015,.008,x-width*.33+n*width*.073,y-.012,-2.192,0xb8aa78);
  this.text(g,label,Math.min(.213,width+.08),.049,x,y-height/2-.05,-2.205,[0,Math.PI,0],'#a2adae');
 },
 makeCase(p){const g=makeChassis.call(this,p);batchSolids(this.slotStack);batchSolids(g);},
 makeMotherboard(p){
  const aorus=p.id==='b550m-aorus-elite',entry=p.slots===2||p.id==='b760m-p-ddr4';
  const pale=['prime-b550m-a','b650-gaming-plus-wifi','pro-b650-p-wifi','b760-p-wifi','b650-eagle-ax'].includes(p.id);
  const dark=/TOMAHAWK|TUF|GAMING EDGE/i.test(p.name),sink=pale?0x9b9fa4:dark?0x22262a:0x343b3e;
  const accent=pale?0xd4d8da:p.id==='tuf-b650-plus-wifi'?0xb69853:dark?0x464c50:0x636b70;
  const g=new THREE.Group(),b=boardLayout(p),{bottom,h:height,cy,cz,front,dy,dz}=b,small=p.form==='Micro-ATX';
  this.mountedPorts=portsFor({...this.currentBuild,motherboard:p.id});
  this.fixedBox(g,.022,height,b.w,-.924,cy,cz,pcb);
  const surface=new THREE.Mesh(printedPlane(b.w,height),new THREE.MeshStandardMaterial({map:boardTexture(p,b,this.mountedPorts),roughness:.63,metalness:.20}));surface.rotation.y=Math.PI/2;surface.position.set(-.911,cy,cz);g.add(surface);
  const c=CPU_CENTER,z0=c.z+dz,y0=c.y+dy;
  this.fixedBox(g,.021,.55,.55,-.9025,y0,z0,0x242b2c);
  this.fixedBox(g,.009,.50,.472,-.8875,y0,z0,p.socket==='AM4'?0x343a3b:0x7d8586);
  this.fixedBox(g,.001,.414,.415,-.883,y0,z0,0x161e20);
  this.rod(g,[-.864,y0-.248,z0-.254],[-.864,y0+.237,z0-.254],.009,0xaab0b1);
  const am=p.socket!=='LGA1700';
  for(const z of [z0-(am?.45:.39),z0+(am?.45:.39)])for(const y of [y0-(am?.27:.39),y0+(am?.27:.39)]){
   this.rod(g,[-.913,y,z],[-.87,y,z],.031,0x51595c);this.screw(g,-.86,y,z,'x',.024);
  }
  // VRM MOSFETs, chokes and solid capacitors surrounding the socket.
  const coils=b.narrow?6:9,startY=Math.max(2.824,b.m2.y+.213);
  const coilZ=Math.max(-1.345,z0-.636);
  for(let i=0;i<coils;i++){
   const y=startY+i*(3.897-startY)/(coils-1);
   this.fixedBox(g,.14,.084,.119,-.844,y,coilZ,0x363e3f);
   this.fixedBox(g,.022,.065,.052,-.902,y,coilZ+.094,0x111416);
   this.text(g,'R22',.07,.04,-.772,y,coilZ,[0,Math.PI/2,Math.PI/2],'#9ca3a0');
  }
  for(let i=0;i<11;i++){
   const y=startY+i*(3.88-startY)/10,z=z0-.357;
   const cap=this.cylinder(g,.033,.138,-.848,y,z,0x929a96);cap.rotation.z=Math.PI/2;
   this.fixedBox(g,.006,.004,.044,-.777,y,z,0x343a36);
  }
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
   const prime=p.id==='prime-b550m-a',short=prime||p.id.includes('vdh'),coverH=short?.83:1.393;
   const mark=p.id.includes('tomahawk')?'TOMAHAWK':p.id==='tuf-b650-plus-wifi'?'TUF GAMING':p.id.includes('eagle')?'EAGLE':p.id.includes('gaming-edge')?'MPG':p.brand;
   this.fixedBox(g,short?.167:.25,coverH,.32,short?-.8315:-.79,short?3.60:3.42,-1.59,short?prime?0xc2c5c6:0x1f282d:sink);
   if(short){
    for(let i=0;i<8;i++)this.fixedBox(g,.01,.79,.016,-.743,3.60,-1.723+i*.038,prime?0x9ca6ad:0x3c4748);
    if(prime)for(let i=0;i<3;i++){const trim=this.box(g,.004,.014,.327,-.735,3.581+i*.042,-1.59,0x2b3136);trim.rotation.x=-.64;}
   }else{
   for(let i=0;i<6;i++)this.fixedBox(g,.025,.022,.31,-.655,2.74+i*.05,-1.59,accent);
   for(const y of [3.1,3.17,3.24]){
    const stripe=this.box(g,.009,.019,.286,-.661,y,-1.59,accent);stripe.rotation.x=.45;
   }
   this.text(g,mark,mark.length>4?.70:.42,.112,-.661,3.57,-1.59,[0,Math.PI/2,Math.PI/2],pale?'#303235':'#c7cace');
   this.fixedBox(g,.098,.16,.60,-.861,4.05,-.62,sink);
   for(let i=0;i<8;i++)this.fixedBox(g,.083,.012,.59,-.772,3.98+i*.02,-.62,accent);
   }
  }
  for(const z of b.slots){
   const y=b.dimmY;
   this.fixedBox(g,.010,1.34,.073,DIMM_SEAT-.005,y,z,0x151819);
   for(const offset of [-.028,.028])this.fixedBox(g,.084,1.34,.019,DIMM_SEAT+.042,y,z+offset,0x0a0d0e);
   this.fixedBox(g,.042,.026,.034,DIMM_SEAT+.021,y-.076,z,0x434d4d);
   for(const yy of [y-.689,y+.689])this.fixedBox(g,.136,.041,.084,DIMM_SEAT+.066,yy,z,0x434d4d);
  }
  const slotStart=PCIE_X16.start-.045;
  for(const [i,row] of [b.row+1,...b.extra].entries()){
   const y=GPU_TOP-.055+(2-Math.abs(row))*SLOT_PITCH;
   const end=row<0?slotStart+.255:PCIE_X16.end+.046,mid=(slotStart+end)/2,width=end-slotStart;
   const rim=i===0?0x919c9f:0x242b2a;
   if(i===0){
    this.fixedBox(g,.038,.079,width,-.894,y,mid,0x141819);
    for(const sign of [-1,1]){
     this.fixedBox(g,.109,.023,width,-.8205,y+sign*.028,mid,rim);
     this.fixedBox(g,.109,.033,.026,-.8205,y,mid+sign*(width/2-.013),rim);
    }
    this.fixedBox(g,.109,.033,.022,-.8205,y,PCIE_X16.key,0x242b2a);
   }else{
    this.fixedBox(g,.139,.079,width,-.8435,y,mid,rim);
    this.fixedBox(g,.008,.029,width-.05,-.769,y,mid,0x060a08);
   }
   if(row>0)this.fixedBox(g,.069,.093,.081,-.814,y,end+.032,0x7c8787);
  }
  for(const [y,z] of [[bottom+.31,-1.61],[bottom+.31,-.35]]){
   if(small&&z>-.5)continue;
   this.fixedBox(g,.02,.135,.17,-.901,y,z,0x080d0d);
   for(let k=0;k<6;k++)this.fixedBox(g,.013,.011,.027,-.902,y-.055+k*.022,z-.095,0x979e8c);
  }
  for(let i=0;i<12;i++){
   const y=bottom+.177+(i%6)*.116,z=i<6?-1.803:front-.473;
   if(z<-1.73||z>.025&&y<1.726){
    this.fixedBox(g,.021,.029,.047,-.903,y,z,0x726048);
    for(const sign of [-1,1])this.fixedBox(g,.023,.029,.011,-.902,y,z+sign*.029,0xa6aaa0);
   }
  }
  for(const [y,z] of b.standOffs){
   this.rod(g,[TRAY_X+.0175,y,z],[-.935,y,z],.035,0x938768);
   this.screw(g,-.906,y,z,'x',.038);
  }
  // Chassis and card ends of the M.2 slot meet the motherboard and the SSD.
  const m=b.m2;
  const stop=m.connectorZ-.018*m.direction;
  this.fixedBox(g,.101,.256,.075,-.8625,m.y,stop,0x242c29);
  this.fixedBox(g,.011,.256,.075,-.7755,m.y,stop,0x242c29);
  this.fixedBox(g,.031,.256,.046,-.7965,m.y,stop-.0145*m.direction,0x161b19);
  this.rod(g,[-.913,m.y,m.screwZ],[m.x-.0145,m.y,m.screwZ],.029,0xa1946a);
  // Stacked rear I/O housings span the PCB edge to the metal shield.
  this.fixedBox(g,.38,1.456,.38,-.725,3.427,-1.94,0x535d60);
  if(aorus){
   this.fixedBox(g,.161,.36,.43,-.8355,2.10,.24,0x242a2d);this.fixedBox(g,.022,.30,.36,-.744,2.10,.24,0x363e42);
   this.text(g,'AORUS',.28,.07,-.731,2.10,.24,[0,Math.PI/2,0],'#a6aaa7');
   this.fixedBox(g,.085,.135,.065,-.872,2.172,-.24,0x171d1b);this.screw(g,-.905,2.172,-1.04,'x',.025);
  }else{
   const y=b.hdv?2.123:small?2.135:1.98,chipZ=b.narrow?-.473:.205;
   this.fixedBox(g,.148,.34,.385,-.838,y,chipZ,sink);
   for(let i=0;i<3;i++)this.fixedBox(g,.020,.019,.322,-.756,y-.135+i*.031,chipZ,accent);
   this.text(g,p.brand||'MSI',.30,.09,-.76,y+.045,chipZ,[0,Math.PI/2,0],pale?'#393a3b':'#c0c5c3');
  }
  const [cellY,cellZ]=b.hdv?[2.942,-1.368]:aorus?[3.041,.404]:
    p.id==='prime-b550m-a'?[2.986,-1.292]:p.id==='b760m-p-ddr4'?[3.625,-1.507]:
    p.id.includes('vdh')?[2.296,-1.612]:b.narrow?[2.163,-1.298]:
    small?[2.238,-1.601]:b.row===2?[1.555,.088]:p.socket==='AM4'?[2.074,-.948]:
    p.id.includes('eagle')?[1.493,.402]:[2.159,-1.202];
  const cradle=this.cylinder(g,.108,.038,-.894,cellY,cellZ,0x242b2b);cradle.rotation.z=Math.PI/2;
  const battery=this.cylinder(g,.095,.024,-.864,cellY,cellZ,0xc4c6c2);battery.rotation.z=Math.PI/2;this.text(g,'CR2032',.14,.035,-.842,cellY,cellZ,[0,Math.PI/2,0],'#444b4c');
  for(const [x,y,z] of sataHeaders(p)){
   this.fixedBox(g,.051,.149,.106,x,y,z-.053,0x181f1f);
   this.fixedBox(g,.034,.128,.004,x,y,z+.001,0x050706);
   this.fixedBox(g,.010,.082,.005,x-.005,y,z+.002,0xb39152);
  }
  for(const [id,rows,cols] of [['atx',2,12],['eps',2,(p.cpuPowerPinCounts?.[0]||8)/2],['cpuFan',1,4],['pump',1,4],['frontFan',1,4],['rearFan',1,4],['usb3',2,10],['usb2',2,5],['audio',2,5],['panel',2,5]])this.headerSocket(g,id,rows,cols,id==='atx'?.038:.042);
  if((p.epsConnectors??(p.id==='b650'?2:1))>1)this.headerSocket(g,'eps2',2,(p.cpuPowerPinCounts?.[1]||8)/2,.042);if(p.usbCHeader)this.headerSocket(g,'usbC',2,10,.02);
  this.makeRearIO(g,p);this.mountedPorts=null;batchSolids(g);return g;
 },
 makeRearIO,
 makeCPU(p){
  const c=CPU_CENTER,g=new THREE.Group(),intel=p.brand==='Intel',height=intel?.45:.40;
  const {dy,dz}=boardLayout(resolve(this.currentBuild||{}).motherboard);
  g.position.set(0,dy,dz);
  this.box(g,.023,height,intel?.375:.40,-.8715,3.44,-.55,intel?0x18524d:0x294234);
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
     this.fixedBox(g,.010,.015,.015,-.857,3.44+y,-.55-x,0xc3b485);
    }
   }
   outline.closePath();
   const lid=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.030,bevelThickness:.002,bevelSize:.003,bevelSegments:1}),material(0xb9bebe,.4,.27));
   lid.rotation.y=Math.PI/2;lid.scale.set(.84,.84,1);lid.position.set(CPU_CENTER.x-.032,3.44,-.55);lid.castShadow=true;lid.receiveShadow=true;g.add(lid);
  }else this.box(g,.034,height-.052,intel?.33:.367,CPU_CENTER.x-.017,3.44,-.55,0xb9bebe,.27);
  for(const y of [3.44-height/2,3.44+height/2])for(let i=0;i<9;i++)this.box(g,.009,.010,.008,-.857,y,-.706+i*.039,0x9b8c50);
  processorEtch(g,p,[c.x,c.y,c.z]);
  this.fixedBox(g,.004,.028,.028,-.857,3.44-height/2+.021,-.711,0xc0ad67);
  batchSolids(g);return g;
 },
 makeRAM(p){
  const g=new THREE.Group(),layout=boardLayout(resolve(this.currentBuild||{}).motherboard),height=dimmHeight(p)/100,edge=DIMM_SEAT+height,center=DIMM_SEAT+height/2,inkX=center+.032;
  const bare=p.heatspreader===false||p.id.startsWith('patriot-')||/^mem-(ntbs|ks|kvr|psd|dgm|au)/.test(p.id);
  const green=p.id==='crucial-basic-4-2666'||/^mem-(kvr|psd4[48]g)/.test(p.id),white=/-dtwh|wh$/.test(p.id);
  const silver=/silver/i.test(p.name)||/^(mem-(kf432c16rb|pvs)|viper-steel)/.test(p.id);
  const rgb=/RGB/i.test(p.name)||/-(dtlabr|dclar)/.test(p.id);
  const type=p.brand==='Kingston'?'fury':p.brand==='ADATA'?'xpg':/viper/i.test(p.name)?'viper':'signature';
  const width=(p.width||(/^(pv)/i.test(p.sku)?7:8))/100;
  for(const z of dimmPositions(resolve(this.currentBuild||{}).motherboard,p.modules)){
   const inset=bare?0:.028;
   const board=this.box(g,height-.059-inset,1.333,.019,center+.0295-inset/2,3.43,z,bare?0x1c2323:0x17231c);
   if(green)board.material.color.set(0x225838);
   for(const [start,end] of [[2.793,3.333],[3.375,4.067]]){
    this.fixedBox(g,.059,end-start,.019,DIMM_SEAT+.0295,(start+end)/2,z,0x273c2c);
    this.fixedBox(g,.041,end-start-.01,.021,DIMM_SEAT+.028,(start+end)/2,z,0xa48c44);
   }
   if(bare){
    for(let j=0;j<8;j++)this.fixedBox(g,.16,.108,.020,inkX,2.90+j*.151,z+.0195,0x0b1010);
    this.label(g,p,.49,.165,inkX,3.74,z+.0315,[0,0,-Math.PI/2],true);
   }else{
    const paint=white?0xe2e4e6:silver?0x979e9f:0x22272b,ink=white||silver?'#21282d':'#d9dcde';
    this.fixedBox(g,height-.117,1.27,width,center+.0335,3.43,z,paint);
    if(rgb)this.lightStrip(g,.034,1.24,width-.009,edge-.017,3.43,z);
    else if(type==='xpg')this.fixedBox(g,.031,1.231,width-.008,edge-.0155,3.43,z,paint);
    else {
     const tabs=type==='viper'?13:type==='signature'?10:8,step=1.228/tabs;
     for(let j=0;j<tabs;j++)this.fixedBox(g,.031,step*.68,width-.004,edge-.0155,3.43+(j-(tabs-1)/2)*step,z,paint);
    }
    dimmPrint(g,p,center+.0335,z+width/2+.001,height,{type,ink,base:paint});
   }
  }
  g.position.y=layout.dimmY-3.43;batchSolids(g);return g;
 },
 makeGPU(p){const g=makeDetailedGPU.call(this,p);batchSolids(g);return g;},
 makeCooler(p){const g=(p.type==='aio'?makeAIO:makeTowerCooler).call(this,p);batchSolids(g);return g;},
 makeSATA(p){
  const g=new THREE.Group(),{x,y,z,length,width,thickness}=SATA_MOUNT;
  const silver=p.id==='cbr-bs24b-128',shell=silver?0x34383b:0x151b20;
  const mount=TRAY_X-.0175-(x+thickness/2);
  this.fixedBox(g,mount,length-.06,width+.055,TRAY_X-.0175-mount/2,y,z,0x353c3e);
  this.fixedBox(g,thickness,length-.035,width,x,y+.0175,z,shell);
  this.fixedBox(g,thickness-.008,.034,width-.40,x,y-.482,z+.20,shell);
  this.label(g,p,.58,.47,x-thickness/2-.002,y+.055,z,[0,-Math.PI/2,0],silver,silver?'#ededec':'#1179b0');
  for(const dz of [-.30,.30])for(const dy of [-.36,.40]){
   const bolt=this.cylinder(g,.022,.010,x-thickness/2-.003,y+dy,z+dz,0x939c9e);
   bolt.rotation.z=Math.PI/2;
   this.fixedBox(g,.003,.006,.026,x-thickness/2-.009,y+dy,z+dz,0x373c40);
  }
  for(const [dz,width,pins] of [[-.137,.132,7],[.065,.205,15]]){
   const cy=y-length/2+.018;
   this.fixedBox(g,.046,.039,width,x,cy,z+dz,0x161b1f);
   this.fixedBox(g,.032,.006,width-.017,x,cy-.018,z+dz,0x0b0c0d);
   for(let i=0;i<pins;i++)this.fixedBox(g,.013,.008,.007,x,cy-.0205,z+dz+(i-(pins-1)/2)*.012,0xc3aa66);
  }
  batchSolids(g);return g;
 },
 makeStorage(p){
  if(p.sata)return this.makeSATA(p);
  const g=new THREE.Group(),m=boardLayout(resolve(this.currentBuild||{}).motherboard).m2,blue=/^nv[23]|ssd-snv/.test(p.id);
  const board=this.box(g,.029,.22,Math.abs(m.screwZ-m.connectorZ),m.x,m.y,(m.connectorZ+m.screwZ)/2,0x1d3026);
  board.material.color.set(blue?0x274670:0x1e2224);
  for(let i=0;i<3;i++)this.box(g,.022,.16,.17,m.x+.026,m.y,m.connectorZ+(.15+i*.23)*m.direction,0x121819);
  const light=blue||/agammixs(60|70)|sleg-860|smar-980|p320|p300|r3mp30|aleg-960m-1t|agi1t/.test(p.id);
  const tone=/sleg-860/.test(p.id)?'#bdab93':/aleg-710|nx-1tb/.test(p.id)?'#214478':/sleg-900/.test(p.id)?'#504638':null;
  const stripe=/^(980|990)|mz-v9|nv2000|vp4300/.test(p.id)?0xd03e3b:/nv3000|nv7000/.test(p.id)?0x477aaa:
   /^ssd-ap/.test(p.id)?0x4eab62:/hsa4300|aleg-960m-2/.test(p.id)?0xba9852:blue?0x28528b:null;
  this.label(g,p,.65,.19,m.x+.040,m.y,m.connectorZ+.38*m.direction,[0,Math.PI/2,0],light,tone);
  if(stripe)this.fixedBox(g,.003,.18,.027,m.x+.042,m.y,m.connectorZ+.081*m.direction,stripe);
  for(let i=0;i<9;i++)this.box(g,.003,.012,.033,m.x+.016,m.y-.084+i*.020,m.connectorZ+.036*m.direction,0xb4a168);
  this.screw(g,m.x+.021,m.y,m.screwZ,'x',.027);batchSolids(g);return g;
 },
 makePSU(p){
  const g=new THREE.Group(),front=psuFront(p),length=front-PSU_REAR,center=(front+PSU_REAR)/2;
  const frame=caseLayout(resolve(this.currentBuild||{}).case),cy=psuCenterY(frame);
  this.box(g,1.5,.86,length,PSU_CENTER_X,cy,center,0x151c20);
  const fittings=new THREE.Group();fittings.position.set(PSU_CENTER_X-.10,cy-.72,0);g.add(fittings);
  this.psuFittings(fittings,p,front,length,center);
  batchSolids(g);return g;
 },
 psuFittings(g,p,front,length,center){
  this.label(g,p,Math.min(1.16,length-.12),.46,.852,.75,center);this.text(g,(p.certification||p.efficiency||'80 PLUS')+' / '+p.watts+' W',.91,.047,.854,.404,center,[0,Math.PI/2,0],'#8a8e78');
  // IEC C14 inlet, rocker switch and rear exhaust grille.
  this.box(g,.36,.24,.055,.48,.72,-2.12,0x343d41);this.box(g,.29,.18,.062,.48,.72,-2.135,0x060a0b);
  for(const [x,y] of [[.40,.68],[.56,.68],[.48,.77]])this.box(g,.018,.051,.072,x,y,-2.154,0xa6aa9d);
  this.box(g,.11,.15,.042,.18,.73,-2.146,0x080c0e);this.text(g,'I  O',.10,.047,.18,.74,-2.174,[0,Math.PI,0],'#d1d6d2');
  for(let i=0;i<11;i++)for(let j=0;j<5;j++)this.box(g,.029,.028,.007,-.57+i*.046,.52+j*.083,PSU_REAR-.007,0x020708);
  for(const x of [-.58,.76])for(const y of [.44,.99])this.screw(g,x,y,PSU_REAR-.009,'z',.026);
  const radius=Math.min(.642,(p.fanSizeMm||120)*.00474,length/2-.062);
  const square=p.name.startsWith('DeepCool'),bars=p.name.startsWith('ExeGate')?16:12;
  if(square)this.fixedBox(g,2*radius,.006,2*radius,.10,.288,center,0x070b0d);
  else this.cylinder(g,radius,.006,.10,.288,center,0x070b0d);
  for(let i=-bars;i<=bars;i++){
   const dz=i*radius/(bars+1);
   this.fixedBox(g,2*(square?radius:Math.sqrt(radius*radius-dz*dz)),.006,.013,.10,.283,center+dz,0x41494b);
   if(square)this.fixedBox(g,.013,.005,2*radius,.10+dz,.279,center,0x353c3e);
  }
  this.cylinder(g,.125,.013,.10,.279,center,p.id==='ai1300p'?0x9a7946:0x20262b);
  this.text(g,p.brand||p.name.split(' ')[0],.19,.059,.10,.2715,center,[Math.PI/2,0,0],square?'#4edccc':'#c4cbcc');
  if(p.modular||p.id==='a850'){
   for(let i=0;i<7;i++){const x=-.42+(i%4)*.30,y=.61+Math.floor(i/4)*.22;this.box(g,.22,.13,.055,x,y,front+.012,0x303a3d);this.box(g,.17,.08,.012,x,y,front+.043,0x020606);for(let j=0;j<4;j++)this.box(g,.017,.012,.015,x-.058+j*.04,y,front+.05,0x998d61);}
   this.text(g,'MB / CPU / PCIe',1.18,.08,.08,.97,front+.052,[0,0,0],'#9caaaa');
   if(p.connector16pin){this.box(g,.18,.073,.036,.50,.84,front+.018,0x080d0e);for(let i=0;i<6;i++)this.box(g,.010,.011,.013,.443+i*.023,.84,front+.046,0xa59966);this.text(g,'16 PIN',.22,.037,.50,.905,front+.047,[0,0,0],'#a8b1aa');}
  }else{
   this.box(g,.33,.32,.06,.31,.72,front+.025,0x070b0b);
   const gland=new THREE.Mesh(new THREE.TorusGeometry(.145,.016,5,20),material(0x272e31,.1,.76));
   gland.position.set(.31,.72,front+.052);g.add(gland);
  }
  batchSolids(g);
 }
};
