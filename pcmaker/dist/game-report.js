import {games,gamePreset,estimateGame,stability,stableThreshold,targets,resolutions,validGameOptions} from './game-performance.js';
import {catalog,resolve} from './catalog.js';
import {compatibility} from './engine.js';

const labels={stable:'С запасом',close:'На границе',drops:'Есть просадки',below:'Ниже цели'};
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fullHD=resolution=>resolution===1080?'1920 × 1080':'2560 × 1440';

export function initGameControls(container,initial){
 const options=validGameOptions(initial)?initial:{game:'all',resolution:1080,target:60};
 container.innerHTML=`<div class="game-options"><label>Разрешение<select id="budget-resolution">${resolutions.map(h=>`<option value="${h}">${fullHD(h)}</option>`).join('')}</select></label>
 <label>Цель<select id="budget-target">${targets.map(t=>`<option value="${t}">${t} FPS</option>`).join('')}</select></label></div>`;
 const [resolution,target]=container.querySelectorAll('select');
 resolution.value=options.resolution;target.value=options.target;
 let game=options.game;
 return {
  read:()=>({game,resolution:Number(resolution.value),target:Number(target.value)}),
  select(id){if(id==='all'||Object.hasOwn(games,id))game=id;}
 };
}

function missingReason(parts,build,game,resolution){
 if(parts.ram.capacity<16)return 'Для прогноза нужно от 16 ГБ оперативной памяти. Выбери комплект из двух модулей.';
 if(parts.cpu.cores<4)return 'Для этого процессора нет сопоставимых тестов. Подбери более мощный процессор.';
 if(resolution===1440&&estimateGame(parts,game,1080))return 'Нет надёжного теста для 1440p. Выбери 1920 × 1080.';
 const option=catalog.gpu.find(card=>estimateGame({...parts,gpu:card},game,resolution)&&compatibility({...build,gpu:card.id}).ready);
 return 'Недостаточно данных по этой видеокарте.'+(option?' Совместимый вариант с прогнозом — '+escape(option.short)+'.':' Выбери другую модель в автосборке.');
}

export function alternative(build,parts,game,resolution,target,fps){
 const goal=stableThreshold(target);
 const compatible={
  cpu:catalog.cpu.filter(cpu=>cpu.id!==build.cpu&&cpu.socket===parts.cpu.socket),
  gpu:catalog.gpu.filter(gpu=>gpu.id!==build.gpu),
  ram:parts.ram.modules===1?catalog.ram.filter(ram=>ram.memory===parts.ram.memory&&ram.modules===2&&ram.capacity>=parts.ram.capacity):[]
 };
 let best=null;
 function consider(changes,pair=false){
  const next=estimateGame({...parts,...changes},game,resolution);
  if(!next||next.low<fps.low*1.1||next.average<fps.average*.98||pair&&next.low<target)return;
  const power=(changes.gpu?.power||0)+(changes.cpu?.peakPower||0);
  const score=Math.min(next.low,goal);
  if(best&&(score<best.score||score===best.score&&power>=best.power))return;
  const ids=Object.fromEntries(Object.entries(changes).map(([key,item])=>[key,item.id]));
  if(compatibility({...build,...ids}).ready)best={changes,low:next.low,score,power};
 }
 for(const [key,items] of Object.entries(compatible))for(const item of items)consider({[key]:item});
 if(best?.low>=target)return best;
 for(const cpu of compatible.cpu)for(const gpu of compatible.gpu)consider({cpu,gpu},true);
 const ram=compatible.ram.find(item=>compatibility({...build,ram:item.id}).ready);
 if(ram){
  for(const gpu of compatible.gpu)consider({ram,gpu},true);
  for(const cpu of compatible.cpu)consider({ram,cpu},true);
 }
 return best;
}

function advice(build,parts,options,fps){
 const {game,resolution,target}=options;
 if(stability(fps,target)==='stable')return `<div class="fps-advice"><b>Запаса достаточно</b>Для цели ${target} FPS менять комплектующие не требуется.</div>`;
 const upgrade=fps.low<target?alternative(build,parts,game,resolution,target,fps):null;
 const lower=resolution===1440?estimateGame(parts,game,1080):null;
 const tip=lower&&lower.low>fps.low*1.1?`При 1080p ожидается около ${lower.low} FPS в 1% low.`:games[game].tip;
 const list=upgrade&&Object.entries(upgrade.changes).map(([key,item])=>escape(key==='ram'?item.detail:item.short)).join(' + ');
 const hint=upgrade?`Вариант замены без учёта бюджета — ${list}. После замены 1% low ≈ ${upgrade.low} FPS.${upgrade.low<target?' Этого мало для выбранной цели.':''}`:'';
 return `<div class="fps-advice"><b>Что улучшить</b>${tip}${hint?`<p>${hint}</p>`:''}</div>`;
}

function meter(fps,target,max){
 return `<span class="fps-track" aria-hidden="true"><i style="width:${100*fps.average/max}%"></i><b style="width:${100*fps.low/max}%"></b><em style="left:${100*target/max}%"></em></span>`;
}

const back=`<button type="button" class="fps-back" data-game-view="all">← К списку</button>`;

function logo(id){
 const file=id==='fortnite'?'fortnite.svg':id+'.png';
 return `<span class="game-logo"><img src="./assets/games/${file}" alt="${games[id].name}" loading="lazy" decoding="async"></span>`;
}

function gameTile(id,fps,target,ready){
 const state=fps?stability(fps,target):'';
 const summary=fps?`≈ ${fps.average} FPS`:ready?'Нет данных':'Выбрать';
 return `<button type="button" class="game-tile game-glass" data-game-view="${id}" data-logo="${id}"
  aria-label="${games[id].name} · ${summary}${fps?' · '+labels[state]:''}" title="${games[id].name}">
  ${logo(id)}
  <span class="game-strip">${fps?`<span class="fps-status ${state}" title="${labels[state]}" aria-hidden="true"></span><b>${summary}</b>`:summary}
   <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>
  </span>
 </button>`;
}

function gameView(build,parts,options,current,ready){
 const {game,resolution,target}=options,fps=ready?estimateGame(parts,game,resolution):null;
 const title=`<div class="fps-head"><h3>${games[game].name}</h3>${back}</div>
 <p class="fps-sub">${fullHD(resolution)} · ${gamePreset(game,resolution)}</p>
 <div class="game-glass game-detail" data-logo="${game}"><div aria-hidden="true">${logo(game)}</div>`;
 if(!fps)return title+`<p class="fps-advice">${ready?missingReason(parts,build,game,resolution):'Нажми «Подобрать сборку», чтобы увидеть прогноз для нового ПК.'}</p></div>`;
 const previous=current&&compatibility(current).ready?estimateGame(resolve(current),game,resolution):null;
 const state=stability(fps,target);
 const comparison=previous&&previous.low>=fps.low&&previous.average>=fps.average
  ?'<p class="fps-sub">У текущего ПК оба показателя не ниже.</p>':'';
 const max=Math.max(fps.average,target,previous?.average||0)*1.07;
 return title+`<div class="fps-panel">
 <div class="fps-head"><span>Цель ${target} FPS</span><strong class="fps-status ${state}">${labels[state]}</strong></div>
 <div class="fps-values"><span>Средний FPS<b>≈ ${fps.average}</b></span><span>1% low<b>≈ ${fps.low}</b></span></div>
 ${meter(fps,target,max)}
 <div class="fps-legend"><span>1% low</span><span>Средний FPS</span><span>Цель</span></div>
 ${previous?`<div class="fps-previous"><span>Текущий ПК</span><span>≈ ${previous.average} FPS · 1% low ≈ ${previous.low}</span></div>${meter(previous,target,max)}`:''}
 </div></div>${comparison}
 ${advice(build,parts,options,fps)}`;
}

export function gameReport(build,options,{current=null}={}){
 const {game:view,resolution,target}=options,parts=resolve(build),check=compatibility(build);
 const ready=check.ready;
 const heading=ready?`${escape(parts.cpu.short)} · ${escape(parts.gpu.short)} · ${parts.ram.capacity} ГБ`:
  check.errors.length?escape(check.errors[0].text):'Для прогноза своего ПК добавь недостающие детали.';
 let body;
 if(view!=='all')body=gameView(build,parts,options,current,ready);
 else{
  const rows=Object.keys(games).map(id=>({id,fps:ready?estimateGame(parts,id,resolution):null}));
  const any=rows.some(row=>row.fps);
  const met=rows.filter(({fps})=>fps?.low>=target).length;
  body=`<div class="fps-head"><h3>${any?'Прогноз по играм':'Выбор игры'}</h3><span>${resolution}p · ${target} FPS</span></div>
  ${any?`<p class="fps-sub">1% low от ${target} FPS · ${met} из ${rows.length} игр</p>`:
   !ready?'<p class="fps-sub">Можно сразу подобрать новый ПК под игру.</p>':`<p class="fps-advice">${missingReason(parts,build,rows[0].id,resolution)}</p>`}
  <div class="game-grid">${rows.map(({id,fps})=>gameTile(id,fps,target,ready)).join('')}</div>`;
 }
 return `<section class="fps-report"><div class="fps-kicker">${current?'Предложенный ПК':'Моя сборка'}</div><p class="fps-equipment">${heading}</p>${body}</section>`;
}
