import * as THREE from 'three';
import {resolve} from './catalog.js';
import {CPU_CENTER,caseLayout,boardLayout} from './layout.js';
import {printedPlane} from './surface-details.js';
import {pumpFace,aioPlacement,coolantHoses,radiatorFanBranches} from './aio.js';
import {routeTube} from './cable-geometry.js';
function pumpWindow(owner,parent,p,front){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const c=canvas.getContext('2d'),facets=p.id.startsWith('aio-lt'),square=p.id.includes('ls520');
 const white=p.color==='white';
 c.fillStyle=white?'#dddfe3':'#15191b';c.fillRect(0,0,256,256);
 if(facets){
  // The LT cover has an offset, stepped mirror instead of a ring.
  for(let i=0;i<5;i++){
   c.strokeStyle=['#a1a5b1','#677682','#bec8d2','#738191','#333a4f'][i];c.lineWidth=7;
   const d=i*11;
   c.beginPath();c.moveTo(d,165-d);c.lineTo(d,d);c.lineTo(256-d,d);c.lineTo(256-d,233-d);
   c.lineTo(185-d,233-d);c.lineTo(120,165-d);c.closePath();c.stroke();
  }
  c.fillStyle=white?'#e1e3e3':'#222c34';
  c.beginPath();c.moveTo(0,108);c.lineTo(96,108);c.lineTo(182,194);c.lineTo(182,256);c.lineTo(0,256);c.fill();
 }else{
  const r=square?28:51;
  for(let i=0;i<3;i++){
   const k=9+i*10;
   c.beginPath();c.roundRect(k,k,256-2*k,256-2*k,Math.max(4,r-i*7));
   c.lineWidth=i===0?13:4;c.strokeStyle=i===0?'#fbfeff':i===1?'#8f9da8':'#424e55';c.stroke();
  }
 }
 const x=facets?48:128,y=facets?202:128;
 c.fillStyle=white?'#26363a':'#c3dce6';
 c.fillRect(x-18,y-5,6,32);c.fillRect(x-18,y+21,13,6);c.fillRect(x+12,y-27,6,32);c.fillRect(x+5,y-27,13,6);c.fillRect(x-12,y-3,24,6);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=2;
 const window=new THREE.Mesh(printedPlane(.59,.59),new THREE.MeshStandardMaterial({map,metalness:.43,roughness:.19}));
 window.position.set(front,CPU_CENTER.y,CPU_CENTER.z);window.rotation.y=Math.PI/2;parent.add(window);
 if(p.pumpRGB)owner.tagLight(window,{type:'rgb',intensity:1.04});
}

function hoseEnd(g,start,other,paint){
 const origin=new THREE.Vector3(...start),dir=new THREE.Vector3(...other).sub(origin).normalize();
 for(const [offset,len,r,color] of [[.027,.073,.064,paint],[.074,.020,.057,0x697477],[.098,.029,.052,paint]]){
  const center=origin.clone().addScaledVector(dir,offset);
  const fitting=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,12),new THREE.MeshStandardMaterial({color,metalness:.56,roughness:.5}));
  fitting.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);fitting.position.copy(center);g.add(fitting);
 }
}

export function makeAIO(p){
 const root=new THREE.Group(),g=new THREE.Group(),parts=resolve(this.currentBuild),frame=caseLayout(parts.case,parts.gpu,p),a=aioPlacement(parts,frame),white=p.color==='white',paint=white?0xc4cacc:0x252e33;
 const {dy,dz}=boardLayout(parts.motherboard);
 root.add(g);g.position.set(0,dy,dz);
 // Pump block is anchored to the CPU heatspreader; only the label is a texture.
 this.box(g,-.63-CPU_CENTER.x,.43,.45,(-.63+CPU_CENTER.x)/2,CPU_CENTER.y,CPU_CENTER.z,0xaa8261,.3);
 const front=pumpFace(p),depth=front+.63-.067;
 this.box(g,depth,.72,.77,-.63+depth/2,CPU_CENTER.y,CPU_CENTER.z,paint,.3);
 this.box(g,.042,.685,.715,front-.046,CPU_CENTER.y,CPU_CENTER.z,white?0xb7c2c6:0x151b20,.26);
 this.box(g,.024,.621,.621,front-.013,CPU_CENTER.y,CPU_CENTER.z,paint,.15);
 for(const y of [-.312,.312])for(const z of [-.328,.328])this.screw(g,front-.017,CPU_CENTER.y+y,CPU_CENTER.z+z,'x',.018);
 pumpWindow(this,g,p,front);
 if(a)this.box(root,.065,.065,.07,...a.pumpSource,0x171c20);
 if(!a)return root;
 const rad=new THREE.Group();rad.position.set(...a.position);root.add(rad);
 if(a.wall==='front')rad.rotation.x=Math.PI/2;
 this.box(rad,1.2,a.radDepth-.020,a.length-.016,0,0,0,paint);
 this.box(rad,1.04,a.radDepth-.015,a.length-.36,0,0,0,0x242b30);
 for(let i=0;i<65;i++)this.fixedBox(rad,1.025,a.radDepth-.006,.010,0,0,-(a.length-.38)/2+i*(a.length-.38)/64,white?0x8b969b:0x465259);
 for(const x of [-.56,.56])this.box(rad,.055,a.radDepth,a.length,x,0,0,paint);
 for(const z of [-a.length/2+.09,a.length/2-.09])this.box(rad,1.065,a.radDepth,.17,0,0,z,paint);
 for(const pos of a.fans){
  this.fan(root,1.2,...pos,a.wall==='top'?[Math.PI/2,0,0]:[0,0,0],'cpu',p.fanRGB?{type:'rgb',zones:'blades'}:false,
   {depth:a.fanDepth,housing:paint,...(white?{blades:0xe9e9e9,trim:0xc2cacc}:{})});
  for(const x of [-.54,.54])for(const z of [-.54,.54])if(a.wall==='top')this.screw(root,pos[0]+x,a.position[1]+a.radDepth/2+.001,pos[2]+z,'y',.020);
 }
 for(const points of coolantHoses(a,frame)){
  root.add(new THREE.Mesh(routeTube(points,.044,8,.22),new THREE.MeshStandardMaterial({color:white?0xbac4c9:0x171d22,roughness:.86})));
  this.box(root,.13,.13,.116,...points[0],paint);
  hoseEnd(root,points[0],points[1],paint);hoseEnd(root,points.at(-1),points.at(-2),paint);
 }
 // Permanent radiator fan splitter: each fan has a visible lead to its hub.
 for(const points of radiatorFanBranches(a))root.add(new THREE.Mesh(routeTube(points,.012,5,.045),new THREE.MeshStandardMaterial({color:0x1e2429})));
 this.box(root,.084,.074,.108,...a.fanSource,0x1b2227);
 return root;
}
