import assert from 'node:assert/strict';
import test from 'node:test';
import {catalog,demoBuild,resolve} from '../dist/catalog.js';
import {caseLayout,gpuLayout,TRAY_X} from '../dist/layout.js';
import {fanHub,fanMounts,fanBranchRoute} from '../dist/fan-layout.js';
import {aioPlacement,coolantHoses,radiatorFanBranches} from '../dist/aio.js';
import {cablesFor,portsFor,crossesSolid} from '../dist/wiring.js';
import {cableCurve,routeTube,strandPoints,harnessGeometry} from '../dist/cable-geometry.js';

function clearsFan(point,center,axis,rotorRadius,leadRadius){
 const delta=point.toArray().map((v,i)=>v-center[i]);
 const axial=Math.abs(delta.splice(axis,1)[0]);
 return axial>.115+leadRadius||Math.hypot(...delta)>rotorRadius+leadRadius;
}

test('Both orientations of every retail fan carry their cable outside the rotor to a mounted splitter',()=>{
 for(const chassis of catalog.case){
  const build={...demoBuild,case:chassis.id},slots=fanMounts(build);
  for(const slot of slots)for(const direction of ['in','out']){
   const hub=fanHub(build,direction),route=fanBranchRoute(build,{slot:slot.id,direction});
   assert.ok(Math.abs(hub[0]-.105/2-(TRAY_X+.0175))<.008);
   const points=cableCurve(route,.04).getSpacedPoints(160);
   for(const other of slots)assert.ok(points.every(p=>clearsFan(p,other.position,other.normal.findIndex(Boolean),other.size*.40,.008)),chassis.id+'/'+slot.id+'/'+direction+' crosses '+other.id);
  }
 }
});

test('Panoramic side fans leave clearance for the splitter and its motherboard lead',()=>{
 for(const chassis of catalog.case.filter(part=>part.leftFanCount)){
  const build={...demoBuild,case:chassis.id};
  const lead=cablesFor(build).find(cable=>cable.id==='frontFan');
  assert.deepEqual(lead.points[0],fanHub(build,'in'));
  const points=cableCurve(lead.points).getSpacedPoints(160);
  for(const slot of fanMounts(build).filter(slot=>slot.wall==='left')){
   assert.ok(lead.points[0][1]-.095>slot.position[1]+slot.size/2);
   assert.ok(points.every(point=>clearsFan(point,slot.position,0,slot.size*.40,.03)),chassis.id);
  }
 }
});

test('Right-angle USB harnesses enter along the board edge and clear the graphics card',()=>{
 for(const gpu of catalog.gpu){
  const build={...demoBuild,gpu:gpu.id,case:'ch560-white'},layout=gpuLayout(gpu,resolve(build).motherboard);
  for(const cable of cablesFor(build).filter(c=>['usb3','usbC'].includes(c.id))){
   const [x,y,z]=cable.points.at(-1),entry=cable.points.at(-2);
   assert.equal(portsFor(build)[cable.id].axis,'z');
   assert.deepEqual(entry.slice(0,2),[x,y]);assert.ok(entry[2]>z+.12);
   const finBack=-.84+.175*layout.width/1.6;
   const points=cableCurve(cable.points).getSpacedPoints(150);
   assert.ok(points.every(p=>p.y>layout.top+.06||p.y<layout.bottom-.08||p.z>layout.end+.04||p.x+cable.radius<finBack),gpu.id+'/'+cable.id);
  }
 }
});

test('Radiator hoses and splitter branches avoid their fan rotors in each supported case',()=>{
 for(const chassis of catalog.case)for(const cooler of catalog.cooler.filter(c=>c.type==='aio')){
  const build={...demoBuild,case:chassis.id,cooler:cooler.id},parts=resolve(build);
  const frame=caseLayout(chassis,parts.gpu,cooler),a=aioPlacement(parts,frame);
  if(!a)continue;
  const hoses=coolantHoses(a,frame),branches=radiatorFanBranches(a);
  assert.equal(branches.length,a.fans.length-1);
  assert.ok(cableCurve(hoses[0],.22).getPointAt(.5).distanceTo(cableCurve(hoses[1],.22).getPointAt(.5))>.088);
  for(const [type,routes,fillet,radius] of [['hose',hoses,.22,.044],['branch',branches,.045,.012]]){
   for(const route of routes){
    if(type==='branch')assert.deepEqual(route.at(-1),a.fanSource);
    const points=cableCurve(route,fillet).getSpacedPoints(140);
    for(const fan of a.fans)assert.ok(points.every(p=>clearsFan(p,fan,a.wall==='top'?1:2,.48,radius)),[chassis.id,cooler.id,type].join('/'));
   }
  }
 }
});

test('Swept leads clear every compatible radiator, its intake and the tray roof',()=>{
 assert.ok(crossesSolid([-2,0,0],[2,0,0],[0,0,0],[1,1,1],.01));
 assert.ok(!crossesSolid([-2,0,1.05],[2,0,1.05],[0,0,0],[1,1,1],.01));
 for(const chassis of catalog.case)for(const cooler of catalog.cooler.filter(c=>c.type==='aio')){
  const build={...demoBuild,case:chassis.id,cooler:cooler.id},a=aioPlacement(resolve(build),caseLayout(chassis));
  if(!a)continue;
  const top=a.wall==='top';
  const half=top?[.6,a.radDepth/2,a.length/2]:[.6,a.length/2,a.radDepth/2];
  const fan=top?[.60,a.fanDepth/2,.60]:[.60,.60,a.fanDepth/2];
  for(const cable of cablesFor(build)){
   const id=chassis.id+'/'+cooler.id+'/'+cable.id;
   for(const i of new Set([0,cable.strands-1])){
    const path=cableCurve(strandPoints(cable,i)).getPoints(10).map(p=>p.toArray());
    for(let n=1;n<path.length;n++){
     const [prev,next]=[path[n-1],path[n]];
     assert.ok(!crossesSolid(prev,next,a.position,half,cable.radius),id+' through radiator');
     assert.ok(next[1]+cable.radius<=4.68,id+' through roof');
     if(cable.id==='cpuFan'&&Math.hypot(...prev.map((v,k)=>v-a.fanSource[k]))<.12)continue;
     for(const pos of a.fans)assert.ok(!crossesSolid(prev,next,pos,fan,cable.radius),id+' through fan');
    }
   }
  }
 }
});

test('A complete harness uses one draw with fewer subdivisions and all original strands',()=>{
 for(const cable of cablesFor({...demoBuild,case:'h7-flow',gpu:'rx7900xtx-pulse',cooler:'aio-le360-v2'})){
  const g=harnessGeometry(cable);
  const segments=Math.max(72,cable.points.length*14);
  assert.ok(g.index.count<cable.strands*segments*5*6);
  assert.equal(g.attributes.position.count/6-g.index.count/30,cable.strands);
  assert.equal(g.attributes.color.count,g.attributes.position.count);
  assert.ok(g.attributes.position.count<65536);
  assert.ok(g.attributes.position.array.every(Number.isFinite));
  g.dispose();
 }
});

test('ATX and EPS strands keep separate vertical paths across all PSU lengths',()=>{
 for(const psu of catalog.psu){
  const paths=cablesFor({...demoBuild,psu:psu.id}).filter(c=>['atx','eps','eps2'].includes(c.id));
  const channels=[];
  for(const cable of paths)for(let i=0;i<cable.strands;i++){
   const points=strandPoints(cable,i);
   assert.equal(points[2][2],points[3][2]);
   assert.ok(channels.every(z=>Math.abs(z-points[2][2])>=2*cable.radius),psu.id+'/'+cable.id);
   channels.push(points[2][2]);
  }
 }
});

test('Straight cables use two rings and bent cables preserve the fillet and exact plugs',()=>{
 const straight=routeTube([[1,0,0],[1,0,10]],.02);
 assert.equal(straight.attributes.position.count,12);
 const tube=routeTube([[0,0,0],[2,0,0],[2,2,0]],.02,6,.1);
 const pos=tube.attributes.position;
 const center=index=>[0,1,2].map(axis=>{
  let value=0;
  for(let i=0;i<6;i++)value+=pos.array[3*(index*7+i)+axis];
  return value/6;
 });
 const last=pos.count/7-1;
 assert.ok(last>4&&last<14);
 for(const [index,point] of [[0,[0,0,0]],[1,[1.9,0,0]],[last-1,[2,.1,0]],[last,[2,2,0]]]){
  assert.ok(center(index).every((v,k)=>Math.abs(v-point[k])<1e-5));
 }
 straight.dispose();tube.dispose();
});
