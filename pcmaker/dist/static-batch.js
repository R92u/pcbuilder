import {Mesh,Matrix4} from './vendor/three.module.js';
import {mergeSolids,geometryAccelerated} from './geometry-kernel.js';

// Keep independent transforms, visibility, selection and lighting on their original parents.
export function batchDetails(root){
 const groups=new Map();
 root.traverseVisible(mesh=>{
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.name||mesh.children.length||mesh.userData.animated||
     Object.keys(mesh.userData).some(k=>k!=='detail'))return;
  const m=mesh.material,g=mesh.geometry;
  if(!m.isMeshStandardMaterial||m.vertexColors||m.emissive.getHex()!==0||m.userData.lighting||
     m.normalMap||m.alphaMap||m.metalnessMap||m.emissiveMap||m.alphaTest||m.opacity!==1)return;
  if(m.map||m.transparent){
   if(!(m.map?.isCanvasTexture&&m.polygonOffset&&(!m.transparent||!m.depthWrite)&&g.type==='PlaneGeometry'))return;
  }else if(!['TorusGeometry','TubeGeometry','BufferGeometry','ExtrudeGeometry','ShapeGeometry','BoxGeometry','CylinderGeometry'].includes(g.type))return;
  if(g.drawRange.count!==Infinity||!g.attributes.normal||!g.attributes.uv||
     Object.values(g.attributes).some(a=>a.isInterleavedBufferAttribute||a.normalized))return;
  if(mesh.matrixAutoUpdate)mesh.updateMatrix();
  if(mesh.matrix.determinant()<=0)return;
  const key=[mesh.parent.id,!!mesh.userData.detail,mesh.layers.mask,mesh.renderOrder,
   mesh.castShadow,mesh.receiveShadow,m.map?.id,m.roughnessMap?.id,m.bumpMap?.id,m.bumpScale,
   m.roughness,m.metalness,m.side,m.depthTest,m.depthWrite,m.polygonOffset,m.polygonOffsetFactor,
   m.polygonOffsetUnits,m.flatShading,m.toneMapped,m.transparent].join(':');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(mesh);
 });
 for(const items of groups.values()){
  const geometry=mergeSolids(items);
  if(!geometry)continue;
  const first=items[0],material=first.material.clone();
  material.vertexColors=true;material.color.set(0xffffff);
  const combined=new Mesh(geometry,material);
  combined.userData.detail=first.userData.detail;
  combined.layers.mask=first.layers.mask;combined.renderOrder=first.renderOrder;
  combined.castShadow=first.castShadow;combined.receiveShadow=first.receiveShadow;
  first.parent.add(combined);
  for(const item of items){item.removeFromParent();item.geometry.dispose();item.material.dispose();}
 }
}

// Furnishings move and receive pointer hits as a unit. Bake only their static opaque parts.
export function batchFurniture(root){
 if(!geometryAccelerated())return;
 root.updateWorldMatrix(true,true);
 const inv=new Matrix4().copy(root.matrixWorld).invert(),groups=new Map();
 root.traverseVisible(mesh=>{
  const m=mesh.material,g=mesh.geometry;
  if(!mesh.isMesh||mesh.isInstancedMesh||!m?.isMeshStandardMaterial||m.transparent||
    m.vertexColors||m.emissive.getHex()||m.alphaTest||m.opacity!==1||m.polygonOffsetUnits||m.polygonOffsetFactor<0||
    Object.keys(mesh.userData).length||!g.attributes.uv||!g.attributes.normal||
    g.drawRange.count!==Infinity)return;
  const matrix=new Matrix4().multiplyMatrices(inv,mesh.matrixWorld);
  if(matrix.determinant()<=0)return;
  const key=[mesh.layers.mask,mesh.renderOrder,mesh.castShadow,mesh.receiveShadow,m.roughness,m.metalness,m.side,
   m.map?.id,m.bumpMap?.id,m.bumpScale,m.roughnessMap?.id,m.normalMap?.id,m.flatShading,m.polygonOffset,m.polygonOffsetFactor].join(':');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({mesh,geometry:g,material:m,matrix});
 });
 for(const items of groups.values()){
  const geometry=mergeSolids(items);
  if(!geometry)continue;
  const {mesh,material}=items[0],shared=material.clone();
  shared.vertexColors=true;shared.color.set(0xffffff);
  const batch=new Mesh(geometry,shared);
  batch.castShadow=mesh.castShadow;batch.receiveShadow=mesh.receiveShadow;
  batch.renderOrder=mesh.renderOrder;batch.layers.mask=mesh.layers.mask;
  root.add(batch);
  for(const {mesh} of items){
   // A parent may also carry a separate decal or an unbaked child.
   if(mesh.children.length){
    const parent=mesh.parent;
    for(const child of [...mesh.children]){child.applyMatrix4(mesh.matrix);parent.add(child);}
   }
   mesh.removeFromParent();
  }
 }
}
