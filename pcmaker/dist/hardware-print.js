import {Mesh,MeshStandardMaterial,DoubleSide} from 'three';
import {printTexture,printedPlane} from './surface-details.js';

function polygon(c,color,points){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 c.closePath();c.fillStyle=color;c.fill();
}
function text(c,value,x,y,size,ink,width=455,family='Arial'){
 c.fillStyle=ink;c.font='bold '+size+'px '+family;c.fillText(value,x,y,width);
}
function barcode(c,x,y,width,height,ink){
 c.fillStyle=ink;
 for(let i=0;i<85;i++)if((i*7+i%3)%5>1)c.fillRect(x+i*width/85,y,(1+i%2)*width/242,height);
}

export function paintLabel(c,p,light,tone){
 const id=p.id,ink=light?'#222b2e':'#d6dddd',brand=(p.manufacturer||p.brand||p.name.split(' ')[0]).toUpperCase();
 c.fillStyle=tone??(light?'#e1e4e6':'#17191c');c.fillRect(0,0,512,256);
 if(p.watts){
  const msi=brand==='MSI',primary=msi?p.id==='ai1300p'?'#d4b377':'#bac2c8':brand==='EXEGATE'?'#e8c052':'#34cfbf';
  c.fillStyle='#111518';c.fillRect(0,0,512,256);
  if(msi){
   const series=p.name.split(' ')[1];
   for(let i=0;i<8;i++)polygon(c,i%2?'#414a50':'#252c31',[[258+i*28,0],[270+i*28,0],[456+i*28,256],[444+i*28,256]]);
   polygon(c,primary,[[0,0],[138,0],[84,256],[0,256]]);
   polygon(c,'#22272a',[[0,29],[122,29],[82,218],[0,218]]);
   text(c,'msi',12,133,44,primary,76);
   text(c,series,152,82,42,primary,103);
   text(c,p.id.toUpperCase(),143,165,72,'#e5e9ec',333);
   text(c,p.name.includes('PCIE5')?'PCIE 5.0':p.watts+' W',150,217,25,primary,187);
  }else{
   const deep=brand==='DEEPCOOL';
   for(let i=0;i<6;i++)polygon(c,'#243138',[[300+i*45,256],[315+i*45,256],[435+i*45,0],[420+i*45,0]]);
   if(deep){
    polygon(c,primary,[[22,27],[52,27],[52,10],[63,10],[63,27],[84,27],[84,38],[63,38],[63,59],[52,59],[52,38],[33,38],[33,55],[22,55]]);
   }
   text(c,brand,deep?100:23,50,27,'#c7cccd');
   text(c,p.name.split(' ')[1],20,162,94,'#e1e6e5',360);
   text(c,p.watts+' W',376,162,37,primary,120);
   c.fillStyle=primary;c.fillRect(24,198,168,4);
   text(c,p.certification||p.efficiency||p.form,208,211,22,'#acb8bb',275);
  }
  return;
 }
 if(p.sata){
  if(id.startsWith('netac')){
   polygon(c,'#122c6e',[[0,0],[512,256],[0,256]]);
   polygon(c,'#ffffff',[[0,34],[42,60],[102,216],[0,188]]);
   text(c,'Netac',48,53,43,'#fff');text(c,'SA500',216,187,86,'#fff',268);
  }else{
   text(c,'CBR',25,78,77,'#164e8a');text(c,p.sku,25,141,32,ink);
   text(c,p.capacity+' GB  /  SATA',25,185,26,ink);barcode(c,25,198,367,32,ink);
  }
  return;
 }
 if(p.interface?.includes('NVMe')){
  const line=(id.match(/^(980|990|kc3000|nv2|nv3)|nv[237]000|snv3|sleg-\d+|aleg-\d+|p400|gammixs\d+/i)?.[0]||'').toUpperCase();
  const cap=p.capacity+' GB';
  if(/^(980|990)|mz-v9|^sn850/.test(id)){
   const wd=id.startsWith('sn');
   text(c,wd?'WD_BLACK':'SAMSUNG',20,49,32,ink);
   const name=wd?'SN850X':id.startsWith('980')?'980':/mz-v9/.test(id)?'990 EVO':'990';
   text(c,name,18,151,87,'#e0e1e6',wd?345:235);
   if(name==='990'||wd||/EVO/.test(name))text(c,wd?'NVMe':name==='990'?'PRO':'PLUS',wd?378:269,150,55,'#d75650',wd?116:166);
   text(c,cap,22,222,38,ink,192);barcode(c,245,188,234,32,ink);
  }else if(line==='KC3000'||/sfyr2s/.test(id)){
   c.strokeStyle='#bdc5c8';c.lineWidth=3;
   for(let n=0;n<6;n++){const h=221-11*n;c.beginPath();c.moveTo(20,h);c.lineTo(287-5*n,h);c.lineTo(344-5*n,h-68);c.lineTo(489,h-68);c.stroke();}
   text(c,'Kingston',22,48,32,ink);text(c,line||'FURY',18,130,68,ink,256);
   text(c,cap,341,59,25,'#d9dbde',150);
  }else if(/^(NV[23]|SNV3)$/.test(line)){
   text(c,'Kingston',21,49,37,'#1c2a42');text(c,line.replace(/^S/,''),22,156,98,'#1c2a42',178);
   text(c,cap,204,147,51,'#1a2636',264);barcode(c,26,189,264,31,'#151c24');text(c,'NVMe',361,223,31,'#40568a');
  }else if(/agammixs60|smar-980|sleg-|aleg-/.test(id)){
   const gold=/-900|980b/.test(id);
   for(let n=0;n<7;n++)polygon(c,light?'#bcc2c4':'#363833',[[n*54,0],[n*54+7,0],[n*54+165,256],[n*54+158,256]]);
   const mark=/smar|gammix/.test(id)?'XPG':'ADATA';
   text(c,mark,22,93,64,gold?'#c8af78':ink,237);
   const name=line.startsWith('GAMMIX')?'S60':line?line.slice(1).replace('-','END ')+(id.includes('-900p')?' PRO':''):'MARS 980';
   text(c,name,175,215,48,gold?'#d5bb86':ink,307);
  }else if(/hsa4300|nt01nv|^ssd-ap|s320|p400|vp4300/.test(id)){
   const gold=id.includes('hsa4300'),accent=gold?'#bfa164':id.includes('nv3000')?'#3496ce':id.includes('p400')?'#f5f5f6':id.includes('ssd-ap')?'#4aab63':'#b93741';
   polygon(c,accent,[[276,256],[465,0],[512,0],[512,256]]);
   polygon(c,light?'#c9cbce':'#2b363c',[[240,256],[423,0],[442,0],[258,256]]);
   text(c,brand,21,76,45,ink,270);
   text(c,(gold?'HSA4300':line||p.sku||brand),22,173,50,ink,251);
   text(c,cap,350,230,33,gold||id.includes('p400')?'#151f24':'#fafafa',150);
  }else{
   text(c,brand,20,45,28,ink);text(c,p.short,20,109,47,ink);
   text(c,p.sku||'NVMe',22,151,22,ink);barcode(c,22,175,236,48,ink);text(c,cap,292,211,38,ink,193);
  }
  return;
 }
 c.strokeStyle=light?'#7b817e':'#3b4443';c.strokeRect(5,5,502,246);
 text(c,brand,24,45,26,ink);text(c,p.short,24,99,33,ink);
 text(c,(p.sku||p.socket||p.memory||p.interface||p.form||'').slice(0,36),24,135,18,ink,458,'monospace');
 text(c,(p.certification||p.efficiency||p.form||p.memory||p.brand||'').slice(0,30),24,229,15,ink);
 barcode(c,25,165,255,33,ink);
}

function decal(group,id,w,h,x,y,z,rotation,paint){
 const width=512,rows=Math.round(width*h/w);
 const texture=printTexture(group,id,rows,c=>{c.save();c.scale(1,rows/256);paint(c);c.restore();});
 const mesh=new Mesh(printedPlane(w,h),new MeshStandardMaterial({map:texture,transparent:true,roughness:.64,metalness:.2,depthWrite:false,polygonOffset:true,polygonOffsetFactor:.6,polygonOffsetUnits:-1,side:DoubleSide}));
 mesh.userData.marking=id;mesh.position.set(x,y,z);mesh.rotation.set(...rotation);group.add(mesh);
}

export function processorEtch(g,p,position){
 const [x,y,z]=position;
 decal(g,'lid-'+p.id,.305,.293,x+.001,y,z,[0,Math.PI/2,0],c=>{
  const ink='#28333a',intel=p.brand==='Intel';
  const logo=intel?'intel':/Athlon/.test(p.short)?'ATHLON':'RYZEN';
  if(!intel)text(c,'AMD',30,64,28,ink);
  text(c,p.short,intel?136:141,intel?43:48,19,ink,304);
  c.save();
  c.translate(21,0);c.scale(1.48,.78);
  text(c,logo,0,180,intel?128:110,'#333d43',317);
  c.restore();
  text(c,p.sku||p.name,31,173,16,ink,332,'monospace');
  text(c,p.socket,31,200,16,ink);
  barcode(c,133,185,235,17,ink);
  for(let i=0;i<13;i++)for(let j=0;j<13;j++){
   if(!i||j===12||(i*7+j*j+p.id.length)%5<2)c.fillRect(400+5*i,163+2.6*j,4.8,2.4);
  }
 });
}

export function dimmPrint(g,p,inkX,z,height,style){
 const {type,ink,base}=style;
 decal(g,'ram-'+p.id,1.251,height-.129,inkX,3.43,z,[0,0,-Math.PI/2],c=>{
  if(type==='fury'){
   const silver=base===0x979e9f;
   const dark=silver?'#1e2324':'#313639';
   polygon(c,dark,[[0,14],[175,14],[198,58],[349,58],[372,14],[512,14],[512,42],[378,42],[350,89],[187,89],[165,42],[0,42]]);
   polygon(c,dark,[[0,235],[238,235],[185,117],[264,117],[298,161],[397,161],[448,235],[512,235],[512,256],[0,256]]);
   text(c,'Kingston',35,77,32,ink);
   c.save();c.transform(1,0,-.17,1,29,0);text(c,'FURY',18,189,117,ink,162);
   text(c,/Renegade|C16RB/i.test(p.name)?'RENEGADE':'BEAST',338,140,45,ink,142);c.restore();
   text(c,p.memory,425,207,20,ink);
  }else if(type==='xpg'){
   const shade=ink==='#21282d'?'#a7acb3':'#343c42';
   for(let n=0;n<11;n++)polygon(c,shade,[[n*27-24,0],[n*27-19,0],[n*27+112,256],[n*27+107,256]]);
   polygon(c,shade,[[285,0],[419,0],[293,211],[193,211]]);
   c.save();c.transform(1,0,-.14,1,27,0);text(c,'XPG',351,159,86,ink,121);c.restore();
   text(c,p.memory,385,214,21,ink);
  }else if(type==='viper'){
   for(const flip of [true,false]){
    c.save();if(flip){c.translate(512,0);c.scale(-1,1);}
    polygon(c,'#22282d',[[0,0],[110,0],[214,230],[156,230],[82,69],[0,69]]);
    polygon(c,'#8f999f',[[0,154],[73,154],[106,225],[0,225]]);
    if(/PVV/.test(p.sku))polygon(c,'#aa3533',[[0,0],[48,0],[0,155]]);
    c.restore();
   }
   text(c,'VIPER',182,151,62,ink,148);
  }else{
   polygon(c,'#343c42',[[0,0],[95,0],[66,233],[0,233]]);
   text(c,'P',14,158,126,ink,71);
   text(c,'PATRIOT',359,136,35,ink,136);text(c,p.memory,394,181,25,ink,104);
  }
 });
}
