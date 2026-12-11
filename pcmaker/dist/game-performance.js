import {cpuResults,gpuResults,qhdOnly,rasterIndex} from './game-benchmarks.js';

export const games={
 cs2:{name:'Counter-Strike 2',preset:'Очень высокие · MSAA 8×',tip:'Уменьши MSAA до 2× и качество теней.'},
 fortnite:{name:'Fortnite',preset:'Высокие · DX12 · DLSS / TSR',tip:'Выбери средние настройки или режим «Производительность».'},
 cyberpunk:{name:'Cyberpunk 2077',preset:'Phantom Liberty · ультра · без RT',tip:'Снизь качество объёмного тумана и плотность толпы.'},
 bg3:{name:"Baldur’s Gate 3",preset:'Ультра',tip:'Отключи динамические толпы и снизь качество теней.'},
 mw3:{name:'Call of Duty: MW III',preset:'2023 · экстремальные · тесселяция для всех объектов',tip:'Снизь качество теней и объёмных эффектов.'},
 hogwarts:{name:'Hogwarts Legacy',preset:'Ультра · без RT',tip:'Снизь качество текстур и дальность прорисовки.'},
 forza:{name:'Forza Motorsport',preset:'Ультра · без RT',tip:'Снизь качество отражений и теней.'},
 diablo:{name:'Diablo IV',preset:'Ультра · без RT',tip:'Уменьши качество текстур и теней.'},
 starfield:{name:'Starfield',preset:'Ультра',tip:'Снизь плотность толпы и качество теней.'},
 pubg:{name:'PUBG: Battlegrounds',preset:'Ультра · DX11 Enhanced',tip:'Снизь качество теней и эффектов.'},
 helldivers:{name:'Helldivers 2',preset:'Ультра · без Async Compute',tip:'Снизь качество облаков и объёмного тумана.'},
 wukong:{name:'Black Myth: Wukong',preset:'Кинематографические · DLSS / FSR Quality',tip:'Перейди на высокие настройки и уменьши качество глобального освещения.'},
 silenthill:{name:'Silent Hill 2',preset:'Эпические · без RT · DLSS / FSR Quality',tip:'Снизь качество теней и эффектов.'},
 tsushima:{name:'Ghost of Tsushima Director’s Cut',preset:'Очень высокие · тени и туман ультра · AF 16×',scaling:'DLSS / FSR Native',tip:'Снизь качество объёмного тумана и теней.'},
 ragnarok:{name:'God of War Ragnarök',preset:'Ультра',scaling:'DLSS / FSR Native',tip:'Уменьши качество отражений и теней.'},
 tlou:{name:'The Last of Us Part I',preset:'Ультра',tip:'Снизь качество текстур и отражений, чтобы сократить расход видеопамяти.'},
 stalker2:{name:'S.T.A.L.K.E.R. 2: Heart of Chornobyl',preset:'Эпические',scaling:'DLSS / FSR Native',tip:'Снизь качество теней и дальность прорисовки.'},
 horizon:{name:'Horizon Forbidden West',preset:'Очень высокие · нативное разрешение',tip:'Уменьши качество облаков и детализацию окружения.'},
 spacemarine:{name:'Warhammer 40,000: Space Marine 2',preset:'Ультра',scaling:'TAA Native',tip:'Снизь качество объёмных эффектов и теней.'}
};
export const targets=[30,60,90,120,144,165,240];
export const resolutions=[1080,1440];
export function validGameOptions(options){
 return !!options&&(options.game==='all'||Object.hasOwn(games,options.game))&&resolutions.includes(options.resolution)&&targets.includes(options.target);
}
export function gamePreset(game,resolution){
 const {preset,scaling}=games[game];
 if(game==='fortnite')return preset+(resolution===1080?' Quality':' Balanced');
 return scaling?preset+' · '+(resolution===1080?'DLSS / FSR Quality':scaling):preset;
}

const cpuProxies={
 'r3-3100':['r5-3600',.79],'r3-3300x':['r5-3600',.95],'r3-4100':['r5-3600',.74],
 'r5-3500':['r5-3600',.87],'r5-3500x':['r5-3600',.92],'r5-4500':['r5-3600',.86],
 'r5-5500':['r5-5600',.88],'r5-5600x':['r5-5600',1.03],'r5-5600g':['r5-5600',.88],
 'r7-5700x':['r7-5800x',.98],'r7-5700g':['r7-5800x',.87],'r9-5900x':['r9-5950x',.98],
 'r5-7600':['r5-7600x',.97],'r7-7700':['r7-7700x',.98],'r9-7900':['r7-7700x',.99],
 'r9-7900x':['r7-7700x',1.01],'r9-7950x':['r7-7700x',1.02],
 'r5-9600x':['r5-7600x',1.04],'r7-9700x':['r7-7700x',1.02],
 'r9-9900x':['r7-7700x',1.03],'r9-9950x':['r7-7700x',1.05],
 'i3-12100f':['i3-13100f',.95],'i3-12100':['i3-13100f',.95],
 'i5-12400f':['i5-12600k',.88],'i5-13400f':['i5-12600k',.98]
};

function gpuKey(gpu){
 const chip=gpu.id.split('-')[0];
 return chip+(['rtx4060ti','rtx5060ti','rx9060xt'].includes(chip)&&gpu.vram===16?'16gb':'');
}

function gpuPair(game,gpu,resolution){
 const key=gpuKey(gpu),table=gpuResults[game],qhd=resolution===1440,offset=qhd?2:0;
 if(key==='gtx1650'){
  const ref=table.gtx1650super;
  if(!ref||qhd)return null;
  return {values:ref.map(n=>n*28.8/33.9),inferred:true};
 }
 if(!rasterIndex[key])return null;
 const smaller=key==='rtx3050'&&gpu.vram===6;
 if(qhd&&!smaller&&qhdOnly[game]?.[key])return {values:qhdOnly[game][key],inferred:false};
 if(!smaller&&table[key]?.[offset])return {values:table[key].slice(offset,offset+2),inferred:false};

 const index=qhd?1:0,speed=rasterIndex[key][index]*(smaller ? .78 : 1);
 const comparable=Object.keys(table).filter(k=>rasterIndex[k]&&k.startsWith(key.slice(0,2))&&table[k][offset]);
 const diff=k=>Math.abs(Math.log(rasterIndex[k][index]/speed));
 const closest=comparable.sort((a,b)=>diff(a)-diff(b))[0];
 if(!closest)return null;
 let values;
 if(qhd&&table[key]&&!smaller){
  values=[0,1].map(i=>table[key][i]*Math.min(1,table[closest][i+2]/table[closest][i]));
 }else{
  const factor=speed/rasterIndex[closest][index];
  values=table[closest].slice(offset,offset+2).map(n=>n*factor);
 }
 return {values,inferred:true};
}

function cpuPair(game,cpu){
 const [id,scale]=cpuProxies[cpu.id]||[cpu.id,1];
 const data=cpuResults[game]||cpuResults.rating,bench=data[id];
 if(!bench)return null;
 if(game==='bg3'||game==='cyberpunk'||game==='starfield')return bench.map(n=>n*scale);
 const ref=data['r9-7950x3d'];
 return bench.map((n,i)=>n/ref[i]*scale*gpuResults[game].rtx4090[i]);
}

export function estimateGame(parts,game,resolution){
 const {cpu,gpu,ram}=parts;
 if(!cpu||!gpu||!ram||!Object.hasOwn(games,game)||!resolutions.includes(resolution))return null;
 const card=gpuPair(game,gpu,resolution),processor=cpuPair(game,cpu);
 if(!card||!processor||ram.capacity<16)return null;
 const single=ram.modules===1;
 const cpuAvg=processor[0]*(single ? .91 : 1),cpuLow=processor[1]*(single ? .82 : 1);
 const [gpuAvg,gpuLow]=card.values;
 const average=Math.round(Math.min(cpuAvg,gpuAvg));
 const low=Math.min(average,Math.round(Math.min(cpuLow,gpuLow)*(single ? .95 : 1)));
 const limiter=single&&cpuLow<gpuLow&&processor[1]>gpuLow?'ram':cpuLow<gpuLow?'cpu':'gpu';
 return {average,low,limiter,inferred:card.inferred,proxyCPU:!!cpuProxies[cpu.id]||!cpuResults[game]};
}

export const stableThreshold=target=>Math.ceil(target*11/10);

export function stability({average,low},target){
 if(low>=stableThreshold(target))return 'stable';
 if(low>=target)return 'close';
 if(average>=target)return 'drops';
 return 'below';
}

export function gameScore(result,target){
 if(!result)return null;
 const headroom=stableThreshold(target);
 if(result.low>=headroom)return 1;
 return .85*(result.low/headroom)+.15*Math.min(1,result.average/headroom);
}

export function gamingFit(parts,options){
 const {game,resolution,target}=options;
 if(game!=='all'){
  const fps=estimateGame(parts,game,resolution);
  return fps?{fps,score:gameScore(fps,target)}:null;
 }
 const list=Object.keys(games).map(key=>estimateGame(parts,key,resolution));
 if(list.some(fps=>!fps))return null;
 return {fps:null,score:list.reduce((sum,fps)=>sum+gameScore(fps,target),0)/list.length};
}
