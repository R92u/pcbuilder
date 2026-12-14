import assert from 'node:assert/strict';
import test from 'node:test';
import {catalog,resolve,demoBuild,byId} from '../dist/catalog.js';
import {cablesFor} from '../dist/wiring.js';
import {caseLayout,psuFront,boardLayout,dimmHeight,dimmPositions,CPU_CENTER,coolerLayout,TRAY_X,SATA_MOUNT,trayOpenings,gpuLayout,GPU_PASS,LOWER_PASSES} from '../dist/layout.js';
import {fanMounts,fanBranchRoute,sanitizeFanLayout} from '../dist/fan-layout.js';
import {aioPlacement,coolantHoses,radiatorFanBranches} from '../dist/aio.js';
import {cableCurve,strandPoints} from '../dist/cable-geometry.js';
function check(build){
 const p=resolve(build),f=caseLayout(p.case),b=boardLayout(p.motherboard),c=gpuLayout(p.gpu,p.motherboard),cl=coolerLayout(p.cooler,p.ram,p.cpu.socket),a=aioPlacement(p,f),holes=trayOpenings(f);
 const probes=[],xc=CPU_CENTER.x,yc=CPU_CENTER.y+b.dy,zc=CPU_CENTER.z+b.dz;
 const box=(id,x1,x2,y1,y2,z1,z2)=>probes.push({id,min:[x1,y1,z1],max:[x2,y2,z2]});
 const fan=(id,axis,point,r,thick)=>probes.push({id,axis,point,r,thick});
 if(f.openBottom){
  const focus=f.slots===7,bayTop=focus?4.346:3.935,depth=focus?.943:.694;
  const x=(f.side+f.back)/2+.046;
  box('bay',x-.76,x+.76,bayTop-(focus?2:1)*.409-.0095,bayTop,f.front-depth+.033,f.front+.033);
  const end=f.front-(focus?.276:.06);
  box('drive cage',-.694,.394,f.floor,f.floor+(focus?2:3)*.283+.059,end-1.10,end);
 }
 box('pcb',-.935,-.913,b.bottom,b.top,-1.83,b.front);
 box('rearIO',-.945,-.509,2.699,4.234,-2.14,-1.753);
 box('psu',-.9,.6,f.floor+.02,f.floor+.88,-2.12,psuFront(p.psu));
 box('cpu',-.895,xc, yc-.2,yc+.2,zc-.2,zc+.2);
 if(p.storage?.sata)box('SSD',-1.13,-1.056,1.67,2.67,SATA_MOUNT.z-.349,SATA_MOUNT.z+.349);
 else box('m2',-.82,-.755,b.m2.y-.11,b.m2.y+.11,Math.min(b.m2.connectorZ,b.m2.screwZ),Math.max(b.m2.connectorZ,b.m2.screwZ));
 for(const z of dimmPositions(p.motherboard,p.ram.modules))box('ram',-.904,-.904+dimmHeight(p.ram)/100,b.dimmY-.645,b.dimmY+.645,z-.043,z+.043);
 box('gpu',-.735,c.edgeX-.008,c.bottom,c.top+.037,c.rear+.09,c.end-.024);
 if(!p.cooler.topDown&&p.cooler.type!=='aio'){
  for(const z of cl.towers)box('fins',cl.finStart,cl.top,yc-(cl.width-.032)/2,yc+(cl.width-.032)/2,z+b.dz-cl.finDepth/2,z+b.dz+cl.finDepth/2);
  for(let i=0;i<Math.max(p.cooler.fans||1,1);i++){
   const s=cl.sizes[i]||cl.size;
   fan('cooler',2,[cl.fanCenters[i],yc,cl.fanZ[i]+b.dz],s*.394,cl.fanDepth/2);
  }
 }else if(p.cooler.topDown)fan('cooler',0,[cl.fanX,yc,zc],cl.size*.395,cl.depth*.46);
 else box('pump',-.63,a?.pumpX+.109||-.05,yc-.36,yc+.36,zc-.385,zc+.385);
 const branches=[];
 const fans=sanitizeFanLayout(build),mounts=fanMounts(build);
 for(const q of fans){const s=mounts.find(s=>s.id===q.slot);fan(s.wall,s.normal.findIndex(Boolean),s.position,s.size*.396,.105);branches.push({id:q.slot,points:fanBranchRoute(build,q),radius:.008})}
 if(a){for (const v of a.fans)fan('radiator fan',a.wall==='top'?1:2,v,.48,a.fanDepth/2);const half=a.wall==='top'?[.6,a.radDepth/2,a.length/2]:[.6,a.length/2,a.radDepth/2];probes.push({id:'radiator',min:a.position.map((v,i)=>v-half[i]),max:a.position.map((v,i)=>v+half[i])});
 for(const points of coolantHoses(a,f))branches.push({id:'hose',points,radius:.044,fillet:.22});
 for(const points of radiatorFanBranches(a))branches.push({id:'aio-branch',points,radius:.012})}
 // Check the center and both outer wires of each bent ribbon, including
 // the thickness of the insulation. Plugs may enter their own sockets.
 for(const h of [...cablesFor(build),...branches]){
  if(['atx','eps','eps2','usb3','usbC','panel','usb2','audio'].includes(h.id)){
   assert.ok(Number.isFinite(h.harnessZ)&&h.points.some(([x,,z])=>x<-1.06&&z===h.harnessZ));
  }
  const r=h.radius,gpu=h.id.startsWith('gpu');
  for(const i of new Set(h.strands?[0,Math.floor(h.strands/2),h.strands-1]:[0])){
   const points=h.strands?strandPoints(h,i):h.points;
   const line=cableCurve(points,h.fillet||.075);
   function scan(pt){
    const {x,y,z}=pt;
    const err=name=>assert.fail([build.case,build.motherboard,build.gpu,build.cooler,build.storage,h.id,i,'crosses',name,pt.toArray().map(x=>x.toFixed(3))].join(' '));
    const a=pt.toArray();
    if(x-r<f.back+.02||x+r>f.side||y-r<f.floor||y+r>f.roof||z-r<f.rear-.018||z+r>f.front+.22)err('outside');
    if(Math.abs(x-TRAY_X)<.0175+r&&y>=f.trayFloor-r&&y<f.ceiling-.03+r&&z>f.rear+.10-r&&z<f.front-(p.case.leftFanCount?.14:.27)+r&&!holes.some((k,i)=>Math.abs(y-k.y)+r+(i?.011:0)<=k.h/2&&Math.abs(z-k.z)+r+(i?.011:0)<=k.w/2))err('tray');
    if(!f.openBottom&&x>-.91-r&&x<f.side-.046+r&&y>=f.shroudY-.045-r&&y<=f.shroudY+r&&z<f.front-.35+r&&!LOWER_PASSES.concat(GPU_PASS).some(w=>Math.max((w===GPU_PASS?Math.abs(x-w.x):x-w.x)+r-w.w/2,Math.abs(z-w.z)+r-w.d/2)<0))err('shroud');
    for(const o of probes){
     if(o.id==='gpu'&&gpu&&x>=c.edgeX-.075&&y>=c.top-.066
      ||o.id==='pump'&&h.id==='pump'&&y<yc-.35
      ||o.id==='pump'&&h.id==='hose'&&z<zc+.47
      ||o.id==='SSD'&&h.id.startsWith('sata')&&y<1.702
      ||o.id==='radiator'&&h.id==='hose'&&pt.distanceTo(line.getPoint(1))<.13)continue;
     if(o.axis!==undefined){
      if(Math.abs(a[o.axis]-o.point[o.axis])>=o.thick+r)continue;
      const j=(o.axis+1)%3,k=(j+1)%3;
      if(Math.hypot(a[j]-o.point[j],a[k]-o.point[k])<o.r+r)err(o.id);
     }else if(a.every((v,k)=>v>=o.min[k]-r&&v<=o.max[k]+r))err(o.id);
    }
   }
   for(const segment of line.curves){
    const n=segment.isLineCurve3?Math.max(1,Math.ceil(segment.getLength()/.017)):7;
    for(let i=0;i<=n;i++)scan(segment.getPoint(i/n));
   }
  }
 }
}
test('Harness, radiator hoses and fan branches clear case metal and components',()=>{
 for(const c of catalog.case){
  for(const [b,g,cl] of [['b650','rtx4060','ak400'],['b650','rx7900xtx-pulse','nh-d15'],['b760m-p-ddr4','rx9070xt-pulse','aio-le240-v2'],['b550m-aorus-elite','rx7900xtx-pulse','aio-le360-v2'],['a520m-a-pro','gt710-afox-1gb','id-cooling-dk01s'],['b450m-hdv-r4','rtx3060','gamma-archer'],['b450m-hdv-r4','rtx4060','ak400']]){
   if((byId[b].form==='ATX'&&c.expansionSlots===4)||byId[g].length>c.gpuLimit||byId[cl].height>c.coolerLimit)continue;
   check({...demoBuild,case:c.id,storage:'netac-sa500-120',gpu:g,cooler:cl,motherboard:b});
  }
 }
 for(const k of ['motherboard','gpu','cooler','psu'])for(const p of catalog[k])check({...demoBuild,case:'h7-flow',[k]:p.id});
});

test('Corner cases with tall towers, low PCIe slots and a high PSU shelf',()=>{
 const setups=[
  ['cc560','a320m-hdv-r4','nh-d15s-chromax','rtx4060','ddr4-32'],
  ['4000d-airflow','a320m-hdv-r4','nh-d15','rtx4060','ddr4-32'],
  ['h7-flow','b550m-pro-vdh-wifi','aio-le360-v2','rtx4060','ddr4-32'],
  ['matrexx30','b760m-p-ddr4','ag400','rtx4060','ddr4-32'],
  ['focus-g-red','b650','ak400','rtx5090-ventus3x-oc','ddr5-32'],
  ['focus-g-red','b550','nh-d15','rtx3060','mem-psd44g266681']
 ];
 for(const [chassis,motherboard,cooler,gpu,ram] of setups){
  const cpu=byId[motherboard].socket==='AM5'?'r5-7600':byId[motherboard].socket==='AM4'?(motherboard==='a320m-hdv-r4'?'r3-1200-af':'r5-5600'):'i3-12100f';
  check({case:chassis,cpu,motherboard,cooler,gpu,ram,storage:'netac-sa500-120',psu:'a1250gl'});
 }
});
