import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog,byId,resolve} from '../dist/catalog.js';
import {valueParts} from '../dist/catalog-value.js';
import {valuePeripherals} from '../dist/peripherals-value.js';
import {isVerified} from '../dist/verification.js';
import {productImages} from '../dist/product-images.js';
import {autoBuild} from '../dist/autobuild.js';
import {compatibility,thermalTargets} from '../dist/engine.js';
import {cablesFor,connectionAfterDrop,portsFor,wiringMissing,reconcileConnections} from '../dist/wiring.js';
import {caseLayout,sataHeaders,psuCableSource,SATA_MOUNT} from '../dist/layout.js';

const build=Object.fromEntries(Object.entries(valueParts).map(([k,parts])=>[k,parts[0].id]));
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const prices=Object.fromEntries(read('../research/offers-2026-12-14.json').offers.map(o=>[o.id,o]));

test('Each value category has new hardware, local photos and identified ruble quotes',()=>{
 const desk=Object.groupBy(valuePeripherals,p=>p.category);
 const photos=read('../dist/peripheral-images.json');
 assert.equal(Object.keys(valueParts).length,8);
 assert.equal(Object.keys(desk).length,5);
 for(const items of [...Object.values(valueParts),...Object.values(desk)]){
  assert.ok(items.length>=2);
  for(const p of items){
   const item=prices[p.id];
   assert.ok(p.sku&&item?.currency==='RUB'&&item.price>0&&item.store,p.id);
   assert.equal(new URL(item.url).protocol,'https:');
   if(byId[p.id])assert.ok(isVerified(byId[p.id])&&productImages[p.id]?.image,p.id);
   else assert.ok(photos[p.id]?.image,p.id);
  }
 }
});

test('Budget AM4 builds respect BIOS, memory, cooler and board constraints',()=>{
 for(const cpu of valueParts.cpu)for(const mb of valueParts.motherboard){
  const pc={...build,cpu:cpu.id,motherboard:mb.id};
  const check=compatibility(pc);
  assert.ok(check.ready,JSON.stringify(check.errors));
  if(cpu.id==='r3-1200-af')assert.ok(check.warnings.some(w=>w.includes('P3.70')));
  assert.ok(compatibility({...pc,motherboard:'b550m-aorus-elite'}).errors.some(e=>e.code==='cpu-generation'));
 }
 assert.ok(!compatibility({...build,ram:catalog.ram.find(p=>p.memory==='DDR5').id}).ready);
 assert.ok(!compatibility({...build,cpu:'r9-5950x'}).ready);
});

test('An office build respects stock, the budget and the office capacity floor',()=>{
 const now=Date.UTC(2026,11,14,9);
 const result=autoBuild({purpose:'office',budget:25000,prices,now,allowEstimates:false});
 assert.equal(result.status,'ok');
 const p=resolve(result.build);
 assert.ok(compatibility(result.build).ready);
 assert.ok(result.quote.rows.every(r=>!r.quote.estimated&&r.quote.availability!=='out-of-stock'));
 assert.ok(result.quote.rows.reduce((n,r)=>n+r.quote.price,0)<=25000);
 assert.ok(p.ram.capacity>=4&&p.storage.capacity>=120);
 assert.equal(autoBuild({purpose:'game',budget:25000,prices,now,allowEstimates:false}).build,undefined);
 assert.ok(Object.values(thermalTargets(result.build)).every(v=>typeof v!=='number'||Number.isFinite(v)));
});

test('A 2.5-inch drive needs both SATA leads at the actual power and data sockets',()=>{
 const keys=['sataPower','sataData'];
 for(const drive of valueParts.storage.filter(p=>p.sata))for(const psu of [build.psu,catalog.psu.find(p=>p.modular).id]){
  const pc={...build,psu,storage:drive.id},p=resolve(pc);
  const cables=cablesFor(pc),ports=portsFor(pc);
  const lead=id=>cables.find(c=>c.id===id);
  assert.deepEqual(lead('sataData').points[0],sataHeaders(p.motherboard)[0]);
  assert.deepEqual(lead('sataPower').points[0],psuCableSource(p.psu,'sataPower',caseLayout(p.case)));
  let connections=cables.filter(c=>!keys.includes(c.id)).map(c=>c.id);
  for(const id of keys){
   assert.deepEqual(lead(id).points.at(-1),ports[id].position);
   assert.equal(ports[id].position[1],SATA_MOUNT.y-SATA_MOUNT.length/2);
   assert.ok(wiringMissing(pc,'manual',connections).some(c=>c.id===id));
   assert.equal(connectionAfterDrop(pc,null,'manual',connections,id,'atx'),null);
   connections=connectionAfterDrop(pc,null,'manual',connections,id,id).connections;
  }
  assert.equal(wiringMissing(pc,'manual',connections).length,0);
  for(const [slot,remaining] of [['storage',[]],['motherboard',['sataPower']],['psu',['sataData']]]){
   const after={...pc,[slot]:null};
   assert.deepEqual(reconcileConnections(pc,after,connections).filter(id=>keys.includes(id)),remaining);
  }
  const m2={...pc,storage:'kingspec-ne-128'};
  assert.ok(!cablesFor(m2).some(c=>keys.includes(c.id)));
  assert.ok(!reconcileConnections(pc,m2,connections).some(id=>keys.includes(id)));
 }
});
