import test from 'node:test';
import assert from 'node:assert/strict';
import {demoBuild,emptyBuild,sanitizeBuild,catalog} from '../dist/catalog.js';
import {compatibility,thermalTargets,advanceThermals,summarizePrices} from '../dist/engine.js';
const base={load:'stress',ambient:22,front:60,rear:60,cpuFan:60};
test('Both AMD generations work with matching DDR and socket',()=>{assert.equal(compatibility(demoBuild).ready,true);assert.equal(compatibility({...demoBuild,cpu:'r5-5600',motherboard:'b550',ram:'ddr4-32'}).ready,true);});
test('DDR4 on DDR5 motherboard blocks simulation and identifies both parts',()=>{const c=compatibility({...demoBuild,ram:'ddr4-32'});assert.equal(c.ready,false);assert.ok(c.errors.some(e=>e.code==='memory'&&e.parts.includes('motherboard')&&e.parts.includes('ram')));});
test('Socket mismatch and insufficient power are errors',()=>{assert.ok(compatibility({...demoBuild,cpu:'r5-5600'}).errors.some(e=>e.code==='socket'));assert.ok(compatibility({...demoBuild,gpu:'rtx3090',psu:'pk550'}).errors.some(e=>e.code.startsWith('power')));});
test('No false incompatibility from DDR5 EXPO 6000 exceeding JEDEC CPU speed',()=>{const c=compatibility(demoBuild);assert.equal(c.errors.length,0);assert.ok(c.warnings.some(w=>w.includes('EXPO')));});
test('Incomplete builds cannot simulate',()=>{assert.equal(compatibility(emptyBuild()).ready,false);assert.equal(compatibility(emptyBuild()).missing.length,7);});
test('Unknown and cross-category IDs in shared links are discarded',()=>{assert.equal(sanitizeBuild({cpu:'rtx3090',gpu:'<script>'}).cpu,null);assert.equal(sanitizeBuild(null).case,'cc560');});
test('Increasing CPU fan speed cools an otherwise identical build',()=>{const slow=thermalTargets(demoBuild,{...base,cpuFan:25}),fast=thermalTargets(demoBuild,{...base,cpuFan:100});assert.ok(fast.cpu<slow.cpu);});
test('Increasing case airflow lowers case temperature',()=>{assert.ok(thermalTargets(demoBuild,{...base,front:100,rear:100}).case<thermalTargets(demoBuild,{...base,front:20,rear:20}).case);});
test('Higher room temperature increases component temperatures; load heats',()=>{assert.ok(thermalTargets(demoBuild,{...base,ambient:30}).cpu>thermalTargets(demoBuild,base).cpu);assert.ok(thermalTargets(demoBuild,base).gpu>thermalTargets(demoBuild,{...base,load:'idle'}).gpu);});
test('Thermal limiting reduces power and preserves physically ordered temperatures',()=>{const b={...demoBuild,cpu:'r9-7900x',gpu:'rtx3090'};const t=thermalTargets(b,{...base,ambient:35,front:0,rear:0,cpuFan:0});assert.ok(t.cpuThrottle);assert.ok(t.cpuPower<230);assert.ok(t.cpu<=95&&t.cpu>=t.case&&t.case>=35);assert.ok(t.gpu<=93&&t.gpu>=t.case);assert.ok(Object.values(t).filter(v=>typeof v==='number').every(Number.isFinite));});
test('Time integration approaches equilibrium without jumping or overshoot',()=>{const cold={cpu:22,gpu:22,case:22,ram:22,storage:22},target=thermalTargets(demoBuild,base),next=advanceThermals(cold,target,.25);assert.ok(next.cpu>22&&next.cpu<target.cpu);assert.deepEqual(advanceThermals(cold,target,0),cold);});
test('Unknown prices are not represented as a complete zero-value total',()=>{const s=summarizePrices(demoBuild,{'r5-7600':{price:12345}});assert.equal(s.total,12345);assert.equal(s.complete,false);assert.equal(s.known,1);assert.equal(s.count,8);});
test('All supported catalog combinations are numerically stable',()=>{for(const cpu of catalog.cpu)for(const gpu of catalog.gpu)for(const cooler of catalog.cooler)for(const ambient of [10,22,35])for(const speed of [0,50,100]){const t=thermalTargets({...demoBuild,cpu:cpu.id,gpu:gpu.id,cooler:cooler.id},{...base,ambient,front:speed,rear:speed,cpuFan:speed});assert.ok(t.case>=ambient);assert.ok(t.cpu>=t.case-1e-6);assert.ok(t.gpu>=t.case-1e-6);assert.ok(Number.isFinite(t.power));}});

test('Manual component loads independently raise draw and temperature from idle',()=>{
 const idle={cpu:0,gpu:0,ram:0,storage:0};
 const calculate=componentLoads=>thermalTargets(demoBuild,{...base,componentLoads});
 const atRest=calculate(idle);
 for(const key of Object.keys(idle)){
  const loaded=calculate({...idle,[key]:100});
  assert.ok(atRest[key+'Power']>0);
  assert.ok(loaded[key+'Power']>atRest[key+'Power']);
  assert.ok(loaded[key]>atRest[key]);
  assert.ok(loaded.power>atRest.power);
  for(const other of Object.keys(idle).filter(other=>other!==key)){
   assert.equal(loaded[other+'Power'],atRest[other+'Power']);
  }
  assert.equal(calculate({...idle,[key]:120}).power,loaded.power);
  assert.equal(calculate({...idle,[key]:-20}).power,atRest.power);
  assert.equal(thermalTargets({...demoBuild,[key]:null},{...base,componentLoads:idle})[key+'Power'],0);
 }
});

test('The roof loop exhausts heat outside, a front radiator heats intake air',()=>{
 const calculate=chassis=>thermalTargets({...demoBuild,case:chassis,cooler:'aio-le360-v2'},{load:'stress',cpuFan:80,ambient:22});
 const top=calculate('h7-flow'),front=calculate('cc560');
 assert.ok(top.exhaustHeat>0&&top.exhaustHeat<top.cpuPower);
 assert.equal(front.exhaustHeat,0);
 for(const t of [top,front]){
  const generated=t.cpuPower+t.gpuPower+t.ramPower+t.storagePower+25;
  const rejected=t.exhaustHeat+(t.case-t.ambient)*(8+9*Math.sqrt(t.cooling.effective));
  assert.ok(Math.abs(generated-rejected)<.01);
  assert.ok(t.psuLoss>0&&Number.isFinite(t.rpm.rear));
 }
});
test('Thermal response has the same time scale at different frame rates',()=>{
 const t=thermalTargets(demoBuild,{load:'stress'}),initial={case:22,cpu:22,cooler:22,gpu:22};
 function run(fps){
  let x=initial;
  for(let n=0;n<fps*10;n++)x=advanceThermals(x,t,1/fps);
  return x;
 }
 const slow=run(4),fast=run(60);
 for(const k of Object.keys(initial))assert.ok(Math.abs(slow[k]-fast[k])<.001,k);
 assert.ok(fast.cpu>fast.cooler&&fast.cooler>fast.case);
});
