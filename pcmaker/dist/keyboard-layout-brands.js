// ANSI key positions in key units, then scaled into the manufacturer's case.
// Compact arrow clusters have their own bottom row; they are not a side column.
// The stated chassis depth excludes the detachable wrist cushion in the retail photos.
export function restDepth(p){
 if(p.category!=='keyboard')return 0;
 if(/^Razer Ornata V3/.test(p.name))return .808;
 if(/^Razer (BlackWidow V4 |Huntsman V2 )/.test(p.name)&&!p.name.includes('V4 X'))return .90;
 if(/^ASUS ROG Strix Scope II X/.test(p.name))return .754;
 return 0;
}
export function keyboardDeck(p){
 const media=/g915-|pro-x-tkl-|g213-/.test(p.id),roller=media&&!p.id.includes('g213')||/BlackWidow|DeathStalker/.test(p.name);
 const controls=media||/g515-|logitech-pro-mechanical|hyperx-alloy-core|corsair-gaming-k55/.test(p.id);
 const pad=controls?.224:roller?.121:p.id==='logitech-k120'?.154:p.format==='75%'?.14:.055;
 return {pad,media,roller,controls,macroStrip:p.id.includes('g915-x-mechanical')};
}

export function keyboardLayout(p){
 const full=p.keys>=100,tkl=p.format==='TKL',compact=['65%','75%'].includes(p.format),fn=full||tkl||p.format==='75%',shiva=p.id==='shiva';
 const letters=s=>[...s].map(l=>[l,1]);
 const rows=[
  [[fn?'`':'Esc',1],...letters('1234567890-='),['Back',2]],
  [['Tab',1.5],...letters('QWERTYUIOP[]'),['\\',1.5]],
  [['Caps',1.75],...letters("ASDFGHJKL;'"),['Enter',2.25]],
  [['Shift',2.25],...letters('ZXCVBNM,./'),['Shift',2.75]],
  [['Ctrl',1.25],['Win',1.25],['Alt',1.25],['Space',6.25],['Alt',1.25],['Fn',1.25],['Menu',1.25],['Ctrl',1.25]]
 ];
 if(compact){
  rows[0].push([p.format==='75%'?'Home':'Del',1]);rows[1].push(['End',1]);rows[2].push(['PgUp',1]);
  rows[3].at(-1)[1]=1.75;rows[3].push(['↑',1],['PgDn',1]);
  rows[4]=[['Ctrl',1.25],['Win',1.25],['Alt',1.25],['Space',6.25],['Alt',1],['Fn',1],['Ctrl',1],['←',1],['↓',1],['→',1]];
  if(p.format==='75%'){rows[4].splice(6,1);rows[4][4][1]=1.5;rows[4][5][1]=1.5;}
 }
 const units=[],start=fn?1.45:0,macro=shiva||p.macroKeys?1.15:0;
 const add=(legend,x,z,w=1,d=1,modifier=false,row=0)=>units.push({legend,x:x+macro,z,w,d,modifier,row});
 rows.forEach((row,r)=>{let x=0;row.forEach(([l,w],i)=>{add(l,x,start+r,w,1,r===4||i===0||w>1||['Del','End','PgUp','PgDn','Home'].includes(l),r);x+=w;});});
 if(fn){add('Esc',0,0);for(let i=0;i<12;i++)add('F'+(i+1),compact?1.2+i:2+i+Math.floor(i/4)*.25,0);if(compact)add('Del',13.45,0);}
 if(full||tkl){
  ['Prt','Scr','Pause'].forEach((l,i)=>add(l,15.5+i,0));
  ['Ins','Home','PgUp','Del','End','PgDn'].forEach((l,i)=>add(l,15.5+i%3,start+Math.floor(i/3)));
  [['↑',16.5,3],['←',15.5,4],['↓',16.5,4],['→',17.5,4]].forEach(([l,x,z])=>add(l,x,start+z));
 }
 if(full){
  [['Num',0,0],['/',1,0],['*',2,0],['−',3,0],['7',0,1],['8',1,1],['9',2,1],['+',3,1],['4',0,2],['5',1,2],['6',2,2],['1',0,3],['2',1,3],['3',2,3],['Ent',3,3],['0',0,4],['.',2,4]].forEach(([l,x,z])=>add(l,19+x,start+z,l==='0'?2:1,['+','Ent'].includes(l)?2:1));
 }
 if(shiva){
  for(let i=0;i<6;i++)units.push({legend:'G'+(i+1),x:0,z:1.1+i*.85,w:.8,d:.65,modifier:true,row:2});
  add('Rec',0,-.85,.85,.45,true);add('Play',4,-.85,1.2,.45,true);
 }else if(full&&p.keys-104-(p.macroKeys||0)===4)for(let i=0;i<4;i++)add(['■','◀','▶','♪'][i],19+i,0,1,.85,true);
 if(p.macroKeys)for(let i=0;i<p.macroKeys;i++)units.push({legend:'G'+(i+1),x:0,z:start+i*5/p.macroKeys,w:.8,d:5/p.macroKeys-.10,modifier:true,row:2});
 if(p.keyboardFamily==='lunacy-moonlight'){
  // Reference coordinates from the manufacturer's orthographic Moonlight photo.
  // Scroll Lock/Pause are replaced by the modular volume knob.
  const [w,d]=p.dimensions.map(n=>n/100);
  for(const k of units)if(/^F\d+$/.test(k.legend))k.x=2+Number(k.legend.slice(1))-1+Math.floor((Number(k.legend.slice(1))-1)/4)*.5;
  return units.filter(k=>!['Scr','Pause'].includes(k.legend)).map(k=>({...k,
   photoX:(37+(k.x+k.w/2)*71)/1386,photoY:(36+(k.z+k.d/2)*71)/538,
   photoW:k.w*71/1386,photoD:k.d*71/538,
   x:((37+(k.x+k.w/2)*71)/1386-.5)*w,z:((36+(k.z+k.d/2)*71)/538-.5)*d,
   w:k.w*71/1386*w-.012,d:k.d*71/538*d-.012}));
 }
 const deck=keyboardDeck(p);
 const extra=p.keys-units.length;
 if(extra>0&&full&&extra<=5)for(let i=0;i<extra;i++)add(['Vol−','Vol+','Mute','Play','Lock'][i],19+i*4/extra,0,Math.min(1,4/extra),.82,true);
 else if(extra>0)for(let i=0;i<extra;i++)add(['Vol−','Vol+','Mute','Play'][i%4],i*1.2,-.8,1,.55,true);
 const [w,d]=p.dimensions.map(n=>n/100),minZ=Math.min(...units.map(k=>k.z)),maxX=Math.max(...units.map(k=>k.x+k.w)),maxZ=Math.max(...units.map(k=>k.z+k.d));
 if(p.id==='akko-tokyo-r2-3108'){
  return units.map(k=>{
   const cx=(9+(k.x+k.w/2)*28.83)/681,cy=(12.7+(k.z+k.d/2)*29.48)/217;
   return {...k,x:(cx-.5)*w,z:(cy-.5)*d,w:k.w*28.83*w/681-.012,d:k.d*29.48*d/217-.012,
    photoX:cx,photoY:cy,photoW:(k.w*28.83-5)/681,photoD:(k.d*29.48-5)/217};
  });
 }
 const padX=shiva?.13:p.id==='logitech-k120'?.117:.065,padZ=deck.pad,depth=shiva||p.wristRest?d*.71-padZ-.05:d-padZ-Math.min(padZ,.117);
 const strip=deck.macroStrip?.238:0;
 return units.map(k=>({...k,x:-w/2+padX+strip+(k.x+k.w/2)*(w-padX*2-strip)/maxX,z:-d/2+padZ+(k.z-minZ+k.d/2)*depth/(maxZ-minZ),w:k.w*(w-padX*2-strip)/maxX-.018,d:k.d*depth/(maxZ-minZ)-.018}));
}
