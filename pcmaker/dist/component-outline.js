import * as THREE from 'three';

// Render only the inspected component into a small mask, including its instanced meshes.
export function createComponentOutline(){
 const layer=29;
 const mask=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,samples:2});
 const solid=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,depthTest:false,depthWrite:false});
 const size=new THREE.Vector2(),bounds=new THREE.Box3(),crop=new THREE.Vector4();
 const uniforms={crop:{value:crop},mask:{value:mask.texture},stepUV:{value:new THREE.Vector2()}};
 const edge=new THREE.ShaderMaterial({
  uniforms,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'uniform vec4 crop; varying vec2 coord; void main(){coord=mix(crop.xy,crop.zw,uv);gl_Position=vec4(coord*2.-1.,0.,1.);}',
  fragmentShader:`uniform sampler2D mask; uniform vec2 stepUV; varying vec2 coord;
   void main(){
    float center=texture2D(mask,coord).a;
    if(center>=1.){gl_FragColor=vec4(0.);return;}
    float around=center;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
     if(x!=0||y!=0)around=max(around,texture2D(mask,coord+vec2(float(x),float(y))*stepUV).a);
    }
    gl_FragColor=vec4(.94,.95,.96,clamp(around-center,0.,1.)*.94);
   }`
 });
 const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),edge),screen=new THREE.Scene();
 screen.add(quad);
 const screenCamera=new THREE.Camera(),clearColor=new THREE.Color();
 let active=null;
 function select(object){
  if(active===object)return;
  active?.traverse(o=>{if(o.isMesh)o.layers.disable(layer);});
  active=object;
  active?.traverse(o=>{if(o.isMesh)o.layers.enable(layer);});
 }
 function render(renderer,scene,camera){
  if(!active?.visible)return;
  renderer.getDrawingBufferSize(size);
  const scale=Math.min(1,1600/Math.max(size.x,size.y));
  const width=Math.max(1,Math.round(size.x*scale)),height=Math.max(1,Math.round(size.y*scale));
  mask.setSize(width,height);
  uniforms.stepUV.value.set(1.6*renderer.getPixelRatio()/size.x,1.6*renderer.getPixelRatio()/size.y);
  // Keep the full resolution mask, but only sample it near the inspected part.
  const padX=uniforms.stepUV.value.x+2/width,padY=uniforms.stepUV.value.y+2/height;
  bounds.setFromObject(active).applyMatrix4(camera.matrixWorldInverse);
  if(bounds.isEmpty())return;
  crop.set(0,0,1,1);
  if(bounds.max.z < -camera.near){
   bounds.applyMatrix4(camera.projectionMatrix);
   crop.set(Math.max(0,.5+bounds.min.x*.5-padX),Math.max(0,.5+bounds.min.y*.5-padY),
    Math.min(1,.5+bounds.max.x*.5+padX),Math.min(1,.5+bounds.max.y*.5+padY));
   if(crop.x>=crop.z||crop.y>=crop.w)return;
  }
  const update=scene.matrixWorldAutoUpdate;
  const layers=camera.layers.mask,material=scene.overrideMaterial,background=scene.background;
  const target=renderer.getRenderTarget(),auto=renderer.autoClear,shadow=renderer.shadowMap.autoUpdate,alpha=renderer.getClearAlpha();
  renderer.getClearColor(clearColor);
  try {
   scene.matrixWorldAutoUpdate=false;camera.layers.set(layer);scene.overrideMaterial=solid;scene.background=null;
   renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;
   renderer.setRenderTarget(mask);renderer.setClearColor(0,0);renderer.render(scene,camera);
   renderer.setRenderTarget(target);renderer.autoClear=false;renderer.render(screen,screenCamera);
  } finally {
   renderer.setRenderTarget(target);renderer.setClearColor(clearColor,alpha);
   renderer.shadowMap.autoUpdate=shadow;renderer.autoClear=auto;
   scene.matrixWorldAutoUpdate=update;camera.layers.mask=layers;scene.overrideMaterial=material;scene.background=background;
  }
 }
 return {select,render,dispose(){select(null);mask.dispose();solid.dispose();edge.dispose();quad.geometry.dispose();}};
}
