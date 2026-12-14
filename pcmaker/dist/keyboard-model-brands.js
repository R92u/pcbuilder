import * as THREE from './vendor/three.module.js';
import {keycapGeometry,homingBars} from './keycap.js';
export {keycapGeometry};
import {keyboardLayout,keyboardDeck,restDepth} from './keyboard-layout.js';
import {createLunacyKeyboard} from './keyboard-lunacy.js';

export function keyboardProfile(p){
 const light=p.colors.includes('white')&&!p.colors.includes('black');
 return {w:p.dimensions[0]/100,d:p.dimensions[1]/100,h:p.dimensions[2]/100,low:!!p.lowProfile||p.id.startsWith('anubis'),wrist:p.id==='shiva'||!!p.wristRest,knob:!!p.knob,rgb:p.rgb!==false,
  rest:restDepth(p),body:light?'#cdd0ce':'#171b1e',keys:light?'#d4d6d2':'#202429',modifiers:light?'#a7a8a3':'#1b2025',...p.appearance};
}
export function keycapColor(p,k,s=keyboardProfile(p)){
 const l=k.legend;
 if(p.id==='aula-au75-white')return l==='Esc'?'#30343b':l==='Space'?'#565263':l==='Enter'||'←→↑↓'.includes(l)?'#483a4f':'#e3e1e6';
 if(p.id==='aula-f87-6978080502353'){
  const c=Math.round(67+116*(k.x/s.w+.5));
  return 'rgb('+c+','+(c+3)+','+(c+9)+')';
 }
 if(p.id==='akko-5075b-plus'&&/^F[5-8]$/.test(l))return '#1e2125';
 if(p.accentKeys?.[l])return p.accentKeys[l];
 if(p.id==='akko-tokyo-r2-3108')return k.modifier&&l!=='Space'||l==='Esc'||/^F[5-8]$/.test(l)||['Prt','Scr','Pause','Ins','Del','End','PgUp','PgDn','Home','←','→','↓','↑'].includes(l)?'#efabbf':'#faf0ee';
 if(p.id==='fizz')return l==='Esc'||l==='Space'?'#d7b700':k.modifier||['5','6','7','8','9'].includes(l)?'#a8a69b':'#d8dad4';
 if(p.id==='fizz-white-gray')return k.modifier&&l!=='Space'||l==='\\'?'#dedfdc':'#525b67';
 if(p.id==='ryze')return l==='Esc'||l==='Space'?'#df592f':k.modifier||['5','6','7','8','9'].includes(l)?'#1e252d':'#dadbd6';
 if(p.id==='whisper')return l==='Esc'||l==='Space'?'#c26256':k.modifier&&l!=='Enter'||l==='\\'||/^F[5-8]$/.test(l)||['■','◀','▶','♪'].includes(l)?'#253b4b':'#dde0df';
 if(p.id==='uranus-pro-82')return l==='Esc'||l==='Space'||l==='Enter'||l==='Back'||['←','↓','→','↑'].includes(l)?'#b0d4e4':k.modifier||/^F[5-8]$/.test(l)?'#22282b':'#dfe2de';
 return k.modifier?s.modifiers:s.keys;
}
export function sanitizeKeyboardLighting(v){return {mode:['photo','color','rainbow','off'].includes(v?.mode)?v.mode:'photo',color:/^#[\da-f]{6}$/i.test(v?.color)?v.color:'#e4edff'};}
export function keyboardLightColor(p,k,time=0,settings={mode:'photo',color:'#e4edff'},c=new THREE.Color(),s=keyboardProfile(p)){
 if(p.lightingType==='fixed')return c.set(p.lightingColor||'#e4edff');
 if(settings.mode==='color')return c.set(settings.color);
 if(settings.mode==='rainbow')return c.setHSL(((k.x/s.w+.5)*.75+time/7000)%1,.85,.54);
 if(p.id==='fizz')return c.set('#ffb99d');
 const x=k.x/s.w+.5,z=k.z/s.d+.5;
 if(p.lightingZones===3)return c.setHSL([.97,.12,.64][Math.min(2,Math.floor(x*3))],.78,.55);
 if(p.name.includes('Ornata V3 X'))return c.set('#66eb50');
 const phase=p.id==='aula-f87-6978080502353'?.62-x*.65:p.brand==='Razer'?.86+x*.54:p.id==='shiva'?.80+x*.55:p.id==='ryze'?.98-x*.43:p.id==='fizz-white-gray'||p.id==='lakshmi'?[0,.62,.03,.36,.16][k.row]:.55+x*.8+z*.3;
 return c.setHSL((phase%1+1)%1,.72,.57);
}
function mat(color){return new THREE.MeshStandardMaterial({color,roughness:.56,metalness:.05});}
function outline(w,d,r){const s=new THREE.Shape(),x=-w/2,z=-d/2;s.moveTo(x+r,z);s.lineTo(x+w-r,z);s.quadraticCurveTo(x+w,z,x+w,z+r);s.lineTo(x+w,z+d-r);s.quadraticCurveTo(x+w,z+d,x+w-r,z+d);s.lineTo(x+r,z+d);s.quadraticCurveTo(x,z+d,x,z+d-r);s.lineTo(x,z+r);s.quadraticCurveTo(x,z,x+r,z);return s;}
function slab(g,w,d,h,y,color,r=.025,z=0){
 const bevel=Math.min(.006,h*.32,w*.2,d*.2);
 const geo=new THREE.ExtrudeGeometry(outline(w-2*bevel,d-2*bevel,Math.min(r,Math.min(w,d)/2-bevel)),{depth:h-2*bevel,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:3});geo.rotateX(-Math.PI/2);geo.translate(0,y+bevel,z);
 const mesh=new THREE.Mesh(geo,mat(color));mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);return mesh;
}
const ru=Object.fromEntries([..."QWERTYUIOP[]ASDFGHJKL;'ZXCVBNM,./"].map((l,i)=>[l,[...'ЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ.'][i]]));
function addDeckControls(g,p,s,y,layout){
 const {w,d}=s,{media,roller,controls,macroStrip}=keyboardDeck(p);
 const dark=mat('#111418'),chrome=mat('#60666b'),back=-d/2;
 if(roller){
  const x=w/2-.393,z=back+(controls?.098:.067);
  const bezel=new THREE.Mesh(new THREE.BoxGeometry(.534,.038,.126),dark);
  bezel.position.set(x,y+.017,z);g.add(bezel);
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(.051,.051,.445,18),chrome);
  drum.name='media-scroll';drum.rotation.z=Math.PI/2;drum.position.set(x,y+.044,z);g.add(drum);
  const knurl=new THREE.InstancedMesh(new THREE.BoxGeometry(.006,.008,.075),dark,18);
  for(let i=0;i<18;i++)knurl.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x+(i-8.5)*.024,y+.093,z));
  knurl.name='roller-grooves';g.add(knurl);
 }
 if(controls){
  const locations=media?[-.353,-.307,-.261,-.215,.137,.183,.229,.275]:[-.34,-.29,-.24];
  const buttons=new THREE.InstancedMesh(new THREE.CylinderGeometry(.062,.065,.044,16),dark,locations.length);
  const marks=new THREE.InstancedMesh(new THREE.BoxGeometry(.046,.004,.012),chrome,locations.length);
  for(let i=0;i<locations.length;i++){
   const x=w*locations[i],z=back+.117;
   buttons.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y+.022,z));
   marks.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y+.045,z));
  }
  buttons.name='media-buttons';g.add(buttons,marks);
 }
 if(macroStrip){
  const column=new THREE.InstancedMesh(keycapGeometry(true),dark,5),t=new THREE.Object3D();
  for(let i=0;i<5;i++){
   const k=layout.find(key=>key.row===i&&key.z>back+.40);
   t.position.set(-w/2+.159,y+.004,k.z);t.scale.set(.166,s.h-y-.016,k.d);
   t.updateMatrix();column.setMatrixAt(i,t.matrix);
  }
  column.name='macro-column';g.add(column);
 }
 if(p.keys>=87){
  const leds=new THREE.InstancedMesh(new THREE.BoxGeometry(.025,.01,.014),mat('#fff'),3);
  const x=(controls?0:.275)*w,z=back+(controls?.105:.043);
  for(let i=0;i<3;i++){
   leds.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x+i*.067,y+.006,z));
   leds.setColorAt(i,new THREE.Color(i===0?'#c3c0a3':'#586066'));
  }
  leds.name='lock-indicators';g.add(leds);
 }
}
function addRest(g,s){
 const {w,d,rest,low}=s,h=low?.139:.186,z=(d+rest)/2;
 const base=slab(g,w-.012,rest-.01,.036,0,'#121518',.055,z);base.name='rest-base';
 const pad=slab(g,w-.031,rest-.034,h-.033,.033,low?'#191e2a':'#1e2025',.06,z);
 pad.name='detachable-wrist-rest';
 const geo=pad.geometry,pos=geo.attributes.position;
 for(let i=0;i<pos.count;i++){
  const t=(pos.getZ(i)-z)/rest+.5;
  pos.setY(i,.033+(pos.getY(i)-.033)*(1-.42*t*t-.07*Math.pow(pos.getX(i)*2/w,8)));
 }
 geo.computeVertexNormals();
 const lip=new THREE.Mesh(new THREE.BoxGeometry(w-.23,.036,.048),mat('#181c21'));
 lip.position.set(0,.044,d/2+.003);lip.name='magnetic-strip';g.add(lip);
 if(!low){
  const pos=[];
  for(const sign of [-1,1])for(let i=0;i<74;i++)for(const j of [i,i+.65]){
   const x=(j/74-.5)*(w-.214),v=sign*(rest/2-.078);
   const t=v/rest+.5;pos.push(x,.037+(h-.033)*(1-.42*t*t-.07*Math.pow(2*x/w,8)),z+v);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const stitches=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:'#52565a'}));stitches.name='wrist-rest-stitches';g.add(stitches);
 }
}
function legendAtlas(layout,p){
 const c=document.createElement('canvas');c.width=12*52;c.height=10*40;
 const ctx=c.getContext('2d'),symbols={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')','-':'_','=':'+'};
 ctx.fillStyle='#fff';ctx.textBaseline='middle';
 layout.forEach((k,i)=>{
  const x=i%12*52,y=Math.floor(i/12)*40,l=k.legend,isLetter=l.length===1;
  const russian=p.legendLanguage!=='en'&&ru[l],sub=russian||(k.row===0&&symbols[l]);
  ctx.textAlign=sub?'left':'center';ctx.font=(isLetter?'600 18':'500 14')+'px Arial';
  ctx.fillText(l==='Space'?'—':l==='Back'?'←':l,sub?x+5:x+26,sub?y+13:y+19,48);
  if(sub){ctx.font='500 14px Arial';ctx.textAlign='right';ctx.fillText(sub,x+47,y+27);}
 });
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
export function createKeyboardModel(p,{withTexture=true,onLoad}={}){
 if(p.keyboardFamily==='lunacy-moonlight')return createLunacyKeyboard(p,{withTexture,onLoad},{slab,mat,keyboardLayout,keyboardLightColor,sanitizeKeyboardLighting});
 const g=new THREE.Group(),s=keyboardProfile(p),{w,d,h}=s,layout=keyboardLayout(p),deckY=h*(s.low?.51:.43),rise=Math.min(.018,h*.088);
 const lift=k=>rise+(.5-k.z/d)*h*(s.low?.038:.103);
 const capH=h-deckY-Math.max(...layout.map(k=>lift(k)))-.004;
 g.name='keyboard-'+p.id;g.userData.keyboardId=p.id;
 const feetH=.009;
 slab(g,w,s.wrist?d*.72:d,deckY-feetH,feetH,s.body,s.wrist?.025:.021,s.wrist?-d*.14:0);
 const plateD=s.wrist?d*.69:d-.055,plateZ=s.wrist?-d*.145:0;
 slab(g,w-.045,plateD,.018,deckY-.014,s.low?(p.colors.includes('white')?'#bcc3c2':'#30363a'):s.body,.018,plateZ);
 if(s.wrist){
  slab(g,w-.045,d*.282,h*.26,0,'#222628',.04,d*.359);
  if(withTexture){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#222628';ctx.fillRect(0,0,512,128);ctx.fillStyle='#353a3d';for(let y=0;y<128;y+=5)for(let x=(y%10?2:0);x<512;x+=5)ctx.fillRect(x,y,1,1);ctx.fillStyle='#53585a';ctx.font='500 14px Arial';ctx.textAlign='center';ctx.fillText((p.brand||'REDRAGON').toUpperCase(),256,75);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;const surface=new THREE.Mesh(new THREE.PlaneGeometry(w*.90,d*.20),new THREE.MeshStandardMaterial({map,roughness:.85}));surface.rotation.x=-Math.PI/2;surface.position.set(0,h*.26+.007,d*.36);g.add(surface);}
 }

 const capGeo=keycapGeometry(s.low),caps=new THREE.InstancedMesh(capGeo,mat('#ffffff'),layout.length);caps.castShadow=true;caps.receiveShadow=true;caps.name='keycaps';g.add(caps);
 const glowMat=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false});
 // A narrow light well below each key, partially hidden by its opaque skirt.
 const wells=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),glowMat,layout.length);wells.name='key-light-wells';g.add(wells);
 const switches=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat('#394146'),layout.length);switches.name='key-switches';g.add(switches);
 const glyphPos=[],glyphUv=[],glyphColors=[],transforms=[],inks=[],light=new THREE.Color(),base=new THREE.Object3D(),t=new THREE.Object3D(),v=new THREE.Vector3();
 layout.forEach((k,i)=>{
  const row=k.z<-d*.32?0:k.row;
  const tilt=s.low?0:[-.055,-.032,0,.025,.048][row],keyH=k.d<.11?capH*.52:capH*(1-(s.low?0:[0,.032,.05,.033,.01][row])),y=deckY+lift(k);
  t.position.set(k.x,y,k.z);t.rotation.set(tilt,0,0);t.scale.set(k.w,keyH,k.d);t.updateMatrix();caps.setMatrixAt(i,t.matrix);const color=new THREE.Color(keycapColor(p,k,s));caps.setColorAt(i,color);inks.push(new THREE.Color(color.getHSL({}).l>.4?'#454e54':p.id==='akko-3068b-plus'?'#e1c170':'#ced6d8'));transforms.push(t.matrix.clone());
  // Keep the whole light well below the skirt, so no strips pierce key faces.
  const well=k.photoW?.006:.014;
  base.position.set(k.x,y-.005,k.z);base.scale.set(k.w+well,.011,k.d+well);base.updateMatrix();wells.setMatrixAt(i,base.matrix);base.position.y=(deckY+y)/2;base.scale.set(k.w*.44,y-deckY+.002,k.d*.46);base.updateMatrix();switches.setMatrixAt(i,base.matrix);
  const gw=k.photoW?.823:Math.min(.83,.19/k.w),gd=k.photoD?.823:Math.min(.765,.13/k.d);
  for(const [x,z,u,vv] of [[-gw/2,-gd/2,0,1],[-gw/2,gd/2,0,0],[gw/2,-gd/2,1,1],[-gw/2,gd/2,0,0],[gw/2,gd/2,1,0],[gw/2,-gd/2,1,1]]){
   v.set(x,1.003,z).applyMatrix4(t.matrix);glyphPos.push(v.x,v.y,v.z);if(k.photoW)glyphUv.push(k.photoX+(u-.5)*k.photoW,1-k.photoY+(vv-.5)*k.photoD);
   else glyphUv.push((i%12+u)/12,(9-Math.floor(i/12)+vv)/10);glyphColors.push(1,1,1);
  }
 });
 const printed=!!layout[0].photoW;
 const atlas=!withTexture?null:printed?new THREE.TextureLoader().load(new URL('./assets/peripherals/'+p.id+'.webp',import.meta.url).href,onLoad):legendAtlas(layout,p);
 if(atlas&&printed){atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=4;}
 const glyphGeo=new THREE.BufferGeometry();glyphGeo.setAttribute('position',new THREE.Float32BufferAttribute(glyphPos,3));glyphGeo.setAttribute('uv',new THREE.Float32BufferAttribute(glyphUv,2));glyphGeo.setAttribute('color',new THREE.Float32BufferAttribute(glyphColors,3));glyphGeo.computeVertexNormals();
 const glyphMat=new THREE.MeshBasicMaterial({map:atlas,transparent:true,depthWrite:false,vertexColors:true,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 const glyphs=new THREE.Mesh(glyphGeo,glyphMat);glyphs.name='key-legends';glyphs.visible=withTexture;g.add(glyphs);
 homingBars(g,layout,transforms);
 // Slim feet, USB socket and status lamps remain inside the real dimensions.
 const feet=new THREE.InstancedMesh(new THREE.BoxGeometry(.18,.011,.11),mat('#101417'),4);
 for(let i=0;i<4;i++)feet.setMatrixAt(i,new THREE.Matrix4().makeTranslation((i%2?1:-1)*w*.36,.0055,d*(i>1?(s.wrist?.13:.32):-.32)));
 feet.name='rubber-feet';g.add(feet);
 const left=['fizz','fizz-white-gray','ryze','lakshmi'].includes(p.id);
 const portX=p.id==='uranus-pro-82'?-.411:p.id.includes('g915-x-mechanical')?.17:
  p.id==='logitech-k120'?-.25:/DeathStalker|BlackWidow V4 RZ/.test(p.name)?-.334:0;
 const usb=new THREE.Mesh(new THREE.BoxGeometry(.115,.046,.016),mat('#0b1014'));usb.name='keyboard-port';
 usb.position.set(left?-w/2-.002:w*portX,deckY*.614,left?-d*.321:-d/2-.003);
 if(left)usb.rotation.y=Math.PI/2;
 const contact=new THREE.Mesh(new THREE.BoxGeometry(.078,.007,.004),mat('#727779'));
 contact.position.z=-.008;usb.add(contact);g.add(usb);
 g.userData.cableSide=left?'left':'back';
 g.userData.cableStart=usb.position.clone().add(left?new THREE.Vector3(-.007,0,0):new THREE.Vector3(0,0,-.007)).toArray();
 if(s.knob){const knob=new THREE.Mesh(new THREE.CylinderGeometry(.10,.105,.086,32),mat(p.id==='aula-au75-white'?'#cecdd3':'#31383b'));knob.name='volume-roller';knob.position.set(w*.449,deckY+.045,-d*.352);g.add(knob);const top=new THREE.Mesh(new THREE.CylinderGeometry(.087,.087,.006,32),mat(p.id==='aula-au75-white'?'#ecebf0':'#40484b'));top.position.copy(knob.position);top.position.y+=.045;g.add(top);}
 addDeckControls(g,p,s,deckY,layout);
 if(s.rest)addRest(g,s);
 g.userData.keyLayout=layout;g.userData.keyTransforms=transforms;
 g.userData.updateLighting=(settings,time=0)=>{
  const off=!s.rgb||settings.mode==='off';wells.visible=!off;
  const colors=glyphGeo.attributes.color,lit=!off&&p.shineThrough!==false;
  for(let i=0;i<layout.length;i++){
   if(!off)wells.setColorAt(i,keyboardLightColor(p,layout[i],time,settings,light,s));
   if(printed||!lit&&g.userData.inkOnly)continue;
   const c=lit?light:inks[i];
   for(let j=0;j<6;j++)colors.setXYZ(i*6+j,c.r,c.g,c.b);
  }
  if(!off)wells.instanceColor.needsUpdate=true;
  if(lit||!g.userData.inkOnly)colors.needsUpdate=true;
  g.userData.inkOnly=!lit;
 };
 g.userData.updateLighting(sanitizeKeyboardLighting());return g;
}
