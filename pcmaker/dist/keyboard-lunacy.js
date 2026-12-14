import * as THREE from './vendor/three.module.js';

import {keyRim,keycapGeometry,homingBars} from './keycap.js';

export function createLunacyKeyboard(p,{withTexture,onLoad},{slab,mat,keyboardLayout,keyboardLightColor,sanitizeKeyboardLighting}){
 const g=new THREE.Group(),[w,d,h]=p.dimensions.map(n=>n/100),iskra=p.printStyle==='iskra',layout=keyboardLayout(p),deck=h*.46,capH=h-deck-.022-(.5-Math.min(...layout.map(k=>k.z))/d)*h*.08;
 g.name='keyboard-'+p.id;g.userData.keyboardId=p.id;
 const body=iskra?'#b62230':'#d8dcdd',dark=iskra?'#111217':'#34363a';
 slab(g,w,d,deck,0,body,.045);
 for(let i=0;i<4;i++)slab(g,w+.005,d+.005,.006,.027+i*.026,iskra?'#571b24':'#989fa3',.045);
 slab(g,w-.075,d-.065,.022,deck-.018,dark,.035);
 const caps=new THREE.InstancedMesh(keycapGeometry(),mat('#ffffff'),layout.length);caps.name='keycaps';caps.castShadow=true;caps.receiveShadow=true;g.add(caps);
 const wells=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),layout.length);wells.name='key-light-wells';g.add(wells);
 const switches=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat(dark),layout.length);switches.name='key-switches';g.add(switches);
 const printPos=[],printUV=[],transforms=[],o=new THREE.Object3D(),v=new THREE.Vector3(),rim=keyRim(.441,.022);
 const addPrint=(x,y,z,k,m)=>{v.set(x,y,z).applyMatrix4(m);printPos.push(v.x,v.y,v.z);
  // Long caps have a fixed-size rim in the source photo, not a proportional
  // margin. Fit the whole spacebar/Enter artwork inside the sculpted top.
  const keyUnits=k.photoW*1386/71,extent=.5-.12/keyUnits;
  printUV.push(k.photoX+x/.441*extent*k.photoW,1-k.photoY-z/.441*.395*k.photoD);};
 layout.forEach((k,i)=>{
  const accented=k.modifier||['F5','F6','F7','F8','Prt','Ins','Home','PgUp','Del','End','PgDn','↑','←','↓','→'].includes(k.legend),white=['Esc','Enter','Space'].includes(k.legend);
  const color=iskra?(white?'#dedee0':accented?'#be2535':'#17191c'):'#e1e4e4';
  o.position.set(k.x,deck+.018+(.5-k.z/d)*h*.08,k.z);o.rotation.set((k.row-2)*.015,0,0);o.scale.set(k.w,capH,k.d);o.updateMatrix();caps.setMatrixAt(i,o.matrix);caps.setColorAt(i,new THREE.Color(color));transforms.push(o.matrix.clone());
  for(let j=1;j<rim.length-1;j++){
   for(const at of [0,j+1,j])addPrint(rim[at][0],1.002,rim[at][1],k,o.matrix);
  }
  const rise=o.position.y-deck;
  o.rotation.set(0,0,0);o.position.y=deck+rise/2;o.scale.set(k.w*.41,rise+.002,k.d*.46);o.updateMatrix();switches.setMatrixAt(i,o.matrix);
  o.position.y=deck+rise-.005;o.scale.set(k.w*.98,.011,k.d*.98);o.updateMatrix();wells.setMatrixAt(i,o.matrix);
 });
 homingBars(g,layout,transforms);
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(printPos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(printUV,2));geo.computeVertexNormals();
 const art=withTexture?new THREE.TextureLoader().load(new URL('./assets/peripherals/lunacy-'+(iskra?'iskra':'moonlight')+'-print.webp',import.meta.url).href,onLoad):null;
 if(art){art.colorSpace=THREE.SRGBColorSpace;art.anisotropy=8;}
 const ink=new THREE.MeshStandardMaterial({map:art,color:0xffffff,roughness:.7,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 const print=new THREE.Mesh(geo,ink);print.name='key-printed-artwork';print.visible=withTexture;g.add(print);
 // The deck uses its own atlas with photographed keys removed, so no ghost
 // keys appear beneath raised geometry when the camera moves sideways.
 if(art){const deckArt=new THREE.TextureLoader().load(new URL('./assets/peripherals/lunacy-'+(iskra?'iskra':'moonlight')+'-deck.webp',import.meta.url).href,onLoad);deckArt.colorSpace=THREE.SRGBColorSpace;deckArt.anisotropy=8;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(w-.076,d-.066),new THREE.MeshStandardMaterial({map:deckArt,roughness:.72,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));panel.rotation.x=-Math.PI/2;panel.position.y=deck+.005;
  const uv=panel.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,.038/w+uv.getX(i)*(1-.076/w),.033/d+uv.getY(i)*(1-.066/d));panel.name='printed-deck';g.add(panel);}
 // Round modular volume control occupies the last slot; its module replaces two keys.
 const roller=new THREE.Mesh(new THREE.CylinderGeometry(.085,.088,.097,32),mat(iskra?'#bb2534':'#c8cccf'));
 roller.position.set((1310/1386-.5)*w,deck+.051,(73/538-.5)*d);roller.name='volume-roller';g.add(roller);
 const rollerGeo=new THREE.CircleGeometry(.081,32),ru=rollerGeo.attributes.uv;
 for(let i=0;i<ru.count;i++)ru.setXY(i,1310/1386+(ru.getX(i)-.5)*68/1386,1-73/538+(ru.getY(i)-.5)*68/538);
 const rollerTop=new THREE.Mesh(rollerGeo,ink);rollerTop.rotation.x=-Math.PI/2;rollerTop.position.copy(roller.position);rollerTop.position.y+=.049;rollerTop.visible=withTexture;g.add(rollerTop);
 // Small status indicators to the right of Escape.
 for(let i=0;i<3;i++){const led=new THREE.Mesh(new THREE.BoxGeometry(.075,.009,.012),mat(iskra?'#e4e4e5':'#717b80'));led.position.set((139/1386-.5)*w,deck+.007,(51/538+i*22/538-.5)*d);g.add(led);}
 // Raised manufacturer badge and the rear USB-C / USB-A sockets.
 const badge=slab(g,w*.155,.046,.012,deck,iskra?'#aeb7b7':'#eaeded',.008,-d/2+.019);badge.position.x=-w*.34;badge.name='brand-badge';
 if(art){const face=new THREE.Mesh(new THREE.PlaneGeometry(w*.15,.037),ink);face.rotation.x=-Math.PI/2;face.position.set(-w*.34,deck+.014,-d/2+.019);const uv=face.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,.085+uv.getX(i)*.15,.97+uv.getY(i)*.03);g.add(face);}
 for(const [x,width,name] of [[-w*.34,.09,'usb-c'],[-w*.23,.14,'usb-hub']]){const port=new THREE.Mesh(new THREE.BoxGeometry(width,.035,.012),mat('#101418'));port.position.set(x,deck*.65,-d/2);port.name=name;g.add(port);}
 g.userData.cableStart=[-w*.34,deck*.65,-d/2-.008];
 g.userData.keyLayout=layout;g.userData.keyTransforms=transforms;
 const light=new THREE.Color(),photo=new THREE.Color(iskra?'#ff4b57':'#b9dcff'),profile={w,d};
 g.userData.updateLighting=(settings,time=0)=>{
  wells.visible=settings.mode!=='off';
  if(!wells.visible)return;
  for(let i=0;i<layout.length;i++)wells.setColorAt(i,settings.mode==='photo'?photo:keyboardLightColor(p,layout[i],time,settings,light,profile));
  wells.instanceColor.needsUpdate=true;
 };
 g.userData.updateLighting(sanitizeKeyboardLighting());return g;
}
