import {splineTube} from './cable-geometry.js';
import * as THREE from 'three';
import {gpuLighting} from './lighting.js';
import {hardwareFinish} from './surfaces.js';
import {portsFor} from './wiring.js';
import {gpuLayout,gpuSlots,BRACKET_TOP,SLOT_PITCH,PCIE_X16} from './layout.js';

const finish=(color,metalness=.6,roughness=.4)=>hardwareFinish(new THREE.MeshStandardMaterial({color,metalness,roughness}));
function polygon(points){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;}
function plate(group,shape,depth,color,position,rotation){
 const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.006,bevelThickness:.004,curveSegments:8}),finish(color));
 mesh.position.set(...position);mesh.rotation.set(...rotation);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
}
function pipe(group,points,radius=.027){
 const mesh=new THREE.Mesh(splineTube(points,26,radius,8),finish(0x9da19e,.86,.24));mesh.castShadow=true;group.add(mesh);return mesh;
}
function fanCover(group,x,y,start,end,width,fans,color){
 const l=x-width/2,r=x+width/2,c=.064;
 const cover=polygon([[l,start+c],[l+c,start],[r-c,start],[r,start+c],[r,end-c],[r-c,end],[l+c,end],[l,end-c]]);
 for(const {z,size,scaleX=1} of fans){
  const hole=new THREE.Path();
  hole.absellipse(x,z,size*.444*scaleX,size*.444,0,Math.PI*2,true);
  cover.holes.push(hole);
 }
 return plate(group,cover,.027,color,[0,y-.060,0],[Math.PI/2,0,0]);
}

// Inlaid metal around the intake cutouts. The profile follows the fan radius;
// only the trim is stretched to compensate for the local width of the shroud.
function intakeTrim(group,fan,cx,y,p,compact=false){
 const {z,size,scaleX=1}=fan,msi=p.manufacturer==='MSI',pulse=p.manufacturer==='SAPPHIRE';
 const silver=msi&&/^(rtx[35]|gtx1650)/.test(p.id),light=p.color==='#e6e8eb';
 const tint=light?0xe7edf1:silver?0xc4c9cf:pulse?0x49474b:0x454c50;
 const shapes=[],swept=msi&&!compact;
 const at=(a,r)=>[cx+Math.cos(a)*r*size*scaleX,z+Math.sin(a)*r*size];
 const xs=p.id==='gtx1650-d6-ventus-xs-oc',ventus=p.id.startsWith('rtx5');
 const span=xs?.98:ventus?.93:pulse?.36:msi?.69:.58;
 for(const phase of [0,Math.PI]){
  const path=[];
  for(let i=0;i<=14;i++)path.push(at(phase+(i/14-.5)*Math.PI*span,.449));
  for(let i=14;i>=0;i--){
   const angle=phase+(i/14-.5)*Math.PI*span;
   let radius=pulse?.462:Math.min(.505,.464+(swept?i/14:1)*.056);
   if(ventus||xs){
    const u=Math.abs(Math.cos(angle)),v=Math.abs(Math.sin(angle));
    const flange=xs?.586:.609-.040*(i/14);
    radius=Math.min(.48/v,(xs?.528:.46)/u,flange/Math.cos((i%3-1)*.24));
   }
   path.push(at(angle,radius));
  }
  shapes.push(polygon(path));
 }
 const material=finish(tint,.54,.42),mesh=new THREE.Mesh(new THREE.ShapeGeometry(shapes),material);
 mesh.position.y=y;mesh.rotation.x=Math.PI/2;group.add(mesh);
}

// Original low-poly hardware geometry: open fin stacks, bent heatpipes, perforated
// backplate and sculpted rails. This is a visual approximation, not a CAD model.
export function makeDetailedGPU(p){
 if(p.modelStyle==='compact-budget')return makeCompactGPU.call(this,p);
 const g=new THREE.Group(),layout=gpuLayout(p),{thickness,top,end}=layout;
 const rear=layout.rear+.082,len=end-rear,center=(rear+end)/2;
 const large=p.fans>=3,bottom=layout.bottom+.134;
 const sapphire=p.manufacturer==='SAPPHIRE',zotac=p.id==='rtx3090';
 const white=p.color==='#e6e8eb',silver=p.manufacturer==='MSI'&&!p.id.startsWith('rtx4060');
 const shell=white?0xe6e8eb:zotac?0x2b3034:sapphire?0x2c2d30:0x171c20,trim=white?0xb5c2c9:sapphire?0xb33737:silver?0x949c9e:0x41474b;
 // PCB, visible in the gap below the backplate, with small board components.
 this.fixedBox(g,1.32,.026,len-.12,-.02,top-.055,center,0x12211b);
 for(let i=0;i<12;i++){
  this.fixedBox(g,.09,.025,.07,.55,top-.018,rear+.17+i*(len-.35)/12,0x141719);
  this.fixedBox(g,.026,.026,.036,.63,top-.020,rear+.17+i*(len-.35)/12,0x8a8772);
 }
 // Chamfered backplate, with real openings above the short PCB / pass-through fan.
 const outline=polygon([[-.73,rear+.05],[-.64,rear-.015],[.61,rear-.015],[.74,rear+.12],[.74,end-.18],[.60,end-.035],[-.62,end-.035],[-.73,end-.14]]);
 for(let i=0;i<5;i++){
  const x=-.52+i*.22,z=end-.40;
  outline.holes.push(new THREE.Path([new THREE.Vector2(x,z-.22),new THREE.Vector2(x+.12,z-.16),new THREE.Vector2(x+.12,z+.17),new THREE.Vector2(x,z+.11)]));
 }
 plate(g,outline,.036,shell,[0,top+.037,0],[Math.PI/2,0,0]);
 for(const x of [-.58,.58])for(const z of [rear+.18,end-.22])this.screw(g,x,top+.050,z,'y',.025);
 if(sapphire||zotac)for(const sign of [-1,1]){
  const trace=this.box(g,.018,.004,len*.27,sign*.572,top+.044,center,trim);trace.rotation.y=sign*.117;
 }
 // Two radiator blocks leave a visible service gap for the curved heatpipes.
 const split=rear+len*.48,count=Math.round(len*39);
 for(let i=0;i<count;i++){
  const z=rear+.12+i*(len-.23)/count;
  if(Math.abs(z-split)<.075)continue;
  this.fixedBox(g,1.30,thickness-.265,.008,-.015,top-(thickness-.265)/2-.074,z,i%7===0?0x697273:0x474f50,.38);
 }
 // Main heatpipes run under the fins, then curve visibly onto the open side.
 for(let i=0;i<(large?6:4);i++){
  const x=-.47+i*.19;
  pipe(g,[[x,top-.12,rear+.38],[x,bottom+.067,rear+.50],[x,bottom+.068,end-.25],[x,top-.16,end-.10]],.022);
 }
 for(let i=0;i<3;i++){
  const y=top-.095-i*Math.min(.071,(thickness-.18)/2),z=split-.21+i*.035;
  pipe(g,[[.47,top-.08,z-.20],[.67,top-.09,z-.10],[.73,y,z+.03],[.73,y,split+.19],[.73,y,end-.19],[.55,y+.035,end-.10]],.026);
 }
 // Side rails taper into the nose and rear bracket rather than covering the fins.
 const rail=polygon([[rear+.03,bottom+.045],[rear+.08,bottom+.14],[rear+.34,bottom+.015],[end-.38,bottom+.015],[end-.13,bottom+.20],[end-.03,bottom+.23],[end-.07,bottom-.035],[rear+.20,bottom-.045]]);
 for(const x of [-.665,.812])plate(g,rail,.052,shell,[x,0,0],[0,-Math.PI/2,0]);
 for(const z of [rear+.16,end-.17]){
  const cap=polygon([[z-.12,bottom+.04],[z+.11,bottom+.12],[z+.08,top-.025],[z-.05,top+.015]]);
  plate(g,cap,.055,zotac?0x51595d:shell,[.82,0,0],[0,-Math.PI/2,0]);
 }
 this.fixedBox(g,.026,.088,len-.34,.794,top-.016,center,white?0xd4dcdf:0x343b40);
 this.fixedBox(g,.017,.035,Math.min(.40,len*.17),.824,bottom+.015,end-.31,trim);
 this.fixedBox(g,.017,.025,.27,.824,bottom+.030,rear+.29,trim);
 // Open underside with individual fan rings, dark swept blades and angular bridges.
 const scaleX=1.60/layout.width;
 const fans=Array.from({length:p.fans},(_,i)=>({z:rear+(i+.5)*len/p.fans,size:Math.min(1.40/scaleX,len/p.fans-.045),scaleX}));
 fanCover(g,0,bottom-.035,rear+.02,end-.02,1.38,fans,shell);
 for(const {z,size} of fans){
  const fan=this.fan(g,size,0,bottom-.035,z,[Math.PI/2,0,0],'gpu',false,{depth:.146,housing:shell,trim:white?trim:0x20262a,blades:white?0xe6ebed:0x303a3e});
  fan.scale.x=scaleX;
  intakeTrim(g,{z,size,scaleX},0,bottom-.1275,p);
  const badge=this.cylinder(g,size*.108,.004,0,bottom-.108,z,white?0xb3bdc0:sapphire?0x2e3135:silver?0xb3bcbd:0x252b30);
  badge.scale.x=scaleX;
  if(sapphire){
   for(const sign of [-1,1]){
    const stripe=this.box(g,.018,.005,.117,sign*.057,bottom-.1125,z,trim);stripe.rotation.y=.62;
    const chevron=this.box(g,.016,.005,.25,sign*.644,bottom-.128,z+.253*sign,trim);
    chevron.rotation.y=sign*.33;
   }
  }
  for(const x of [-.671,.671]){
   this.fixedBox(g,x<0?.064:.168,.10,len/p.fans-.10,x<0?-.628:.687,bottom-.056,z,shell);
   const stripe=this.box(g,silver?.066:.032,.014,size*.73,x,bottom-.126,z,trim);stripe.rotation.y=x>0?.038:-.038;
  }
  this.text(g,sapphire?'SAPPHIRE':zotac?'ZOTAC':'msi',size*.20*scaleX,sapphire?.037:.078,0,bottom-.116,z,[Math.PI/2,0,0],white||silver?'#242629':sapphire?'#f0cec9':'#c8d1d1');
 }
 // Small laser markings and a factory label remain attached to their surfaces.
 this.text(g,p.short.toUpperCase(),Math.min(len-.56,1.55),.069,.811,top-.016,center,[0,Math.PI/2,0],white?'#323b40':'#b8bfbe');
 const brand=sapphire?'SAPPHIRE':zotac?'ZOTAC GAMING':'MSI';
 this.fixedBox(g,.035,.105,.68,.818,bottom+.042,center,0x12171a);
 const brandLabel=this.text(g,brand,zotac?1.10:.61,zotac?.11:.090,.850,bottom+.065,center,[0,Math.PI/2,0],zotac?'#ffffff':sapphire?'#beb5b0':'#acb5b3',null,zotac);
 const lighting=gpuLighting(p);
 if(lighting){
  this.tagLight(brandLabel,{...lighting,intensity:2});
  // Small luminous ZOTAC mark on the backplate; the fan blades stay unlit.
  const emblem=this.text(g,'Z',.30,.28,-.12,top+.049,end-.86,[-Math.PI/2,0,Math.PI/2],'#ffffff',null,true);
  this.tagLight(emblem,{...lighting,intensity:2},.28);
 }
 this.label(g,p,.52,.24,.24,top+.043,rear+.65,[-Math.PI/2,0,Math.PI/2]);
 this.text(g,p.brand==='AMD'?'RADEON':'GEFORCE RTX',.83,.10,-.14,top+.045,center,[-Math.PI/2,0,Math.PI/2],'#596363');
 for(let i=0;i<3;i++){const groove=this.box(g,.65,.006,.008,-.10,top+.047,rear+.27+i*.055,0x394346);groove.rotation.y=-.24;}
 // Bracket, port interiors, mounting screws and power sockets keep their wiring anchors.
 const root=new THREE.Group();g.scale.x=layout.width/1.60;g.position.x=-.80+.76*g.scale.x;root.add(g);
 // Standard rear PCI bracket width must not scale with the cooler width.
 const bracketHeight=gpuSlots(p)*SLOT_PITCH;
 this.fixedBox(root,1.394,bracketHeight,.035,-.105,BRACKET_TOP-bracketHeight/2,-2.145,0x606a6b);
 addCardMounts.call(this,root,layout);
 addVideoPorts.call(this,root,p,top);
 for(let i=0;i<11;i++)this.fixedBox(root,.065,.045,.008,-.655+i*.115,BRACKET_TOP-bracketHeight+.085,-2.168,0x0a1013);
 for(const x of [-.748,.535])this.screw(root,x,top+.017,-2.17,'z',.024);
 // The root already moves to the board's PCIe row when installed.
 const local=portsFor({gpu:p.id});
 if(p.connectorType==='16pin')this.headerSocket(root,'gpu16',2,6,.029,local);
 else for(let i=0;i<p.connectors;i++)this.headerSocket(root,'gpu'+(i+1),2,4,.041,local);
 return root;
}

function addCardMounts(g,layout){
 const y=layout.top-.055,first=PCIE_X16.start,last=PCIE_X16.end;
 // A keyed PCB tongue enters the x16 socket at the same height on low-profile cards.
 for(const [start,end] of [[first,PCIE_X16.key-.015],[PCIE_X16.key+.015,last]]){
  if(end<=start)continue;
  this.fixedBox(g,.20,.023,end-start,-.765,y,(start+end)/2,0x28362a);
  for(let z=start+.018;z<end-.012;z+=.033)this.fixedBox(g,.058,.025,.019,-.783,y,z,0xa99762);
 }
}

function addVideoPorts(g,p,top){
 const ports=p.ports?.flatMap(port=>Array.from({length:parseInt(port)||1},()=>/DVI/i.test(port)?'DVI':/HDMI/i.test(port)?'HDMI':/VGA|D-Sub/i.test(port)?'VGA':'DP'))||['DP','DP','DP','HDMI'];
 let x=-.668;
 const single=gpuSlots(p)===1,cy=top-(single?.054:.185);
 for(const type of ports){
  const width=type==='DVI'?.368:type==='VGA'?.302:.180;
  this.fixedBox(g,width,single?.128:.162,.34,x+width/2,single?cy:top-.129,-1.965,0x646c6c);
  if(type==='VGA'){
   this.externalAnchor(g,'VGA',x+width/2,cy,-2.23);
   this.fixedBox(g,width,.15,.045,x+width/2,cy,-2.168,0xaab4b8);
   this.fixedBox(g,width-.07,.105,.048,x+width/2,cy,-2.194,0x284579);
   for(let r=0;r<3;r++)for(let c=0;c<5;c++)this.fixedBox(g,.014,.014,.008,x+.057+c*.044+(r%2)*.012,cy-.035+r*.035,-2.222,0x111821);
   for(const dx of [.025,width-.025])this.screw(g,x+dx,cy,-2.218,'z',.018);
  }else if(type==='DVI'){
   this.externalAnchor(g,'DVI',x+width/2,cy,-2.23);
   this.fixedBox(g,width,.15,.045,x+width/2,cy,-2.168,0xb4b9b8);
   this.fixedBox(g,width-.075,.105,.048,x+width/2,cy,-2.194,0x182024);
   for(let r=0;r<3;r++)for(let c=0;c<8;c++)this.fixedBox(g,.014,.014,.008,x+.068+c*.033,cy-.035+r*.035,-2.222,0x918b67);
   for(const dx of [.025,width-.025])this.screw(g,x+dx,cy,-2.218,'z',.018);
  }else this.rearPort(g,'video',x+width/2,cy,width,.083,0,type);
  if(type==='VGA'&&gpuLayout(p).width<.85){
   for(let i=0;i<8;i++){
    const a=top-.058+i*.010;
    g.add(new THREE.Mesh(splineTube([[x+.15,a,-1.818],[x+.12,a,-1.769],[-.04,a,-1.717],[-.15,a,-1.744]].map(q=>new THREE.Vector3(...q)),8,.006,4),finish(i===7?0xb53539:0x939698)));
   }
   this.fixedBox(g,.08,.094,.05,-.156,top-.027,-1.742,0x282d31);
  }
  x+=width+.075;
 }
 // The rear extension supports the solder tabs of every port, even on a short PCB.
 const left=-.72,right=x-.063;
 this.fixedBox(g,right-left,.028,.34,(left+right)/2,top-.055,-1.96,0x192923);
}

// Small slot-powered cards use a compact aluminium heatsink and exposed PCB,
// not the large RTX backplate/heatpipe assembly. Geometry remains illustrative.
function makeCompactGPU(p){
 const g=new THREE.Group(),l=gpuLayout(p),len=l.end-l.rear,cx=-.80+l.width/2,z=(l.rear+l.end)/2;
 const passive=p.fans===0,asus=p.manufacturer==='ASUS',afox=p.manufacturer==='AFOX',low=l.width<.8;
 const aero=p.id==='gt1030-aero-oc',single=p.id==='gt730-n730-2gd3',slim=p.id==='gt730-n730k-lp-oc';
 const farBadge=p.id==='gt1030-msi-passive';
 const inletX=cx+(afox||passive?0:.026);
 const finColor=afox?0x1e2025:passive?(asus?0x5c6e7c:0x31373a):0x798181;
 this.fixedBox(g,l.width-.07,.027,len-.075,cx+.015,l.top-.055,z,asus||slim?0x20539b:afox?0x242128:0x182521);
 for(let i=0;i<8;i++)this.fixedBox(g,.11,.026,.075,cx-.19,l.top-.028,l.rear+.18+i*(len-.30)/8,0x101718);
 const start=l.rear+(afox?len*.38:farBadge?.278:low?len*.31:.235),end=l.end-(farBadge?.153:.022),span=end-start,count=Math.round(span*28);
 const finRear=l.top-.070,fanDepth=Math.min(.14,l.thickness-.10),fanY=l.bottom+fanDepth/2+.011;
 const fanSize=afox?.485:single?.687:slim?.505:aero?.784:Math.min(l.width-.115,(len-.15)/p.fans-.069,span-.04);
 const fans=Array.from({length:p.fans},(_,i)=>({z:p.fans===1?start+span*(aero?.61:slim?.646:.54):l.rear+.132+(i+.5)*(len-.15)/p.fans,size:fanSize}));
 const finTip=passive?l.bottom:fanY+fanDepth/2+.004;
 this.fixedBox(g,l.width-.10,.021,span-.008,cx,finRear-.010,start+span/2,passive?0x11151c:finColor);
 if(afox){
  for(let i=0;i<25;i++){
   const off=(i-12)*.022,dz=Math.sqrt(Math.max(0,(fanSize*.482)**2-off**2));
   const mid=fans[0].z;
   for(const [a,b] of dz?[[start,mid-dz],[mid+dz,end]]:[[start,end]]){
    this.fixedBox(g,.010,finRear-.021-l.bottom,b-a,cx+off,(finRear-.021+l.bottom)/2,(a+b)/2,finColor);
   }
  }
  for(const s of [-1,1]){
   this.fixedBox(g,.022,finRear-l.bottom,span,cx+s*.298+.011,(finRear+l.bottom)/2,start+span/2,finColor);
   for(const q of [start+.033,end-.033])this.screw(g,cx+s*.286,l.bottom,q,'y',.014);
  }
  for(const x of [cx-.14,cx+.072]){
   this.cylinder(g,.041,.086,x,l.top-.107,start-.105,0x474e54);
   this.cylinder(g,.036,.006,x,l.top-.151,start-.105,0xb8c9ca);
  }
  for(let i=0;i<2;i++){
   const y=l.top-.111-i*.016;
   const cable=new THREE.Mesh(splineTube([[cx+.20,y,start-.118],[cx+.14,y,start-.17],[cx-.09,y,start-.14],[cx-.104,y,start+.146]].map(q=>new THREE.Vector3(...q)),12,.006,4),finish(i?0x101317:0xa93236));g.add(cable);
  }
 }else{
  const h=finRear-finTip;
  for(let i=0;i<count;i++)this.fixedBox(g,l.width-.12,h,.012,cx,(finRear+finTip)/2,start+(i+.5)*span/count,passive&&i%4===0?(asus?0x8398a4:0x505555):finColor);
 }
 const shell=0x1c2227,trim=p.fans===2?0x929c9d:0x313a40;
 if(passive){
  if(!asus){
   const labelZ=farBadge?end+.058:start-.058;
   this.fixedBox(g,l.width-.13,finRear-l.bottom,.113,cx,(finRear+l.bottom)/2,labelZ,0x191c20);
   this.text(g,'msi',l.width-.34,.091,cx,l.bottom-.004,labelZ,[Math.PI/2,0,0],'#eef4f7');
  }else{
   for(let i=0;i<5;i++)this.fixedBox(g,.012,.014,span,cx+(i-2)*.103,l.bottom+.014,start+span/2,0x8c979e);
   for(const x of [cx-.244,cx+.244])this.fixedBox(g,.018,.015,span,x,l.bottom+.015,start+span/2,0x8a9da8);
  }
  for(const x of [cx-.125,cx+.066]){
   this.fixedBox(g,.094,.035,.086,x,l.top-.086,start-.182,0x161b1f);
   for(const sign of [-1,1])this.fixedBox(g,.107,.016,.009,x,l.top-.089,start-.182+sign*.046,0x9ca295);
  }
 }else if(!afox){
  const outerFront=single?start+.041:low?start-.045:l.rear+.125;
  for(const x of [-.728,l.edgeX-.02])this.fixedBox(g,.04,fanDepth,end-outerFront,x,fanY,(end+outerFront)/2,shell);
  for(const zz of [outerFront+.014,end-.014])this.fixedBox(g,l.width-.132,fanDepth,.029,inletX,fanY,zz,trim);
  fanCover(g,inletX,l.bottom+.093,outerFront,end,l.width-.062,fans,shell);
  if(aero||slim){
   const zone=(fans[0].z-fanSize*.48+outerFront)/2;
   this.text(g,aero?'AERO':'msi',aero?.20:.25,.064,inletX,l.bottom-.003,zone,[Math.PI/2,0,Math.PI/2],'#eff2f5');
   if(aero){
    const slash=this.box(g,.037,.005,.397,inletX+.234,l.bottom-.001,zone+.014,0xd1d4d7);
    slash.rotation.y=-.37;
   }else for(let i=0;i<5;i++)this.fixedBox(g,.011,.003,.314,inletX-.216+i*.015,l.bottom-.001,zone,0x39464d);
  }
 }
 for(const {z:fz,size} of fans){
  const motor=this.fan(g,size,inletX,fanY,fz,[Math.PI/2,0,0],'gpu',false,{depth:fanDepth,housing:afox?finColor:shell,blades:afox?0x28272a:0x303a3e});
  if(!afox&&!single)intakeTrim(g,{z:fz,size},inletX,l.bottom+.0005,p,true);
  if(!afox&&!single)for(const side of [-1,1]){const bar=this.box(g,.043,.007,size*.70,inletX+side*(l.width/2-.089),l.bottom+.002,fz,trim);bar.rotation.y=side*.09;}
  const face=fanY-motor.children.find(c=>c.userData.animated).position.z-.059;
  if(afox)this.cylinder(g,size*.108,.004,cx,face,fz,0xdadbdb);
  this.text(g,p.manufacturer||'MSI',size*.182,.038,inletX,face-.003,fz,[Math.PI/2,0,0],afox?'#27292b':'#aab3b5');
 }
 this.label(g,p,Math.min(.55,len-.2),.204,cx+.042,l.top-.039,l.rear+.45,[-Math.PI/2,0,Math.PI/2],true);
 if(!passive&&!afox)this.text(g,p.short.toUpperCase(),len*.64,.049,l.edgeX+.002,fanY,z,[0,Math.PI/2,0],'#8d989b');
 const h=gpuSlots(p)*SLOT_PITCH;
 this.fixedBox(g,1.394,h,.035,-.105,BRACKET_TOP-h/2,-2.145,0x606a6b);
 addCardMounts.call(this,g,l);addVideoPorts.call(this,g,p,l.top);
 for(const x of [-.748,.535])this.screw(g,x,l.top+.017,-2.17,'z',.024);
 return g;
}
