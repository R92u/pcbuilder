import {routeTube} from './cable-geometry.js';
import * as THREE from 'three';
import {CPU_CENTER,coolerLayout,boardLayout,coolerLead} from './layout.js';
import {resolve} from './catalog.js';

function makeRadial(parent,g,p,l,parts){
 const {x,y,z}=CPU_CENTER,{top,finStart,finEnd,size,depth,fanX}=l;
 const open=size<1,radius=open?.50:.54;
 parent.box(g,.068,.42,.45,x+.034,y,z,0xb6b9b8,.26);
 parent.cylinder(g,.20,finEnd-finStart,(finEnd+finStart)/2,y,z,0xa5afb4).rotation.z=Math.PI/2;
 const n=open?66:76,d=radius-.175;
 const fins=new THREE.InstancedMesh(new THREE.BoxGeometry(finEnd-finStart,d,.010),new THREE.MeshStandardMaterial({color:0xbfc4c6,roughness:.48,metalness:.65}),n);
 const t=new THREE.Object3D();
 for(let i=0;i<n;i++){
  const a=i*Math.PI*2/n;
  t.rotation.x=a+.12;t.position.set((finStart+finEnd)/2,y+(.175+d/2)*Math.cos(a),z+(.175+d/2)*Math.sin(a));t.updateMatrix();
  fins.setMatrixAt(i,t.matrix);
 }
 g.add(fins);
 for(const sign of [-1,1]){
  const m=z+sign*.45,foot=x+.001;
  parent.fixedBox(g,.052,.615,.074,foot,y,m,0x292d30);
  for(const yy of [y-.27,y+.27])parent.screw(g,foot+.031,yy,m,'x',.026);
  parent.rod(g,[x+.066,y,z+sign*.19],[x+.066,y,m],.018,0x979e9f);
  parent.rod(g,[x+.066,y,m],[foot,y,m],.021,0x57595b);
  parent.fixedBox(g,.048,.077,.049,x+.066,y,m,0x5b6366);
 }
 parent.fan(g,size,fanX,y,z,[0,Math.PI/2,0],'cpu',false,{depth,open,round:true,blades:open?0x202327:0x1593d4,housing:0x252629,hub:open?0x36393c:0x1b79bc});
 const {dy,dz}=boardLayout(parts.motherboard),[px,py,pz]=coolerLead(parts);
 parent.fixedBox(g,.066,.059,.067,px,py-dy,pz-dz,0x181b1c);
 if(open)parent.rod(g,[finEnd,y+.22,z+.20],[px,py-dy,pz-dz],.025,0x242728);
 return g;
}

export function makeTowerCooler(p){
 const parts={...resolve(this.currentBuild||{}),cooler:p},g=new THREE.Group(),layout=coolerLayout(p,parts.ram,parts.cpu?.socket),{finStart,finEnd,towers,fanZ,size}=layout;
 const {dy,dz}=boardLayout(parts.motherboard);g.position.set(0,dy,dz);
 if(p.topDown)return makeRadial(this,g,p,layout,parts);
 const assassin=p.id==='assassin-iv',black=/black|dark|digital|chromax|zero|assassin/i.test(p.name),metal=black?0x353b3d:0x929b9f;
 const capped=black||p.id.startsWith('ak');
 const fanFinish=p.id==='nh-u12s-redux'?{housing:0x9b9e9c,trim:0x868988,blades:0x525755,pads:0x525658}:
  p.brand==='Noctua'&&!black?{housing:0xd5c0a3,trim:0xbba486,blades:0x794435,pads:0x683523,bladesCount:p.id==='nh-u12a'?9:7}:
  {pads:0x2a343a,blades:0x22272b,trim:0x262b30};
 const width=layout.width,capDepth=layout.capDepth,heatpipes=p.heatpipes||4;
 this.box(g,.13,.42,.45,CPU_CENTER.x+.065,CPU_CENTER.y,CPU_CENTER.z,0xa7b0af,.26);
 // Fins are perpendicular to the heatpipes, along the CPU-to-glass axis X.
 for(const z of towers){
  for(let i=0;i<39;i++)this.fixedBox(g,.010,width-.032,layout.finDepth,finStart+i*(finEnd-finStart)/38,CPU_CENTER.y,z,metal,.36);
  this.fixedBox(g,.035,width-(assassin?.116:0),capDepth,layout.top-.0375,CPU_CENTER.y,z,capped?0x20272c:0x939c9e);
  const tubeMaterial=new THREE.MeshStandardMaterial({color:p.id==='ag200'?0xac673e:black?0x51595a:0xb3b6b4,metalness:.78,roughness:.31});
  for(let i=0;i<heatpipes;i++){
   const index=i-(heatpipes-1)/2,y=CPU_CENTER.y+index*Math.min(.135,(width-.20)/heatpipes);
   const fromZ=CPU_CENTER.z+index*.047;
   const pipe=routeTube([[CPU_CENTER.x+.114,CPU_CENTER.y+index*.046,fromZ],
    [finStart-.086,y,z],[finStart+.022,y,z],[layout.top-.038,y,z]],.020,6,.067);
   g.add(new THREE.Mesh(pipe,tubeMaterial));
   if(!capped)for(const step of [-1,1])this.cylinder(g,.024,.048,layout.top-.025,y,z+step*capDepth*.24,tubeMaterial.color).rotation.z=Math.PI/2;
  }
  if(capped)for(const side of [-1,1]){
   this.fixedBox(g,.008,width-.085,.012,layout.top-.016,CPU_CENTER.y,z+side*(capDepth/2-.034),0x485058);
   for(let j=0;j<4;j++)this.fixedBox(g,.006,.052,.086,layout.top-.016,CPU_CENTER.y+side*(.129+j*.073),z-.038+(j%2)*.076,0x30383c);
  }
  this.text(g,p.short,.35,.075,layout.top-.017,CPU_CENTER.y,z,[0,Math.PI/2,Math.PI/2],capped?'#bec9c9':'#353f41');
  for(const y of [CPU_CENTER.y-size*.40,CPU_CENTER.y+size*.40])this.screw(g,layout.top-.016,y,z,'x',.022);
 }
 if(assassin){
  const front=towers[1]+capDepth/2;
  for(let j=0;j<31;j++)this.fixedBox(g,.98,.014,.026,layout.top-.557,CPU_CENTER.y+(j-15)*.042,front+.013,0x161b1f);
  for(const sign of [-1,1])this.fixedBox(g,1.04,.056,1.462,layout.top-.535,CPU_CENTER.y+sign*(width/2-.028),front-.706,0x24292c);
  this.fixedBox(g,.043,width-.114,.251,layout.top-.024,CPU_CENTER.y,(towers[0]+towers[1])/2,0x13181d);
 }
 const count=Math.min(p.fans||p.towers||1,2);
 for(let i=0;i<count;i++){
  const fanSize=layout.sizes[i]||size,xx=layout.fanCenters[i],zz=fanZ[Math.min(i,fanZ.length-1)];
  const back=zz<towers[0];
  const fan=this.fan(g,fanSize,xx,CPU_CENTER.y,zz,[0,0,0],'cpu',false,{depth:layout.fanDepth,...fanFinish,...(back?{pads:null,flush:true}:{})});
  if(p.brand==='DeepCool'&&!assassin&&!back){
   const face=Math.min(.025,layout.fanDepth/2-.060)+.015+.043;
   for(const [x,y,w,h] of [[-.027,.02,.014,.075],[-.0025,.05,.035,.014],[.027,-.02,.014,.075],[.0025,-.05,.035,.014],[0,0,.040,.012]]){
    this.fixedBox(fan,w,h,.002,x,y,face+.001,0x3eafad);
   }
  }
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
