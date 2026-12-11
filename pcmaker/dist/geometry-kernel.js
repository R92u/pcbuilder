import {BufferAttribute,BufferGeometry,Color,Matrix3} from './vendor/three.module.js';

let kernel;
const stripes=[...new Color(0x363e43).toArray(),...new Color(0x171d20).toArray()];
const fields=[['position',3],['normal',3],['uv',2],['color',3]];

export function useGeometryKernel(instance){
 const api=instance?.exports;
 if(api?.memory&&['reserve','output','tubes','batch','blocks'].every(name=>typeof api[name]==='function'))kernel=api;
 else kernel=null;
}

async function load(){
 if(typeof window==='undefined'||typeof WebAssembly==='undefined'||typeof AbortController==='undefined')return;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),1500);
 try{
  const res=await fetch(new URL('./geometry.wasm?v=1',import.meta.url),{signal:controller.signal});
  if(!res.ok)return;
  const module=WebAssembly.instantiateStreaming&&res.headers.get('Content-Type')?.startsWith('application/wasm')
   ?await WebAssembly.instantiateStreaming(res):await WebAssembly.instantiate(await res.arrayBuffer());
  useGeometryKernel(module.instance);
 }catch{useGeometryKernel(null);}
 finally{clearTimeout(timeout);}
}
export const geometryReady=load();

function input(size){
 const ptr=kernel.reserve(size);
 return ptr?new Float64Array(kernel.memory.buffer,ptr,size):null;
}

// The next job can grow or overwrite linear memory. Three.js owns independent arrays.
function readMesh(colored,reuse){
 const {memory,output}=kernel;
 const vertices=output(5),count=output(6);
 const update=reuse?.index?.count===count&&reuse.attributes.position.count===vertices;
 const geo=update?reuse:new BufferGeometry();
 for(let i=0;i<(colored?4:3);i++){
  const [name,size]=fields[i];
  const view=new Float32Array(memory.buffer,output(i),vertices*size);
  if(!update)geo.setAttribute(name,new BufferAttribute(view.slice(),size));
  else if(name!=='uv'){
   geo.attributes[name].array.set(view);geo.attributes[name].needsUpdate=true;
  }
 }
 if(!update){
  const indices=new Uint32Array(memory.buffer,output(4),count);
  geo.setIndex(new BufferAttribute(vertices>65535?indices.slice():new Uint16Array(indices),1));
 }else geo.boundingSphere=geo.boundingBox=null;
 return geo;
}

export function buildTube(paths,radius,sides,fillet,{colored=false,segments=0,guide,reuse}={}){
 if(!kernel||!paths.length)return null;
 const n=paths[0].length;
 if(n<2||n>256||paths.length>64||paths.some(p=>p.length!==n))return null;
 try{
  const data=input(6+paths.length*n*3);
  if(!data)return null;
  data.set(stripes);
  let i=6;
  for(const path of paths)for(const p of path){
   data[i++]=p.x??p[0];data[i++]=p.y??p[1];data[i++]=p.z??p[2];
  }
  const mode=guide?3:segments?2:colored?1:0;
  if(!kernel.tubes(mode,paths.length,n,radius,sides,fillet,segments))return null;
  if(guide)guide.fromArray(new Float64Array(kernel.memory.buffer,kernel.output(7),3));
  return readMesh(colored,reuse);
 }catch{kernel=null;return null;}
}

export function mergeSolids(meshes){
 if(!kernel||meshes.length<2)return null;
 const size=meshes.reduce((n,m)=>n+30+8*m.geometry.attributes.position.count+(m.geometry.index?.count||0),0);
 try{
  const data=input(size);
  if(!data)return null;
  const normal=new Matrix3();
  let i=0;
  for(const mesh of meshes){
   const {position,normal:directions,uv}=mesh.geometry.attributes;
   const index=mesh.geometry.index;
   data[i++]=position.count;data[i++]=index?.count||0;
   mesh.matrix.toArray(data,i);i+=16;
   normal.getNormalMatrix(mesh.matrix).toArray(data,i);i+=9;
   mesh.material.color.toArray(data,i);i+=3;
   for(const attr of [position,directions,uv,index])if(attr){
    data.set(attr.array,i);i+=attr.array.length;
   }
  }
  return kernel.batch()?readMesh(true):null;
 }catch{kernel=null;return null;}
}

export function writeBlocks(instance,offset,parent,rows){
 if(!kernel)return false;
 try{
  const data=input(16+rows.length);
  if(!data)return false;
  parent.toArray(data);data.set(rows,16);
  const buffer=kernel.blocks();
  if(!buffer)return false;
  const n=rows.length/9;
  instance.instanceMatrix.array.set(new Float32Array(kernel.memory.buffer,buffer,n*16),offset*16);
  instance.instanceColor.array.set(new Float32Array(kernel.memory.buffer,buffer+64*n,n*3),offset*3);
  return true;
 }catch{kernel=null;return false;}
}
export function geometryAccelerated(){return !!kernel;}
