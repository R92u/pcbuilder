import * as THREE from 'three';
import {resolve} from './catalog.js';
import {caseLighting} from './lighting.js';
import {caseLayout} from './layout.js';
import {fanMounts,sanitizeFanLayout,fanBasis,fanHub,placementError,fanBranchRoute,fanGeometryKey,fanMountRails} from './fan-layout.js';
import {routeTube,beginCableDrag as dragPlane,cableDragPoint as dragPoint} from './cable-geometry.js';
import {batchSolids} from './model.js';
import {airStreams,advanceStreams} from './air-streams.js';

function dispose(group){group?.removeFromParent();group?.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose();});}

// The CC560's opaque centre hides the LED fans. Only the two recessed
// intake strips pick up their reflected light, including after a remount.
function intakeGlow(scene,frame,slots,lighting){
 if(!slots.length)return;
 const scaleX=(frame.side-frame.back-.10)/2.20;
 const geometry=new THREE.PlaneGeometry(.31*scaleX,1.20,4,8);
 const uv=geometry.attributes.uv,colors=[];
 for(let i=0;i<uv.count;i++){
  const strength=Math.max(0,1-(2*uv.getX(i)-1)**2-(2*uv.getY(i)-1)**2);
  colors.push(strength,strength,strength);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const material=new THREE.MeshBasicMaterial({color:lighting.color,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
 const glow=new THREE.InstancedMesh(geometry,material,slots.length*2);
 glow.userData.ignoreInspect=true;
 glow.onBeforeRender=()=>{material.opacity=scene.lighting?.mode==='off'?0:.73;};
 const matrix=new THREE.Matrix4(),center=(frame.side+frame.back)/2;
 let index=0;
 for(const {position} of slots)for(const sign of [-1,1])
  glow.setMatrixAt(index++,matrix.makeTranslation(center+sign*.865*scaleX,position[1],frame.front+.118));
 scene.caseFans.add(glow);
}

function pointer(scene,ev){
 const r=scene.container.getBoundingClientRect();
 return new THREE.Vector2((ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2);
}
// Mounts of the same size share the same housing. Keep animated rotors and
// individual RGB materials on their own groups. Store the owner of every
// instance so grabbing a screw or a bracket still moves the right fan.
const shells=new WeakMap();
function shareHousings(root,bySize){
 const local=new THREE.Matrix4(),matrix=new THREE.Matrix4(),tint=new THREE.Color();
 for(const fans of bySize.values()){
  if(fans.length<2)continue;
  const rows=fans.map(fan=>fan.children.filter(mesh=>mesh.isMesh&&!mesh.material.userData.lighting));
  for(const [index,first] of rows[0].entries()){
   const size=first.isInstancedMesh?first.count:1;
   const batch=new THREE.InstancedMesh(first.geometry,first.material,fans.length*size);
   batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
   batch.userData={...first.userData,componentKey:'case',fanIds:[]};
   for(const [slot,fan] of fans.entries()){
    const item=rows[slot][index],offset=slot*size;
    item.updateMatrix();fan.updateMatrix();
    matrix.multiplyMatrices(fan.matrix,item.matrix);
    for(let n=0;n<size;n++){
     if(item.isInstancedMesh)item.getMatrixAt(n,local);else local.identity();
     batch.setMatrixAt(offset+n,local.premultiply(matrix));
     if(item.instanceColor){item.getColorAt(n,tint);batch.setColorAt(offset+n,tint);}
     batch.userData.fanIds.push(fan.userData.fanId);
    }
    const original=batch.instanceMatrix.array.slice(offset*16,(offset+size)*16);
    if(!shells.has(fan))shells.set(fan,[]);
    shells.get(fan).push({batch,offset,original});
    item.removeFromParent();if(item.isInstancedMesh)item.dispose();
    if(item!==first){item.geometry.dispose();item.material.dispose();}
   }
   root.add(batch);
  }
 }
}
function moveFan(drag,position){
 const {group,origin}=drag;
 group.position.copy(position);
 for(const {batch,offset,original} of shells.get(group)||[]){
  const attr=batch.instanceMatrix;
  for(let i=12;i<original.length;i+=16){
   attr.array[offset*16+i]=original[i]+(position.x-origin.x);
   attr.array[offset*16+i+1]=original[i+1]+(position.y-origin.y);
   attr.array[offset*16+i+2]=original[i+2]+(position.z-origin.z);
  }
  attr.needsUpdate=true;batch.boundingSphere=batch.boundingBox=null;
 }
}
export const fanSceneMethods={
 setFanLayout(layout){
  this.endFanDrag(null,true);
  this.fanLayout=sanitizeFanLayout(this.currentBuild||{},layout);
  const key=fanGeometryKey(this.currentBuild||{},this.fanLayout);
  if(key!==this.caseFanKey){
   this.invalidateShadows();this.caseFanKey=key;dispose(this.caseFans);this.fans=this.fans.filter(f=>!f.mountId);
   this.caseFans=new THREE.Group();this.root.add(this.caseFans);this.caseFanMeshes=new Map();
   const mounts=fanMounts(this.currentBuild||{}),p=resolve(this.currentBuild||{});
   const frame=caseLayout(p.case||{},p.gpu,p.cooler),occupied=mounts.filter(s=>this.fanLayout.some(f=>f.slot===s.id));
   if(p.case?.id==='cc560')intakeGlow(this,frame,occupied.filter(slot=>slot.wall==='front'),caseLighting(p.case));
   const fixtures=new THREE.Group();this.caseFans.add(fixtures);
   for(const rail of fanMountRails(frame,occupied)){
    this.box(fixtures,...rail.size,...rail.position,p.case?.color==='white'?0xc4c9cb:0x353e44);
   }
   const housings=new Map();
   for(const spec of this.fanLayout){
    const slot=mounts.find(s=>s.id===spec.slot),{u,v,n}=fanBasis(slot,spec.direction);
    const group=this.fan(this.caseFans,slot.size,...slot.position,[0,0,0],'case',caseLighting(p.case));
    group.traverse(o=>{if(o.material?.userData?.lighting)o.material.userData.lighting.phase=this.caseFanMeshes.size*.13;});
    group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u),new THREE.Vector3(...v),new THREE.Vector3(...n)));
    batchSolids(group);group.userData.fanId=spec.id;group.userData.componentKey='case';group.userData.animated=true;
    Object.assign(this.fans.at(-1),{mountId:slot.id,direction:spec.direction});this.caseFanMeshes.set(spec.id,group);
    if(!housings.has(slot.size))housings.set(slot.size,[]);
    housings.get(slot.size).push(group);
   }
   shareHousings(this.caseFans,housings);
   for(const direction of ['in','out'])if(this.fanLayout.some(f=>f.direction===direction)){
    const hub=fanHub(this.currentBuild,direction);this.box(fixtures,.105,.19,.065,...hub,0x161e21);
    for(const dy of [-.062,0,.062])this.box(fixtures,.026,.046,.048,hub[0]+.061,hub[1]+dy,hub[2],0x384148);
   }
   batchSolids(fixtures);
   this.makeCaseFlows();this.wireKey=null;
  }
  this.collectLights();this.updateSideGuards();this.renderFanMarkers();
 },
 updateSideGuards(){for(const guard of this.sideFanGuards||[])guard.visible=!this.hideGlass||this.fanLayout?.some(f=>f.slot.startsWith('right-'));},
 setFanEditor(enabled,wall='front',selected=null){
  this.endFanDrag(null,true);this.projectionDirty=true;this.fanEditing=enabled;this.fanWall=wall;this.selectedFan=selected;
  this.controls.maxPolarAngle=enabled?Math.PI-.22:Math.PI*.61;
  if(enabled){this.controls.autoRotate=false;this.endCableDrag(null,true);}
  this.renderFanMarkers();
 },
 viewFanWall(wall){
  const f=caseLayout(resolve(this.currentBuild).case,resolve(this.currentBuild).gpu,resolve(this.currentBuild).cooler),views={front:[4.5,4.4,11.7],rear:[5,4.5,-11],top:[4.5,12,3],bottom:[5,-5,4],left:[-11,4.8,5],right:[12,4.8,1]};
  this.root.localToWorld(this.camera.position.set(...views[wall]));this.root.localToWorld(this.controls.target.set((f.side+f.back)/2,2.35,f.centerZ));this.fitCaseView();this.controls.update();this.rearPanel.visible=!this.hideRearPanel;
 },
 renderFanMarkers(){
  if(!this.fanMarkerLayer){this.fanMarkerLayer=document.createElement('div');this.fanMarkerLayer.className='fan-markers';this.container.append(this.fanMarkerLayer);}
  this.fanMarkerLayer.hidden=!this.fanEditing;this.fanMarkerLayer.replaceChildren();this.fanMarkers=[];
  if(!this.fanEditing)return;
  const mounts=fanMounts(this.currentBuild);
  for(const slot of mounts){
   const spec=this.fanLayout.find(f=>f.slot===slot.id);
   if(!spec&&slot.wall!==this.fanWall)continue;
   const button=document.createElement('button');button.type='button';button.dataset.fanMount=slot.id;
   if(spec)button.dataset.fanHandle=spec.id;
   const blocked=placementError(this.currentBuild,this.fanLayout,this.selectedFan,slot.id);
   button.className='fan-marker'+(spec?' installed':' empty')+(spec?.id===this.selectedFan?' selected':'')+(!spec&&blocked?' blocked':'');
   button.textContent=spec?spec.id.replace('fan',''):'+';button.title=slot.label+(spec?' · '+(spec.direction==='in'?'вдув':'выдув'):blocked?' · '+blocked:' · свободно');
   button.setAttribute('aria-label',spec?'Перетащить вентилятор '+spec.id.replace('fan','')+' · '+slot.label:'Крепление '+slot.label);
   button.onclick=()=>{if(this.fanDragClickSuppressed)return;if(spec)this.onFanSelect?.(spec.id);else this.onFanDrop?.(this.selectedFan,slot.id);};
   if(spec)this.bindFanDrag(button,spec);
   this.fanMarkerLayer.append(button);this.fanMarkers.push({button,slot,spec});
  }
  this.updateFanMarkers();
 },
 updateFanMarkers(){
  if(!this.fanEditing)return;
  const w=this.viewportWidth??this.container.clientWidth,h=this.viewportHeight??this.container.clientHeight;
  for(const {button,slot} of this.fanMarkers||[]){const p=this.root.localToWorld(new THREE.Vector3(...slot.position)).project(this.camera);button.style.left=(p.x*.5+.5)*w+'px';button.style.top=(-p.y*.5+.5)*h+'px';button.hidden=p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1;}
 },
 bindFanDrag(button,spec){
  button.onpointerdown=ev=>{
   if(ev.button!==0)return;ev.preventDefault();ev.stopPropagation();
   const group=this.caseFanMeshes.get(spec.id),start=group.getWorldPosition(new THREE.Vector3());
   this.fanDrag={id:ev.pointerId,fanId:spec.id,button,group,origin:group.position.clone(),path:dragPlane(this.camera,start,pointer(this,ev)),start:[ev.clientX,ev.clientY],moved:false};
   button.setPointerCapture(ev.pointerId);this.controls.enabled=false;
   button.classList.add('held');
   for(const marker of this.fanMarkers){const error=placementError(this.currentBuild,this.fanLayout,spec.id,marker.slot.id);marker.button.classList.toggle('eligible',!error);marker.button.classList.toggle('blocked',!!error);}
  };
  button.onpointermove=ev=>{
   const d=this.fanDrag;if(!d||d.id!==ev.pointerId)return;
   if(Math.hypot(ev.clientX-d.start[0],ev.clientY-d.start[1])>4)d.moved=true;
   const point=dragPoint(this.camera,pointer(this,ev),d.path);if(point){moveFan(d,d.group.parent.worldToLocal(point));this.invalidateShadows();}
   const target=this.fanDropAt(ev.clientX,ev.clientY);for(const m of this.fanMarkers)m.button.classList.toggle('drop-ready',m.slot.id===target&&!placementError(this.currentBuild,this.fanLayout,d.fanId,target));
  };
  button.onpointerup=ev=>this.endFanDrag(ev,false);button.onpointercancel=ev=>this.endFanDrag(ev,true);
  button.onlostpointercapture=()=>{if(this.fanDrag)this.endFanDrag(null,true);};
 },
 fanDropAt(x,y){
  let target=null,distance=38;
  for(const {button,slot} of this.fanMarkers||[]){if(button.hidden)continue;const r=button.getBoundingClientRect(),d=Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2);if(d<distance){target=slot.id;distance=d;}}
  return target;
 },
 endFanDrag(ev,cancelled){
  const d=this.fanDrag;if(!d||(ev&&d.id!==ev.pointerId))return;
  const target=ev&&!cancelled?this.fanDropAt(ev.clientX,ev.clientY):null;
  this.invalidateShadows();this.fanDrag=null;moveFan(d,d.origin);this.controls.enabled=true;
  if(d.button.hasPointerCapture(d.id))d.button.releasePointerCapture(d.id);
  for(const m of this.fanMarkers||[])m.button.classList.remove('held','eligible','drop-ready');
  this.fanDragClickSuppressed=true;setTimeout(()=>this.fanDragClickSuppressed=false,0);
  if(!cancelled){if(d.moved)this.onFanDrop?.(d.fanId,target);else this.onFanSelect?.(d.fanId);}
 },
 addFanBranches(active,selected){
  for(const fan of this.fanLayout||[]){
   const id=fan.direction==='in'?'frontFan':'rearFan';if(!active.includes(id)&&selected!==id)continue;
   const route=fanBranchRoute(this.currentBuild,fan);
   const mesh=new THREE.Mesh(routeTube(route,.008,5,.04),new THREE.MeshStandardMaterial({color:0x262b31,roughness:.85}));this.wires.add(mesh);
  }
 },
 makeCaseFlows(){
  dispose(this.flowMesh);
  this.flowMesh=this.airflow?airStreams(fanMounts(this.currentBuild),this.fanLayout||[]):null;
  if(this.flowMesh)this.root.add(this.flowMesh);
 },
 updateFanFlows(dt){
  return this.flowMesh&&advanceStreams(this.flowMesh,this.settings,dt,this.viewportHeight);
 }
};
