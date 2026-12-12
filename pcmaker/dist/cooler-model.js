import {splineTube} from './cable-geometry.js';
import * as THREE from 'three';
import {CPU_CENTER,coolerLayout} from './layout.js';
import {resolve} from './catalog.js';

export function makeTowerCooler(p){
 const g=new THREE.Group(),layout=coolerLayout(p,resolve(this.currentBuild||{}).ram,resolve(this.currentBuild||{}).cpu?.socket),{finStart,finEnd,towers,fanZ,size,fanX}=layout;
 const black=/black|dark|digital|chromax|zero|assassin/i.test(p.name),metal=black?0x353b3d:0x929b9f;
 const capped=black||p.id.startsWith('ak');
 const fanFinish=p.id==='nh-u12s-redux'?{housing:0x9b9e9c,trim:0x868988,blades:0x525755}:
  p.brand==='Noctua'&&!/chromax/i.test(p.name)?{housing:0xd5c0a3,trim:0xbba486,blades:0x703e2b}:{};
 this.box(g,.13,.42,.45,-.63,CPU_CENTER.y,CPU_CENTER.z,0xa7b0af,.26);
 // Fins are perpendicular to the heatpipes, along the CPU-to-glass axis X.
 for(const z of towers){
  for(let i=0;i<39;i++)this.fixedBox(g,.010,Math.min(1.35,size*.94),layout.finDepth,finStart+i*(finEnd-finStart)/38,CPU_CENTER.y,z,metal,.36);
  this.fixedBox(g,.035,Math.min(1.38,size),.43,layout.top-.023,CPU_CENTER.y,z,capped?0x20272c:0x939c9e);
  for(let i=0;i<(p.heatpipes||4);i++){
   const y=CPU_CENTER.y+(i-(p.heatpipes||4)/2+.5)*.14;
   const points=[new THREE.Vector3(-.59,CPU_CENTER.y,CPU_CENTER.z),new THREE.Vector3(-.43,y,z),new THREE.Vector3(finStart,y,z),new THREE.Vector3(layout.top-(capped?.025:.015),y,z)];
   const color=p.id==='ag200'?0xac673e:black?0x51595a:0xa6a79e;
   const tube=new THREE.Mesh(splineTube(points,18,.020,8),new THREE.MeshStandardMaterial({color,metalness:.8,roughness:.3}));g.add(tube);
   if(!capped)for(const dz of [-.105,.105])this.cylinder(g,.024,.048,layout.top, y,z+dz,color).rotation.z=Math.PI/2;
  }
  this.text(g,p.short,.35,.075,layout.top-.002,CPU_CENTER.y,z,[0,Math.PI/2,Math.PI/2],capped?'#bec9c9':'#353f41');
  for(const y of [CPU_CENTER.y-size*.40,CPU_CENTER.y+size*.40])this.screw(g,layout.top,y,z,'x',.022);
 }
 const count=Math.min(p.fans||p.towers||1,2);
 for(let i=0;i<count;i++){
  const fanSize=layout.sizes[i]||size,front=count===1||i===count-1,xx=layout.top-fanSize/2-.01+(front?layout.lift:0),zz=fanZ[Math.min(i,fanZ.length-1)];
  this.fan(g,fanSize,xx,CPU_CENTER.y,zz,[0,0,0],'cpu',false,fanFinish);
  const tower=towers.reduce((near,z)=>Math.abs(zz-z)<Math.abs(zz-near)?z:near,towers[0]);
  const towardFan=Math.sign(zz-tower),finFace=tower+towardFan*layout.finDepth/2;
  for(const y of [CPU_CENTER.y-fanSize*.40,CPU_CENTER.y+fanSize*.40]){
   for(const x of [xx-fanSize*.43,xx+fanSize*.43]){
    const finX=Math.max(finStart,Math.min(finEnd,x));
    this.rod(g,[finX,y,finFace],[x,y,zz-towardFan*.09],.013,0x8d999c);
   }
  }
 }
 return g;
}
