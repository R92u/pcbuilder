import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {Box3,Matrix4,Vector3} from '../dist/vendor/three.module.js';
import {peripherals} from '../dist/peripherals.js';
import {connectionModes,deskMatLayout} from '../dist/peripheral-connections.js';
import {createDeskMat} from '../dist/desk-mat-model.js';
import {createChairModel} from '../dist/chair-model.js';
import {createMouseModel} from '../dist/mouse-model.js';
import {createKeyboardModel} from '../dist/keyboard-model.js';

const products=key=>peripherals.filter(p=>p.category===key);
const bounds=mesh=>new Box3().setFromObject(mesh);
const close=(x,y)=>Math.abs(x-y)<1e-5;

test('Printed mats have one top surface covering the rubber, with UVs inside the photo',()=>{
 for(const p of products('mat')){
  const layout=deskMatLayout(p),[base,print]=createDeskMat(p,layout).children;
  const {normal}=base.geometry.attributes;
  assert.ok(base.geometry.index.array.every(i=>normal.getZ(i)<.5),p.id);
  assert.ok(print.geometry.attributes.uv.array.every(v=>v>=0&&v<=1),p.id);
  assert.ok(close(bounds(base).max.y,layout.height)&&close(bounds(print).min.y,layout.height),p.id);
  for(const axis of ['x','z'])for(const end of ['min','max'])assert.ok(close(bounds(base)[end][axis],bounds(print)[end][axis]),p.id);
 }
});

test('All keycaps sit on a switch and the printed layer uses depth separation',()=>{
 for(const p of products('keyboard')){
  const model=createKeyboardModel(p,{withTexture:false}),caps=model.getObjectByName('keycaps'),switches=model.getObjectByName('key-switches');
  const print=model.getObjectByName('key-printed-artwork')||model.getObjectByName('key-legends');
  assert.ok(print.material.polygonOffset&&print.material.polygonOffsetUnits<0,p.id);
  assert.equal(switches.count,caps.count,p.id);
  for(let i=0;i<caps.count;i++){
   const cap=new Matrix4(),stem=new Matrix4();caps.getMatrixAt(i,cap);switches.getMatrixAt(i,stem);
   const a=new Vector3().setFromMatrixPosition(cap),b=new Vector3(0,.5,0).applyMatrix4(stem);
   assert.ok(close(a.x,b.x)&&close(a.z,b.z)&&b.y>=a.y&&b.y-a.y<.002,p.id+' key '+i);
  }
  assert.ok(close(bounds(model).min.y,0),p.id);
 }
});

test('Mouse top artwork is not repeated on the base, and USB ports meet the nose',()=>{
 for(const p of products('mouse')){
  const model=createMouseModel(p,{withTexture:false}),shell=model.getObjectByName('continuous-shell');
  if(p.id!=='mg8'){
   const [top,base]=shell.geometry.groups;
   assert.equal(top.start+top.count,base.start,p.id);
   assert.equal(base.start+base.count,shell.geometry.index.count,p.id);
   assert.notEqual(top.materialIndex,base.materialIndex,p.id);
   assert.equal(shell.material[base.materialIndex].map,null,p.id);
  }
  if(connectionModes(p).includes('usb')){
   const attachment=model.getObjectByName(p.wired?'cable-boot':'usb-c-port');
   assert.ok(bounds(attachment).containsPoint(new Vector3(0,p.dimensions[2]*.0012,-p.dimensions[1]/200)),p.id);
   assert.ok(bounds(attachment).containsPoint(new Vector3(...model.userData.cableStart)),p.id);
  }
 }
});

test('Chair arm brackets and tension controls attach to the underside mechanism',()=>{
 for(const p of products('chair')){
  const model=createChairModel(p,{withTexture:false});model.updateMatrixWorld(true);
  const mount=bounds(model.getObjectByName('sync6-mechanism'));
  for(const part of ['armrest-left','armrest-right'])assert.ok(mount.intersectsBox(bounds(model.getObjectByName(part).getObjectByName('arm-bracket'))),p.id);
  assert.ok(mount.intersectsBox(bounds(model.getObjectByName('tension-dial'))),p.id);
  assert.ok(close(bounds(model).min.y+model.userData.floorOffset,0),p.id);
 }
});

test('Monitor frames follow the screen without coplanar side faces; posts meet the single base',async t=>{
 const hook=registerHooks({resolve(name,context,next){return next(name==='three'?new URL('../dist/vendor/three.module.js',import.meta.url).href:name,context);}});
 t.after(()=>hook.deregister());
 const {monitor}=await import('../dist/workplace-scene-v4.js');
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]??(()=>{})});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};t.after(()=>delete globalThis.document);
 for(const p of products('monitor')){
  const model=monitor(p);model.updateMatrixWorld(true);
  const base=model.getObjectByName('monitor-base'),post=model.getObjectByName('monitor-post');
  assert.ok(close(bounds(base).max.y,bounds(post).min.y)&&close(bounds(base).min.y,0),p.id);
  const panel=model.children.find(g=>g.children.some(o=>o.userData.monitorDisplay));
  const layers=panel.children.filter(o=>o.geometry?.parameters?.width>3&&o.geometry.type==='BoxGeometry');
  assert.equal(layers.length,3,p.id);
  assert.equal(new Set(layers.map(o=>o.geometry.parameters.width)).size,3,p.id);
  const actual=bounds(model).getSize(new Vector3());
  assert.ok(close(actual.x,p.dimensions[0]/100)&&close(actual.y,p.dimensions[2]/100),p.id);
 }
});
