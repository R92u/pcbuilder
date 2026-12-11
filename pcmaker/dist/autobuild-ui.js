import {initGameControls,gameReport} from './game-report.js';
import {games} from './game-performance.js';
import {regionFromCurrency,storeLink} from './regions.js';
import {purposes,quoteBuild} from './autobuild.js';
import {compatibility} from './engine.js';
import {productImages} from './product-images.js';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('.'):s;
const safe=u=>{try{const url=new URL(u);return url.protocol==='https:'?url.href:'#';}catch{return '#';}};

export function createAutoBuilder({getBuild,getPrices,beforeOpen,onApply,initialPlan=null}){
 const $=id=>document.getElementById(id),dialog=$('autobuild-dialog');let worker,result=null,purpose='game',generation=0;let region=regionFromCurrency(getPrices().currency);const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n)+' '+region.symbol;
 const gameControls=initGameControls($('budget-games'),initialPlan?.gaming);
 const report=$('autobuild-result');
 const gaming=()=>purpose==='game'?gameControls.read():null;
 function showReport(){
  if(!gaming())return;
  const html=gameReport(result?.build||getBuild(),gaming(),{current:result?getBuild():null});
  const extra=report.querySelector('[data-stable-budget]');
  if(extra)extra.hidden=result?.gaming?.game!==gaming().game;
  const old=report.querySelector('.fps-report');
  if(old)old.outerHTML=html;else report.insertAdjacentHTML('afterbegin',html);
 }
 function focusReport(){
  report.scrollTop=0;
  if(matchMedia('(max-width:740px)').matches)report.scrollIntoView({block:'start'});
 }
 let listPosition;
 report.addEventListener('click',event=>{
  const action=event.target.closest('[data-game-view]');
  if(action){
   const view=action.dataset.gameView,previous=gameControls.read().game;
   const scroller=matchMedia('(max-width:740px)').matches?dialog.querySelector('.budget-layout'):report;
   if(view!=='all')listPosition={top:scroller.scrollTop,width:scroller.clientWidth};
   gameControls.select(view);
   if(result)showReport();else invalidate();
   const next=report.querySelector(view==='all'?`[data-game-view="${previous}"]`:'.fps-back');
   if(view==='all'&&listPosition?.width===scroller.clientWidth)scroller.scrollTop=listPosition.top;
   else if(view==='all')next?.scrollIntoView({block:'nearest'});
   else report.querySelector('.fps-report').scrollIntoView({block:'start'});
   next?.focus({preventScroll:true});
   if(view==='all')listPosition=null;
  }
  const minimum=event.target.closest('[data-min-budget]');
  if(minimum){$('autobuild-budget').value=minimum.dataset.minBudget;$('autobuild-form').requestSubmit();}
 });
 $('budget-games').onchange=()=>{invalidate();report.scrollTop=0;};
 $('budget-current').onclick=()=>{invalidate();focusReport();};
 function syncRegion(){const next=regionFromCurrency(getPrices().currency),changed=next.id!==region.id;region=next;const input=$('autobuild-budget');input.min=region.minBudget;input.max=region.maxBudget;input.setAttribute('aria-label','Бюджет в '+region.currency);$('autobuild-budget-label').textContent='Твой бюджет, '+region.symbol;$('autobuild-currency').textContent=region.symbol;document.querySelectorAll('[data-budget-preset]').forEach((b,i)=>{b.dataset.budgetPreset=region.presets[i];b.textContent=new Intl.NumberFormat('ru-RU').format(region.presets[i]);});$('autobuild-estimates').disabled=false;if(changed||!syncRegion.initialized){$('autobuild-budget').value=region.defaultBudget;$('autobuild-estimates').checked=region.id==='ru';}syncRegion.initialized=true;}

 function stop(){generation++;worker?.terminate();worker=null;$('autobuild-submit').disabled=false;$('autobuild-submit').textContent='Подобрать сборку';$('autobuild-result').removeAttribute('aria-busy');}
 function invalidate(){stop();result=null;$('autobuild-apply').disabled=true;report.innerHTML=gaming()?'':'<div class="budget-empty"><span>8 деталей · одна сборка</span><h3>Подберём под твои задачи</h3><p>Укажи бюджет и нажми «Подобрать сборку». Текущие детали останутся на месте до применения результата.</p></div>';showReport();$('autobuild-status').textContent='';}
 function setPurpose(value){
  purpose=value;
  $('budget-games').hidden=purpose!=='game';
  $('budget-current').hidden=purpose!=='game';
  $('autobuild-purpose-note').hidden=purpose==='game';
  report.scrollTop=0;
  for(const b of document.querySelectorAll('[data-budget-purpose]'))b.setAttribute('aria-pressed',String(b.dataset.budgetPurpose===value));$('autobuild-purpose-note').textContent=purposes[value].description;invalidate();}
 function preview(data){
  result=data.status==='ok'?data:null;$('autobuild-apply').disabled=!result;
  if(!result){$('autobuild-result').innerHTML=`<div class="budget-empty budget-failure"><span>Подбор завершён</span><h3>${e(data.message||'Не удалось подобрать сборку.')}</h3>${data.minimum?`<p>Минимум для этого режима и набора цен: <b>${e(money(data.minimum))}</b>, включая резерв для оценочных цен.<br>Не хватает ${e(money(data.shortfall))}.</p>`:''}<p>${region.id==='by'?'Для Беларуси нужны предложения местных магазинов на проверенные модели. Можно разрешить устаревшие BYN-цены с резервом; RUB не пересчитываются.':'Можно изменить бюджет, назначение или разрешить ориентировочные цены.'}</p></div>`;$('autobuild-status').textContent=data.minimum?'Нужно от '+money(data.minimum):data.message;
   if(data.minimum&&Math.ceil(data.minimum)<=region.maxBudget){
    const value=Math.ceil(data.minimum);
    report.firstElementChild.insertAdjacentHTML('beforeend',`<button type="button" class="button" data-min-budget="${value}">Подобрать за ${e(money(value))}</button>`);
   }
   if(purpose==='game'&&gaming().game!=='all')report.firstElementChild.insertAdjacentHTML('beforeend','<button type="button" class="fps-back" data-game-view="all">← К списку</button>');
   focusReport();return;
  }
  const q=result.quote;
  const summary=result.forecast&&result.forecast.low<result.gaming.target
   ?'1% low ниже цели. Лучший вариант в бюджете.':'Сборка подобрана.';
  $('autobuild-status').textContent=`${summary} ${q.estimatedCount?'Есть ориентировочные цены.':'Все цены проверены не более 7 дней назад.'}`;
  $('autobuild-result').innerHTML=`<header class="budget-result-heading"><div><span>${e(games[result.gaming?.game]?.name||purposes[purpose].name)} · бюджет ${e(money(result.budget))}</span><h3>Совместимая сборка</h3></div><span class="budget-ready">✓ 8 / 8 деталей</span></header>
  <div class="budget-total"><div><span>Планируемая сумма</span><strong>${q.estimatedCount?'≈ ':''}${e(money(q.planned))}</strong></div><p>Детали: ${q.estimatedCount?'≈ ':''}${e(money(q.total))}${q.reserve?`<br>Резерв: ${e(money(q.reserve))} · 10% от оценочных позиций`:''}<br>Остаток бюджета: ${e(money(Math.round((result.budget-q.planned)*100)/100))}</p></div>
  ${result.gaming?gameReport(result.build,result.gaming,{current:getBuild()}):''}
  ${result.minimumStable>result.budget?`<p class="fps-advice" data-stable-budget>Для цели с запасом потребуется от ${e(money(result.minimumStable))}.</p>`:''}
  <p class="budget-estimate-note">${q.estimatedCount?`Ориентировочных цен — ${q.planningCount}, устаревших — ${q.staleCount}. Итоговая стоимость может измениться.`:'Цены на дату проверки. Наличие может измениться.'}</p>
  <div class="budget-products">${q.rows.map(({key,label,part,quote})=>{const photo=productImages[part.id]?.image,link=storeLink(part,key,getPrices());return `<article class="budget-product">${photo?`<img src="./${e(photo)}" alt="" width="62" height="62" loading="lazy">`:'<span></span>'}<div><span class="budget-category">${e(label)}</span><h4>${e(part.name)}</h4><p>${e(part.detail||'')}</p><div class="budget-row-meta"><strong>${quote.estimated?'≈ ':''}${e(money(quote.price))}</strong>${quote.kind==='stale'?'<span class="budget-estimated">Цена устарела</span>':quote.estimated?'<span class="budget-estimated">Оценка PCmaker</span>':'<span>Проверена ≤ 7 дней назад</span>'}</div><small>${quote.kind==='estimate'?'Ориентир PCmaker':`<a href="${e(safe(quote.url))}" target="_blank" rel="noopener noreferrer">${e(quote.store)} ↗</a>`} · ${e(date(quote.date))}${quote.kind!=='estimate'?' · '+(quote.availability==='in-stock'?'В наличии на дату проверки':'Наличие уточняется'):''} · <a href="${e(link.url)}" target="_blank" rel="noopener noreferrer">${e(link.label)}</a></small>${quote.note?`<p class="budget-offer-note">${e(quote.note)}</p>`:''}</div></article>`;}).join('')}</div>
  <div class="budget-checks"><b>Что проверено</b><p>Сокет, поколение и объём памяти, размеры корпуса и кулера, разъёмы питания. БП — от ${result.recommendedPsu} Вт для этой конфигурации.</p>${result.warnings.length?`<details><summary>Уточнения по сборке · ${result.warnings.length}</summary><ul>${result.warnings.map(w=>`<li>${e(w)}</li>`).join('')}</ul></details>`:''}</div>`;
  focusReport();
 }
 $('autobuild-form').onsubmit=event=>{
  event.preventDefault();stop();result=null;$('autobuild-apply').disabled=true;
  const budget=Number($('autobuild-budget').value),allowEstimates=$('autobuild-estimates').checked;
  if(!Number.isFinite(budget)||budget<region.minBudget||budget>region.maxBudget){preview({status:'invalid',message:'Укажи бюджет от '+region.minBudget+' до '+region.maxBudget+' '+region.symbol+'.'});return;}
  const request=++generation;$('autobuild-submit').disabled=true;$('autobuild-submit').textContent='Подбираем…';$('autobuild-status').textContent='Проверяем сочетания комплектующих…';$('autobuild-result').setAttribute('aria-busy','true');
  try{worker=new Worker(new URL('./autobuild-worker.js?v=game-cards-20261212',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{if(request!==generation)return;stop();preview(data);};
   worker.onerror=()=>{if(request!==generation)return;stop();preview({status:'error',message:'Подбор не загрузился. Обнови страницу и попробуй снова.'});};
   worker.postMessage({budget,purpose,gaming:gaming(),allowEstimates,currency:region.currency,prices:getPrices().items});
  }catch{stop();preview({status:'error',message:'Браузер не смог запустить подбор. Попробуй обновить страницу.'});}
 };
 $('autobuild-apply').onclick=()=>{
  if(!result)return;
  const current=quoteBuild(result.build,getPrices().items,result.allowEstimates,region.currency);
  // Never apply a stale preview after asynchronous price loading or edits.
  if(!current||JSON.stringify(current)!==JSON.stringify(result.quote)||!compatibility(result.build).ready){invalidate();$('autobuild-status').textContent='Данные обновились. Повтори подбор, чтобы увидеть актуальный расчёт.';return;}
  const applied=result;dialog.close();onApply(applied);
 };
 $('autobuild-budget').oninput=invalidate;$('autobuild-estimates').onchange=invalidate;
 document.querySelectorAll('[data-budget-purpose]').forEach(b=>b.onclick=()=>setPurpose(b.dataset.budgetPurpose));
 document.querySelectorAll('[data-budget-preset]').forEach(b=>b.onclick=()=>{$('autobuild-budget').value=b.dataset.budgetPreset;invalidate();});
 dialog.addEventListener('close',stop);
 syncRegion();
 if(Number.isFinite(initialPlan?.budget)&&initialPlan.budget>=region.minBudget&&initialPlan.budget<=region.maxBudget&&region.id===(initialPlan.region||'ru')){$('autobuild-budget').value=initialPlan.budget;$('autobuild-estimates').checked=initialPlan.allowEstimates!==false;}
 setPurpose(Object.hasOwn(purposes,initialPlan?.purpose)?initialPlan.purpose:'game');
 return {open(){listPosition=null;beforeOpen();syncRegion();invalidate();dialog.showModal();report.scrollTop=0;$('autobuild-budget').focus();},refresh(){syncRegion();if(dialog.open){invalidate();$('autobuild-status').textContent='Снимок цен обновлён. Можно запустить подбор.';}}};
}
