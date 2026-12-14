import {BoxGeometry,Color,InstancedMesh,Matrix4,MeshStandardMaterial,Quaternion,Vector3} from './vendor/three.module.js';
import {cableCombs} from './cable-geometry.js';

const xAxis=new Vector3(1,0,0),yAxis=new Vector3(0,1,0),zAxis=new Vector3(0,0,1);
export function plugRotation(id,axis){
 const q=new Quaternion(),vertical=axis==='y'||axis==='-y';
 if(vertical)q.setFromAxisAngle(zAxis,(axis==='-y'?-1:1)*Math.PI/2);
 if(axis==='z')q.setFromAxisAngle(yAxis,-Math.PI/2);
 if(vertical||axis==='x'||id.startsWith('eps'))q.multiply(new Quaternion().setFromAxisAngle(xAxis,Math.PI/2));
 return q;
}

function plugParts({id,strands}){
 const pcie=id.startsWith('gpu'),eps=id.startsWith('eps'),sata=id.startsWith('sata');
 const wide=id==='atx'||pcie||eps,small=/Fan|pump/.test(id);
 const w=({atx:.472,usb3:.223,usbC:.157,sataData:.138,sataPower:.203})[id]||
  (pcie?.195:eps?strands*.019+.034:small?.114:.14);
 const h=sata?.053:small?.048:wide?.112:.078;
 const x=sata?.003:.026,length=small?.069:.082;
 const blocks=[
  [length,w,h,x+length/2,0,0,0x242c30],
  [.021,w*.90,h*.84,x+length+.01,0,0,0x161b1f]
 ];
 if(wide)blocks.push([.112,.046,.018,x+.041,0,h/2+.009,0x414a50],[.028,.046,.012,x-.001,0,h/2+.024,0x515b61]);
 if(sata)blocks.push([.036,w*.43,.007,.039,w*.152,h/2+.002,0x6a7479]);
 return blocks;
}

// Keep sockets and the free end identical, including the fastening tab.
export function plugSet(cables,targets){
 const blocks=[];
 for(const cable of cables){
  const id=cable.id,port=targets?.[id];
  const pose=port?new Matrix4().makeRotationFromQuaternion(plugRotation(id,port.axis)).setPosition(...port.position):null;
  for(const [w,h,d,x,y,z,color] of plugParts(cable)){
   const matrix=new Matrix4().makeScale(w,h,d).setPosition(x,y,z);
   if(pose)matrix.premultiply(pose);
   blocks.push({id,matrix,color});
  }
  if(port&&(id==='atx'||id.startsWith('eps')||id.startsWith('gpu')))for(const run of cableCombs(cable)){
   const rotation=new Quaternion().setFromUnitVectors(yAxis,run.axis);
   const matrix=new Matrix4().compose(run.center,rotation,new Vector3(.044,run.width+.012,.040));
   blocks.push({id,matrix,color:0x424e53});
  }
 }
 const batch=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial({roughness:.5,metalness:.4}),blocks.length);
 batch.name='cable-heads';batch.castShadow=batch.receiveShadow=true;
 const color=new Color();
 let hidden;
 batch.hidePlug=id=>{
  if(hidden===id)return;
  hidden=id;
  let i=0;
  for(const item of blocks){
   if(item.id===id)continue;
   batch.setMatrixAt(i,item.matrix);batch.setColorAt(i++,color.setHex(item.color));
  }
  batch.count=i;batch.instanceMatrix.needsUpdate=true;
  if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
 };
 batch.hidePlug(null);
 batch.computeBoundingSphere();
 return batch;
}
