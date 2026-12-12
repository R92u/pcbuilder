import {createCatalogWindow} from './catalog-window.js';
import {regionFromCurrency} from './regions.js';
import {storePickerMarkup,mountStorePickers} from './store-picker.js';
import {catalog,categories} from './catalog.js';
import {compatibility,summarizePrices} from './engine.js';
import {isVerified} from './verification.js';
import {shopOffer,shopMoney,shopTotal} from './shop-prices.js';
import {currencyOf} from './money.js';
import {priceQuality} from './price-quality.js';
import {verificationMarkup,offerMarkup} from './data-quality-ui.js';
import {productImages} from './product-images.js';

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
export const shopProducts=categories.flatMap(([category])=>catalog[category].map(p=>({...p,category,...(category==='case'?{colors:[p.color||'black']}:{})})));
export const manufacturer=p=>p.manufacturer||p.brand||p.name.split(' ')[0];

// Unknown prices always remain at the end, including in descending order.
export function createConflictCache(check=compatibility){
 let signature, cache=new Map();
 return build=>{
  const next=JSON.stringify(categories.map(([key])=>build[key]??null));
  if(next!==signature){signature=next;cache=new Map();}
  const current=cache;
  return p=>{
   if(!current.has(p.id))current.set(p.id,check({...build,[p.category]:p.id}).errors.filter(err=>err.parts.includes(p.category)));
   return current.get(p.id);
  };
 };
}
export function filterProducts(products,filters,build,prices,conflictsFor=createConflictCache()(build)){
 const {min='',max=''}=filters;
 const query=(filters.query||'').trim().toLocaleLowerCase('ru');
 const list=products.filter(p=>{
  const price=prices[p.id]?.price,currency=currencyOf(prices[p.id],filters.regionCurrency||'RUB');
  const sourceCurrency=prices[p.id]?.usdPrice?'USD':currency;
  const rangeCurrency=prices[p.id]?.usdPrice?'RUB':filters.currency||filters.regionCurrency||'RUB';
  return (filters.category==='all'||p.category===filters.category)&&
   (!query||`${p.name} ${p.detail} ${p.sku||''} ${p.color||''}`.toLocaleLowerCase('ru').includes(query))&&
   (!filters.budget||p.budgetTier)&&(!filters.brand||manufacturer(p)===filters.brand)&&(!filters.color||p.colors?.includes(filters.color))&&
   (!filters.memory||[p.memory].flat().includes(filters.memory))&&(!filters.socket||p.socket===filters.socket)&&
   (!filters.currency||(Number.isFinite(price)&&sourceCurrency===filters.currency))&&((min===''&&max==='')||currency===rangeCurrency)&&
   (!filters.priced||priceQuality(prices[p.id]).status==='fresh')&&(!filters.verified||(p.kind==='peripheral'?p.specsVerified:isVerified(p)))&&
   (min===''||(Number.isFinite(price)&&price>=Number(min)))&&
   (max===''||(Number.isFinite(price)&&price<=Number(max)))&&
   (!filters.compatible||p.kind==='peripheral'||!conflictsFor(p).length);
 });
 return list.sort((a,b)=>{
  if(filters.sort==='brand')return manufacturer(a).localeCompare(manufacturer(b),'ru')||a.name.localeCompare(b.name,'ru');
  if(filters.sort==='name')return a.name.localeCompare(b.name,'ru');
  if(['price-up','price-down'].includes(filters.sort)){
   const ap=prices[a.id]?.price,bp=prices[b.id]?.price;
   if(!Number.isFinite(ap))return Number.isFinite(bp)?1:0;
   if(!Number.isFinite(bp))return -1;
   const ac=currencyOf(prices[a.id],filters.regionCurrency||'RUB'),bc=currencyOf(prices[b.id],filters.regionCurrency||'RUB');
   if(ac!==bc)return ac==='USD'?1:bc==='USD'?-1:ac.localeCompare(bc);
   return (ap-bp)*(filters.sort==='price-down'?-1:1);
  }
  return 0;
 });
}

function mountHoverPreview(dialog,grid){
 const hover=matchMedia('(any-hover: hover) and (any-pointer: fine)');
 let card=null, timer;
 let usingMouse=false;

 function clear(){
  clearTimeout(timer);
  card?.classList.remove('hover-preview');
  dialog.classList.remove('has-hover-preview');
  card=null;
 }

 function schedule(next){
  clear();
  if(!next)return;
  card=next;
  timer=setTimeout(()=>{
   if(!dialog.open||!next.isConnected||!next.matches(':hover'))return;
   next.classList.add('hover-preview');
   dialog.classList.add('has-hover-preview');
  },3000);
 }
 grid.addEventListener('pointerover',event=>{
  usingMouse=event.pointerType!=='touch'&&hover.matches;
  const next=event.target.closest('.shop-card');
  if(usingMouse&&next&&card!==next&&!next.contains(event.relatedTarget))schedule(next);
 });
 grid.addEventListener('pointerout',event=>{
  if(card&&card.contains(event.target)&&!card.contains(event.relatedTarget))clear();
 });
 dialog.addEventListener('cancel',event=>{
  if(dialog.classList.contains('has-hover-preview'))event.preventDefault();
  clear();
 });
 dialog.addEventListener('scroll',()=>{
  schedule(usingMouse?grid.querySelector('.shop-card:hover'):null);
 },true);
 dialog.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'){usingMouse=false;clear();}
 });
 grid.addEventListener('click',clear);
 dialog.addEventListener('close',clear);
 window.addEventListener('blur',clear);
 hover.addEventListener('change',clear);
 return clear;
}

export function createShop({getBuild,getPrices,getSource,onChoose,beforeOpen,icon}){
 const $=id=>document.getElementById(id),dialog=$('catalog-dialog');
 const cards=createCatalogWindow($('catalog-options')),conflictsForBuild=createConflictCache();
 dialog.addEventListener('close',()=>{if(!dialog.open)cards.clear();});
 mountStorePickers(dialog);
 const clearPreview=mountHoverPreview(dialog,$('catalog-options'));
 let category='all',peripheral=null;
 const products=()=>[...shopProducts,...(peripheral?.products||[])],sections=()=>[...categories,...(peripheral?.categories||[])];
 const title=key=>sections().find(c=>c[0]===key)?.[1]||(peripheral?'Все товары':'Все комплектующие');
 function filters(){
  return {category,currency:$('shop-currency').value,regionCurrency:getPrices().currency||'RUB',
   color:$('shop-color')?.value||'',query:$('catalog-search').value,brand:$('shop-brand').value,
   socket:$('shop-socket').value,memory:$('shop-memory').value,compatible:$('compatible-only').checked,sort:$('shop-sort').value};
 }
 function photo(p){
  if(p.concept)return `<figure class="shop-photo"><div class="shop-image"><img data-src="./assets/concepts/${p.concept}.svg" alt="Эскиз ${escape(p.name)}" width="240" height="170" loading="lazy" decoding="async"></div><figcaption>Авторский эскиз · учебный корпус PCmaker</figcaption></figure>`;
  const asset=productImages[p.id];
  return `<figure class="shop-photo"><div class="shop-image">${asset?.image?`<img data-src="./${escape(asset.image)}" alt="${escape(p.name)}" width="240" height="170" loading="lazy" decoding="async">`:''}<span class="shop-photo-placeholder" ${asset?.image?'hidden':''}>${icon(p.category)}<small>Фото пока нет</small></span><span class="shop-3d">${icon('layers')} 3D</span></div>${asset?.caption?`<figcaption>${escape(asset.caption)}</figcaption>`:''}</figure>`;
 }
 function render(){
  clearPreview();
  if($('shop-currency')){const opt=$('shop-currency').querySelector('[data-local-currency]'),current=regionFromCurrency(getPrices().currency);opt.value=current.currency;opt.textContent=current.symbol;}
  const build=getBuild(),data=getPrices(),region=regionFromCurrency(data.currency),all=products(),offers=Object.fromEntries(Object.entries({...data.items,...peripheral?.offers()}).map(([id,offer])=>[id,shopOffer(offer,region.currency)])),conflictsFor=conflictsForBuild(build),list=filterProducts(all,filters(),build,offers,conflictsFor),summary=summarizePrices(build,data.items),check=compatibility(build);
  document.querySelector('.shop-region').textContent=region.city+' · '+region.symbol;
  const priced=list.filter(p=>Number.isFinite(offers[p.id]?.price)),fresh=priced.filter(p=>{const q=priceQuality(offers[p.id]);return q.status!=='invalid'&&q.age<=7;});
  if($('shop-price-coverage'))$('shop-price-coverage').textContent=`Цены: ${priced.length} из ${list.length} показанных товаров · не старше 7 дней: ${fresh.length}. Дата и наличие — в каждой карточке.`;
  $('catalog-count').textContent=`${list.length} из ${all.filter(p=>category==='all'||p.category===category).length} моделей`;
  $('shop-part-count').textContent=Object.values(build).filter(Boolean).length+'/8';
  $('shop-build-price').textContent=summary.known?shopTotal(summary.totals,region.currency):'—';
  $('shop-build-price-label').textContent=summary.stale+summary.unavailable+summary.invalid?'Сумма по снимкам цен':summary.complete?'Стоимость по предложениям':'Известная часть стоимости';
  $('shop-power').textContent=check.peak?check.peak+' Вт':'—';
  cards.draw(list,p=>{
   if(p.kind==='peripheral')return peripheral.card(p);
   const selected=build[p.category]===p.id,offer=offers[p.id],conflicts=conflictsFor(p);
   const replacing=Boolean(build[p.category])&&!selected;
   const action=selected?'В сборке':replacing?'Заменить':'Добавить';
   return `<article class="shop-card ${selected?'is-selected':''}" data-product="${p.id}">${photo(p)}<div class="shop-card-body"><span class="shop-card-kind">${escape(title(p.category))}</span><h3 title="${escape(p.name)}">${escape(p.name)}</h3><p class="shop-specs">${escape(p.detail)}</p>${verificationMarkup(p,false)}${p.sku?`<span class="shop-sku">${escape(p.sku)}</span>`:''}<div class="shop-offer"><strong>${p.concept?'Учебный корпус':offer?shopMoney(offer):'Нет цены'}</strong>${offer?offerMarkup(offer,{compact:true}):(p.concept?'<span>Авторская модель · не продаётся</span>':'<span>Не включена в сумму сборки</span>')}</div>${conflicts.length?`<p class="shop-conflict">${icon('alert')}${escape(conflicts.map(err=>err.text).join(' '))}</p>`:'<p class="shop-compatible">'+icon('check')+' Нет выявленных конфликтов</p>'}<div class="shop-card-actions"><button class="button ${selected?'':'primary'}" data-shop-add="${p.id}" aria-label="${action}: ${escape(p.name)}" ${selected?'disabled':''}>${icon(selected?'check':replacing?'rotate':'plus')}${action}</button>${selected&&p.category!=='case'?`<button class="shop-remove" data-shop-remove="${p.category}" aria-label="Убрать: ${escape(p.name)}">${icon('trash')}</button>`:''}</div>${p.concept?'':storePickerMarkup(p,p.category,data,getSource(p.id))}</div></article>`;
  },'<div class="shop-empty">'+icon('search')+'<h3>Ничего не найдено</h3><p>Измени запрос или сбрось фильтры.</p><button class="button" data-shop-reset>Сбросить фильтры</button></div>');
 }
 function populateFilters(){
  const base=products().filter(p=>category==='all'||p.category===category);
  if($('shop-color-field'))$('shop-color-field').hidden=!base.some(p=>p.colors?.length);
  const onlyPeripheral=peripheral?.categories.some(([key])=>key===category);$('compatible-only').closest('label').hidden=!!onlyPeripheral;
  for(const [id,key,label] of [['shop-brand',manufacturer,'Все производители'],['shop-socket',p=>p.socket,'Все сокеты'],['shop-memory',p=>p.memory,'Все типы памяти']]){
   const values=[...new Set(base.flatMap(key).filter(Boolean))].sort();
   $(id).innerHTML=`<option value="">${label}</option>`+values.map(v=>`<option value="${escape(v)}">${escape(v)}</option>`).join('');
   if(id!=='shop-brand')$(id).closest('label').hidden=values.length<2;
  }
 }
 function reset(){
  for(const id of ['catalog-search','shop-brand','shop-socket','shop-memory','shop-currency'])$(id).value='';
  if($('shop-color'))$('shop-color').value='';
  $('compatible-only').checked=false;
  $('shop-sort').value='default';
  render();
 }
 function selectCategory(key){category=key;$('catalog-title').textContent=title(category);for(const button of dialog.querySelectorAll('[data-shop-category]'))button.setAttribute('aria-pressed',String(button.dataset.shopCategory===key));populateFilters();reset();$('shop-results').scrollTop=0;}
 function renderCategories(){const all=products();$('shop-categories').innerHTML=[['all',peripheral?'Все товары':'Все комплектующие','layers'],...sections().map(([key,name])=>[key,name,key])].map(([key,name,symbol])=>`<button data-shop-category="${key}" aria-pressed="${key===category}">${icon(['monitor','keyboard','mouse','chair','mat'].includes(symbol)?'layers':symbol)}<span>${name}</span><small>${all.filter(p=>key==='all'||p.category===key).length}</small></button>`).join('');}
 renderCategories();
 dialog.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.shopCategory){selectCategory(button.dataset.shopCategory);return;}
  if(button.hasAttribute('data-shop-reset')){reset();return;}
  if(button.dataset.shopAdd){const part=shopProducts.find(p=>p.id===button.dataset.shopAdd);$('shop-announcement').textContent=onChoose(part.category,part.id);render();}
  if(button.dataset.shopRemove){onChoose(button.dataset.shopRemove,null);$('shop-announcement').textContent='Деталь убрана из сборки.';render();}
 });
 $('catalog-search').addEventListener('input',render);
 for(const id of ['shop-currency','shop-brand','shop-socket','shop-memory','compatible-only','shop-sort'])$(id).addEventListener('change',render);
 $('shop-color')?.addEventListener('change',render);
 return {registerPeripherals(adapter){peripheral=adapter;renderCategories();},open(key='all'){beforeOpen();dialog.showModal();selectCategory(key);$('shop-announcement').textContent='';if(innerWidth<=640)dialog.querySelector('.shop-filter-group').open=false;},refresh(){if(dialog.open)render();}};
}
