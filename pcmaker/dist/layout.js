// Shared assembly dimensions in scene units (100 mm per unit). Port, cable and
// mesh placement use the same anchors so changing a part cannot leave loose I/O.
import {boardMounts,graphicsRow} from './board-mounts.js';
export const CPU_CENTER={x:-.826,y:3.44,z:-.55};
// One mounting plane for the SSD, its keyed socket and the retention screw.
export const M2_MOUNT={x:-.797,y:2.62,connectorZ:-1.30,screwZ:-.50};
export const GPU_TOP=2.43;
export const SLOT_PITCH=.2032,BRACKET_TOP=GPU_TOP+.04;
export const slotCenter=i=>BRACKET_TOP+(.5-i)*SLOT_PITCH;
export const PSU_REAR=-2.12;
export function caseLayout(p={}){
 if(p.concept){
  const [front,side,back,size]={panorama:[2.90,2.45,-1.19,1.20],dual:[2.65,2.85,-1.75,1.20],compact:[2.20,2.17,-1.19,.92]}[p.concept];
  return {front,side,back,rear:-2.1,centerZ:(front-2.1)/2,depth:front+2.1,fanZ:front-.15,fanYs:[1.38,2.65,3.92],fanSize:size,ioZ:front-.38};
 }
 // Coordinates are millimetres / 100. Keep the rear I/O and socket fixed,
 // move the floor and the foot contact instead of rescaling installed parts.
 const dimensions=p.dimensions;
 const [length=432,width=215,height=483]=Array.isArray(dimensions)?dimensions:[dimensions?.length,dimensions?.width,dimensions?.height];
 const compact=p.id==='matrexx30',shift=compact?-.134:0;
 const roof=4.695+shift,feet=roof-height/100;
 const floor=feet+(compact?.081:Math.max(.102,Math.min(.235,.216-feet)));
 const shroudY=Math.max(1.155,floor+.962);
 const rear=-2.1,front=rear+length/100-.255;
 const span=width/100-.05;
 // Place the chassis around the tray, reserving the rated CPU cooler clearance.
 const side=Math.max(-1.19+span,CPU_CENTER.x+(p.coolerLimit||0)/100+.003),back=side-span;
 const fanSize=(p.fanSizeMm||120)/100;
 const frontMounts=p.frontFanMounts??p.frontFanCount??3;
 const fanYs=p.family==='focus-g'?[1.37,2.59]:frontMounts===0?[]:frontMounts===1?[2.70]:frontMounts===2?[2.2,3.4]:fanSize>1.2?[1.05,2.45,3.85]:[1.4,2.65,3.9];
 const ioX=Math.min(0,side-.905),rearFanX=Math.min(.235,side-.601);
 return {front,rear,sideIntake:!!p.leftFanCount,centerZ:(front+rear)/2,depth:front-rear,side,back,fanZ:front-.13,fanYs,fanSize,ioZ:front-.38,
  ioX,shift,roof,feet,floor,shroudY,ceiling:4.58+shift,rearFanX,rearFanY:3.93+shift,slots:p.expansionSlots||7,
  trayFloor:compact?1.55:p.family==='focus-g'?1.31:Math.max(1.30,shroudY+.134),openBottom:compact||p.family==='focus-g'};
}
export const CABLE_CHANNEL_X=-1.105;
export const TRAY_X=-1.03;
export const TRAY_HOLES=[
 {y:3.47,z:-.59,h:1.36,w:1.29}, // CPU backplate access, covered by the board
 {y:2.88,z:.89,h:1.94,w:.28},
 {y:4.40,z:-1.30,h:.25,w:.35},
 {y:4.40,z:-.86,h:.25,w:.35}
];
export const trayOpenings=frame=>[
 ...TRAY_HOLES.map(h=>frame.sideIntake&&h.z===.89?{...h,z:.793,w:.212}:h.y===4.4&&frame.shift?{...h,y:4.34,h:.139}:h),
 ...(frame.openBottom&&frame.slots===7?[{z:.89,y:1.524,h:.317,w:.33}]:[]),
 {y:4.415+frame.shift*.64,z:frame.ioZ-.065,h:frame.shift?.161:.189,w:.305}
];
export const REAR_OPENINGS={
 io:{x:-.735,y:3.56,w:.44,h:1.676},
 slots:{x:-.105,y:BRACKET_TOP-2.5*SLOT_PITCH,w:1.382,h:7*SLOT_PITCH},
 psu:{x:-.15,y:.67,w:1.50,h:.86},
 fan:{x:.235,y:3.93,r:.538}
};
export const PSU_CENTER_X=-.15;
export const psuCenterY=frame=>frame.floor+.45;
export const GPU_PASS={x:.325,z:.55,w:.51,d:.70};
export const LOWER_PASSES=[-1.50,-.164,.465].map(z=>({x:-.64,z,w:.235,d:.23}));
export const SATA_MOUNT={x:-1.095,y:2.17,z:-1.533,length:1,width:.6985,thickness:.07};
export function psuCableSource(p,id,frame=caseLayout()){
 const sockets={sataPower:[-.12,.83],atx:[-.12,.61],eps:[-.42,.61],eps2:[-.42,.83],gpu1:[.18,.61],gpu2:[.48,.61],gpu3:[.18,.83],gpu16:[.50,.84]};
 const [x,y]=(p?.modular||p?.id==='a850')?sockets[id]:[.31,.72];
  return [x+PSU_CENTER_X-.10,y+psuCenterY(frame)-.72,psuFront(p)+.055];
}
export function frontIOPosition(p,frame,id){
 const count=(p?.usbA??1)+(p?.usb2??0);
 const x={usb3:count>2?-.75:-.70,usb2:count>2?-.45:-.36,usbC:count>1?-.03:-.36,audio:.34,panel:.72}[id];
 if(p?.id==='matrexx55-mesh'){
  const middle=(frame.side+frame.back)/2,scale=(frame.side-frame.back-.10)/2.20;
  return [middle-.845*scale,3.63+x,frame.front+.153];
 }
 return [x+(frame.ioX||0),4.645+(frame.shift||0),frame.ioZ];
}
export const frontFanSource=frame=>[-.80,frame.fanYs[Math.floor(frame.fanYs.length/2)],frame.fanZ-.14];
export const PCIE_X16={start:-1.669,key:-1.484,end:-.779};
export const gpuOffset=board=>(1-graphicsRow(board))*SLOT_PITCH;
export function gpuLayout(p={},board){
 const top=GPU_TOP+gpuOffset(board);
 const dims=p.dimensions||[],thickness=(p.thickness||dims[2]||(p.fans>=3?52:37))/100;
 const width=(p.width||dims[1]||135)/100;
 const rear=-2.125,cap=p.modelStyle==='compact-budget'?.012:.037;
 return {rear,end:rear+(p.length||240)/100,top,bottom:top+cap-thickness,thickness,width,edgeX:-.80+width};
}
export const dimmHeight=p=>p?.height??31.25;
// Fin depth, offset from the socket towards the front, first fin height (mm).
// The complete envelope includes the mounting brackets and clips.
const finDimensions={
 ag200:[44,0,32],ag300:[44,0,32],ag400:[45,-13,37],ag500:[57,-6,41],
 ak400:[45,0,37],ak500:[90,-25,44],'nh-u9s':[68.5,-12,33],
 'nh-u14s':[52,-2,40],'nh-u12s':[45,0,38],'nh-u12s-redux':[45,0,38],
 'nh-u12a':[62,-10,38]
};
export function coolerLayout(p={},ram,socket){
 const sizes=[p.fanSizeMm||(p.id==='nh-d15'?140:120)].flat().map(n=>n/100),size=Math.max(...sizes);
 const top=CPU_CENTER.x+(p.height||155)/100;
 if(p.topDown){
  const depth=p.fanSizeMm===80?.145:.25;
  return {size,sizes,top,finStart:CPU_CENTER.x+.068,finEnd:top-depth,towers:[],fanZ:[],fanX:top-depth/2,depth,lift:0};
 }
 const [finMM,offsetMM,baseMM=37]=finDimensions[p.id]||[];
 const finStart=CPU_CENTER.x+baseMM/100,finEnd=top-.060;
 const noctua=p.brand==='Noctua',dual=p.towers>1,count=p.fans||1,fanDepth=.25;
 const depth=(p.dimensions?.[noctua?0:1]??(dual?161:71))/100;
 const width=(p.dimensions?.[noctua?1:0]??(dual?150:125))/100;
 const gap=dual?.034:0,capDepth=finMM?finMM/100+.024:(depth-fanDepth*count-gap)/(dual?2:1);
 const finDepth=capDepth-.024,step=capDepth+fanDepth+gap,offset=(capDepth+fanDepth)/2;
 const rearFan=p.id==='assassin-iv';
 const midpoint=CPU_CENTER.z+(offsetMM!==undefined?offsetMM/100:rearFan?-.056:count===2?-.061:-.022);
 const towers=dual?[midpoint-step/2,midpoint+step/2]:[midpoint];
 const fanZ=dual?[towers[0]+offset,...(count>1?[rearFan?towers[0]-offset:towers[1]+offset]:[])]:
   count>1?[midpoint-offset,midpoint+offset]:[midpoint+offset];
 const lift=p.adjustableFrontFan&&ram&&!p.ramUnrestrictedSockets?.includes(socket)?Math.max(0,(dimmHeight(ram)-(p.ramClearance||99))/100):0;
 const fanCenters=fanZ.map((_,i)=>top-(sizes[i]||size)/2-.003+(i===(p.fans||1)-1?lift:0));
 return {size,sizes,top,finStart,finEnd,towers,fanZ,fanDepth,fanCenters,fanX:fanCenters[0],lift,finDepth,capDepth,width};
}
export function coolerLead(p,index=0){
 const l=coolerLayout(p.cooler,p.ram,p.cpu?.socket),size=l.sizes[index]||l.size;
 const {dy,dz}=boardLayout(p.motherboard),y=CPU_CENTER.y+dy,z=CPU_CENTER.z+dz;
 if(p.cooler.topDown)return [l.fanX-l.depth*.3,y+size*.305,z+size*.30];
 return [l.fanCenters[index]+size*.46,y+size*.39,l.fanZ[index]+dz-.10];
}
export const psuFront=p=>PSU_REAR+(p?.length||140)/100;
export const DIMM_SEAT=-.904;
export const BOARD_TOP=4.273,BOARD_REAR=-1.83;
export function boardLayout(p){
 const micro=p?.form==='Micro-ATX';
 const [h,w]=Array.isArray(p?.dimensions)?p.dimensions:[micro?244:305,244];
 const hdv=p?.layout==='asrock-hdv',top=hdv||p?.id==='h610m-e-ddr4'?4.207:BOARD_TOP;
 const bottom=top-h/100,front=BOARD_REAR+w/100;
 const narrow=w<=205;
 const ref=boardMounts[p?.id];
 const slots=Array.from({length:p?.slots||4},(_,i)=>ref?
  BOARD_REAR+ref[2]/100+i*(narrow?.12:.1016):narrow?front-.35+i*.12:front-.55+i*.104);
 const dy=ref?top-ref[1]/100-CPU_CENTER.y:0,dz=ref?BOARD_REAR+ref[0]/100-CPU_CENTER.z:0;
 const dimmY=ref?top-ref[3]/100:3.43;
 const direction=ref&&ref[5]>100?-1:1,connectorZ=ref?BOARD_REAR+ref[5]/100:M2_MOUNT.connectorZ;
 const row=graphicsRow(p),extra=ref?.[6]||[];
 const m2={x:M2_MOUNT.x,y:hdv?2.626:GPU_TOP+gpuOffset(p)+(row===2?.272:.193),connectorZ,screwZ:connectorZ+.80*direction,direction};
 const standOffs=[bottom+.14,2.60,4.12].flatMap((y,i)=>[
  [y,-1.72],[i===2?top-.164:y,front-(i===1?.193:.06)]
 ]);
 return {standOffs,h:h/100,w:w/100,top,bottom,front,cy:(bottom+top)/2,cz:(front+BOARD_REAR)/2,slots,narrow,hdv,dy,dz,dimmY,m2,row,extra};
}
export function sataHeaders(p){
 const {bottom,front,hdv}=boardLayout(p),count=p?.sataPorts??4;
 return Array.from({length:count},(_,i)=>{
  const pair=Math.floor(i/2);
  return [-.884+(i%2)*.051,(hdv?2.267:bottom+.262)+pair*.163,front+.012];
 });
}
export const boardBottom=p=>boardLayout(p).bottom;
export function dimmPositions(p,count){
 const {slots}=boardLayout(p);
 return (slots.length===4&&count<=2?[slots[1],slots[3]]:slots).slice(0,count);
}

export const gpuSlots=p=>p?.slotCount||Math.min(7,Math.ceil((gpuLayout(p).thickness-.018)/SLOT_PITCH));
