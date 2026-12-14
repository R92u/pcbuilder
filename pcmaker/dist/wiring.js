import {aioPlacement} from './aio.js';
import {fanHub,sanitizeFanLayout} from './fan-layout.js';
import {headerMounts} from './board-mounts.js';
import {resolve} from './catalog.js';
import {LOWER_PASSES,BOARD_REAR,caseLayout,gpuLayout,psuFront,GPU_TOP,coolerLead,CABLE_CHANNEL_X,boardLayout,sataHeaders,SATA_MOUNT,GPU_PASS,psuCableSource,frontIOPosition} from './layout.js';

// Coordinates are schematic assembly locations, not a manufacturing drawing.
export const ports = {
  atx: {name:'ATX · 24 pin', position:[-.68,3.42,.66]},
  eps: {name:'CPU_PWR · 8 pin', position:[-.68,4.13,-1.30]},
  eps2: {name:'CPU_PWR2 · 8 pin', position:[-.68,4.13,-.98]},
  gpu16: {name:'GPU · 16 pin', position:[.48,GPU_TOP+.06,-.12],axis:'x'},
  gpu1: {name:'GPU · 8 pin №1', position:[.48,GPU_TOP+.06,-.12],axis:'x'},
  gpu2: {name:'GPU · 8 pin №2', position:[.48,GPU_TOP+.06,.18],axis:'x'},
  gpu3: {name:'GPU · 8 pin №3', position:[.48,GPU_TOP+.06,.48],axis:'x'},
  pump: {name:'PUMP / SYS_FAN · питание помпы',position:[-.64,4.12,-.25]},
  cpuFan: {name:'CPU_FAN · 4 pin', position:[-.64,4.12,.58]},
  frontFan: {name:'SYS_FAN · вдув', position:[-.65,2.75,.64]},
  rearFan: {name:'SYS_FAN · выдув', position:[-.65,3.85,-1.58]},
  usb3: {name:'JUSB3 · 19 pin', position:[-.855,2.43,.67],axis:'z'},
  usbC: {name:'USB-C · Type-E', position:[-.855,3.00,.67],axis:'z'},
  usb2: {name:'JUSB · 9 pin', position:[-.65,1.44,-.10]},
  audio: {name:'JAUD1 · HD AUDIO', position:[-.65,1.44,-1.50]},
  sataData: {name:'SSD · SATA 7 pin',position:[SATA_MOUNT.x,SATA_MOUNT.y-.5,SATA_MOUNT.z-.137],axis:'-y'},
  sataPower: {name:'SSD · питание SATA 15 pin',position:[SATA_MOUNT.x,SATA_MOUNT.y-.5,SATA_MOUNT.z+.065],axis:'-y'},
  panel: {name:'JFP1 · кнопки / LED', position:[-.65,1.44,.58]}
};
export function portsFor(build={}){
 const p=resolve(build),map=Object.fromEntries(Object.entries(ports).map(([key,value])=>[key,{...value,position:[...value.position]}]));
 const b=boardLayout(p.motherboard),edge=b.front-.077;
 const [supplyY,eps,cpu,pump,audio,usb,panel,usbY,frontY,backY,backZ]=headerMounts[p.motherboard?.id]||headerMounts.b550;
 const z=mm=>BOARD_REAR+mm/100,y=mm=>b.top-mm/100;
 map.atx.position=[-.747,y(supplyY),edge];
 map.eps.position=[-.764,y(b.hdv?20:7),z(eps)];
 map.eps2.position=[-.764,y(7),z(eps)+.232];
 const fan=(id,fy,fz)=>{
  map[id].position=[-.805,fy,fz];map[id].axis='x';
 };
 const split=(a,b,name)=>{
  const port=map[a], [,py,pz]=port.position;
  for(const [id,dz] of [[a,.067],[b,-.067]]){
   fan(id,py,pz+dz);
   map[id].position[0]=-.744;map[id].split=name;
   map[id].name='Разветвитель '+name+' · '+({cpuFan:'радиатор',pump:'помпа',frontFan:'вдув',rearFan:'выдув'})[id];
  }
 };
 fan('cpuFan',y(5),z(cpu));
 fan('frontFan',y(frontY),edge);
 fan('rearFan',y(backY),z(backZ));
 if(pump)fan('pump',y(5),z(pump));
 else{
  const single=p.motherboard?.systemFanHeaders===1;
  if(single){
   fan('frontFan',y(backY),z(backZ));split('cpuFan','pump','CPU_FAN');
  }else{
   fan('pump',y(backY),z(backZ));map.pump.name='SYS_FAN · питание помпы';
   fan('frontFan',y(5),b.front-.145);
  }
  split('frontFan','rearFan','SYS_FAN');
 }
 map.usb3.position=[-.85,y(usbY),b.front+.018];
 map.usbC.position=[-.85,y(usbY+24),b.front+.018];
 map.panel.position[2]=z(panel);
 map.usb2.position[2]=z(usb);
 map.audio.position[2]=z(audio);
 const gpu=gpuLayout(p.gpu||{},p.motherboard),count=Math.max(1,p.gpu?.connectors||1);
 const firstZ=Math.min(.143-(count-1)*.15,gpu.end-.264-(count-1)*.30);
 for(const [key,index] of [['gpu16',0],['gpu1',0],['gpu2',1],['gpu3',2]])map[key].position=[gpu.edgeX-.043,gpu.top-.023,firstZ+index*.30];
 for(const key of ['audio','usb2','panel']){
  const down=p.motherboard?.form==='Micro-ATX';
  map[key].position=[down?-.871:-.787,b.bottom+(down?.022:.046),map[key].position[2]];
  map[key].axis=down?'-y':'x';
 }
 if(b.hdv){
  map.usb2.position=[-.85,2.582,b.front+.018];map.usb2.axis='z';
 }
 if(p.motherboard?.cpuPowerPinCounts?.[1]===4)map.eps2.name='CPU_PWR2 · 4 pin';
 if(p.motherboard?.cpuPowerPinCounts?.[0]===4)map.eps.name='CPU_PWR · 4 pin';
 return map;
}
// Sweep the centreline against a box inflated by the wire radius. This also
// detects a long straight run whose two endpoints both clear the obstacle.
export function crossesSolid(start,end,center,half,radius){
 let near=0,far=1;
 for(let i=0;i<3;i++){
  const origin=start[i]-center[i],d=end[i]-start[i],extent=half[i]+radius;
  if(Math.abs(d)<1e-8){if(Math.abs(origin)>extent)return false;continue;}
  const a=(-extent-origin)/d,b=(extent-origin)/d;
  near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
  if(near>far)return false;
 }
 return true;
}

function routeFrontLead(start,exit,a,radius){
 const bend=[start[0],exit[1],exit[2]];
 if(a){
  const half=a.wall==='top'?[.6,a.radDepth/2,a.length/2]:[.6,a.length/2,a.radDepth/2];
  const fan=a.wall==='top'?[.6,a.fanDepth/2,.6]:[.6,.6,a.fanDepth/2];
  const obstructed=(p,q)=>crossesSolid(p,q,a.position,half,radius)||
   a.fans.some(f=>crossesSolid(p,q,f,fan,radius));
  if(obstructed(start,bend)||obstructed(bend,exit)){
   const above=a.position[1]+half[1]+.066;
   const lane=a.position[0]-half[0]-.14;
   return [start,[start[0],above,exit[2]],[lane,above,exit[2]],[lane,exit[1],exit[2]],exit];
  }
 }
 return [start,bend,exit];
}

// Every route begins at a rendered socket / strain relief and enters the tray
// only through its apertures. Behind the tray all bends stay in one safe plane.
export function cablesFor(build,fanLayout){
 const p=resolve(build),list=[],targets=portsFor(build),frame=caseLayout(p.case||{},p.gpu,p.cooler),cx=CABLE_CHANNEL_X;
 const radiator=aioPlacement(p,frame),board=boardLayout(p.motherboard);
 const add=(id,name,from,required,points,strands=4,radius=.012,extra={})=>{
  const item={id,name,from,to:targets[id].name,required,points:[...points,targets[id].position],strands,radius,...extra};
  if(from==='Блок питания')item.fixed=!p.psu.modular;
  list.push(item);return item;
 };
 const supply=(id,opening)=>{
  const source=psuCableSource(p.psu,id,frame),atx=id==='atx';
  const exitZ=psuFront(p.psu)+({eps:.215,eps2:.465,atx:.854})[id];
  const laneX=id==='eps'?-1.103:-1.077;
  const [tx,ty,tz]=targets[id].position;
  const x=atx?tx+.276:tx+.195;
  const [y,z]=opening;
  const back=[laneX,source[1],exitZ];
  return {points:[source,[source[0],source[1],exitZ],back,[laneX,y,exitZ],[laneX,y,z],[x,y,z],[x,ty,tz]],
   ribbon:atx?['-x','-xz','yz-','yz-','y','y','y','y']:['x','xz','yz','yz','z','z','z','z']};
 };
 if(p.psu&&p.motherboard){
  const epsY=frame.shift?4.34:4.399;
  for(const [id,opening,index] of [['atx',[targets.atx.position[1],frame.sideIntake?.806:.894]],['eps',[epsY,-1.30],0],['eps2',[epsY,-.86],1]]){
   if(id==='eps2'&&((p.motherboard.epsConnectors??1)<2||(p.psu.epsConnectors??1)<2))continue;
   const atx=id==='atx',pins=atx?12:(p.motherboard.cpuPowerPinCounts?.[index]||8);
   const name=atx?'Питание платы · ATX 24 pin':(index?'Доп. питание':'Питание')+' CPU · EPS '+(pins===4?'4':'4+4')+' pin';
   const {points,ribbon}=supply(id,opening);
   add(id,name,'Блок питания',id!=='eps2',points,pins,atx?.012:pins===4?.011:.0105,{ribbon,harnessZ:points[2][2]});
  }
 }
 if(p.storage?.sata){
  const {y,length}=SATA_MOUNT;
  if(p.motherboard){
   const start=sataHeaders(p.motherboard)[0],z=targets.sataData.position[2];
   const portY=Math.max(2.025,start[1]),lane=-1.131;
   add('sataData','Данные SSD · SATA','Материнская плата · SATA',true,[
    start,...(portY===start[1]?[]:[[start[0],start[1],.855]]),[start[0],portY,.855],[lane,portY,.855],[lane,1.485,.855],[lane,1.485,z],
    [SATA_MOUNT.x,y-length/2-.133,z]],1,.017);
  }
  if(p.psu){
   const start=psuCableSource(p.psu,'sataPower',frame),z=targets.sataPower.position[2],exit=psuFront(p.psu)+.631;
   const bottom=y-length/2;
   add('sataPower','Питание SSD · SATA','Блок питания',true,[
    start,[start[0],start[1],exit],[-1.129,start[1],exit],[-1.129,1.341,exit],[-1.129,1.341,z+.208],[SATA_MOUNT.x,1.341,z],
    [SATA_MOUNT.x,bottom-.098,z]],5,.0085,{ribbon:['-x','-xz','yz-','yz-','y','y','z','z']});
  }
 }
 const gpuIds=p.psu&&p.gpu?(p.gpu.connectorType==='16pin'?(p.psu.connector16pin?['gpu16']:[]):Array.from({length:p.gpu.connectors},(_,i)=>'gpu'+(i+1))):[];
 for(const [i,id] of gpuIds.entries()){
  const [tx,ty,tz]=targets[id].position,lane=(frame.openBottom?.146:GPU_PASS.z)+(i-(gpuIds.length-1)/2)*.208;
  const card=gpuLayout(p.gpu,p.motherboard),x=Math.min(frame.side-.068,tx+(id==='gpu16'?.373:.31));
  const top=frame.openBottom?frame.floor+.883:frame.shroudY;
  const rise=Math.min(card.bottom-.109,top+.138),source=psuCableSource(p.psu,id,frame);
  const midX=GPU_PASS.x-(i-(gpuIds.length-1)/2)*.071;
  const midY=source[1]+(i-1)*.079+(p.psu.modular?0:.104);
  add(id,'Питание GPU · '+(id==='gpu16'?'16 pin':'PCIe 6+2 pin'+(gpuIds.length>1?' №'+(i+1):'')),'Блок питания',true,
   [source,[source[0],source[1],source[2]+.16],[midX,midY,lane],[midX,rise,lane],
    [x,rise+.053,tz],[x,ty,tz]],id==='gpu16'?12:8,id==='gpu16'?.008:.0105,
    {ribbon:['x','x','x','x','z','z','z']});
 }
 if(p.motherboard&&p.cooler?.type==='aio'){
  const a=radiator;if(a){
   const rail=a.position[0]+.65,cross=a.wall==='top'?Math.min(3.95,a.fans[0][1]-.21):3.94;
   const [,y,z]=targets.cpuFan.position;
   const behind=a.wall==='top'?a.position[0]-.694:-.55;
   add('cpuFan','Вентиляторы радиатора · PWM','Разветвитель СЖО',true,[a.fanSource,
    [rail,a.fanSource[1],a.fanSource[2]],[rail,cross,a.fanSource[2]],[rail,cross,.75],
    [behind,cross,.75],[behind,y+.105,.75],[behind,y+.105,z],[behind,y,z]],4,.007,{ribbon:['z','z','x','y','z','z','x','z','z']});
   const [,py,pz]=targets.pump.position,pumpLane=behind-.064;
   const side=-1.034+a.dz,pumpY=2.947+a.dy,pumpClearance=pz>-.58?board.top+.042:Math.max(cross,3.862+a.dy);
   const turn=-.89+a.dz;
   const rise=pumpClearance>cross+.18?[[pumpLane,cross,side],[pumpLane,cross+.135,turn],[pumpLane,pumpClearance,turn]]:[[pumpLane,pumpClearance,side]];
   add('pump','Питание помпы СЖО','Помпа на процессоре',true,[a.pumpSource,
    [a.pumpX,pumpY,-.39+a.dz],[a.pumpX,pumpY,side],[a.pumpX,cross,side],
    ...rise,[pumpLane,pumpClearance,pz],[pumpLane,py,pz]],3,.008,{ribbon:['x','x','x','z','z',...(rise.length>1?['x','x']:[]),'x','z','z']});
  }
 }else if(p.motherboard&&p.cooler){
  const start=coolerLead(p,(p.cooler.fans||1)-1),[x,y,z]=targets.cpuFan.position;
  const railY=frame.shift?4.314:4.373,railX=Math.min(start[0],frame.side-.08);
  add('cpuFan','Вентилятор кулера · PWM','Кулер процессора',true,[start,[railX,railY,start[2]],[railX,railY,z],[x+.168,railY,z],[x+.168,y,z]],4,.007,{ribbon:['z','x','y','z','z','z']});
 }
 if(p.motherboard){
  const fans=sanitizeFanLayout(build,fanLayout),intake=fanHub(build,'in'),exhaust=fanHub(build,'out');
  if(fans.some(f=>f.direction==='in')){
   const [x,y,z]=targets.frontFan.position,edge=p.case?.leftFanCount?.069:.113;
   const xx=-.8+edge;
   const route=z<-.8?[[xx,4.369,.816],[xx,4.369,z],[x+.148,4.369,z],[x+.148,y,z]]:[[xx,y,.816],[x+.16,y,z]];
   add('frontFan','Вдув · разветвитель PWM','Разветвитель вентиляторов на вдув',true,[intake,[xx,intake[1],intake[2]],[xx,intake[1],.816],...route],4,.007,{ribbon:['y','y','x','x',...(z<-.8?['x','z']:[]),'z','z']});
  }
  if(fans.some(f=>f.direction==='out')){
   const [,y,z]=targets.rearFan.position,xx=radiator?.wall==='top'?Math.min(-.553,radiator.position[0]-.677):-.553;
   add('rearFan','Выдув · разветвитель PWM','Разветвитель вентиляторов на выдув',true,[exhaust,[xx,exhaust[1],exhaust[2]],[xx,exhaust[1],z],[xx,y,z]],4,.007,{ribbon:['y','y','x','z','z']});
  }
  const panelName=p.case?.id==='matrexx55-mesh'?'Передняя панель корпуса':'Верхняя панель корпуса';
  const io=(id,radius)=>{
   const start=frontIOPosition(p.case,frame,id);
   const [offsetY,offsetZ]={usb3:[.027,-.168],usbC:[-.026,-.106],audio:[-.016,-.05],usb2:[-.009,.003],panel:[-.012,.058]}[id];
   const topY=4.415+.64*frame.shift+offsetY,topZ=frame.ioZ+offsetZ;
   const lead=routeFrontLead(start,[cx,topY,topZ],radiator,radius);
   if(frame.sideIntake){
    const y={usbC:4.255,usb3:4.183,audio:4.121,panel:4.018}[id];
    const x=id==='audio'||id==='panel'?-1.139:-1.088;
    lead.push([cx,y,topZ],[x,y,.58+offsetZ]);
   }
   return lead;
  };
  for(const [id,name,radius] of [['usb3','Передний USB 3.0',.027],['usbC','Передний USB-C',.022]]){
   if(id==='usbC'&&!(p.case?.usbC&&p.motherboard.usbCHeader))continue;
   const [x,y]=targets[id].position,lead=io(id,radius);
   const roll=frame.sideIntake?(id==='usb3'?.772:.835):(id==='usb3'?.814:.931);
   const [u,,v]=lead.at(-1);
   add(id,name,panelName,false,[...lead,[u,y,v],[u,y,roll],[x,y,roll]],1,radius,{harnessZ:v});
  }
  for(const [id,name,strands,radius] of [['usb2','Передний USB 2.0',5,.006],['audio','Передний аудиоразъём · HD AUDIO',1,.018],['panel','Power / Reset / LED · JFP1',6,.0055]]){
   if(id==='usb2'&&!p.case?.usb2)continue;
   const lead=io(id,radius),[x,y,z]=targets[id].position,topZ=lead.at(-1)[2];
   const bundle=lead.map((_,i)=>i===0?'z':i===lead.length-(frame.sideIntake?3:1)?'yx-':'y');
   if(frame.sideIntake)bundle.splice(-2,2,'-x','z');
   if(targets[id].axis==='z'){
    const [u,,v]=lead.at(-1);
    add(id,name,panelName,false,[...lead,[u+.033,y,v],[u+.033,y,.849],[x,y,.849]],strands,radius,{harnessZ:v,ribbon:[...bundle.slice(0,-1),'z','yz','y','y','y']});
    continue;
   }
   const rear=targets[id].axis==='-y';
   const lane={audio:-1.026,usb2:-.975,panel:-.932}[id];
   if(!rear&&frame.openBottom&&frame.slots===7){
    const level={audio:1.546,usb2:1.485,panel:1.415}[id],lip={audio:.947,usb2:.87,panel:.802}[id];
    const span=x+{audio:.175,usb2:.256,panel:.342}[id];
    add(id,name,id==='panel'?'Кнопки корпуса':panelName,id==='panel',
     [...lead,[cx,level,topZ],[cx,level,lip],[span,level,lip],[span,level,z],[span,y,z]],
     strands,radius,{harnessZ:topZ,ribbon:[...bundle,'-x','-y','-y','y','z','z']});
    continue;
   }
   const under=rear?frame.trayFloor-.067:Math.min(frame.trayFloor-.092,board.bottom-.053);
   const passZ=rear?z:LOWER_PASSES[{audio:0,usb2:1,panel:2}[id]].z;
   const pass=[...lead,[lead.at(-1)[0],under,topZ],[lane,under,topZ],[lane,under,passZ]];
   const approach=Math.max(y-.158,frame.floor+.929);
   const turn=rear?[[-.963,under,z],[-.963,approach,z],[x,approach,z]]:[[x+.163,under,passZ],[x+.163,y,passZ],[x+.163,y,z]];
   const ribbon=[...bundle,frame.sideIntake?'z':'-x','-y','-y', 'z','z',rear?'z':'y','z'];
   add(id,name,id==='panel'?'Кнопки корпуса':panelName,id==='panel',[...pass,...turn],strands,radius,{ribbon,harnessZ:topZ});
  }
 }
 return list;
}
export function cleanConnections(build,connections,fanLayout){const available=new Set(cablesFor(build,fanLayout).map(c=>c.id));return [...new Set(Array.isArray(connections)?connections:[])].filter(id=>available.has(id));}
// A non-modular PSU has one shared cable exit. One marker at that real exit
// offers each of its matching sockets instead of stacking indistinguishable dots.
export function cableSources(cables){
 const groups=new Map();
 for(const cable of cables){
  const key=cable.points[0].join(',');
  if(!groups.has(key))groups.set(key,{position:[...cable.points[0]],from:cable.from,cables:[]});
  groups.get(key).cables.push(cable);
 }
 return [...groups.values()];
}
export function connectionAfterDrop(build,fanLayout,mode,connections,cableId,portId){
 const available=cablesFor(build,fanLayout);
 if(!canConnect(cableId,portId)||!available.some(c=>c.id===cableId))return null;
 const existing=mode==='auto'?available.map(c=>c.id):connections;
 return {mode:'manual',connections:cleanConnections(build,[...existing,cableId],fanLayout)};
}
export function wiringMissing(build,mode,connections,fanLayout){return mode==='manual'?cablesFor(build,fanLayout).filter(c=>c.required&&!connections.includes(c.id)):[];}
export function canConnect(cableId,portId){return cableId===portId&&Object.hasOwn(ports,portId);}
export function reconcileConnections(before,after,connections,fanLayout){
 return cleanConnections(after,connections,fanLayout).filter(id=>{
  const keys=id==='sataPower'?['storage','psu']:id==='sataData'?['storage','motherboard']:id.startsWith('gpu')?['gpu','psu']:id==='atx'||id.startsWith('eps')?['motherboard','psu']:['cpuFan','pump'].includes(id)?['motherboard','cooler']:['motherboard','case'];
  return keys.every(key=>before[key]===after[key]);
 });
}
