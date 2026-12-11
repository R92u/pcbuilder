export const graphicsKey='pcmaker-graphics';
const profiles=[
 {id:'eco',name:'Экономичный',low:true,fps:30,shadow:512,reflection:64,still:950000,moving:480000,detail:440},
 {id:'balanced',name:'Сбалансированный',low:false,fps:45,shadow:768,reflection:128,still:2000000,moving:1150000,detail:310},
 {id:'high',name:'Максимальный',low:false,fps:60,shadow:1024,reflection:256,still:3200000,moving:3200000,detail:180}
].map(Object.freeze);

export function graphicsMode(value){
 return profiles.some(p=>p.id===value)?value:'auto';
}

export function readGraphicsMode(){
 try{return graphicsMode(localStorage.getItem(graphicsKey));}catch{return 'auto';}
}

export function renderProfile(memory,cores,textureLimit){
 const limited=(memory>0&&memory<=4)||(cores>0&&cores<=4)||(textureLimit>0&&textureLimit<=4096);
 if(limited)return profiles[0];
 return memory>=8&&cores>=8&&(!textureLimit||textureLimit>8192)?profiles[2]:profiles[1];
}

export function renderRatio(profile,width,height,dpr,moving,scale=1){
 const budget=moving?profile.moving*scale*scale:profile.still;
 return Math.min(dpr,profile.low?1.15:1.35,Math.sqrt(budget/(width*height)));
}

// Sample contiguous active frames only. Capped frame rates are expected, so
// compare to the current tier and require sustained headroom before a retry.
export class AdaptiveGraphics {
 constructor(memory,cores,textureLimit,mode='auto'){
  this.initial=profiles.indexOf(renderProfile(memory,cores,textureLimit));
  this.ceiling=this.initial===0?0:2;
  this.setMode(mode);
 }
 get scale(){return 1-this.reduction*.2;}
 get profile(){return profiles[this.level];}
 setMode(value){
  this.mode=graphicsMode(value);
  this.level=this.mode==='auto'?this.initial:profiles.findIndex(p=>p.id===this.mode);
  this.reduction=0;this.retryAfter=0;this.reset();
 }
 reset(){
  this.start=null;this.frames=0;this.slow=0;this.fast=0;
 }
 sample(time,active){
  if(this.mode!=='auto'||!active){this.reset();return;}
  if(this.start==null){this.start=time;return;}
  this.frames++;
  const duration=time-this.start;
  if(duration<1800)return;
  const fraction=this.frames*1000/(duration*this.profile.fps);
  this.frames=0;this.start=time;
  this.slow=fraction<.8 ? this.slow+1 : 0;
  this.fast=fraction>=.94 ? this.fast+1 : 0;
  if(this.slow>=2){
   if(this.level>0)this.level--;
   else this.reduction=Math.min(2,this.reduction+1);
   this.retryAfter=time+15000;
  }else if(this.fast>=4&&time>=this.retryAfter){
   if(this.reduction>0)this.reduction--;
   else if(this.level<this.ceiling)this.level++;
  }else return;
  this.reset();
 }
}
