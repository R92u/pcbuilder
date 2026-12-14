import {REAR_OPENINGS} from './layout.js';

// The shield is read from the roof down, each stack from PCB to glass.
// F = flash, X = clear CMOS, P = PS/2, L = LAN, W = antenna, O = optical.
// Video: HDMI, sideways HDMI, DisplayPort, DVI, VGA. USB: U (2.0), B, R, C.
const hdv='PUU I V h BB BBL AAA',pro='F HD RRL CR BBBB WW AAA AAA';
const layouts={
 b550:'F UUP HD UU BBL CR AAA AAA',b650:pro,
 'b760m-p-ddr4':'V D H PP UUUU CBL AAA',
 'b760-p-wifi':'UUP HD RRL CUU WW OAA AAA',
 'b550-tomahawk':'F UUP HD BBL CRL OAA AAA',
 'b550m-pro-vdh-wifi':'F DV HBB UUP BBL WW AAA',
 'b650-tomahawk-wifi':'F HD RRL CRUU BBBB WW OAA AAA',
 'b650m-a-wifi':'F D HRR BBBB RRL WW AAA',
 'mpg-b550-gaming-plus':'F UUP HD UU BBL CR OAA AAA',
 'b550m-pro-vdh':'F DV HBB UUP BBL AAA',
 'mpg-b550-gaming-edge-wifi':'F UUP HD BBL CR WW OAA AAA',
 'pro-b650-p-wifi':pro,'b650-gaming-plus-wifi':pro,
 'mag-b760-tomahawk-wifi-ddr4':'UUUU HD RR RRL C WW OAA AAA',
 'mag-z790-tomahawk-wifi':'HD XBB RRBB CR CRL WW OAA AAA',
 'prime-b550m-a':'BBP IV H RR BBL AAA',
 'tuf-b650-plus-wifi':'HD CT UUUU CTL WW FAA AAA',
 'b650-eagle-ax':'HD PUU BB WW CUU UUL AAA',
 'b550m-aorus-elite':'PUU I HUU BBL BB AAA',
 'a520m-a-pro':'H I PP BB BB UUL AAA',
 'h610m-e-ddr4':'H V UUP BB UUL AAA',
 'a320m-hdv-r4':hdv,'b450m-hdv-r4':hdv
};
const ports={
 U:['usb2',.142,.064,0x151d21],B:['usbA',.142,.064,0x347cac],R:['usbA',.142,.064,0xac352a],
 T:['usbA',.142,.064,0x138383],C:['usbC',.099,.044,0x5b6365],
 H:['hdmi',.156,.057],h:['hdmi',.057,.156],D:['displayport',.167,.061],
 I:['dvi',.356,.119],V:['vga',.305,.118],L:['ethernet',.156,.132],
 A:['audio',.083,.083],W:['wifi',.071,.071],P:['ps2',.133,.133],
 F:['flash',.054,.054],X:['clear',.054,.054],O:['spdif',.096,.089]
};
const audio=[0xd58b96,0x83b67e,0x7094b6,0xa0a5aa,0x242829,0xdb8a42];
export function boardPorts(board){
 const definition=layouts[board.id];
 if(!definition)return [];
 const columns=definition.split(' ').map(str=>{
  const sockets=[...str].map(key=>{
   const [type,w,h,color]=ports[key];
   return {type,w,h,color,vertical:key!=='h'};
  });
  const w=Math.max(...sockets.map(s=>s.w));
  return {sockets,w};
 });
 const available=1.537-columns.reduce((n,c)=>n+c.w,0);
 const pitch=available/(columns.length-1);
 const result=[];
 let y=REAR_OPENINGS.io.y+1.537/2;
 for(const {sockets,w} of columns){
  const gap=Math.min(.034,(.377-sockets.reduce((n,s)=>n+s.h,0))/Math.max(1,sockets.length-1));
  let x=-.907;
  for(const s of sockets){
   s.x=x+s.h/2;s.y=y-w/2;
   if(s.type==='audio'){
    const a=columns.at(-1).sockets===sockets;
    s.color=audio[(a?0:3)+sockets.indexOf(s)];
   }
   x+=s.h+gap;
   result.push(s);
  }
  y-=w+pitch;
 }
 // Anchors retain the catalog order used in saved desk connections.
 const order=board.ports?.filter(p=>p.location==='rear').flatMap(p=>Array(p.count||1).fill(p.type))||
  ['displayport','hdmi',...Array.from({length:7},(_,i)=>board.id==='b550'&&i<4?'usb2':'usbA'),'usbC'];
 const matches=(a,b)=>a===b||(['usb2','usbA'].includes(a)&&['usb2','usbA'].includes(b));
 const sorted=[];
 for(const type of order){
  let i=result.findIndex(s=>s.type===type);
  if(i<0)i=result.findIndex(s=>matches(s.type,type));
  if(i>=0)sorted.push(...result.splice(i,1));
 }
 return [...sorted,...result];
}

export function makeRearIO(g,p){
 const {x:cx,y:cy,w,h}=REAR_OPENINGS.io;
 const plate=/TOMAHAWK|GAMING|TUF|EAGLE|AORUS/i.test(p.name)?0x262b2f:0x667074;
 this.fixedBox(g,w+.005,h+.014,.038,cx,cy,-2.12,plate);
 const round=(r,len,x,y,z,c)=>{this.cylinder(g,r,len,x,y,z,c).rotation.x=Math.PI/2;};
 for(const {x,y,w,h,type,color,vertical} of boardPorts(p)){
  const anchor=this.externalAnchor(g,type,x,y,-2.187);
  if(anchor)anchor.userData.vertical=vertical;
  if(['audio','wifi','ps2','flash','clear'].includes(type)){
   const gold=type==='wifi',ps2=type==='ps2',button=type==='flash'||type==='clear';
   const cap=gold?0xcaaa68:button?0x767d82:ps2?0x827695:color;
   round(w/2,.029,x,y,-2.151,cap);
   round(w*.34,.006,x,y,-2.167,button?0x4d565c:0x091012);
   if(type==='clear')round(w/2,.029,x,y-.062,-2.151,0x535c62);
   if(gold)round(w*.182,.016,x,y,-2.177,0xab844b);
   if(ps2)for(let i=0;i<6;i++)round(.006,.006,x+.027*Math.cos(i*Math.PI/3),y+.027*Math.sin(i*Math.PI/3),-2.171,0xafa79a);
   continue;
  }
  const analog=type==='vga'||type==='dvi',lan=type==='ethernet',usb=type.startsWith('usb');
  this.fixedBox(g,h,w,.031,x,y,-2.152,0x999fa3);
  const innerW=analog?w-.121:w-.018;
  this.fixedBox(g,h-.014,innerW,.009,x,y,-2.17,analog?(type==='vga'?0x365583:0xc2c3bd):0x080c0f);
  if(analog){
   for(const sign of [-1,1]){
    const v=y+sign*(w/2-.032);
    round(.023,.018,x,v,-2.176,0x999695);
    round(.012,.006,x,v,-2.185,0x171b1c);
   }
   const columns=type==='vga'?5:8;
   for(let j=0;j<3;j++)for(let i=0;i<columns;i++){
    this.fixedBox(g,.008,.01,.004,x+(j-1)*.025,y+(i-(columns-1)/2)*.028,-2.175,0x191e21);
   }
  }else if(lan){
   this.fixedBox(g,.022,.054,.005,x-.043,y,-2.176,0x363839);
   for(let i=0;i<8;i++)this.fixedBox(g,.022,.006,.004,x+.027,y+(i-3.5)*.014,-2.176,0xb9a172);
   for(const side of [-1,1])this.fixedBox(g,.015,.022,.004,x-.043,y+side*.053,-2.176,side>0?0x66a35a:0xd9a044);
  }else if(type==='spdif'){
   this.fixedBox(g,h*.6,w*.6,.007,x,y,-2.176,0x303335);
  }else{
   const width=vertical?innerW-.012:h-.03;
   const tongue=usb?.013:.011,offset=usb&&type!=='usbC'?-.012:0;
   this.fixedBox(g,vertical?tongue:width,vertical?width:tongue,.007,x+offset,y,-2.176,color||0x313738);
   if(usb&&type!=='usbC')for(let i=0;i<4;i++)this.fixedBox(g,.005,.009,.005,x-.004,y+(i-1.5)*.021,-2.179,0xc0ad79);
  }
 }
}
