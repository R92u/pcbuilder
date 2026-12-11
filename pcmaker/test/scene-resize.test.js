import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Exercise the real scene loop without a DOM or a GPU. A renderer resize
// invalidates its drawing buffer, as WebGL does in the browser.
const hooks=registerHooks({resolve(specifier,context,next){
 return next(specifier==='three'?new URL('../dist/vendor/three.module.js',import.meta.url).href:specifier,context);
}});
const {PCScene,renderProfile,renderRatio}=await import('../dist/scene.js');
const {WorkplaceScene}=await import('../dist/workplace-scene-v4.js');
hooks.deregister();

function harness(Scene=PCScene){
 let rect={width:800,height:600},pixels='computer';const events=[];
 const scene=Object.assign(Object.create(Scene.prototype),{
  container:{getBoundingClientRect:()=>rect},viewportWidth:800,viewportHeight:600,
  camera:{aspect:4/3,updateMatrixWorld(){},updateProjectionMatrix(){events.push('projection');}},
  renderer:{setSize(w,h){pixels=null;events.push(['resize',w,h]);},render(){pixels='computer';events.push('render');}},
  controls:{enabled:true,update(){}},reduceMotion:{matches:false},cableFlight:{cancel(){},update(){return false;}},fitCaseView(){events.push('fit');},updateFanMarkers(){},updateMarkers(){},
  fans:[],transitions:[],last:100,scene:{},frame(){},
 });
 return {scene,events,setRect(value){rect=value;},get pixels(){return pixels;}};
}
function frame(scene,time,Scene=PCScene){
 const previous=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=()=>1;
 try{Scene.prototype.frame.call(scene,time);}finally{if(previous)globalThis.requestAnimationFrame=previous;else delete globalThis.requestAnimationFrame;}
}

for(const Scene of [PCScene,WorkplaceScene])test(`${Scene.name}: resize never leaves an empty drawing buffer between frames`,()=>{
 const h=harness(Scene);
 // Simulate repeated ResizeObserver deliveries after the last rendered frame.
 for(const width of [840,930,1060]){h.setRect({width,height:600});h.scene.resize();assert.equal(h.pixels,'computer');}
 assert.deepEqual(h.events,[]);
 frame(h.scene,110,Scene); // Only 10 ms: normally skipped by the 45 FPS cap.
 assert.deepEqual(h.events,['projection',['resize',1060,600],'fit','render']);
 assert.equal(h.pixels,'computer');assert.equal(h.scene.camera.aspect,1060/600);
 // The reverse panel animation and fullscreen height change use the same path.
 h.events.length=0;h.setRect({width:800,height:720});h.scene.resize();frame(h.scene,120,Scene);
 assert.deepEqual(h.events,['projection',['resize',800,720],'fit','render']);assert.equal(h.pixels,'computer');
 h.events.length=0;frame(h.scene,125,Scene);assert.deepEqual(h.events,[]); // cap restored
});

test('unchanged, subpixel and hidden viewport sizes do not erase the canvas',()=>{
 const h=harness();
 for(const rect of [{width:800.1,height:600.2},{width:0,height:0},{width:NaN,height:600}]){
  h.setRect(rect);h.scene.resize();frame(h.scene,110);assert.equal(h.pixels,'computer');
 }
 assert.deepEqual(h.events,[]);
 h.setRect({width:1000,height:600});h.scene.resize();
 h.setRect({width:800,height:600});h.scene.resize();frame(h.scene,110);
 assert.deepEqual(h.events,[]);assert.equal(h.pixels,'computer');
});

test('idle scenes reuse the frame and marker positions until the camera changes',()=>{
 const h=harness(WorkplaceScene);
 let projections=0;
 h.scene.externalCables={update(){projections++;}};
 h.scene.projectionDirty=true;
 frame(h.scene,140);frame(h.scene,200);frame(h.scene,250);
 assert.deepEqual(h.events,['render']);assert.equal(projections,1);
 h.scene.running=true;frame(h.scene,300);
 assert.equal(h.events.length,2);assert.equal(projections,1);
 h.scene.projectionDirty=true;frame(h.scene,350);
 assert.equal(h.events.length,3);assert.equal(projections,2);
});

test('turning shadows back on requests a fresh map and restores contact shadow',()=>{
 const {scene}=harness();scene.contact={visible:true};scene.shadowLight={castShadow:true};scene.renderer.shadowMap={enabled:true};
 scene.setShadows(false);assert.equal(scene.shadowLight.castShadow,false);assert.equal(scene.contact.visible,false);assert.equal(scene.renderer.shadowMap.enabled,false);
 scene.renderer.shadowMap.needsUpdate=false;scene.setShadows(true);
 assert.equal(scene.contact.visible,true);assert.equal(scene.renderer.shadowMap.enabled,true);assert.equal(scene.renderer.shadowMap.needsUpdate,true);
});

test('Only constrained systems lower motion resolution, then restore a sharp still frame',()=>{
 const small=renderProfile(2,2),normal=renderProfile(16,12);
 assert.ok(renderProfile(4,8).low&&renderProfile(undefined,2).low);
 assert.ok(small.shadow<normal.shadow);
 const ratio=(profile,moving)=>renderRatio(profile,1920,1080,2,moving);
 assert.equal(ratio(normal,true),ratio(normal,false));
 assert.ok(ratio(small,true)<ratio(small,false));
 const h=harness(),sizes=[];
 const original=globalThis.devicePixelRatio;
 globalThis.devicePixelRatio=2;
 try{
  Object.assign(h.scene,{profile:small,viewportWidth:1920,viewportHeight:1080});
  h.scene.renderer.setDrawingBufferSize=(w,h,ratio)=>sizes.push(ratio);
  for(const t of [135,170,210,270,500,600]){
   h.scene.projectionDirty=t<300;
   frame(h.scene,t);
  }
  assert.deepEqual(sizes,[ratio(small,false),ratio(small,true),ratio(small,false)]);
 }finally{if(original===undefined)delete globalThis.devicePixelRatio;else globalThis.devicePixelRatio=original;}
});

test('Static frames fully stop and wake once for invalidations, except while paused',()=>{
 const previous=globalThis.requestAnimationFrame;
 try{
  let scheduled=0;
  globalThis.requestAnimationFrame=()=>++scheduled;
  const {scene,events}=harness();
  scene.ready=true;
  scene.frameDirty=true;scene.frameDirty=true;
  assert.equal(scheduled,1);
  PCScene.prototype.frame.call(scene,200);
  assert.equal(scene.raf,null);
  assert.deepEqual(events,['render']);
  scene.paused=true;scene.projectionDirty=true;
  assert.equal(scheduled,1);
  scene.paused=false;scene.projectionDirty=true;
  assert.equal(scheduled,2);
  PCScene.prototype.frame.call(scene,5000);
  PCScene.prototype.frame.call(scene,5040);
  assert.equal(scene.raf,null);
  assert.deepEqual(events,['render','render']);
  scene.running=true;scene.frameDirty=true;
  PCScene.prototype.frame.call(scene,5100);
  assert.notEqual(scene.raf,null);
 }finally{if(previous)globalThis.requestAnimationFrame=previous;else delete globalThis.requestAnimationFrame;}
});
