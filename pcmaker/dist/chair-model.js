import {chairDimensions} from './chair-dimensions.js';
import {splineTube} from './cable-geometry.js';
import * as THREE from './vendor/three.module.js';

// One unit = 100 mm. A simplified, volumetric model, not a photo billboard.
function fabricMap(){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const pixels=ctx.createImageData(256,256);let seed=51;
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  seed=(seed*1664525+1013904223)>>>0;
  const v=222+Math.cos(x*Math.PI/2)*7+Math.cos(y*Math.PI/2)*5+(seed%9);
  pixels.data.set([v,v,v,255],(y*256+x)*4);
 }
 ctx.putImageData(pixels,0,0);const map=new THREE.CanvasTexture(canvas);
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(7,11);map.anisotropy=4;map.colorSpace=THREE.SRGBColorSpace;return map;
}
function mesh(parent,name,geometry,material,position=[0,0,0]){
 const m=new THREE.Mesh(geometry,material);m.name=name;m.position.set(...position);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
}
function beltSlot(side,offset=0){
 const path=new THREE.Shape(),x=.8*side,y=6.21,w=.495+offset,h=.385+offset,r=.208+.65*offset;
 const at=(u,v)=>[x+u,y+v-.19*u*side];
 path.moveTo(...at(-w+r,-h));path.lineTo(...at(w-r,-h));
 path.quadraticCurveTo(...at(w,-h),...at(w,-h+r));path.lineTo(...at(w,h-r));
 path.quadraticCurveTo(...at(w,h),...at(w-r,h));path.lineTo(...at(-w+r,h));
 path.quadraticCurveTo(...at(-w,h),...at(-w,h-r));path.lineTo(...at(-w,-h+r));
 path.quadraticCurveTo(...at(-w,-h),...at(-w+r,-h));
 return path;
}
function roundedOutline(points,depth,bevel=.1,belts=false){
 const s=new THREE.Shape();s.moveTo(...points[0]);
 for(let i=1;i<points.length;i+=2)s.quadraticCurveTo(...points[i],...points[(i+1)%points.length]);
 s.closePath();
 if(belts)for(const side of [-1,1])s.holes.push(beltSlot(side));
 const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:6,steps:1});
 const {position,normal}=geo.attributes,sums=new Map(),keys=[];
 for(let i=0;i<position.count;i++){
  const key=[position.getX(i),position.getY(i),position.getZ(i)].map(n=>Math.round(n*1e4)).join(':');
  if(!sums.has(key))sums.set(key,new THREE.Vector3());
  sums.get(key).add(new THREE.Vector3().fromBufferAttribute(normal,i));keys.push(key);
 }
 for(const v of sums.values())v.normalize();
 keys.forEach((key,i)=>{const v=sums.get(key);normal.setXYZ(i,v.x,v.y,v.z);});
 return geo;
}
function cushion(parent,name,w,h,d,pos,material){
 const detailed=['seat','lumbar-support','headrest-pillow'].includes(name);
 const geometry=new THREE.SphereGeometry(1,detailed?28:16,detailed?16:10),a=geometry.attributes.position;
 const pow=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e),e1=name==='seat'?.38:.55,e2=.58;
 // A parametric superellipsoid avoids the pinched corners of coordinate-wise powers.
 const point=(lat,lon)=>{
  const y=pow(Math.sin(lat),e1),ring=Math.pow(Math.abs(Math.cos(lat)),e1);
  let x=ring*pow(Math.cos(lon),e2)*w/2,z=ring*pow(Math.sin(lon),e2)*d/2;
  if(name==='headrest-pillow'){
   const t=x*x/(w*w/4);
   x*=.881+.37*y*y;z+=.166*t;
   return [x,y*h/2*(.789+.59*t),z];
  }
  if(name==='lumbar-support'){x*=.98-.065*y;z+=.10*(1-y*y);}
  return [x,y*h/2,z];
 };
 for(let i=0;i<a.count;i++)a.setXYZ(i,...point(Math.asin(THREE.MathUtils.clamp(a.getY(i),-1,1)),Math.atan2(a.getZ(i),a.getX(i))));
 geometry.computeVertexNormals();const m=mesh(parent,name,geometry,material,pos);
 if(['lumbar-support','headrest-pillow'].includes(name)){
  const thread=new THREE.MeshStandardMaterial({color:'#929593',roughness:1});
  for(const side of [-1,1]){
   const points=[];for(let i=0;i<=24;i++){const v=point(-1.18+i/24*2.36,side<0?Math.PI-.78:.78);v[2]+=.009;points.push(v);}
   tube(m,'upholstery-seam',points,.009,thread);
  }
 }
 return m;
}
function tube(parent,name,points,r,material){return mesh(parent,name,splineTube(points,points.length<6?10:17,r,5),material);}
function rod(parent,name,a,b,r,material){
 const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
 const m=mesh(parent,name,new THREE.CylinderGeometry(r,r,delta.length(),10),material,start.clone().add(end).multiplyScalar(.5).toArray());
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
}
function quiltedPanel(parent,p,cloth,inset,rear=false){
 const creeper=p.id.includes('creeper'),diamond=/imperial|clubpoint|kitty/.test(p.id);
 const racing=/atomic|bastion|gravity|cyberpunk|invader/.test(p.id);
 const width=(t)=>1.55+.32*Math.sin(Math.PI*t)+.32*Math.exp(-((t-.81)**2)/.018);
 const rise=p.chairAppearance?5.045:6.05;
 const shell=(u,t)=>{
  const crown=(1-u*u)*Math.sin(t*Math.PI);
  const seam=racing?Math.cos((t*7-Math.abs(u)*.65)*Math.PI):Math.cos(u*3*Math.PI);
  const relief=.043*crown*seam;
  const rolledEdge=Math.min(1,(1-Math.abs(u))*12,t*36,(1-t)*36);
  return [u*width(t), .57+rise*t,rear?-.607-.03*rolledEdge-.20*crown:.226+.03*rolledEdge+.18*crown+relief];
 };
 const across=rear?14:22,up=rear?18:30,xyz=[],uv=[],indices=[];
 for(let row=0;row<=up;row++)for(let col=0;col<=across;col++){
  const u=col/across*2-1,t=row/up;xyz.push(...shell(u,t));uv.push(col/across,t);
  if(col&&row){const i=row*(across+1)+col;indices.push(i-across-2,i-across-1,i,i-across-2,i,i-1);}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 const fabric=cloth.clone();fabric.side=THREE.DoubleSide;
 mesh(parent,rear?'rear-tailored-panel':'quilted-back-insert',geometry,fabric);
 const threadColor=inset.color.clone().lerp(cloth.color,.32);
 const positions=[];
 // Place the thread on the actual padded surface, including the rounded crown.
 const line=(u1,t1,u2,t2)=>{
  for(let i=0;i<25;i++){
   const a=i/25,b=(i+.60)/25;
   for(const k of [a,b]){
    const pos=shell(u1+(u2-u1)*k,t1+(t2-t1)*k);pos[2]+=rear?-.011:.011;positions.push(...pos);
   }
  }
 };
 for(const side of [-1,1])for(const n of [.91,.96])line(side*n,.02,side*n,.99);
 if(!rear){
  if(racing||diamond)for(let i=0;i<5;i++)for(const side of [-1,1]){
   const y=.13+i*.15;line(0,y,side*.83,y+.105);
   if(diamond)line(0,y+.15,side*.83,y+.045);
  }
  else for(const u of [-.54,-.49,.49,.54])line(u,.08,u,.87);
 }else for(const side of [-1,1]){line(side*.75,.19,side*.34,.46);line(side*.34,.46,side*.78,.8);}
 const threads=new THREE.BufferGeometry();threads.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 const stitching=new THREE.LineSegments(threads,new THREE.LineBasicMaterial({color:threadColor}));stitching.name='double-needle-stitching';parent.add(stitching);
 if(creeper&&!rear){
  const pixels=['110011','110011','001100','011110','011110','010010'];
  for(let y=0;y<pixels.length;y++)for(let x=0;x<6;x++)if(pixels[y][x]==='1'){
   const t=.83-y*.047,at=shell((x-2.5)*.155,t);at[2]+=.008;
   mesh(parent,'creeper-pixel',new THREE.BoxGeometry(width(t)*.155-.004,.28,.070),inset,at);
  }
 }
 for(const side of [-1,1]){
  const pts=Array.from({length:17},(_,i)=>shell(side,i/16));tube(parent,'panel-welt',pts,.028,inset);
 }
 return (x,y)=>{const t=THREE.MathUtils.clamp((y-.57)/rise,0,1);return shell(x/width(t),t)[2];};
}
function seatSeams(seat,w,h,d,material){
 const positions=[];
 const sample=(u,t)=>{
  const ring=Math.pow(Math.abs(u)**(2/.58)+Math.abs(t)**(2/.58),.58/2);
  const height=Math.pow(Math.max(0,1-ring**(2/.38)),.38/2);
  return [u*w/2,height*h/2+.011,t*d/2];
 };
 for(const side of [-1,1])for(const x of [.706,.732]){
  for(let j=0;j<37;j++)for(const k of [j,j+.62]){
   const t=k/37*1.53-.79;positions.push(...sample(side*(x+.035*t*t),t));
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 const line=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:material.color}));line.name='seat-double-stitch';seat.add(line);
}

function attachBack(g,back,fit,black,metal){
 const {height,seatHeight,depth,seatWidth,backWidth}=fit;
 const box=new THREE.Box3();
 back.position.y=seatHeight-.33;
 back.scale.x=backWidth/box.setFromObject(back).getSize(new THREE.Vector3()).x;
 for(let i=0;i<5;i++){
  box.setFromObject(back);
  back.scale.y*=(height-back.position.y)/(box.max.y-back.position.y);
 }
 back.position.z=-depth/2-box.setFromObject(back).min.z;
 back.updateMatrix();
 for(const side of [-1,1]){
  const pivot=[side*(seatWidth/2-.055),seatHeight-.22,back.position.z+.15];
  const hinge=mesh(g,'recline-hinge',new THREE.CylinderGeometry(.40,.42,.23,24),black,pivot);hinge.rotation.z=Math.PI/2;
  const cap=mesh(g,'hinge-cap',new THREE.CylinderGeometry(.24,.24,.048,16),metal,[pivot[0]+side*.125,pivot[1],pivot[2]]);cap.rotation.z=Math.PI/2;
  const bolt=mesh(g,'pivot-bolt',new THREE.CylinderGeometry(.088,.09,.037,6),black,[pivot[0]+side*.161,pivot[1],pivot[2]]);bolt.rotation.z=Math.PI/2;
  const socket=new THREE.Vector3(side*2.35,1.42,.013).applyMatrix4(back.matrix);
  tube(g,'pivot-arm',[pivot,[pivot[0],seatHeight+.28,back.position.z],socket.toArray()],.10,black);
 }
}

function embroidery(back,p,head,lumbar,frontSurface){
 if(typeof document==='undefined')return;
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=512;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const atomic=p.id.includes('atomic'),def=p.brand==='Defender',bunny=!!p.chairAppearance?.ears;
 const light='#f5f5f5',ink='#1c2023',trim=p.chairAppearance?.accent||'#494a4d';
 const fill=(text,y,size=54)=>{ctx.font='900 '+size+'px Arial, sans-serif';ctx.fillText(text,0,y,336);};
 function zone(){
  ctx.save();
  for(let i=0;i<3;i++){
   ctx.beginPath();ctx.moveTo(-2,-3);ctx.lineTo(-14,-18);ctx.lineTo(0,-54);ctx.lineTo(14,-18);ctx.lineTo(2,-3);ctx.fill();
   ctx.rotate(2*Math.PI/3);
  }
  ctx.restore();
 }
 const vertices=[],uv=[];
 function stamp(o,row,w,h,paint){
  ctx.save();ctx.translate(192,64+row*128);ctx.textAlign='center';ctx.textBaseline='middle';
  paint();ctx.restore();
  const vertex=(x,y,z,offset)=>{
   vertices.push(x+offset.x,y+offset.y,z+offset.z+.005);
   uv.push(THREE.MathUtils.clamp(.5+x/w,0,1),1-(row+THREE.MathUtils.clamp(.5-y/h,.012,.988))/4);
  };
  if(!o){
   const offset=new THREE.Vector3(0,7.685,.230);
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])vertex(x*w/2,y*h/2,0,offset);
   return;
  }
  const pos=o.geometry.attributes.position,index=o.geometry.index;
  for(let i=0;i<index.count;i+=3){
   const face=[index.getX(i),index.getX(i+1),index.getX(i+2)];
   if(!face.some(j=>pos.getZ(j)>.25&&Math.abs(pos.getX(j))<w/2&&Math.abs(pos.getY(j))<h/2))continue;
   for(const j of face)vertex(pos.getX(j),pos.getY(j),pos.getZ(j),o.position);
  }
 }
 if(p.chairAppearance)stamp(null,0,1.93,.852,()=>{
  ctx.fillStyle=def||atomic?light:/bastion|imperial|creeper|invader/.test(p.id)?ink:bunny||p.id.includes('gravity')?trim:'#dddddb';
  if(atomic){fill('ATOMIC',-25,57);fill('HEART',27,57);}
  else if(def){
   ctx.rotate(-Math.PI/4);ctx.fillRect(-57,-29,113,58);ctx.clearRect(-37,-11,75,22);ctx.clearRect(-1,-30,39,20);ctx.fillRect(-4,0,35,13);
   for(const x of [-55,42])for(const y of [-48,35])ctx.fillRect(x,y,13,13);
  }else if(bunny||p.id.includes('imperial')){fill('ZONE 51',-36,34);ctx.translate(0,23);ctx.scale(.93,.73);zone();}
  else if(/gravity|bastion|clubpoint|frost/.test(p.id))zone();
  else fill('ZONE 51',0,40);
 });
 stamp(head,1,1.918,.742,()=>{
  ctx.fillStyle=atomic?ink:head.material.color.g>.55?ink:p.id.includes('gravity')?trim:light;
  if(atomic){
   for(const x of [-115,0,115]){
    ctx.beginPath();ctx.moveTo(x,47);ctx.bezierCurveTo(x-97,-9,x-26,-75,x,-29);ctx.bezierCurveTo(x+26,-75,x+97,-9,x,47);
    ctx.strokeStyle=ink;ctx.lineWidth=8;ctx.stroke();
   }
  }else if(def)fill('Defender',0,66);else zone();
 });
 if(lumbar)stamp(lumbar,2,2.1,.88,()=>{
  ctx.fillStyle=lumbar.material.color.g>.6?'#7b8186':p.id.includes('gravity')?trim:light;
  if(atomic){fill('CHOP',-26,50);fill('IS DISH',26,50);}
  else fill(def?'Defender':'ZONE 51',0,def?66:34);
 });
 if(bunny||p.id.includes('imperial')||p.id.includes('cyberpunk')||p.id.includes('gravity')){
  ctx.save();ctx.translate(192,448);ctx.scale(1,.4);ctx.fillStyle=light;
  if(p.id.includes('kitty')){
   ctx.lineWidth=7;ctx.strokeStyle=light;ctx.beginPath();ctx.arc(0,0,119,0,Math.PI*2);ctx.stroke();
   for(const [x,y,r] of [[-71,-20,18],[-28,-63,22],[22,-63,22],[71,-20,18],[0,35,48]]){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
   }
  }else if(bunny){
   for(const x of [-1,1]){
    ctx.beginPath();ctx.moveTo(x*19,-24);ctx.lineTo(x*86,-79);ctx.lineTo(x*72,-27);ctx.closePath();ctx.fill();
    ctx.fillRect(x*11-10,32,21,31);
   }
  }else if(p.id.includes('imperial')){
   ctx.fillStyle=ink;
   for(let j=0;j<6;j++)for(let i=0;i<7;i++){
    ctx.save();ctx.translate(-169+i*54+j%2*22,-123+j*48);ctx.scale(.56,.56);zone();ctx.restore();
   }
  }else if(p.id.includes('gravity')){
   for(const x of [-132,-118,118,132])ctx.fillRect(x,-147,3,294);
  }else{
   ctx.fillStyle='#68696d';ctx.fillRect(-191,-69,382,138);
   ctx.fillStyle='#aaa';ctx.fillRect(-191,-69,382,6);
  }
  ctx.restore();
  const surface=(i,j)=>{
   const u=i/12,v=j/9,x=(u-.5)*1.712,y=2.67+v*1.845;
   vertices.push(x,y,frontSurface(x,y)+.026);uv.push(u,.005+v*.24);
  };
  for(let i=0;i<12;i++)for(let j=0;j<9;j++){
   surface(i,j);surface(i+1,j);surface(i,j+1);surface(i+1,j);surface(i+1,j+1);surface(i,j+1);
  }
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
 const logo=mesh(back,'embroidered-brand',geo,new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 logo.castShadow=false;
}

function fabricStrip(back,name,points,material,width){
 const coords=[],indices=[],uv=[];
 for(let i=0;i<points.length;i++){
  const [x,y,z,span=width]=points[i],j=i*2;
  for(const sign of [-1,1]){coords.push(x+sign*span/2,y,z);uv.push((sign+1)/2,i/(points.length-1));}
  if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 mesh(back,name,g,material);
}
export function createChairModel(p,{withTexture=true}={}){
 const g=new THREE.Group();g.name='gaming-chair';
 const style=p.chairAppearance||{};
 const fixedArms=p.brand==='Defender';
 const leather=p.specs?.['Материалы отделки']==='Экокожа'||p.specs?.['Обивка']==='Экокожа';
 const weave=withTexture&&!leather?fabricMap():null;
 const cloth=new THREE.MeshStandardMaterial({color:style.body||'#cbcccb',roughness:leather?.62:.96,metalness:0,map:weave,bumpMap:weave,bumpScale:.012});
 const inset=new THREE.MeshStandardMaterial({color:style.accent||'#b5b7b7',roughness:leather?.66:1});
 const black=new THREE.MeshStandardMaterial({color:style.hardware||'#25292b',roughness:.77});
 const metal=new THREE.MeshStandardMaterial({color:style.hardware||'#353a3c',roughness:.44,metalness:.55});
 const seam=new THREE.MeshStandardMaterial({color:style.accent||'#9a9d9d',roughness:1});
 const bright=/atomic|bastion/.test(p.id),subtle=/gravity|clubpoint|cyberpunk/.test(p.id);
 const darkPillows=fixedArms||/invader|imperial|creeper/.test(p.id);
 const pillowFabric=bright?inset:darkPillows?black:cloth;
 const sideFabric=bright&&p.id.includes('atomic')||subtle&&!p.id.includes('clubpoint')?cloth:inset;
 const fit=chairDimensions(p);
 const {width,depth,seatHeight,seatBase,seatWidth,seatDepth,thickness,armWidth,armDepth,armHeight,wheel}=fit;
 const r=wheel/2,seatZ=(depth-seatDepth)/2,armX=(width-armWidth)/2;
 const wheelParts=[
  ['wheel',new THREE.CylinderGeometry(r,r,.15,24),black,.14,'z'],
  ['wheel-hub',new THREE.CylinderGeometry(r*.56,r*.56,.016,16),metal,.223,'z'],
  ['rubber-sidewall',new THREE.TorusGeometry(r*.79,.016,4,20),black,.223,'y'],
  ['axle-cap',new THREE.CylinderGeometry(.075,.075,.026,8),black,.24,'z']
 ].map(([name,geometry,material,x,axis])=>{
  const batch=new THREE.InstancedMesh(geometry,material,10);
  batch.name=name;batch.castShadow=batch.receiveShadow=true;g.add(batch);
  return {batch,x,axis};
 });
 const wheelTransform=new THREE.Object3D();
 for(let i=0;i<5;i++){
  const angle=i*Math.PI*2/5+Math.PI/2,x=Math.cos(angle)*(fit.radius||width/2-.55),z=Math.sin(angle)*(fit.radius||depth/2-r-.12);
  const caster=new THREE.Group();caster.name='caster-'+i;caster.position.set(x,0,z);caster.rotation.y=-angle;g.add(caster);
  caster.updateMatrix();
  for(const side of [-1,1])for(const {batch,x,axis} of wheelParts){
   wheelTransform.position.set(side*x,r,0);
   wheelTransform.rotation.set(0,0,0);wheelTransform.rotation[axis]=Math.PI/2;
   wheelTransform.updateMatrix();wheelTransform.matrix.premultiply(caster.matrix);
   batch.setMatrixAt(i*2+(side>0?1:0),wheelTransform.matrix);
  }
  rod(caster,'wheel-axle',[-.08,r,0],[.08,r,0],.073,metal);
  rod(caster,'caster-stem',[0,r,0],[0,wheel+.18,0],.066,metal);
  rod(caster,'caster-collar',[0,wheel-.035,0],[0,wheel+.11,0],.125,black);
  const spoke=rod(g,'base-spoke',[0,1.05,0],[x,wheel+.11,z],.135,metal);spoke.scale.x=1.3;
  rod(g,'spoke-highlight',[0,1.17,0],[x,wheel+.23,z],.034,metal);
 }
 const piston=new THREE.MeshStandardMaterial({color:0xbac0c4,metalness:.78,roughness:.25});
 rod(g,'gas-lift',[0,.83,0],[0,seatBase-.78,0],.24,black);
 rod(g,'lift-sleeve',[0,.94,0],[0,1.43,0],.33,black);
 for(let i=0;i<4;i++)mesh(g,'lift-bellows',new THREE.CylinderGeometry(.30,.34,.125,16),black,[0,1.44+i*.12,0]);
 rod(g,'piston',[0,seatBase-.8,0],[0,seatBase-.41,0],.194,piston);
 mesh(g,'sync6-mechanism',new THREE.BoxGeometry(2.6,.48,2.5),black,[0,seatBase-.22,0]);
 rod(g,'height-lever',[.8,seatBase-.19,.1],[seatWidth*.48,seatBase-.16,.5],.065,metal);
 cushion(g,'lever-grip',.61,.18,.28,[seatWidth*.48,seatBase-.16,.5],black);
 const dial=mesh(g,'tension-dial',new THREE.CylinderGeometry(.29,.29,.3,20),black,[-1.42,seatBase-.22,.65]);dial.rotation.z=Math.PI/2;
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;
  rod(dial,'tension-groove',[.285*Math.cos(a),-.13,.285*Math.sin(a)],[.285*Math.cos(a),.13,.285*Math.sin(a)],.015,metal);
 }
 const nose=p.id.includes('atomic')?.06:0;
 const seat=cushion(g,'seat',seatWidth,thickness,seatDepth-nose,[0,seatHeight-thickness/2,seatZ-nose/2],p.id.includes('imperial')?inset:cloth);
 if(p.id.includes('atomic'))cushion(g,'seat-front-trim',seatWidth*.67,thickness*.735,.37,[0,seatHeight-thickness*.55,seatZ+seatDepth/2-.186],inset);
 seatSeams(seat,seatWidth,thickness,seatDepth-nose,seam);
 for(const side of [-1,1]){
  const bolster=cushion(g,'seat-bolster',.59,thickness*.42,seatDepth*.82,[side*(seatWidth/2-.33),seatHeight-.16,seatZ-.09],sideFabric);bolster.rotation.z=side*.095;
  const arm=new THREE.Group();arm.name=side<0?'armrest-left':'armrest-right';g.add(arm);
  arm.position.x=side*armX;
  if(fixedArms){
   const joint=side*(seatWidth/2-armX-.10),trim=p.id==='defender-companion'?inset:metal;
   const rear=seatZ-seatDepth*.33,front=seatZ+seatDepth*.24;
   const root=side*(seatWidth/2-armX-.255);
   tube(arm,'arm-bracket',[[side*(1.12-armX),seatBase-.17,-.87],[root,seatBase-.12,rear+.08],[joint,seatHeight-.37,rear]],.105,metal);
   tube(arm,'arm-loop',[[joint,seatHeight-.37,rear],[0,seatHeight-.21,rear],[0,armHeight-.62,rear-.16],[0,armHeight-.42,rear+.19],[0,armHeight-.36,(rear+front)/2],[0,armHeight-.49,front-.05],[0,armHeight-.68,front+.15],[0,seatHeight-.19,front],[joint,seatHeight-.35,front]],.169,trim);
   cushion(arm,'arm-pad',armWidth,.32,front-rear+.31,[0,armHeight-.16,(rear+front)/2],black);
   for(const z of [rear,front]){
    const bolt=mesh(arm,'arm-mount',new THREE.CylinderGeometry(.13,.13,.048,16),metal,[side*.152,seatHeight-.26,z]);bolt.rotation.z=Math.PI/2;
   }
   continue;
  }
  rod(arm,'arm-bracket',[side*(1.13-armX),seatBase-.16,-.87],[0,seatBase-.1,-.49],.129,metal);
  const sleeveTop=seatBase+(armHeight-seatBase)*.49;
  rod(arm,'arm-column',[0,seatBase-.12,-.49],[0,armHeight-.39,-.49],.161,metal);
  rod(arm,'telescoping-sleeve',[0,seatBase-.13,-.49],[0,sleeveTop,-.49],.209,black);
  rod(arm,'sleeve-collar',[0,sleeveTop-.069,-.49],[0,sleeveTop+.033,-.49],.219,metal);
  cushion(arm,'arm-pad-base',armWidth*.82,.23,armDepth*.89,[0,armHeight-.36,-.35],metal);
  cushion(arm,'arm-pad',armWidth,.31,armDepth,[0,armHeight-.155,-.35],black);
  mesh(arm,'adjustment-button',new THREE.BoxGeometry(.115,.115,.32),metal,[side*(armWidth/2-.059),armHeight-.294,-.34]);
 }
 const back=new THREE.Group();back.name='sculpted-back';back.rotation.x=-.068;g.add(back);
 let outline=[[0,8.5],[-1.55,8.5],[-1.65,7.6],[-1.7,7.15],[-2.75,6.65],[-3.15,6.2],[-2.7,5.2],[-2.25,3.5],[-2.6,.55],[-2.6,-.1],[0,0],[2.6,-.1],[2.6,.55],[2.25,3.5],[2.7,5.2],[3.15,6.2],[2.75,6.65],[1.7,7.15],[1.65,7.6],[1.55,8.5],[0,8.5]];
 if(fixedArms||darkPillows)outline=[[0,8.5],[-1.42,8.5],[-1.82,7.99],[-2.2,7.42],[-2.67,6.87],[-3.38,6.31],[-2.85,5.17],[-2.33,4.14],[-2.48,.46],[-2.53,-.13],[0,0],[2.53,-.13],[2.48,.46],[2.33,4.14],[2.85,5.17],[3.38,6.31],[2.67,6.87],[2.2,7.42],[1.82,7.99],[1.42,8.5],[0,8.5]];
 const wing=/clubpoint|cyberpunk|companion/.test(p.id),belts=!!p.chairAppearance;
 const shellMaterial=p.id.includes('imperial')?inset:cloth;
 mesh(back,'back-upholstery',roundedOutline(outline,.58,.13,belts),shellMaterial,[0,0,-.48]);
 if(belts)for(const side of [-1,1]){
  const surround=beltSlot(side,.035);surround.holes.push(beltSlot(side,-.145));
  mesh(back,'belt-guide',new THREE.ExtrudeGeometry(surround,{depth:.872,bevelEnabled:true,bevelSize:.014,bevelThickness:.014,bevelSegments:1,curveSegments:3}),black,[0,0,-.626]);
 }
 const large=bright||darkPillows||style.ears;
 const lumbar=belts?cushion(back,'lumbar-support',large?3.9:3.55,large?2.08:1.45,1.08,[0,large?1.58:1.40,.54],style.ears?inset:pillowFabric):null;
 if(!belts)cushion(back,'lumbar-support',3.8,4.5,.85,[0,2.45,.30],cloth);
 const frontSurface=quiltedPanel(back,p,style.ears?inset:cloth,style.ears?cloth:inset);
 const rearSurface=quiltedPanel(back,p,cloth,inset,true);
 for(const side of [-1,1]){
  const strap=cushion(back,'lumbar-strap',.22,4.45,.078,[side*.99,3.4,0],black),pos=strap.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setZ(i,pos.getZ(i)+rearSurface(strap.position.x+pos.getX(i),3.4+pos.getY(i))-.006);
  strap.geometry.computeVertexNormals();
  for(const y of [-.36,.36])mesh(strap,'slide-buckle',new THREE.BoxGeometry(.31,.055,.11),metal,[0,y,rearSurface(strap.position.x,3.4+y)-.04]);
 }
 for(const side of [-1,1]){
  if(belts){
   const points=[];
   for(let i=0;i<15;i++){
    const u=i/14,x=side*(1.105-.20*u),y=1.94+3.513*u;
    points.push([x,y,frontSurface(x,y)+.036]);
   }
   fabricStrip(back,'harness-strap',points,style.ears||p.id.includes('frost')?cloth:black,.193);
   if(p.id.includes('gravity')||p.id.includes('atomic')||style.ears||fixedArms){
    const trim=p.id.includes('atomic')||fixedArms?inset:seam;
    const points=[];
    for(let i=0;i<outline.length-1;i+=2){
     const x=outline[i][0];if(x*side<0||i===0&&side>0||i===10&&side<0)continue;
     const a=outline[i],b=outline[i+1],c=outline[i+2];
     for(let j=0;j<=4;j++){
      const t=j/4,u=1-t;points.push([a[0]*u*u+2*b[0]*u*t+c[0]*t*t,a[1]*u*u+2*b[1]*u*t+c[1]*t*t,.236]);
     }
    }
    const path=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
    mesh(back,'edge-piping',new THREE.TubeGeometry(path,27,.032,5),trim);
   }
  }
  if(p.id==='defender-companion'){
   fabricStrip(back,'side-contrast',[[1.65*side,6.326,.238,.37],[1.556*side,6.65,.238,.782],[1.369*side,6.883,.238,1.4],[1.395*side,7.22,.238,1.382],[1.287*side,7.66,.238,1.024],[1.27*side,7.929,.238,.824],[1.25*side,8.179,.238,.481],[1.19*side,8.26,.238,.194]],inset);
  }
  const bolster=cushion(back,'back-side-bolster',.65,4.8,.65,[side*2.15,2.65,.16],sideFabric);bolster.rotation.z=side*.055;
  if(wing)tube(back,'shoulder-panel',[[side*1.56,7.49,.105],[side*2.39,6.35,.116],[side*2.37,5.42,.155],[side*2.1,4.71,.158]],p.id.includes('clubpoint')?.412:.254,inset);
  if(p.id.includes('atomic'))tube(back,'side-chevron',[[1.725*side,3.56,.374],[2.12*side,3.96,.392],[2.37*side,4.079,.291]],.149,inset);
  tube(back,'shoulder-stitch',[[side*1.35,7.8,.234],[side*1.7,6.7,.234],[side*2.44,6.1,.234],[side*2.14,4.85,.234]],.012,seam);
  tube(back,'rear-piping',[[side*2.25,.25,-.62],[side*2.1,3.5,-.62],[side*2.45,6.05,-.62]],.035,black);
 }
 // The head pillow and its black rear strap are separate from the backrest.
 const headY=!belts?7.05:/imperial|invader|cyberpunk/.test(p.id)?6.78:5.584;
 const headrest=cushion(back,'headrest-pillow',/imperial/.test(p.id)?3.65:belts?3.12:3.35,belts?1.66:2.15,.95,[0,headY,.498],style.ears?inset:pillowFabric);
 if(belts){
  mesh(back,'pillow-strap',new THREE.BoxGeometry(1.69,.13,.057),black,[0,6.148,-.655]);
  for(const side of [-1,1]){
   const tab=mesh(back,'strap-loop',new THREE.BoxGeometry(.172,.13,1.016),black,[side*.751,6.148,-.16]);
   mesh(tab,'strap-hook',new THREE.BoxGeometry(.172,Math.abs(headY-6.148)+.145,.05),black,[0,(headY-6.148)/2,.495]);
  }
 }
 if(style.ears){
  const cat=style.ears==='cat';
  for(const side of [-1,1]){
   const holder=new THREE.Group();
   holder.position.set(side*(cat?.716:.40),8.36,-.18);
   holder.rotation.z=side*(cat?-.25:-.106);
   back.add(holder);
   if(cat){
    const ear=new THREE.Shape();
    ear.moveTo(-.49,0);ear.quadraticCurveTo(-.1,.888,0,.814);
    ear.quadraticCurveTo(.26,.705,.48,0);ear.closePath();
    mesh(holder,'cat-ear',new THREE.ExtrudeGeometry(ear,{depth:.17,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:2,curveSegments:5}),inset);
    const lining=mesh(holder,'ear-lining',new THREE.ShapeGeometry(ear,4),cloth,[0,.12,.215]);lining.scale.set(.65,.62,1);
   }else{
    cushion(holder,'rabbit-ear',.766,2.38,.29,[0,1.01,0],cloth);
    cushion(holder,'ear-lining',.417,1.95,.108,[0,1.03,.115],inset);
   }
  }
 }
 if(withTexture)embroidery(back,p,headrest,lumbar,frontSurface);
 attachBack(g,back,fit,black,metal);
 g.userData.floorOffset=0;g.userData.category='chair';
 return g;
}

export function chairPlacement(p){
 const [w,d]=p?.dimensions||[810,680],yaw=.18;
 const base=p?chairDimensions(p).radius:0;
 const z=4.18+Math.max(base+.28,(w*Math.sin(yaw)+d*Math.cos(yaw))/200);
 return {position:[-2.1,0,z],rotation:Math.PI-yaw};
}
