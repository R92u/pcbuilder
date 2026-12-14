import {reducedMotion} from './motion-preference.js';
import {AdaptiveGraphics,readGraphicsMode,renderRatio} from './graphics.js';
export {renderProfile,renderRatio} from './graphics.js';

import {packMarkings,updateDetail,printedPlane,printTexture} from './surface-details.js';
import {paintLabel} from './hardware-print.js';
import {CableFlight} from './cable-flight.js';
import {createAssemblyGuides,contactShadow} from './assembly-guides.js';
import * as THREE from 'three';
import {CameraControls} from './camera-controls.js';
import {categories,resolve} from './catalog.js';
import {modelMethods,batchSolids} from './model.js';
import {portsFor,cablesFor} from './wiring.js';
import {hardwareFinish} from './surfaces.js';
import {fitSlotCovers} from './case-model.js';
import {caseLayout,gpuOffset,coolerLead} from './layout.js';
import {plugSet} from './cable-plugs.js';
import {routeTube,cableCurve,installedHarness,selectHarness} from './cable-geometry.js';
import {fanSceneMethods} from './fan-scene.js?v=world-coordinates';
import {lightingSceneMethods} from './lighting-scene.js';
import {interactionMethods} from './interaction.js?v=world-coordinates';
import {fanDuct} from './fan-geometry.js';
import {CASE_FAN_DEPTH} from './fan-layout.js';

import {geometryReady} from './geometry-kernel.js';
import {batchDetails} from './static-batch.js';
await geometryReady;

const C={metal:0x222a2f,edge:0x485257,black:0x101618,silver:0x879398,pcb:0x17211c,light:0xe4edff};
const mat=(color,roughness=.5,metalness=.25)=>hardwareFinish(new THREE.MeshStandardMaterial({color,roughness,metalness}));
function releaseGroup(group){
 group.removeFromParent();
 const maps=new Set();
 group.traverse(o=>{
  if(o.isInstancedMesh)o.dispose();
  o.geometry?.dispose();
  if(o.material)for(const m of [o.material].flat()){if(m.map)maps.add(m.map);m.dispose();}
 });
 for(const map of maps)map.dispose();
}

export function createCaseRoot(){
 const root=new THREE.Group();
 root.scale.z=-1;
 return root;
}

export class PCScene {
 constructor(container){
  this.container=container;this.parts={};this.fans=[];this.flowMesh=null;this.transitions=[];this.hideGlass=false;this.hideRearPanel=false;this.hideCooler=false;this.airflow=false;this.running=false;this.settings={front:60,rear:60,cpuFan:60};this.last=0;
  this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  this.graphics=new AdaptiveGraphics(navigator.deviceMemory,navigator.hardwareConcurrency,this.renderer.capabilities.maxTextureSize,readGraphicsMode());
  this.profile=this.graphics.profile;
  this.renderer.setClearColor(0,0);this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;
  container.replaceChildren(this.renderer.domElement);this.scene=new THREE.Scene();
  this.refreshEnvironment();
  this.camera=new THREE.PerspectiveCamera(36,1,.1,70);this.camera.position.set(8.4,5.7,-8.2);
  this.controls=new CameraControls(this.camera,this.renderer.domElement);this.controls.target.set(0,2.3,0);this.controls.minDistance=4.2;this.controls.maxDistance=19;this.controls.maxPolarAngle=Math.PI*.61;this.controls.minPolarAngle=.32;this.controls.enablePan=false;this.controls.autoRotateSpeed=.55;
  this.controls.addEventListener('change',()=>{this.projectionDirty=true;});
  this.cableFlight=new CableFlight(this.scene,this.camera,this.controls);
  this.cancelFlight=()=>this.cableFlight.cancel();
  this.flightEvents=new AbortController();
  const inputOptions={capture:true,passive:true,signal:this.flightEvents.signal};
  for(const event of ['pointerdown','wheel','keydown'])document.addEventListener(event,this.cancelFlight,inputOptions);
  window.addEventListener('blur',this.cancelFlight,inputOptions);
  this.reduceMotion=reducedMotion;
  this.reduceMotion.addEventListener('change',()=>{
   if(this.reduceMotion.matches)this.cancelFlight();
   this.frameDirty=true;
  },inputOptions);
  this.scene.add(new THREE.HemisphereLight(0xf3f6ff,0x524b46,1.9));
  const key=new THREE.DirectionalLight(0xfff6ec,3.15);key.position.set(4,7,-5);this.shadowLight=key;key.castShadow=true;key.shadow.mapSize.set(this.profile.shadow,this.profile.shadow);Object.assign(key.shadow.camera,{left:-5,right:5,top:7,bottom:-5});key.shadow.radius=3;key.shadow.bias=-.00025;key.shadow.normalBias=.009;this.scene.add(key);
  const fill=new THREE.DirectionalLight(0xb3c6e8,1.3);fill.position.set(-4,4,3);this.scene.add(fill);
  const rim=new THREE.DirectionalLight(0xb9d8ff,3.35);rim.position.set(1,3,5);this.scene.add(rim);
  const interior=new THREE.PointLight(0xe4edf4,1.25,6,1.65);interior.position.set(1.45,3.25,-.95);this.scene.add(interior);
  this.root=createCaseRoot();this.scene.add(this.root);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({opacity:.16}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.position.y=.04;this.scene.add(floor);
  const grid=new THREE.GridHelper(16,32,0x626b73,0x495159);grid.material.transparent=true;grid.material.opacity=.24;
  grid.material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec2 gridPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngridPoint=position.xz;');
   shader.fragmentShader='varying vec2 gridPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= 1.0-smoothstep(2.0,8.0,length(gridPoint));');
  };grid.position.y=.02;this.grid=grid;this.scene.add(grid);
  this.contact=contactShadow();this.root.add(this.contact);this.guides=createAssemblyGuides(this.root,container);
  this.makeCase(resolve({case:'cc560'}).case);packMarkings(this.caseGroup);batchDetails(this.caseGroup);
  this.caseGroup.userData.signature='cc560:air';
  this.initInteraction();
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();this.applyResize();this.reset();
  this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.onContextLost?.();});
  this.frame=this.frame.bind(this);
  this.ready=true;
  const wake=()=>this.requestFrame();
  this.controls.addEventListener('start',wake);
  this.renderer.domElement.addEventListener('pointermove',e=>{if(e.buttons)wake();},inputOptions);
  this.renderer.domElement.addEventListener('wheel',wake,inputOptions);
  const catalog=document.getElementById('catalog-dialog');
  const syncVisibility=()=>{
   cancelAnimationFrame(this.raf);this.raf=null;this.graphics.reset();
   this.paused=document.hidden||catalog?.open;
   if(this.paused){this.controls.stopMotion();return;}
   this.last=0;this.deadline=0;this.projectionDirty=true;
  };
  this.shopObserver=new MutationObserver(syncVisibility);
  if(catalog)this.shopObserver.observe(catalog,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',syncVisibility,{signal:this.flightEvents.signal});
  window.addEventListener('pageshow',event=>{if(event.persisted)syncVisibility();},{signal:this.flightEvents.signal});
  syncVisibility();
 }
 get frameDirty(){return this.needsDraw;}
 set frameDirty(value){this.needsDraw=value;if(value)this.requestFrame();}
 get projectionDirty(){return this.needsProjection;}
 set projectionDirty(value){this.needsProjection=value;if(value)this.requestFrame();}
 requestFrame(){
  if(this.ready&&!this.paused&&this.raf==null)this.raf=requestAnimationFrame(this.frame);
 }
 refreshEnvironment(){
  const previous=this.environment;
  // Neutral studio reflections give metal and matte plastic distinct surfaces.
  const room=new THREE.Scene();room.background=new THREE.Color(0x34383e);
  const softboxes=[[[0,5,0],[0,0,0],5,3,3.0],[[4,1,3],[0,1,0],2,5,2.0],[[-4,2,-2],[0,2,0],1.3,5,2.5],[[3,2,-3],[0,1,0],.65,5,3.8]];
  for(const [position,target,w,h,intensity] of softboxes){const light=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(0xdfe8ed).multiplyScalar(intensity),side:THREE.DoubleSide}));light.position.set(...position);light.lookAt(...target);room.add(light);}
  const pmrem=new THREE.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(room,.07,.1,100,{size:this.profile.reflection});this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.65;pmrem.dispose();room.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  previous?.dispose();
 }
 setGraphicsMode(mode){
  this.graphics.setMode(mode);
  this.applyProfile();this.frameDirty=true;
 }
 applyProfile(){
  if(this.profile===this.graphics.profile)return;
  this.profile=this.graphics.profile;
  this.refreshEnvironment();
  const shadow=this.shadowLight.shadow;
  shadow.mapSize.set(this.profile.shadow,this.profile.shadow);
  shadow.map?.dispose();shadow.map=null;
  this.invalidateShadows();
  this.onProfileChange?.(this.profile);
 }
 box(g,w,h,d,x,y,z,color=C.metal,rough=.5){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color,rough,.4));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);return mesh;}
 cylinder(g,r,h,x,y,z,color=C.edge){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,r<=.04?12:r<=.085?18:24),mat(color,.38,.4));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;}
 text(g,text,w,h,x,y,z,rotation=[0,0,0],color='#87908f',bg=null,lit=false){
  const height=Math.max(32,Math.min(512,Math.round(512*h/w))),id=JSON.stringify(['text',text,height,color,bg,lit]);
  const texture=printTexture(g,id,height,c=>{
   if(bg){c.fillStyle=bg;c.fillRect(0,0,512,height);}
   const tint=new THREE.Color(color);if(!lit&&tint.getHSL({}).l>.53)tint.multiplyScalar(.63);
   c.textAlign='center';c.textBaseline='middle';c.fillStyle='#'+tint.getHexString();c.font=`600 ${Math.min(height*.55,512/(String(text).length*.61))}px Arial`;c.fillText(text,256,height/2);
  });
  const mesh=new THREE.Mesh(printedPlane(w,h),new THREE.MeshStandardMaterial({map:texture,transparent:true,roughness:.64,metalness:.2,depthWrite:false,polygonOffset:true,polygonOffsetFactor:.6,polygonOffsetUnits:-1,side:THREE.DoubleSide}));
  if(!lit){mesh.userData.marking=id;mesh.userData.detail=h<.10;}
  mesh.position.set(x,y,z);mesh.rotation.set(...rotation);g.add(mesh);return mesh;
 }
 label(g,p,w,h,x,y,z,rotation=[0,Math.PI/2,0],light=false,tone=null){
  const id=JSON.stringify(['label',p.id,light,tone]);
  const texture=printTexture(g,id,256,c=>paintLabel(c,p,light,tone));
  const mesh=new THREE.Mesh(printedPlane(w,h),new THREE.MeshStandardMaterial({map:texture,roughness:.73,metalness:light?.35:.08,polygonOffset:true,polygonOffsetFactor:.6,polygonOffsetUnits:-1}));
  mesh.userData.marking=id;
  mesh.position.set(x,y,z);mesh.rotation.set(...rotation);g.add(mesh);return mesh;
 }
 lightStrip(g,w,h,d,x,y,z,color=C.light){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.5,roughness:.35}));mesh.position.set(x,y,z);g.add(mesh);this.tagLight(mesh,{type:'rgb'});return mesh;}
 fan(parent,size,x,y,z,rotation,kind,lighting=null,finish={}){
  const rgb=!!lighting,chassis=kind==='case'?resolve(this.currentBuild||{}).case:null;
  const lightHousing=chassis?.id==='view-270-pink'?0x94cede:chassis?.color==='white'?0xd1d8dc:null;
  const housing=finish.housing??lightHousing??C.black;
  const fan=new THREE.Group();fan.position.set(x,y,z);fan.rotation.set(...rotation);parent.add(fan);
  const depth=finish.depth??(kind==='gpu'?.17:CASE_FAN_DEPTH),open=finish.open,round=open||finish.round;
  // A continuous square housing, rotor between its faces, and motor braces on
  // the exhaust side (-Z). The intake is +Z for case and CPU fans.
  if(kind!=='gpu'&&!round)for(const sign of [-1,1]){
   this.box(fan,size,size*.075,depth,0,sign*size*.4625,0,housing);
   this.box(fan,size*.075,size*.85,depth,sign*size*.4625,0,0,housing);
  }
  if(!open){
   const ringLight=lighting?.zones==='ring',plastic=mat(0xffffff,.64,.14);
   plastic.vertexColors=true;
   fan.add(new THREE.Mesh(fanDuct(size,depth,housing,finish.trim??lightHousing??0x454e52,!ringLight&&!finish.flush),plastic));
   if(ringLight){
    const ring=new THREE.Mesh(new THREE.TorusGeometry(size*.425,size*.015,6,40),mat(C.light));
    ring.position.z=depth/2+.003;fan.add(ring);this.tagLight(ring,lighting);
    const backRing=ring.clone();backRing.position.z=-depth/2-.003;fan.add(backRing);
   }
  }
  const rotor=new THREE.Group();rotor.userData.animated=true;rotor.position.z=Math.min(.025,depth/2-.060);fan.add(rotor);
  const bladeShape=new THREE.Shape(),broad=lighting?.zones==='blades',bladeCount=finish.bladesCount??(kind==='gpu'?9:7);
  const halfArc=(broad?.86:kind==='gpu'?.74:kind==='cpu'?.807:.68)*Math.PI/bladeCount;
  const point=(r,a)=>new THREE.Vector2(r*Math.cos(a),r*Math.sin(a));
  for(let i=0;i<=6;i++){
   const t=i/6,r=.094+.297*t,a=.38-.52*t*(2-t)-halfArc,q=point(r,a);
   if(i===0)bladeShape.moveTo(q.x,q.y);else bladeShape.lineTo(q.x,q.y);
  }
  bladeShape.absarc(0,0,.391,-.14-halfArc,-.14+halfArc,false);
  for(let i=5;i>=0;i--){
   const t=i/6,q=point(.094+.297*t,.38-.52*t*(2-t)+halfArc);
   bladeShape.lineTo(q.x,q.y);
  }
  bladeShape.closePath();
  const bladeGeometry=new THREE.ExtrudeGeometry(bladeShape,{depth:.018,bevelEnabled:false,curveSegments:3});
  const blades=new THREE.InstancedMesh(bladeGeometry,mat(rgb?0x657178:(finish.blades??lightHousing??0x303a3e),.65,.15),bladeCount),transform=new THREE.Object3D();
  for(let i=0;i<bladeCount;i++){transform.scale.setScalar(size);transform.rotation.set(.16,0,i/bladeCount*Math.PI*2,'ZXY');transform.updateMatrix();blades.setMatrixAt(i,transform.matrix);}rotor.add(blades);if(broad)this.tagLight(blades,{...lighting,intensity:.65});
  const hub=this.cylinder(rotor,size*.115,.085,0,0,.015,finish.hub??finish.blades??0x252d32);hub.rotation.x=Math.PI/2;if(lighting?.zones==='blades')this.tagLight(hub,{...lighting,intensity:.5});
  const rearHub=this.cylinder(fan,size*.13,Math.min(.10,depth*.34),0,0,-depth/2+Math.min(.05,depth*.17),0x414c52);rearHub.rotation.x=Math.PI/2;
  for(const angle of [Math.PI/4,-Math.PI/4]){const support=this.box(fan,size*(kind==='gpu'||round?.88:1.22),size*.040,.035,0,0,-depth/2+.018,finish.housing??lightHousing??0x343f45);support.rotation.z=angle;}
  const sticker=new THREE.Mesh(new THREE.CircleGeometry(size*.108,24),mat(0x6c7679,.85,.05));sticker.position.z=-depth/2-.004;sticker.rotation.y=Math.PI;fan.add(sticker);
  if(kind!=='gpu'&&!round)for(const sx of [-1,1])for(const sy of [-1,1])for(const face of [-1,1]){const screw=new THREE.Mesh(new THREE.CircleGeometry(size*.026,8),mat(0x788387));screw.position.set(sx*size*.447,sy*size*.447,face*(depth/2+.004));if(face<0)screw.rotation.y=Math.PI;fan.add(screw);}
  if(finish.pads&&!round)for(const sx of [-1,1])for(const sy of [-1,1]){
   this.fixedBox(fan,size*.102,size*.102,.004,size*.447*sx,size*.447*sy,depth/2+.002,finish.pads);
  }
  // Moulded airflow arrow on the top edge, visibly pointing through the struts.
  if(kind!=='gpu'&&!round){
   this.box(fan,.015,.008,.11,0,size/2+.005,0,0x8c999e);
   for(const sign of [-1,1]){const arrow=this.box(fan,.055,.008,.012,sign*.018,size/2+.005,-.043,0x8c999e);arrow.rotation.y=sign*Math.PI/4;}
   this.box(fan,.075,.070,.060,(kind==='front'?-1:1)*size*.46,size*(kind==='cpu'?.39:.35),-depth/2+.015,0x11191c);
  }
  this.fans.push({rotor,kind,parent});return fan;
 }
 playCableFlight(worldPoints){
  this.controls.stopMotion();
  if(!this.reduceMotion.matches){this.cableFlight.start(worldPoints,performance.now());this.requestFrame();}
 }
 showConnectedCable(id){
  const cable=cablesFor(this.currentBuild,this.fanLayout).find(spec=>spec.id===id);
  if(!cable||!this.cableFlight.enabled||this.reduceMotion.matches)return;
  const curve=cableCurve(cable.points);
  this.playCableFlight(curve.getSpacedPoints(64).map(point=>this.root.localToWorld(point)));
 }
 invalidateShadows(){this.renderer.shadowMap.needsUpdate=true;this.frameDirty=true;}
 setShadows(enabled){
  this.shadowLight.castShadow=enabled;
  this.renderer.shadowMap.enabled=enabled;
  this.contact.visible=enabled;
  this.invalidateShadows();
 }
 setBuild(build){
  if(!this.currentBuild||categories.some(([key])=>this.currentBuild[key]!==build[key]))this.invalidateShadows();
  if(this.cableFlight.active && categories.some(([key])=>this.currentBuild?.[key]!==build[key]))this.cableFlight.cancel();
  const changedCase=this.currentBuild?.case!==build.case;this.currentBuild={...build};const p=resolve(build);
  const caseSignature=(p.case?.id||'cc560')+':'+(p.cooler?.type==='aio'?p.cooler.id:'air');
  if(p.case&&this.caseGroup.userData.signature!==caseSignature){this.fans=this.fans.filter(f=>f.parent!==this.caseGroup);releaseGroup(this.caseGroup);this.makeCase(p.case);packMarkings(this.caseGroup);batchDetails(this.caseGroup);this.caseGroup.userData.signature=caseSignature;this.glass.visible=!this.hideGlass;}
  for(const key of ['motherboard','cpu','ram','gpu','cooler','storage','psu']){
   const mount=['cpu','cooler','storage','ram'].includes(key)?p.motherboard?.id:key==='psu'?p.case?.id:'';
   const signature=p[key]?.id+':'+mount+(key==='cooler'?':'+p.ram?.id+':'+p.cpu?.socket+':'+caseSignature:'');if(this.parts[key]?.userData.signature===signature)continue;
   if(this.parts[key]){const old=this.parts[key];this.root.remove(old);this.fans=this.fans.filter(f=>f.parent!==old&&!old.getObjectById(f.parent.id));this.transitions=this.transitions.filter(t=>t.group!==old);releaseGroup(old);delete this.parts[key];}
   if(!p[key])continue;
   const factories={motherboard:'makeMotherboard',cpu:'makeCPU',ram:'makeRAM',gpu:'makeGPU',cooler:'makeCooler',storage:'makeStorage',psu:'makePSU'};
   const group=this[factories[key]](p[key]);packMarkings(group);batchDetails(group);group.userData.id=p[key].id;group.userData.signature=signature;group.userData.componentKey=key;this.root.add(group);this.parts[key]=group;// Install directly at shared anchors, including during the first rendered frame.
  }
  this.setFanLayout(this.fanLayout);
  if(this.slotStack)fitSlotCovers(this.slotStack,p.motherboard,p.gpu);
  if(this.parts.gpu)this.parts.gpu.position.y=gpuOffset(p.motherboard);
  if(this.parts.cooler)this.parts.cooler.visible=!this.hideCooler;
  this.guides.setBuild(build,p,{...this.parts,case:this.caseGroup});
  this.rearPanel.visible=!this.hideRearPanel;
  if(changedCase){
   const frame=caseLayout(p.case);
   this.caseFeet=frame.feet;
   this.root.position.y=(this.caseSupport??.04)-this.caseFeet;
   this.contact.position.set((frame.side+frame.back)/2,frame.feet+.002,frame.centerZ);
   this.root.updateMatrixWorld(true);
   this.contact.scale.set((frame.side-frame.back+1.6)/4.4,(frame.depth+1.8)/6.5,1);
   this.fitCaseView();
  }
 }
 setWiring(mode,connected,selected=null,showPorts=false){
  this.clearLooseCable();this.selectedCable=selected;this.showPorts=showPorts;
  const targets=portsFor(this.currentBuild||{}),available=cablesFor(this.currentBuild||{},this.fanLayout),active=mode==='auto'?available.map(c=>c.id):connected;
  const extraBranch=!active.includes(selected)&&['cpuFan','rearFan','frontFan'].includes(selected)?selected:null;
  const key=JSON.stringify([this.currentBuild,this.fanLayout,active,extraBranch]);
  if(this.wireKey!==key){
   this.invalidateShadows();this.wireKey=key;
   const previous=this.wires;
   const connectedCables=available.filter(c=>active.includes(c.id));
   this.wires=new THREE.Group();this.root.add(this.wires);
   if(connectedCables.length){
    const finish=mat(0xffffff,.76,.1);finish.vertexColors=true;
    const glow=finish.clone();glow.emissive.setHex(0x9eaab4);
    const geo=installedHarness(connectedCables,this.sleeve?.geometry);
    this.sleeve=new THREE.Mesh(geo,[finish,glow]);
    this.sleeve.name='sleeve';this.sleeve.castShadow=true;this.wires.add(this.sleeve);
    this.plugs=plugSet(connectedCables,targets);this.wires.add(this.plugs);
   }else this.sleeve=this.plugs=null;
   for(const cable of connectedCables){
    const cableGroup=this.wires;
    const id=cable.id;
    if(cable.fixed===false){
     const [sx,sy,sz]=cable.points[0];
     const w=id==='atx'?.222:id==='gpu16'?.173:.202,h=id==='gpu16'?.071:.104;
     this.fixedBox(cableGroup,w,h,.083,sx,sy,sz+.038,0x1d2428);
     this.fixedBox(cableGroup,w-.012,h-.018,.021,sx,sy,sz+.09,0x121619);
     this.fixedBox(cableGroup,.048,.017,.089,sx,sy+h/2+.006,sz+.029,0x40484c);
    }else if(id==='sataData'){
     const [sx,sy,sz]=cable.points[0];
     this.fixedBox(cableGroup,.048,.136,.107,sx,sy,sz+.055,0x1d2428);
     this.fixedBox(cableGroup,.008,.059,.074,sx+.027,sy,sz+.058,0x838889);
     this.fixedBox(cableGroup,.038,.088,.024,sx,sy,sz+.120,0x14191c);
    }
   }
   const frame=caseLayout(resolve(this.currentBuild).case);
   for(const cables of [
    connectedCables.filter(c=>c.id==='atx'||c.id.startsWith('eps')),
    connectedCables.filter(c=>['usb3','usbC','panel','usb2','audio'].includes(c.id))
   ]){
    if(!cables.length)continue;
    const power=cables[0].from==='Блок питания';
    let min=Infinity,max=-Infinity;
    for(const c of cables){
     const center=c.harnessZ;
     const half=power?c.radius*(1+(c.strands-1)*1.075):c.radius;
     min=Math.min(min,center-half);max=Math.max(max,center+half);
    }
    const mid=(min+max)/2;
    for(const y of power?[1.86,2.622]:[3.782,3.257]){
     const left=frame.back+.035;
     this.fixedBox(this.wires,.009,.075,max-min+.044,left,y,mid,0x353c3e);
     for(const z of [min-.019,max+.019])this.fixedBox(this.wires,-1.045-left,.075,.013,(left-1.045)/2,y,z,0x282e31);
     this.fixedBox(this.wires,.009,.082,.068,left-.009,y,min+.031,0x545e62);
    }
   }
   if(active.includes('cpuFan')||selected==='cpuFan'){
    const p=resolve(this.currentBuild),c=available.find(c=>c.id==='cpuFan');
    if(c&&p.cooler?.type!=='aio'&&(p.cooler?.fans||1)>1){
     const start=coolerLead(p,0),frame=caseLayout(p.case);
     const x=Math.min(start[0]+.046,frame.side-.04),y=frame.ceiling-.192;
     const points=[start,[x,y,start[2]],[x,y,c.points[0][2]],c.points[0]];
     this.wires.add(new THREE.Mesh(routeTube(points,.012,6),mat(0x151d20,.8,.1)));
    }
   }
   this.addFanBranches(active,selected);
   batchSolids(this.wires);batchDetails(this.wires);
   if(previous)releaseGroup(previous);
  }
  if(this.sleeve)selectHarness(this.sleeve.geometry,showPorts?selected:null);
  this.frameDirty=true;
  if(!this.markerLayer){this.markerLayer=document.createElement('div');this.markerLayer.className='port-markers';this.container.append(this.markerLayer);}
  this.markerLayer.replaceChildren();this.markers=[];
  available.forEach((c,i)=>{const button=document.createElement('button');button.type='button';button.className='port-marker'+(c.id===selected?' target':'')+(active.includes(c.id)?' connected':'');button.dataset.port=c.id;button.setAttribute('aria-label','Разъём '+c.to);button.title=c.to;button.textContent=String(i+1);const label=document.createElement('span');label.textContent=c.to;button.append(label);this.markerLayer.append(button);this.markers.push({button,position:new THREE.Vector3(...targets[c.id].position)});});
  this.markerLayer.classList.add('visible');this.createCableSources(available,active);this.updateMarkers();
 }
 updateMarkers(){
  if(!this.markers)return;
  this.markerLayer.hidden=!!this.fanEditing;this.updatePlugHandle();
  const width=this.viewportWidth??this.container.clientWidth,height=this.viewportHeight??this.container.clientHeight;
  const targetIds=this.dragging?.source.ids||(this.hoverCableIds?.length?this.hoverCableIds:this.showPorts&&this.selectedCable?[this.selectedCable]:[]);
  const m=this.markerMatrix??=new THREE.Matrix4(),point=this.markerPoint??=new THREE.Vector3();
  this.root.updateWorldMatrix(true,false);
  m.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse).multiply(this.root.matrixWorld);
  const project=(button,position,show)=>{
   if(!show){if(!button.hidden)button.hidden=true;return;}
   const p=point.copy(position).applyMatrix4(m);
   const hidden=p.z>1||p.z< -1||Math.abs(p.x)>1||Math.abs(p.y)>1;
   if(button.hidden!==hidden)button.hidden=hidden;
   if(hidden)return;
   const left=Math.round((p.x*.5+.5)*width*4)/4+'px',top=Math.round((.5-p.y*.5)*height*4)/4+'px';
   if(button.style.left!==left)button.style.left=left;
   if(button.style.top!==top)button.style.top=top;
  };
  for(const marker of this.markers){const target=targetIds.includes(marker.button.dataset.port);marker.button.classList.toggle('target',target);project(marker.button,marker.position,this.showPorts||target);}
  for(const source of this.sourceMarkers||[]){
   source.button.classList.toggle('selected',source.ids.includes(this.selectedCable));
   project(source.button,source.position,!this.dragging||this.dragging.handle===source.button);
  }
 }
 view(name){
  this.cableFlight.cancel();
  const views={assembly:[9.3,5.65,6.35],rear:[3.4,4.1,-9.4],top:[4.8,10,5.8],cables:[-8.3,4.6,5.4]};
  this.root.localToWorld(this.camera.position.set(...(views[name]||views.assembly)));this.root.localToWorld(this.controls.target.set(0,2.35,0));this.fitCaseView();this.controls.update();this.endCableDrag(null,true);this.rearPanel.visible=!this.hideRearPanel;this.updateMarkers();
 }
 fitCaseView(){
  this.controls.stopMotion();
  const p=resolve(this.currentBuild||{}),f=caseLayout(p.case||{},p.gpu,p.cooler),center=this.root.localToWorld(new THREE.Vector3((f.side+f.back)/2,(f.feet+f.roof)/2,f.centerZ)),offset=this.camera.position.clone().sub(this.controls.target),back=offset.clone().normalize();
  const right=new THREE.Vector3().crossVectors(this.camera.up,back).normalize(),up=new THREE.Vector3().crossVectors(back,right),tanV=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanH=tanV*this.camera.aspect;
  const corners=[];
  for(const x of [f.back-.04,f.side+.07])for(const y of [f.feet,f.roof])for(const z of [f.rear-.10,f.front+.12]){
   const v=new THREE.Vector3(x,y,z).applyMatrix4(this.root.matrixWorld).sub(center);
   corners.push([v.dot(right),v.dot(up),v.dot(back)]);
  }
  let near=4,far=35;
  for(let i=0;i<16;i++){
   const d=(near+far)/2,ys=corners.map(([,y,z])=>y/((d-z)*tanV));
   const fitsHeight=Math.max(...ys)-Math.min(...ys)<=1.62;
   const fitsWidth=corners.every(([x,,z])=>Math.abs(x)/((d-z)*tanH)<.86);
   if(fitsHeight&&fitsWidth)far=d;else near=d;
  }
  const ys=corners.map(([,y,z])=>y/((far-z)*tanV));
  center.addScaledVector(up,(Math.max(...ys)+Math.min(...ys))*.5*far*tanV);
  center.addScaledVector(right,Math.min(.42,far*tanH*.055));
  this.controls.target.copy(center);this.camera.position.copy(center).addScaledVector(back,far);this.controls.update();
 }
 setOptions(options){if(['hideGlass','hideCooler','hideRearPanel'].some(key=>key in options&&this[key]!==options[key]))this.invalidateShadows();this.frameDirty=true;Object.assign(this,options);this.updateSideGuards();this.glass.visible=!this.hideGlass;this.rearPanel.visible=!this.hideRearPanel;if(this.parts.cooler)this.parts.cooler.visible=!this.hideCooler;if('airflow' in options)this.makeCaseFlows();this.updateMarkers();}
 reset(){this.view('assembly');}
 zoom(factor){
  this.cableFlight.cancel();
  this.controls.dollyIn(factor ** this.controls.zoomSpeed);this.requestFrame();
 }
 resize(){
  const rect=this.container.getBoundingClientRect();if(!Number.isFinite(rect.width)||!Number.isFinite(rect.height)||rect.width<=0||rect.height<=0)return;
  const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
  // ResizeObserver runs after animation callbacks. Resizing the drawing buffer
  // here would erase the frame just rendered, leaving a transparent canvas.
  // Keep that frame until the next draw and coalesce intermediate CSS sizes.
  this.pendingResize=width===this.viewportWidth&&height===this.viewportHeight?null:{width,height};
  if(this.pendingResize)this.requestFrame();
 }
 applyResize(){
  if(!this.pendingResize)return;
  this.cableFlight.cancel();
  const {width,height}=this.pendingResize;this.pendingResize=null;
  this.projectionDirty=true;this.viewportWidth=width;this.viewportHeight=height;
  this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
  if(this.profile)this.setResolution(false);
  else this.renderer.setSize(width,height,false);
  this.fitCaseView();
 }
 setResolution(moving){
  const w=this.viewportWidth,h=this.viewportHeight;
  const ratio=renderRatio(this.profile,w,h,devicePixelRatio,moving,this.graphics?.scale);
  if(this.bufferRatio===ratio&&this.bufferWidth===w&&this.bufferHeight===h)return;
  this.renderer.setDrawingBufferSize(w,h,ratio);
  this.bufferRatio=ratio;this.bufferWidth=w;this.bufferHeight=h;
  this.frameDirty=true;
 }
 frame(time){
  // A buffer resize must always be followed by a draw in this same callback,
  // even between the normally throttled frames during a panel transition.
  this.raf=null;
  const interval=1000/(this.profile?.fps||45),resizing=!!this.pendingResize;
  if(!resizing&&time+.5<this.deadline){this.requestFrame();return;}
  // Keep the remainder so a 45 fps target on a 60 Hz screen doesn't become 30.
  this.deadline=Math.max(time-interval*.95,this.deadline||time)+interval;
  this.applyResize();
  const elapsed=this.last ? Math.min((time-this.last)/1000,.15) : 1/45;
  const dt=Math.min(elapsed,.05);this.last=time;
  const flying=this.cableFlight.update(time);
  if(!this.controls.enabled)this.controls.stopMotion();
  else if(!flying)this.controls.update(elapsed,this.reduceMotion.matches);
  const project=this.projectionDirty||flying;
  this.projectionDirty=false;
  const rainbowKeys=this.keyboardModel&&this.keyboardLighting?.mode==='rainbow';
  const streams=this.airflow&&this.updateFanFlows(elapsed);
  const animated=!!(streams||this.running||this.transitions.length||this.dragging||this.fanDrag||this.externalCables?.drag||rainbowKeys||this.lighting?.mode==='rainbow');
  const active=!!(project||animated||this.controls.autoRotate||this.controls.zoomTarget!=null);
  if(this.graphics){
   this.graphics.sample(time,active&&!resizing);
   this.applyProfile();
  }
  if(active&&!this.movingSince)this.movingSince=time;
  if(!active)this.movingSince=0;
  if(this.movingSince&&time-this.movingSince>48)this.lastMotion=time;
  const moving=time-this.lastMotion<180;
  if(this.profile&&this.viewportWidth)this.setResolution(moving);
  if(project||this.frameDirty)this.pulseUntil=time+1800;
  const pulse=this.guides?.pulsing&&!this.reduceMotion.matches&&time<this.pulseUntil;
  if(active||moving||pulse)this.requestFrame();
  else{this.last=0;this.deadline=0;}
  if(!project&&!animated&&!this.frameDirty&&(!pulse||time-this.lastDraw<1000/(this.profile?.low?12:24)))return;
  this.frameDirty=false;this.lastDraw=time;
  if(this.transitions.length)this.invalidateShadows();
  if(this.running)for(const f of this.fans){const fraction=f.mountId?(f.direction==='in'?this.settings.front:this.settings.rear)/100:f.kind==='front'?this.settings.front/100:f.kind==='rear'?this.settings.rear/100:f.kind==='cpu'?this.settings.cpuFan/100:(this.settings.gpuFan??60)/100;f.rotor.rotation.z-=dt*fraction*12;}
  this.transitions=this.transitions.filter(t=>{const p=Math.min((time-t.start)/650,1);t.group.position.x=.65*(1-p)**3;return p<1;});
  if(this.looseDirty){this.looseDirty=false;this.drawLooseCable();}
  if(project){this.camera.updateMatrixWorld();this.updateFanMarkers();this.updateMarkers();this.externalCables?.update();}
  if(rainbowKeys)this.keyboardModel.userData.updateLighting(this.keyboardLighting,time);
  if(this.lighting?.mode==='rainbow')this.updateLighting(time);
  updateDetail(this);
  this.guides?.frame(time,this.camera,this.viewportWidth,this.viewportHeight);this.renderer.render(this.scene,this.camera);this.guides?.drawOutline(this.renderer,this.scene,this.camera);
 }
 dispose(){this.ready=false;this.shopObserver.disconnect();this.flightEvents.abort();this.cableFlight.cancel();this.guides.dispose();cancelAnimationFrame(this.raf);this.resizeObserver.disconnect();this.controls.dispose();this.environment?.dispose();this.clearLooseCable();this.endFanDrag(null,true);window.removeEventListener('blur',this.cancelHeldPlug);window.removeEventListener('keydown',this.cancelOnEscape);releaseGroup(this.root);this.renderer.dispose();}
}

Object.assign(PCScene.prototype,modelMethods,interactionMethods,fanSceneMethods,lightingSceneMethods);
