import {CanvasTexture,SRGBColorSpace,Vector3,PlaneGeometry} from 'three';

export function printedPlane(w,h){
 const geometry=new PlaneGeometry(w,h),uv=geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
 return geometry;
}

const artwork=new WeakMap();

export function printTexture(part,id,height,paint){
 let group=artwork.get(part);
 if(!group)artwork.set(part,group=new Map());
 if(group.has(id))return group.get(id);
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=height;
 paint(canvas.getContext('2d'));
 const map=new CanvasTexture(canvas);
 map.colorSpace=SRGBColorSpace;map.anisotropy=2;
 group.set(id,map);
 return map;
}

// Pack within a replaceable component. A motherboard and a RAM kit never
// share GPU resources, so removing one cannot invalidate the other.
export function packMarkings(group){
 const cells=new Map(),pad=8;
 group.traverse(mesh=>{
  artwork.delete(mesh);
  const id=mesh.userData.marking;
  if(!id||!mesh.material?.map||mesh.material.userData.lighting)return;
  if(!cells.has(id))cells.set(id,{image:mesh.material.map.image,meshes:[]});
  cells.get(id).meshes.push(mesh);
 });
 let batch=[],height=0;
 function commit(){
  if(!batch.length)return;
  const canvas=document.createElement('canvas');
  canvas.width=512+2*pad;canvas.height=height;
  const ctx=canvas.getContext('2d'),map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;map.anisotropy=2;
  for(const {image,meshes,top} of batch){
   meshes[0].material.map.dispose();
   ctx.drawImage(image,pad,top);
   for(const mesh of meshes){
    const uv=mesh.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
     uv.setXY(i,(pad+.5+uv.getX(i)*(image.width-1))/canvas.width,
      1-(top+.5+(1-uv.getY(i))*(image.height-1))/height);
    }
    uv.needsUpdate=true;
    mesh.material.map=map;
    delete mesh.userData.marking;
   }
  }
  batch=[];height=0;
 }
 for(const cell of cells.values()){
  const size=cell.image.height+2*pad;
  if(height+size>2048)commit();
  cell.top=height+pad;batch.push(cell);height+=size;
 }
 if(batch.length>1||batch[0]?.meshes.length>1)commit();
}

const center=new Vector3();
export function updateDetail(scene){
 if(!scene.details?.length)return;
 center.set(0,2.38,0).applyQuaternion(scene.root.quaternion).add(scene.root.position);
 const distance=scene.camera.position.distanceTo(center);
 const projected=4.75*scene.viewportHeight/(2*distance*Math.tan(scene.camera.fov*Math.PI/360));
 const threshold=scene.profile.detail;
 const show=projected>threshold*(scene.detailed===false?1.06:.94);
 if(show===scene.detailed)return;
 scene.detailed=show;
 for(const mesh of scene.details)mesh.visible=show;
}
