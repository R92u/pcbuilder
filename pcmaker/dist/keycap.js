import * as THREE from './vendor/three.module.js';

// A shared, chamfered key profile. Keep the cap face level for legends and prints.
export function keyRim(size,cut){
 const a=size-cut;
 return [[size,a],[a,size],[-a,size],[-size,a],[-size,-a],[-a,-size],[a,-size],[size,-a]];
}
export function keycapGeometry(low=false){
 const pos=[],norm=[],indices=[];
 const rings=[[.494,0,.019],[.5,.075,.019],[low?.484:.463,low?.83:.917,.021],[low?.458:.443,1,.022]];
 rings.forEach(([size,y,cut],j)=>{
  const rim=keyRim(size,cut);
  rim.forEach(([x,z],i)=>{
   pos.push(x,y,z);
   const v=j===3?new THREE.Vector3(x*.085,1,z*.085):j===0?
    new THREE.Vector3(0,-1,0):new THREE.Vector3(Math.sign(x)*(Math.abs(x)===size?1:.13),j===2?.11:.026,Math.sign(z)*(Math.abs(z)===size?1:.13));
   v.normalize().toArray(norm,norm.length);
   if(j===0)return;
   const a=(j-1)*8+i,b=(j-1)*8+(i+1)%8;
   indices.push(a,a+8,b,b,a+8,b+8);
  });
 });
 for(let i=1;i<7;i++)indices.push(24,25+i,24+i,0,i,i+1);
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
 geo.setIndex(indices);return geo;
}

export function homingBars(group,layout,transforms){
 const marks=layout.flatMap((k,i)=>['F','J'].includes(k.legend)||k.legend==='5'&&k.x>0&&k.z>-.12?[i]:[]);
 if(!marks.length)return;
 const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.43}),marks.length);
 const s=new THREE.Matrix4(),v=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3(),c=new THREE.Color();
 const caps=group.getObjectByName('keycaps');
 marks.forEach((index,i)=>{
  const t=transforms[index];
  t.decompose(v,q,scale);v.set(0,1,.36).applyMatrix4(t);
  s.compose(v,q,scale.set(.048,.005,.009));mesh.setMatrixAt(i,s);
  caps.getColorAt(index,c);mesh.setColorAt(i,c.multiplyScalar(.84));
 });
 mesh.name='key-locators';group.add(mesh);
}
