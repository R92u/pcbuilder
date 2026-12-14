import test from 'node:test';
import assert from 'node:assert/strict';
import {peripherals,sanitizeWorkplace,peripheralQuote} from '../dist/peripherals.js';
import {SETUP_PALETTES,pickColorSetup} from '../dist/color-setups.js';
import {chairDimensions} from '../dist/chair-dimensions.js';
import {createChairModel,chairPlacement} from '../dist/chair-model.js';
import {demoBuild} from '../dist/catalog.js';
import {Box3,Vector3,Matrix4} from '../dist/vendor/three.module.js';
import {deskMatLayout,DESK_Y,surfaceHeight,supportedPoints,WIRE_RADIUS} from '../dist/peripheral-connections.js';
import {cableCurve} from '../dist/cable-geometry.js';
import {createDeskMat} from '../dist/desk-mat-model.js';

test('catalog finishes, supported desk surfaces and prices survive setup selection',()=>{
 for(const {id} of SETUP_PALETTES){
  const plan=pickColorSetup(id,demoBuild);
  assert.equal(plan.items.find(p=>p.category==='case').match,'exact');
  assert.notEqual(plan.items.find(p=>p.category==='mat').match,'neutral');
  assert.deepEqual(sanitizeWorkplace(plan.selection),plan.selection);
 }
 for(const p of peripherals.filter(p=>p.category==='mat')){
  const layout=deskMatLayout(p),bounds=new Box3().setFromObject(createDeskMat(p,layout));
  const size=bounds.getSize(new Vector3());
  for(const [i,n] of [size.x,size.z,size.y].entries())assert.ok(Math.abs(n-p.dimensions[i]/100)<1e-5);
  assert.equal(surfaceHeight(1.8,2,layout),DESK_Y+layout.height);
  assert.equal(surfaceHeight(-1.9,2,layout),layout.w<6?DESK_Y:DESK_Y+layout.height);
  const points=supportedPoints([[-8,0,2],[layout.x,0,2],[8,0,2]],layout);
  for(const [x,y,z] of points)assert.ok(Math.abs(y-surfaceHeight(x,z,layout)-WIRE_RADIUS)<1e-6);
  if(p.offers.usd)assert.equal(peripheralQuote({mat:p.id},'ru',Date.parse('2026-11-25')).totals.USD,p.offers.usd.price);
  else{
   const now=Date.parse(p.offers.ru.date);
   assert.equal(peripheralQuote({mat:p.id},'ru',now).totals.RUB-peripheralQuote({},'ru',now).totals.RUB,p.offers.ru.price);
  }
 }
});
test('A keyboard lead crossing only a corner of the mat stays on the hem',()=>{
 const mat=deskMatLayout(peripherals.find(p=>p.id==='defender-black-xxl'));
 const path=supportedPoints([[-2.46,0,1.045],[3.303,0,-1.181]],mat);
 const wire=cableCurve(path,.12);
 for(const segment of wire.curves)for(let i=0;i<=64;i++){
  const {x,y,z}=segment.getPoint(i/64);
  assert.ok(y-.018>=surfaceHeight(x,z,mat)-.0008);
 }
});

test('all chair variants have front and rear upholstery and detailed reclining hardware within the mesh budget',()=>{
 for(const chair of peripherals.filter(p=>p.category==='chair')){
  const model=createChairModel(chair,{withTexture:false});
  for(const name of ['quilted-back-insert','rear-tailored-panel','double-needle-stitching','hinge-cap','panel-welt','slide-buckle'])assert.ok(model.getObjectByName(name),chair.id+' '+name);
  const fit=chairDimensions(chair),box=new Box3().setFromObject(model);
  assert.ok(Math.abs(box.min.y)<1e-6&&Math.abs(box.max.y-fit.height)<1e-5,chair.id+' height');
  for(const [name,y] of [['armrest-left',fit.armHeight],['armrest-right',fit.armHeight],['seat',fit.seatHeight]]){
   const part=new Box3().setFromObject(model.getObjectByName(name));
   assert.ok(Math.abs(part.max.y-y)<.006,chair.id+' '+name);
  }
  const pos=chairPlacement(chair);model.position.set(...pos.position);model.rotation.y=pos.rotation;
  model.updateMatrixWorld(true);
  const world=new Box3(),matrix=new Matrix4();
  model.traverse(o=>{
   if(!o.geometry)return;
   o.geometry.computeBoundingBox();
   if(!o.isInstancedMesh)return world.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,matrix);world.union(o.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(o.matrixWorld)));
   }
  });
  assert.ok(world.min.z>4.1,chair.id+' clears desk');
  let triangles=0,guides=0;
  model.traverse(o=>{
   if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)*(o.count||1)/3;
   if(o.name==='belt-guide')guides++;
  });
  assert.equal(guides,chair.chairAppearance?2:0);
  assert.ok(triangles<22000,chair.id+' '+triangles);
 }
});
