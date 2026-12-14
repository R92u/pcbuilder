import {InstancedBufferGeometry,InstancedBufferAttribute,Float32BufferAttribute,Mesh,ShaderMaterial,DoubleSide,Vector2,Vector3} from './vendor/three.module.js';
import {fanBasis} from './fan-layout.js';

const vertexShader=`
 attribute vec3 mount;
 attribute vec3 axis;
 attribute vec3 radial;
 attribute vec4 seed;
 attribute float exhaust;
 uniform vec2 travel;
 uniform vec2 intensity;
 uniform float heightPx;
 varying vec2 strand;
 varying float alpha;
 varying float warm;

 void main(){
  warm=exhaust;
  float speed=mix(intensity.x,intensity.y,exhaust);
  float clock=mix(travel.x,travel.y,exhaust);
  float life=fract(seed.x+clock*seed.y);
  float tail=seed.z*(0.66+0.68*speed);
  float t=life*(1.0+tail)-(1.0-position.x)*tail;
  float dist=2.28*t-mix(0.86,1.42,exhaust);
  vec3 lateral=cross(axis,radial);
  float phase=seed.x*6.2831853+dist*1.35;
  // Converging intake and a spreading, gently swirling wake.
  vec3 offset=radial*(1.0+dist*dist*0.28);
  offset+=lateral*dist*(0.38+0.13*sin(phase));
  vec3 tangent=axis+radial*(0.56*dist)
     +lateral*(0.38+0.13*sin(phase)+0.1755*dist*cos(phase));
  vec4 view=modelViewMatrix*vec4(mount+axis*dist+offset,1.0);
  vec3 delta=mat3(modelViewMatrix)*tangent;
  vec2 dir=-view.z*delta.xy+delta.z*view.xy;
  vec2 perp=vec2(-dir.y,dir.x)/max(0.00001,length(dir));
  float pixel=-2.0*view.z/(heightPx*projectionMatrix[1][1]);
  float radius=clamp(0.023*length(modelViewMatrix[0].xyz)/pixel,1.9,8.0);
  view.xy+=perp*position.y*pixel*radius*seed.w*(0.56+0.44*position.x);
  strand=position.xy;
  alpha=smoothstep(0.0,0.12,t)*(1.0-smoothstep(0.84,1.0,t));
  alpha*=step(0.001,speed)*(0.55+0.45*speed)*seed.w;
  gl_Position=projectionMatrix*view;
 }`;

const fragmentShader=`
 varying vec2 strand;
 varying float alpha;
 varying float warm;
 void main(){
  float across=abs(strand.y);
  float core=1.0-smoothstep(0.05,0.42,across);
  float halo=1.0-smoothstep(0.0,1.0,across);
  float tip=1.0-smoothstep(0.82,1.0,strand.x);
  float strength=smoothstep(0.0,0.92,strand.x)*tip;
  vec3 tint=mix(vec3(0.075,0.63,1.0),vec3(1.0,0.30,0.065),warm);
  vec3 color=mix(tint,vec3(1.0),core*strength*0.55);
  gl_FragColor=vec4(color,alpha*strength*(0.82*core+0.34*halo));
  #include <colorspace_fragment>
 }`;

export function airStreams(mounts,layout){
 if(!layout.length)return null;
 const geometry=new InstancedBufferGeometry(),vertices=[],indices=[];
 const segments=6;
 for(let i=0;i<=segments;i++){
  const x=i/segments,k=i*2;
  vertices.push(x,-1,0,x,1,0);
  if(i)indices.push(k-2,k,k-1,k,k+1,k-1);
 }
 geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
 geometry.setIndex(indices);
 const mount=[],axis=[],radial=[],seed=[],exhaust=[];
 const count=30;
 for(const [index,spec] of layout.entries()){
  const slot=mounts.find(s=>s.id===spec.slot);
  if(!slot)continue;
  const {u,v,n}=fanBasis(slot,spec.direction),a=new Vector3(...u),b=new Vector3(...v);
  for(let i=0;i<count;i++){
   const k=i+index*count,theta=k*2.39996323;
   const r=slot.size*Math.sqrt(.022+.108*((.5+i*13)%count)/count);
   const shift=a.clone().multiplyScalar(r*Math.cos(theta)).addScaledVector(b,r*Math.sin(theta));
   mount.push(...slot.position);axis.push(-n[0],-n[1],-n[2]);radial.push(shift.x,shift.y,shift.z);
   // Speeds are multiples of 1/64, making the travel clock wrap seamlessly.
   seed.push((k*.754877666+.17)%1,(51+k*7%26)/64,.109+.114*((k*.46557)%1),.76+.40*((k*.3263)%1));
   exhaust.push(spec.direction==='out'?1:0);
  }
 }
 if(!exhaust.length)return null;
 for(const [key,data,size] of [['mount',mount,3],['axis',axis,3],['radial',radial,3],['seed',seed,4],['exhaust',exhaust,1]])
  geometry.setAttribute(key,new InstancedBufferAttribute(new Float32Array(data),size));
 geometry.instanceCount=exhaust.length;
 const material=new ShaderMaterial({vertexShader,fragmentShader,transparent:true,side:DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{travel:{value:new Vector2()},intensity:{value:new Vector2()},heightPx:{value:1}}});
 const mesh=new Mesh(geometry,material);
 mesh.name='air-streams';mesh.renderOrder=4;mesh.frustumCulled=false;
 mesh.raycast=()=>{};mesh.userData.ignoreInspect=true;
 mesh.userData.intake=exhaust.includes(0);mesh.userData.exhaust=exhaust.includes(1);
 return mesh;
}

export function advanceStreams(mesh,settings,dt,height){
 const {travel,intensity,heightPx}=mesh.material.uniforms;
 const intake=mesh.userData.intake?Math.min(1,Math.max(0,settings.front/100)):0;
 const exhaust=mesh.userData.exhaust?Math.min(1,Math.max(0,settings.rear/100)):0;
 intensity.value.set(intake,exhaust);heightPx.value=Math.max(height||1,1);
 travel.value.x=(travel.value.x+dt*.85*intake)%64;
 travel.value.y=(travel.value.y+dt*.85*exhaust)%64;
 mesh.visible=intake+exhaust>0;
 return mesh.visible;
}
