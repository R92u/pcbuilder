import {buildTube} from './geometry-kernel.js';
import {CatmullRomCurve3,Curve,CurvePath,LineCurve3,QuadraticBezierCurve3,Vector3,Plane,Raycaster,BufferGeometry,BufferAttribute,TubeGeometry,Color} from './vendor/three.module.js';

// A camera-facing plane through the actual source keeps the plug under the
// pointer at any viewing angle, without jumping to a shared plane in the case.
export function beginCableDrag(camera,source,pointer){
 const plane=new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()),source);
 const ray=new Raycaster();ray.setFromCamera(pointer,camera);
 const hit=ray.ray.intersectPlane(plane,new Vector3());
 return {plane,offset:hit?source.clone().sub(hit):new Vector3()};
}
export function cableDragPoint(camera,pointer,drag){
 const ray=new Raycaster();ray.setFromCamera(pointer,camera);
 return ray.ray.intersectPlane(drag.plane,new Vector3())?.add(drag.offset)||null;
}
export function cablePreviewPoints(cable,end,snapped=false){
 if(snapped)return cable.points.map(p=>new Vector3(...p));
 const source=new Vector3(...cable.points[0]);
 const exit=new Vector3(...cable.points[1]).sub(source).normalize();
 const reach=Math.min(.18,source.distanceTo(end)*.3);
 return [source,source.clone().addScaledVector(exit,reach),source.clone().lerp(end,.55),end.clone()];
}

// Corner fillets stay in the convex hull of their neighbouring waypoints.
// An interpolating spline can overshoot a flat cable channel through the panel.
export function cableCurve(points,radius=.075){
 const path=new CurvePath(),p=points.map(v=>Array.isArray(v)?new Vector3(...v):v.clone());
 let previous=p[0];
 for(let i=1;i<p.length-1;i++){
  const a=p[i-1],b=p[i],c=p[i+1],cut=Math.min(radius,a.distanceTo(b)*.4,b.distanceTo(c)*.4);
  const before=b.clone().lerp(a,cut/(b.distanceTo(a)||1)),after=b.clone().lerp(c,cut/(b.distanceTo(c)||1));
  if(previous.distanceTo(before)>1e-6)path.add(new LineCurve3(previous,before));
  if(before.distanceTo(after)>1e-6)path.add(new QuadraticBezierCurve3(before,b,after));
  previous=after;
 }
 if(previous.distanceTo(p.at(-1))>1e-6)path.add(new LineCurve3(previous,p.at(-1)));
 return path;
}
export function strandPoints(cable,index){
 const offset=(index-(cable.strands-1)/2)*cable.radius*2.15;
 return cable.points.map((p,n)=>{
  const source=n===0&&cable.from==='Блок питания',end=n===cable.points.length-1;
  const axis=cable.ribbon?.[n]||(source?'x':'y'),sign=axis[0]==='-'?-1:1;
  if(cable.fixed&&n<2){
   const lane={atx:-.071,eps:-.035,eps2:-.007,gpu1:.026,gpu2:.056,gpu3:.088,gpu16:.053,sataPower:.092}[cable.id];
   const half=cable.radius*(cable.strands-1)*1.075;
   const spread=n===0?Math.min(1,.071/half):1;
   return [p[0]+offset*spread*sign,p[1]+lane,p[2]+(axis.endsWith('xz')?sign*offset:0)];
  }
  if(axis==='yx-')return [p[0]-offset,p[1]+offset,p[2]];
  if(axis.endsWith('xz'))return [p[0]+offset*sign,p[1],p[2]+offset*sign];
  const taper=source?.57:end&&cable.id==='gpu16'?.84:1;
  if(axis==='yz'||axis==='yz-')return [p[0],p[1]+offset,p[2]+(axis==='yz-'?-offset:offset)];
  return p.map((v,k)=>v+(k==='xyz'.indexOf(axis.at(-1))?offset*taper*sign:0));
 });
}

export function cableCombs(cable){
 const first=strandPoints(cable,0),last=strandPoints(cable,cable.strands-1);
 const runs=[];
 for(let i=1;i<cable.points.length-2;i++){
  const a=new Vector3(...cable.points[i]),b=new Vector3(...cable.points[i+1]);
  const direction=b.clone().sub(a),span=new Vector3(...last[i]).sub(new Vector3(...first[i]));
  const endSpan=new Vector3(...last[i+1]).sub(new Vector3(...first[i+1]));
  if(direction.length()<.28||span.distanceTo(endSpan)>.005||Math.abs(span.clone().normalize().dot(direction.normalize()))>.18)continue;
  runs.push({center:a.lerp(b,.5),width:span.length()+2*cable.radius,axis:span.normalize()});
 }
 return runs.filter((_,index)=>index===Math.floor((runs.length-1)*.35)||index===Math.ceil((runs.length-1)*.75));
}

// Spend subdivisions on bends. Preserve the exact end rings of every
// straight section instead of resampling the entire route at equal distances.
export function routeTube(points,radius,sides=5,fillet=.075){
 const fast=buildTube([points],radius,sides,fillet);
 if(fast)return fast;
 const curves=cableCurve(points,fillet).curves;
 if(!curves.length)throw new RangeError('Cable route has no length');
 const rings=[curves[0].getPoint(0)],tangents=[curves[0].getTangent(0)];
 for(const curve of curves){
  const angle=curve.getTangent(0).angleTo(curve.getTangent(1));
  const steps=curve.isLineCurve3?1:Math.max(1,Math.ceil(angle*(fillet>.15?5:3)));
  for(let i=1;i<=steps;i++){
   rings.push(curve.getPoint(i/steps));tangents.push(curve.getTangent(i/steps));
  }
 }
 const path=new Curve(),count=rings.length-1;
 path.getPointAt=(u,target=new Vector3())=>target.copy(rings[Math.round(u*count)]);
 path.getTangentAt=(u,target=new Vector3())=>target.copy(tangents[Math.round(u*count)]);
 return new TubeGeometry(path,count,radius,sides,false);
}

const sleeveSides=5,ringSize=sleeveSides+1;
// Each strand can have a different number of rings.
// The source paths and Frenet frame arrays can be collected after assembly.
export function harnessGeometry(cable){
 const paths=Array.from({length:cable.strands},(_,i)=>strandPoints(cable,i));
 const fast=buildTube(paths,cable.radius,sleeveSides,.075,{colored:true});
 if(fast)return fast;
 const tubes=paths.map(path=>routeTube(path,cable.radius,sleeveSides));
 const count=tubes.reduce((n,t)=>n+t.attributes.position.count,0);
 const indices=new (count>65535?Uint32Array:Uint16Array)(tubes.reduce((n,t)=>n+t.index.count,0));
 const geo=new BufferGeometry();
 for(const [name,size] of [['position',3],['normal',3],['uv',2],['color',3]]){
  geo.setAttribute(name,new BufferAttribute(new Float32Array(count*size),size));
 }
 let offset=0,index=0;
 for(const [i,tube] of tubes.entries()){
  const pitch=tube.attributes.position.count;
  for(const name of ['position','normal','uv']){
   const attr=geo.attributes[name];
   attr.array.set(tube.attributes[name].array,offset*attr.itemSize);
  }
  const color=new Color(i%4===0?0x363e43:0x171d20);
  for(let n=offset;n<offset+pitch;n++)geo.attributes.color.setXYZ(n,color.r,color.g,color.b);
  for(let n=0;n<tube.index.count;n++)indices[index++]=offset+tube.index.array[n];
  offset+=pitch;tube.dispose();
 }
 geo.setIndex(new BufferAttribute(indices,1));
 return geo;
}

export function installedHarness(cables,previous){
 const ranges=new Map(),entries=[];
 let vertices=0,indices=0;
 for(const cable of cables){
  const signature=JSON.stringify(cable);
  const old=previous?.userData.ranges?.get(cable.id);
  const reuse=old?.signature===signature;
  const src=reuse?previous:harnessGeometry(cable);
  const count=reuse?old.count:src.index.count;
  // Untextured sleeves use five sides. The sixth vertex of each ring
  // duplicates vertex zero for UV wrapping and is unnecessary in the scene.
  const length=reuse?old.length:src.attributes.position.count/ringSize*sleeveSides;
  const range={signature,count,length,start:indices,offset:vertices};
  ranges.set(cable.id,range);
  entries.push({src,range,old:reuse?old:null});
  indices+=count;vertices+=length;
 }
 const geo=new BufferGeometry();
 const idx=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
 for(const name of ['position','normal','color']){
  const merged=new Float32Array(vertices*3);
  for(const {src,range,old} of entries){
   const data=src.attributes[name].array;
   if(old)merged.set(data.subarray(old.offset*3,(old.offset+old.length)*3),range.offset*3);
   else{
    let next=range.offset*3;
    for(let i=0;i<data.length;i+=ringSize*3)for(let k=0;k<sleeveSides*3;k++)merged[next++]=data[i+k];
   }
  }
  geo.setAttribute(name,new BufferAttribute(merged,3));
 }
 for(const {src,range,old} of entries){
  const begin=old?.start??0,delta=range.offset-(old?.offset??0);
  const source=src.index.array;
  for(let i=0;i<range.count;i++){
   const j=source[begin+i];
   idx[range.start+i]=(old?j:Math.floor(j/ringSize)*sleeveSides+(j%ringSize)%sleeveSides)+delta;
  }
  if(!old)src.dispose();
 }
 geo.setIndex(new BufferAttribute(idx,1));geo.userData.ranges=ranges;
 selectHarness(geo,null);
 return geo;
}

export function selectHarness(geo,selected,held=false){
 const current=geo.userData.ranges.get(selected);
 geo.clearGroups();
 if(!current){geo.addGroup(0,geo.index.count,0);return;}
 const end=current.start+current.count;
 if(current.start)geo.addGroup(0,current.start,0);
 if(!held)geo.addGroup(current.start,current.count,1);
 if(end<geo.index.count)geo.addGroup(end,geo.index.count-end,0);
}

export function splineTube(points,segments,radius,sides){
 return buildTube([points],radius,sides,0,{segments})||
  new TubeGeometry(new CatmullRomCurve3(points.map(p=>Array.isArray(p)?new Vector3(...p):p)),segments,radius,sides,false);
}

export function previewTube(points,radius,guide,reuse){
 const fast=buildTube([points],radius,6,.09,{segments:96,guide,reuse});
 if(fast)return fast;
 const curve=cableCurve(points,.09);
 guide.copy(curve.getPoint(.94));
 return new TubeGeometry(curve,96,radius,6,false);
}
