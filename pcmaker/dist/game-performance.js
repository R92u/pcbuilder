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
 spacemarine:{name:'Warhammer 40,000: Space Marine 2',preset:'Ультра',scaling:'TAA Native',tip:'Снизь качество объёмных эффектов и теней.'},
 witcher3:{name:'The Witcher 3: Wild Hunt',preset:'Запредельные+ · без HairWorks и RT',tip:'Уменьши дальность видимости растительности и плотность травы.'},
 atomic:{name:'Atomic Heart',preset:'Атомные',tip:'Снизь качество объёмного освещения и отражений.'},
 miles:{name:'Marvel’s Spider-Man: Miles Morales',preset:'Очень высокие · AF 16× · без RT',tip:'Уменьши плотность толпы и транспорта, а также дальность детализации.'},
 re4:{name:'Resident Evil 4',preset:'2023 · максимальные · без RT',tip:'Уменьши объём памяти для текстур и качество теней.'},
 dyinglight2:{name:'Dying Light 2',preset:'Высокие · без RT',tip:'Снизь качество тумана и теней от солнца.'},
 uncharted:{name:'UNCHARTED: Legacy of Thieves Collection',preset:'Ультра',tip:'Снизь качество теней и отражений.'},
 deadspace:{name:'Dead Space',preset:'2023 · ультра · без RT',tip:'Уменьши качество объёмных эффектов и освещения.'},
 jedi:{name:'Star Wars Jedi: Survivor',preset:'Эпические · без RT',tip:'Уменьши дальность видимости и качество растительности.'},
 mirage:{name:'Assassin’s Creed Mirage',preset:'Ультравысокие',tip:'Снизь качество облаков и детализацию окружения.'},
 deadisland2:{name:'Dead Island 2',preset:'Ультра',tip:'Уменьши дальность прорисовки и качество теней.'},
 cities2:{name:'Cities: Skylines II',preset:'Высокие · без объёмного и глобального освещения, без глубины резкости',tip:'Снизь детализацию объектов и качество теней. В крупных городах проверь скорость симуляции.'},
 ratchet:{name:'Ratchet & Clank: Rift Apart',preset:'Очень высокие · AF 16× · тени и детализация ультра · без RT',tip:'Снизь детализацию объектов и качество теней.'},
 satisfactory:{name:'Satisfactory',preset:'Ультра',scaling:'DLSS / FSR Native',tip:'Уменьши дальность прорисовки и качество теней.'},
 ff16:{name:'Final Fantasy XVI',preset:'Ультра · DLSS / FSR Quality',tip:'Снизь качество теней и детализацию ландшафта.'},
 arcraiders:{name:'ARC Raiders',preset:'Эпические · без RT',scaling:'DLSS / FSR Native',tip:'Снизь качество освещения и теней.'},
 battlefield6:{name:'Battlefield 6',preset:'Overkill',scaling:'DLSS / FSR Native',tip:'Перейди на высокие настройки и уменьши качество эффектов.'},
 kcd2:{name:'Kingdom Come: Deliverance II',preset:'Ультра',scaling:'DLSS / FSR Native',tip:'Снизь детализацию объектов и качество освещения в городах.'},
 requiem:{name:'Resident Evil Requiem',preset:'Максимальные · пряди волос · без RT · DLSS / FSR Quality',tip:'Отключи детализацию прядей волос и снизь качество текстур.'},
 shadows:{name:'Assassin’s Creed Shadows',preset:'Высокие · DLSS / FSR Quality',qhdPreset:'Сверхвысокие · DLSS / FSR Quality',tip:'Уменьши качество ландшафта и объёмных облаков.'},
 tlou2:{name:'The Last of Us Part II Remastered',preset:'Очень высокие · AF 16×',scaling:'DLSS / FSR Native',tip:'Снизь качество текстур окружения и отражений.'},
 ds2:{name:'Death Stranding 2: On the Beach',preset:'Очень высокие · без RT · DLSS / FSR Quality',tip:'Уменьши качество теней и детализацию местности.'},
 mafia:{name:'Mafia: The Old Country',preset:'Высокие · DLSS / FSR Quality',qhdPreset:'Эпические · DLSS / FSR Quality',tip:'Уменьши качество глобального освещения и теней.'},
 borderlands4:{name:'Borderlands 4',preset:'Очень высокие · DLSS / FSR Quality',qhdPreset:'Badass · DLSS / FSR Quality',tip:'Снизь качество отражений и объёмных эффектов.'},
 f125:{name:'F1 25',preset:'Ультравысокие · без RT и VRS · DLSS / FSR Quality',tip:'Уменьши качество зеркал и отражений на трассе.'},
 remnant2:{name:'Remnant II',preset:'Ультра · детальные тени',tip:'Отключи детальные тени и уменьши качество эффектов.'},
 ghostrunner2:{name:'Ghostrunner 2',preset:'Максимальные',tip:'Снизь качество теней и постобработки.'}
};
export const targets=[30,60,90,120,144,165,240];
export const resolutions=[1080,1440];
export function validGameOptions(options){
 return !!options&&(options.game==='all'||Object.hasOwn(games,options.game))&&resolutions.includes(options.resolution)&&targets.includes(options.target);
}
export function gamePreset(game,resolution){
 const {preset,scaling,qhdPreset}=games[game];
 if(resolution===1440&&qhdPreset)return qhdPreset;
 if(game==='fortnite')return preset+(resolution===1080?' Quality':' Balanced');
 return scaling?preset+' · '+(resolution===1080?'DLSS / FSR Quality':scaling):preset;
}

const cpuProxies={
 'r3-1200-af':['r5-3600',.65],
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

const gameIds=Object.keys(games);
const cards=new WeakMap(),processors=new WeakMap();
const relativeScale=new Map();
function fullHDScale(game){
 if(!relativeScale.has(game)){
  const pairs=Object.values(gpuResults[game]).filter(row=>row.length===4);
  const median=[0,1].map(i=>{
   const ratios=pairs.map(row=>row[i]/row[i+2]).sort((a,b)=>a-b);
   return Math.min(1.8,Math.max(1,ratios[Math.floor(ratios.length/2)]||1));
  });
  relativeScale.set(game,median);
 }
 return relativeScale.get(game);
}

function gpuPair(game,gpu,resolution){
 let cache=cards.get(gpu);
 if(!cache||cache.id!==gpu.id||cache.vram!==gpu.vram){
  cache={id:gpu.id,vram:gpu.vram,chip:gpuKey(gpu),1080:Object.create(null),1440:Object.create(null)};
  cards.set(gpu,cache);
 }
 const entries=cache[resolution];
 if(entries[game]===undefined){
  const pair=estimateCard(game,cache.chip,cache.vram,resolution);
  if(resolution===1440&&pair?.inferred){
   const fhd=gpuPair(game,gpu,1080);
   if(fhd)pair.values=pair.values.map((n,i)=>Math.min(n,fhd.values[i]));
  }
  entries[game]=pair;
 }
 return entries[game];
}
function estimateCard(game,key,vram,resolution){
 const table=gpuResults[game],qhd=resolution===1440,offset=qhd?2:0;
 if(key==='gtx1650'){
  const ref=table.gtx1650super;
  if(!ref||qhd)return null;
  return {values:ref.map(n=>n*28.8/33.9),inferred:true};
 }
 if(!rasterIndex[key])return null;
 const smaller=key==='rtx3050'&&vram===6;
 if(qhd&&!smaller&&qhdOnly[game]?.[key])return {values:qhdOnly[game][key],inferred:false};
 if(!smaller&&table[key]?.[offset])return {values:table[key].slice(offset,offset+2),inferred:false};

 if(!qhd&&!smaller&&qhdOnly[game]?.[key]){
  const scale=fullHDScale(game);
  return {values:qhdOnly[game][key].map((n,i)=>n*scale[i]),inferred:true};
 }
 const index=qhd?1:0,speed=rasterIndex[key][index]*(smaller ? .78 : 1);
 let closest,distance=Infinity;
 const prefix=key.slice(0,2);
 for(const k in table){
  if(!rasterIndex[k]||!k.startsWith(prefix)||!table[k][offset])continue;
  const d=Math.abs(Math.log(rasterIndex[k][index]/speed));
  if(d<distance){distance=d;closest=k;}
 }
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
 let cache=processors.get(cpu);
 if(!cache||cache.id!==cpu.id){
  cache={id:cpu.id,results:Object.create(null)};
  processors.set(cpu,cache);
 }
 if(cache.results[game]===undefined)cache.results[game]=estimateProcessor(game,cpu);
 return cache.results[game];
}
const ceilings=new Map();
function cpuCeiling(game){
 if(!ceilings.has(game)){
  const rows=Object.values(gpuResults[game]);
  const top=gpuResults[game].rtx4090||qhdOnly[game].rtx4090.map((v,i)=>Math.max(v*fullHDScale(game)[i],qhdOnly[game].rtx5090?.[i]||0));
  ceilings.set(game,[0,1].map(i=>Math.max(top[i],...rows.map(row=>row[i]))));
 }
 return ceilings.get(game);
}
function estimateProcessor(game,cpu){
 const [id,scale]=cpuProxies[cpu.id]||[cpu.id,1];
 const data=cpuResults[game]||cpuResults.rating,bench=data[id];
 if(!bench)return null;
 if(game==='bg3'||game==='cyberpunk'||game==='starfield')return bench.map(n=>n*scale);
 const ref=data['r9-7950x3d'];
 const anchor=cpuCeiling(game);
 return bench.map((n,i)=>n/ref[i]*scale*anchor[i]);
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
 let total=0;
 for(const id of gameIds){
  const fps=estimateGame(parts,id,resolution);
  if(!fps)return null;
  total+=gameScore(fps,target);
 }
 return {fps:null,score:total/gameIds.length};
}
