import * as THREE from './vendor/three.module.js';

export function createDeskMat(product,layout,texture=null){
 const {w,d,height}=layout,r=product?.id==='akko-pad-akko-color'?.22:.10;
 const shape=new THREE.Shape();
 shape.moveTo(r,0);shape.lineTo(w-r,0);shape.quadraticCurveTo(w,0,w,r);
 shape.lineTo(w,d-r);shape.quadraticCurveTo(w,d,w-r,d);shape.lineTo(r,d);
 shape.quadraticCurveTo(0,d,0,d-r);shape.lineTo(0,r);shape.quadraticCurveTo(0,0,r,0);
 const group=new THREE.Group();
 const rubber=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:5}),new THREE.MeshStandardMaterial({color:0x20272b,roughness:.96}));
 rubber.geometry.translate(-w/2,-d/2,0);rubber.rotation.x=-Math.PI/2;rubber.receiveShadow=true;group.add(rubber);
 if(product){
  // The fabric is the only top face, including when depth precision is low.
  const normal=rubber.geometry.attributes.normal,indices=[];
  for(let i=0;i<normal.count;i+=3)if(normal.getZ(i)<.5)indices.push(i,i+1,i+2);
  rubber.geometry.clearGroups();rubber.geometry.setIndex(indices);
  const geometry=new THREE.ShapeGeometry(shape,5),pos=geometry.attributes.position,uv=geometry.attributes.uv;
  const trim=product.id==='defender-black-xxl'?[.009,.008,.982,.981]:product.id==='defender-black-one'?[.006,.007,.988,.986]:product.id==='akko-pad-akko-color'?[.024,.048,.946,.938]:product.id.startsWith('akko-pad-')?[.009,.016,.982,.968]:[0,0,1,1];
  for(let i=0;i<pos.count;i++)uv.setXY(i,trim[0]+pos.getX(i)/w*trim[2],trim[1]+pos.getY(i)/d*trim[3]);
  geometry.translate(-w/2,-d/2,0);
  const fabric=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xffffff,map:texture,roughness:.94}));
  fabric.rotation.x=-Math.PI/2;fabric.position.y=height;fabric.receiveShadow=true;group.add(fabric);group.userData.productId=product.id;
 }
 return group;
}
