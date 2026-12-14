import {mg8Shell,addMG8Interior} from './mg8-model.js';
import {connectionModes} from './peripheral-connections.js';
import * as THREE from './vendor/three.module.js';

// Bounding rectangles in the local top views, excluding leads and receivers.
const reference={
 griffin:[0,53,289,450],king:[88,7,271,504],g502:[155,61,199,330],
 'k1ng-4k-pro-white':[91,14,265,490],trident:[101,17,259,488],
 'azzmach-lite-white':[0,4,287,501],gainer:[0,44,278,452],aatrox:[0,80,333,414],
 'storm-pro':[0,4,271,499],'redragon-storm':[0,111,215,393],
 'razer-rz01-04000100-r3m1':[96,40,200,325],'razer-rz01-04910100-r3m1':[102,12,191,372],
 'razer-rz01-04640100-r3m1':[122,109,155,287],'razer-rz01-04130100-r3c1':[87,6,226,387],
 'razer-rz01-04630200-r3a1':[102,15,201,367],'razer-rz01-04650100-r3m1':[121,95,155,288],
 'razer-rz01-03850100-r3c1':[95,29,212,363],'razer-rz01-04620100-r3g1':[87,17,220,359],
 'razer-rz01-03730100-r3a1':[89,15,219,367],'razer-rz01-03850200-r3c1':[97,43,206,352],
 'logitech-g309-lightspeed-gaming-mouse':[176,75,160,292],
 'logitech-g502-lightspeed-wireless-gaming-mouse':[152,49,208,347],
 'logitech-g502-x-wired-lightforce':[162,85,175,283],
 'logitech-g502-x-wireless-lightforce':[149,51,210,340],
 'logitech-g903-hero-wireless-gaming-mouse':[167,51,176,339],
 'logitech-pro-2-lightspeed':[178,41,156,303],
 'logitech-pro-x-superlight-2-dex':[170,63,171,312],
 'logitech-pro-x-superlight-2-se':[175,62,162,315],
 'logitech-pro-x2-superlight-wireless-mouse':[175,63,161,313],
 'atlantis-og-v2-green':[0,3,275,501],'atlantis-og-v2-blue':[0,3,275,501],
 'atlantis-og-v2-miami':[0,3,275,501]
};
// Left and right edges measured at equal distances down the housing.
function contours(p){
 if(p.id==='logitech-b100')return [[18,11,7,5,3,2,1,0,1,2,5,9,16],[82,89,93,95,97,98,99,100,99,98,95,91,84]];
 if(p.id==='a4tech-op620d')return [[15,8,4,3,4,5,5,4,2,0,1,4,11],[85,92,96,97,96,95,95,96,98,100,99,96,89]];
 if(p.name.includes('G502'))return [[20,16,14,12,10,8,2,1,1,5,15,21,28],[89,93,96,97,97,97,97,98,99,99,98,94,86]];
 if(p.name.includes('Basilisk'))return [[31,20,18,16,15,6,2,1,1,2,9,17,26],[92,95,97,98,98,98,98,99,100,100,98,95,88]];
 if(p.name.includes('DeathAdder'))return [[6,3,4,5,5,6,7,6,5,3,3,6,13],[92,96,96,95,95,96,97,98,99,100,97,92,83]];
 if(p.name.includes('Orochi'))return [[11,7,5,3,0,0,0,1,5,7,10,13,19],[89,94,96,98,100,100,100,99,97,95,92,88,81]];
 if(p.id==='griffin')return [[15,5,7,8,8,10,7,2,0,1,8,12,23],[90,91,90,91,96,95,94,98,100,97,89,86,80]];
 if(p.id==='gainer')return [[27,21,17,17,15,5,2,0,0,5,14,21,27],[94,97,99,99,99,99,99,100,100,99,97,94,86]];
 if(p.id==='aatrox')return [[24,23,23,18,14,3,0,0,0,2,10,20,29],[82,83,84,93,93,93,96,99,100,97,92,87,80]];
 if(p.id.includes('storm'))return [[7,0,1,2,2,3,4,5,4,1,2,6,14],[93,100,100,99,97,96,95,95,95,94,93,89,80]];
 if(p.id.includes('atlantis')||p.id.includes('g309'))return [[10,6,4,3,1,1,1,1,1,0,2,7,15],[90,94,97,99,99,99,99,99,99,100,98,93,85]];
 if(p.id.includes('g903'))return [[15,6,3,3,2,1,0,1,2,1,2,7,17],[85,93,97,97,98,98,98,97,99,100,98,93,85]];
 if(p.id.includes('dex'))return [[11,6,6,6,5,6,7,5,2,0,0,4,12],[89,95,95,95,95,95,96,98,100,100,98,92,82]];
 if(p.id in reference)return [[8,4,3,3,3,3,4,3,1,0,1,5,14],[92,96,97,97,97,97,96,97,99,100,99,95,86]];
 return null;
}

// Coordinates are in the same 100 mm units as the desk and other peripherals.
// One closed surface owns the silhouette; all seams and perforations live on it.
export function mouseProfile(p){
 const [w,d,h]=p.dimensions.map(n=>n/100);
 return {w,d,h,edges:contours(p),iskra:p.printStyle==='hsr-iskra',ergonomic:!!p.thumbRest||['g502','griffin','aatrox','gainer'].includes(p.id),
  angular:p.id==='g502'||p.name.includes('G502'),perforated:p.perforated||p.id==='mg8',metal:p.id==='mg8',
  light:p.colors.includes('white')&&!p.colors.includes('black')};
}
// Silhouette widths sampled along the overhead MG8 reference, excluding the receiver.
const mg8Widths=[0, 208, 306, 362, 382, 388, 390, 392, 392, 390, 391, 394, 391, 389, 380, 382, 386, 387, 392, 396, 402, 404, 402, 400, 390, 376, 356, 324, 280, 206, 0];
function mg8Width(v){
 const t=Math.max(0,Math.min(30,(v+1)*15)),i=Math.min(29,Math.floor(t));
 return THREE.MathUtils.lerp(mg8Widths[i],mg8Widths[i+1],t-i)/404;
}
export function mouseSurface(profile,v,angle){
 const {w,d,h,ergonomic,angular}=profile;
 const cap=Math.sqrt(Math.max(0,1-Math.abs(v)**(angular?4:3.2)));
 const waist=1-.095*Math.exp(-(((v+.06)/.34)**2));
 const c=Math.cos(angle),s=Math.sin(angle),base=h*.12;
 let x=profile.metal?w*.4999*mg8Width(v)*c:w*.49*cap*waist*c;
 if(profile.edges){
  const u=Math.min(12,Math.max(0,6+7*v)),i=Math.min(11,Math.floor(u));
  const edge=a=>THREE.MathUtils.lerp(a[i],a[i+1],u-i);
  const l=edge(profile.edges[0]),r=edge(profile.edges[1]);
  const end=Math.max(0,Math.abs(v)*7-6),round=Math.sqrt(Math.max(0,1-end*end));
  x=w*((l+r-100)*(1-end*end)+(r-l)*round*c)*.00499;
 }else if(ergonomic){
  x*=.86;
  // A continuous thumb ledge, rather than an intersecting extruded plate.
  x-=w*.085*Math.exp(-(((v+.02)/.52)**2))*Math.max(0,-c)**7;
 }
 const crown=h*.968*Math.pow(Math.max(0,1-v*v),.48)*(.89+.18*v);
 const tilt=ergonomic?1-.08*c:1;
 const y=base+(s>=0?crown*Math.pow(s,.72)*tilt:-base*.92*Math.min(1,-s*1.22)*Math.min(1,(1-Math.abs(v))*3.5));
 return new THREE.Vector3(x,y,v*d/2);
}
function surfaceGeometry(profile){
 const rows=48,around=36,positions=[],uv=[],index=[];
 // Single vertices at either end avoid stacks of degenerate pole triangles.
 positions.push(0,profile.h*.12,-profile.d/2);uv.push(.5,1);
 for(let row=1;row<rows;row++)for(let j=0;j<around;j++){
  const a=j<=24?j*Math.PI/24:Math.PI+(j-24)*Math.PI/12;
  const pt=mouseSurface(profile,Math.sin((row/rows-.5)*Math.PI),a);
  positions.push(...pt.toArray());uv.push(pt.x/profile.w+.5,.5-pt.z/profile.d);
 }
 const end=positions.length/3;positions.push(0,profile.h*.12,profile.d/2);uv.push(.5,0);
 for(let j=0;j<around;j++){const next=(j+1)%around;index.push(0,1+j,1+next);}
 for(let row=0;row<rows-2;row++)for(let j=0;j<around;j++){
  const a=1+row*around+j,b=1+row*around+(j+1)%around,c=a+around,e=b+around;
  index.push(a,c,b,b,c,e);
 }
 for(let j=0;j<around;j++)index.push(end,1+(rows-2)*around+(j+1)%around,1+(rows-2)*around+j);
 for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();
 return geo;
}

// Artwork is drawn locally: no asynchronous network dependency in the 3D scene.
function iskraTexture(onLoad){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const c=canvas.getContext('2d'),S=1024;
 const body=c.createLinearGradient(0,0,S,S);body.addColorStop(0,'#d62c35');body.addColorStop(.55,'#b7212b');body.addColorStop(1,'#70131f');
 c.fillStyle=body;c.fillRect(0,0,S,S);
 function diamond(x,y,r,color){c.fillStyle=color;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();c.fill();}
 for(let y=580;y<1024;y+=39)for(let x=24;x<1024;x+=52){const size=2+15*Math.sin((y-580)/444*Math.PI);diamond(x+(Math.round(y/39)%2)*26,y,size,'#64101c80');}
 // Split front buttons, bounded by their seam at v=-.12.
 c.fillStyle='#ecece9';c.fillRect(0,0,512,450);c.fillStyle='#101113';c.fillRect(512,0,512,450);
 c.fillStyle='#e9e9e7';c.beginPath();c.moveTo(922,0);c.lineTo(1024,0);c.lineTo(1024,450);c.lineTo(686,450);c.lineTo(735,342);c.lineTo(820,251);c.lineTo(786,218);c.closePath();c.fill();
 for(let y=8;y<196;y+=27)for(let x=12;x<1024;x+=34){const r=10*(1-y/220);diamond(x+(Math.round(y/27)%2)*17,y,r,x<512?'#b7b9b94a':'#44464a75');}
 // Pixel cross, heart and X on the left button.
 const pixel=(rows,x,y,k)=>{c.fillStyle='#17191b';rows.forEach((row,j)=>[...row].forEach((v,i)=>{if(v==='1')c.fillRect(x+i*k,y+j*k,k,k);}));};
 pixel(['00100','00100','11111','00100','00100'],262,99,8);
 pixel(['0110110','1101011','1000001','0100010','0010100','0001000'],254,185,7);
 pixel(['10001','01010','00100','01010','10001'],269,294,8);
 // White rabbit mask, dark hat and crimson ears.
 c.fillStyle='#bd2632';c.beginPath();c.moveTo(672,251);c.bezierCurveTo(632,207,649,174,663,154);c.bezierCurveTo(684,186,698,221,689,251);c.fill();
 c.beginPath();c.moveTo(878,278);c.bezierCurveTo(886,224,925,207,943,198);c.bezierCurveTo(937,238,919,266,889,286);c.fill();
 c.fillStyle='#0b0c0e';c.save();c.translate(791,268);c.rotate(.22);c.fillRect(-64,-55,125,62);c.beginPath();c.ellipse(0,17,107,17,0,0,Math.PI*2);c.fill();c.fillStyle='#bb2734';c.fillRect(-61,-9,119,14);c.restore();
 c.fillStyle='#111214';c.beginPath();c.ellipse(807,347,13,19,.3,0,Math.PI*2);c.fill();
 c.fillStyle='#c52a36';c.beginPath();c.moveTo(642,289);c.quadraticCurveTo(666,322,705,331);c.quadraticCurveTo(654,338,642,289);c.fill();
 c.fillStyle='#eeeeea';c.beginPath();c.ellipse(717,376,42,23,-.25,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(752,385,30,24,.5,0,Math.PI*2);c.fill();
 c.fillStyle='#b92430';c.beginPath();c.moveTo(715,354);c.lineTo(744,358);c.lineTo(732,370);c.closePath();c.fill();
 // Crescent cutout uses the actual gradient, rather than a flat red patch.
 c.save();c.beginPath();c.ellipse(512,857,35,61,.2,0,Math.PI*2);c.clip();c.fillStyle='#f4f3ed';c.fillRect(460,785,110,150);c.fillStyle=body;c.beginPath();c.ellipse(532,844,34,62,.2,0,Math.PI*2);c.fill();c.restore();
 c.strokeStyle='#181719';c.lineWidth=6;c.beginPath();c.moveTo(512,0);c.lineTo(512,450);c.moveTo(0,451);c.lineTo(1024,451);c.stroke();
 c.fillStyle='#111214';c.beginPath();c.roundRect(460,117,104,177,25);c.fill();
 c.fillStyle='#dce9ab';c.beginPath();c.arc(512,495,6,0,Math.PI*2);c.fill();
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 // Projection of the official top photograph, cropped to the device silhouette.
 // UV U follows left-to-right; V follows front-to-back, as for the other mice.
 const image=new Image();
 image.onload=()=>{c.drawImage(image,image.naturalWidth*.335,image.naturalHeight*.187,image.naturalWidth*.328,image.naturalHeight*.625,0,0,S,S);map.needsUpdate=true;onLoad?.();};
 image.onerror=()=>{}; // Keep the self-contained edition artwork if the photo is unavailable.
 map.addEventListener('dispose',()=>{image.onload=null;image.onerror=null;});
 image.src=new URL('./assets/peripherals/lunacy-one-hsr-iskra.webp',import.meta.url).href;
 return map;
}

function texture(p,f,onLoad){
 if(f.iskra)return iskraTexture(onLoad);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');
 const body=p.appearance?.body||(f.light?'#e6e7e3':f.metal?'#555b60':'#30363b'),seam=f.light?'#485052':'#11171b';
 ctx.fillStyle=body;ctx.fillRect(0,0,512,512);
 const xy=(x,v)=>[(x+.5)*512,(v+1)*256];
 function path(points,color,width){ctx.beginPath();points.forEach(([x,v],i)=>{const pt=xy(x,v);i?ctx.lineTo(...pt):ctx.moveTo(...pt);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();}
 // U-shaped independent click buttons; no overlapping meshes or floating labels.
 const seamV=p.office?-.055:f.angular?-.02:-.12;
 const outline=[[-.39,-.91],[-.40,-.65],[-.38,-.25],[-.35,seamV-.015],[-.2,seamV],[0,seamV+.012],[.2,seamV],[.35,seamV-.015],[.38,-.25],[.40,-.65],[.39,-.91]];
 if(p.office){
  path(p.id==='logitech-b100'?[[0,-.96],[0,-.24]]:[[-.46,-.08],[-.25,.04],[0,.1],[.25,.04],[.46,-.08]],'#0c0d0e',3);
 }else path(outline,seam,3.2);
 path([[0,-1],[0,p.id==='logitech-b100'?-.24:seamV+.012]],seam,2.5);
 if(f.angular){path([[-.34,.04],[-.10,.17],[.28,.04]],'#11181b',9);path([[-.34,.45],[-.12,.58],[-.04,.9]],'#151c20',3);}
 // The wheel sits in this recessed aperture, partly inside the shell.
 ctx.fillStyle='#11171b';ctx.beginPath();ctx.roundRect(232,80,48,92,13);ctx.fill();
 const dpi=p.dpiButtons??(['king','k1ng-4k-pro-white','mg8','azzmach-lite-white'].includes(p.id)?0:['gainer'].includes(p.id)?1:2);
 for(let i=0;i<dpi;i++){ctx.fillStyle=seam;ctx.beginPath();ctx.roundRect(242,183+i*30,28,23,5);ctx.fill();ctx.fillStyle=f.light?'#c7ccca':'#51595e';ctx.beginPath();ctx.roundRect(245,186+i*30,22,17,4);ctx.fill();}
 if(f.perforated){
 for(let row=0;row<9;row++)for(let col=0;col<7;col++){
   const x=128+col*39+(row%2)*18,y=155+row*32;
   if(y<251&&Math.abs(x-256)<40||y>375&&Math.abs(x-256)<65||x>400)continue;
   ctx.beginPath();const sides=f.metal?3:6,r=f.metal?15:11;
   for(let i=0;i<sides;i++){const a=(i/sides)*Math.PI*2-Math.PI/2;const xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();ctx.fillStyle='#11181c';ctx.fill();ctx.strokeStyle='#6a74796b';ctx.lineWidth=1.5;ctx.stroke();
  }
 }
 ctx.fillStyle=f.light?'#939b9b':p.rgb?'#9ebcc5':'#7f8a90';ctx.textAlign='center';ctx.font=p.id==='g502'?'bold 47px Arial':'500 17px Arial';ctx.fillText(p.office?p.id==='logitech-b100'?'logitech':'A4TECH':p.brand==='Logitech'||p.id==='g502'?'G':(p.brand||'REDRAGON').toUpperCase(),256,408);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 if(reference[p.id]){
  const image=new Image(),[x,y,w,h]=reference[p.id];
  image.onload=()=>{
   if(image.naturalWidth<x+w||image.naturalHeight<y+h)return;
   ctx.fillStyle=body;ctx.fillRect(0,0,512,512);
   ctx.drawImage(image,x+w*.043,y+h*.016,w*.914,h*.968,0,0,512,512);
   map.needsUpdate=true;onLoad?.();
  };
  map.addEventListener('dispose',()=>{image.onload=null;});
  image.src=new URL('./assets/peripherals/'+p.id+'.webp',import.meta.url).href;
 }
 return map;
}
function buttonPatch(f,v,angle,length,span){
 const positions=[],uv=[],index=[],n=5;
 for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
  const u=i/n,t=j/n,a=angle+(t-.5)*span,pt=mouseSurface(f,v+(u-.5)*length,a);
  const lift=.0015+.011*Math.sin(Math.PI*u)*Math.sin(Math.PI*t);
  pt.addScaledVector(new THREE.Vector3(Math.cos(a),Math.sin(a),0),lift);
  positions.push(...pt.toArray());uv.push(u,t);
 }
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+1,c=a+n+1;index.push(a,c,b,b,c,c+1);}
 for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();return geo;
}
export function createMouseModel(p,{withTexture=true,onLoad}={}){
 const f=mouseProfile(p),group=new THREE.Group();group.name='Mouse '+p.id;
 const shellGeometry=f.metal?mg8Shell(f,mouseSurface):surfaceGeometry(f);
 const housing=p.appearance?.body||(f.iskra?'#b9232d':f.light?'#e6e7e3':'#30363b');
 const finish=new THREE.MeshStandardMaterial({color:f.metal?'#47494b':withTexture?'#ffffff':housing,map:withTexture&&!f.metal?texture(p,f,onLoad):null,roughness:f.metal?.70:.6,metalness:f.metal?.22:.04});
 const shell=new THREE.Mesh(shellGeometry,finish);
 if(!f.metal){
  const pos=shellGeometry.attributes.position,idx=shellGeometry.index.array,top=[],base=[];
  for(let i=0;i<idx.length;i+=3){
   const y=Math.max(pos.getY(idx[i]),pos.getY(idx[i+1]),pos.getY(idx[i+2]));
   (y<=f.h*.121?base:top).push(idx[i],idx[i+1],idx[i+2]);
  }
  idx.set(top);idx.set(base,top.length);
  shellGeometry.addGroup(0,top.length,0);shellGeometry.addGroup(top.length,base.length,1);
  shell.material=[finish,new THREE.MeshStandardMaterial({color:housing,roughness:.76})];
 }
 shell.name='continuous-shell';shell.castShadow=true;shell.receiveShadow=true;group.add(shell);
 const dark=new THREE.MeshStandardMaterial({color:f.metal?'#111111':'#22292e',roughness:.7,metalness:.03});
 if(f.metal)addMG8Interior(group,f,mouseSurface);
 const sideCount=p.sideButtons??(p.id==='g502'?3:2);
 const buttonFinish=f.iskra||f.light||p.appearance?.wheel?new THREE.MeshStandardMaterial({color:f.iskra?'#efefec':p.appearance?.wheel||'#bcc1c3',roughness:.65}):dark;
 for(let i=0;i<sideCount;i++){
  const many=sideCount>3,angle=many?2.28+Math.floor(i/4)*.22:2.83,v=many?-.48+(i%4)*.18:-.30+i*.25;
  const button=new THREE.Mesh(buttonPatch(f,v,angle,many?.15:.21,many?.17:.23),buttonFinish);button.name='side-button';group.add(button);
 }
 if(p.id==='a4tech-op620d'){
  const double=new THREE.Mesh(buttonPatch(f,-.49,1.81,.215,.165),new THREE.MeshStandardMaterial({color:'#676d71',roughness:.48}));
  double.name='double-click';group.add(double);
 }
 // Rubber wheel, axle across the mouse; only the upper arc projects above the shell.
 const wheelV=f.angular?-.57:f.iskra?-.59:p.id.includes('atlantis')?-.68:p.id==='gainer'?-.59:-.51;
 const wheelZ=wheelV*f.d/2,radius=f.d*.063,axle=mouseSurface(f,wheelV,Math.PI/2),axleY=axle.y-radius*.63;
 const wheelX=f.angular||p.name.includes('Basilisk')||p.id==='gainer'?axle.x:0;
 const wheelColor=p.appearance?.wheel||(f.iskra?'#bd2732':p.id==='trident'?'#9acb47':p.id==='griffin'?'#7bdef1':f.light?'#dce0de':null);
 const wheel=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,f.w*.105,24),wheelColor?new THREE.MeshStandardMaterial({color:wheelColor,roughness:.65}):dark);wheel.name='scroll-wheel';wheel.rotation.z=Math.PI/2;wheel.position.set(wheelX,axleY,wheelZ);group.add(wheel);
 const ribs=new THREE.InstancedMesh(new THREE.BoxGeometry(f.w*.107,.006,.009),new THREE.MeshStandardMaterial({color:f.iskra?'#101113':f.metal?'#202020':f.light?'#9ba4a5':'#697378',roughness:.75}),24),t=new THREE.Object3D();
 for(let i=0;i<24;i++){const a=i/24*Math.PI*2;t.position.set(wheelX,axleY+Math.cos(a)*radius,wheelZ+Math.sin(a)*radius);t.rotation.x=a;t.updateMatrix();ribs.setMatrixAt(i,t.matrix);}ribs.name='wheel-tread';group.add(ribs);
 if(p.wired){
  const boot=new THREE.Mesh(new THREE.CylinderGeometry(.023,.028,.11,12),dark);boot.rotation.x=Math.PI/2;boot.position.set(0,f.h*.12,-f.d/2+.01);boot.name='cable-boot';group.add(boot);group.userData.cableStart=[0,f.h*.12,-f.d/2-.04];
 }
 const padMat=new THREE.MeshStandardMaterial({color:f.iskra?'#101114':f.light?'#aeafa9':'#414649',roughness:.36});
 const foot=(name,geometry,material,x,y,z)=>{
  const o=new THREE.Mesh(geometry,material);o.name=name;o.position.set(x,y,z);group.add(o);return o;
 };
 for(const x of [-1,1])for(const z of [-1,1]){
  const skate=foot('ptfe-skate',new THREE.CylinderGeometry(1,1,.009,14),padMat,x*f.w*.185,.0015,z*f.d*.251);
  skate.scale.set(f.w*.116,1,f.d*.066);
 }
 foot('optical-sensor',new THREE.CylinderGeometry(.052,.052,.009,16),dark,0,.002,.025);
 foot('sensor-lens',new THREE.CylinderGeometry(.023,.024,.004,12),new THREE.MeshStandardMaterial({color:0x476777,roughness:.19,metalness:.37}),0,-.00095,.025);
 for(const x of [-1,1])foot('wheel-trim',new THREE.CylinderGeometry(radius*1.012,radius*1.012,.006,24),dark,wheelX+x*f.w*.049,axleY,wheelZ).rotation.z=Math.PI/2;
 if(p.wired)for(let i=0;i<3;i++)foot('flex-rib',new THREE.CylinderGeometry(.029,.029,.006,10),dark,0,f.h*.12,-f.d/2+.001-i*.013).rotation.x=Math.PI/2;
 if(!p.wired&&connectionModes(p).includes('usb')){
  const port=new THREE.Mesh(new THREE.BoxGeometry(.10,.028,.036),dark);port.name='usb-c-port';port.position.set(0,f.h*.12,-f.d/2);group.add(port);group.userData.cableStart=port.position.toArray();
  foot('usb-c-contact',new THREE.BoxGeometry(.061,.005,.009),padMat,0,f.h*.12,-f.d/2-.014);
 }
 shellGeometry.computeBoundingBox();
 const bounds=shellGeometry.boundingBox;
 group.scale.x=f.w/(bounds.max.x-bounds.min.x);
 group.userData.mouseProfile=f;return group;
}
