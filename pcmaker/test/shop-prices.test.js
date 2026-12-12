import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {regionalSnapshot,storeQuery,belarusStores} from '../dist/regions.js';
import {setLivePrices,getLivePrices} from '../dist/live-price-data.js';
import {shopProducts,filterProducts} from '../dist/shop-catalog-brands.js';
import {peripherals,offersForPeripheral} from '../dist/peripherals-brands.js';
import {selectRegionalOffer} from '../dist/money.js';
import {shopOffer,shopMoney,shopTotal} from '../dist/shop-prices.js';
import {sourceLink} from '../dist/price-source.js';
import {storePickerMarkup} from '../dist/store-picker.js';
import {parseDollarRate,refreshDollarRate} from '../scripts/ruble-rate.mjs';

const read=name=>JSON.parse(fs.readFileSync(new URL('../dist/'+name+'.json',import.meta.url)));
test('Russian shop prices cover the entire local catalog and keep original currency and provenance',()=>{
 setLivePrices(read('live-prices'));
 const ru=regionalSnapshot(read('prices'),'ru');
 for(const p of [...shopProducts,...peripherals]){
  const raw=p.offers?selectRegionalOffer(offersForPeripheral(p),'ru'):ru.items[p.id];
  const displayed=shopOffer(raw);
  assert.equal(displayed?.currency,'RUB',p.id);
  assert.ok(displayed.price>0,p.id);
  assert.match(shopMoney(displayed),/₽$/,p.id);
  assert.equal(displayed.url,raw.url);
  assert.equal(displayed.availability,raw.availability);
  assert.equal(shopMoney(displayed).startsWith('≈'),raw.currency==='USD',p.id);
 }
});

test('All picker links use the indicated retailer, exact search or unique product card',()=>{
 const seen=new Map();
 for(const region of ['ru','by']){
  const data=regionalSnapshot(read(region==='ru'?'prices':'prices-by'),region);
  for(const p of [...shopProducts,...peripherals]){
   const snapshot=p.offers?{currency:data.currency,items:{[p.id]:selectRegionalOffer(offersForPeripheral(p),region)}}:data;
   const markup=storePickerMarkup(p,p.category,snapshot);
   const links=Array.from(markup.matchAll(/<a class="store-picker-link" href="([^"]+)"[^>]*><span class="store-picker-name">([^<]+)<\/span><span class="store-picker-note">([^<]+)/g));
   assert.equal(links.length,region==='ru'?3:4,p.id);
   for(const [,url,name,note] of links){
    const u=new URL(url.replaceAll('&amp;','&')),host=u.hostname.replace(/^www\./,'');
    assert.equal(u.protocol,'https:');assert.ok(!u.port&&!u.username&&!u.password);
    assert.equal(({Ozon:'ozon.ru','Яндекс Маркет':'market.yandex.ru',DNS:'dns-shop.ru'})[name]||Object.keys(belarusStores).find(h=>belarusStores[h]===name),host,p.id);
    if(note.startsWith('Поиск')){
     const q=u.searchParams.get(host==='dns-shop.ru'?'q':host==='5element.by'?'term':'text');
     assert.ok(q?.trim(),p.id);assert.equal(q,storeQuery(p));
    }else{
     assert.ok(u.pathname!=='/'&&!u.pathname.includes('search'),p.id);
     assert.equal(seen.get(url)||p.id,p.id,url);seen.set(url,p.id);
    }
   }
  }
 }
 assert.equal(storeQuery({name:'Redragon Fizz',sku:'72596'}),'Redragon Fizz');
 assert.equal(storeQuery({name:'LAMZU Matcha Green',sku:'C.00018'}),'LAMZU Matcha Green');
});

test('Retail conversion sorts on displayed prices and filters by original market',()=>{
 setLivePrices({schemaVersion:1,usdRub:{date:'2026-01-15',rate:80}});
 const usd=Object.freeze({price:10.01,currency:'USD'}),rub={price:400,currency:'RUB'};
 const prices={a:shopOffer(usd),b:shopOffer(rub)};
 assert.equal(prices.a.price,801);assert.equal(usd.price,10.01);
 assert.equal(shopOffer(undefined),undefined);assert.equal(shopOffer(usd,'BYN'),usd);
 assert.equal(shopOffer(rub),rub);assert.equal(shopTotal({RUB:10,USD:1},'RUB'),'≈ 90 ₽');
 const list=['a','b'].map(id=>({id,kind:'peripheral',category:'mat',name:id}));
 const ids=currency=>filterProducts(list,{category:'all',sort:'price-up',currency},{},prices).map(p=>p.id);
 assert.deepEqual(ids(''),['b','a']);assert.deepEqual(ids('USD'),['a']);assert.deepEqual(ids('RUB'),['b']);
});

test('CBR refresh accepts dated USD values, rejects bad data and keeps the last snapshot on failure',async()=>{
 const xml='<ValCurs Date="12.12.2026"><Valute><CharCode>EUR</CharCode><Value>1</Value></Valute><Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,7937</Value></Valute></ValCurs>';
 const date='2026-12-12',overlay={};
 assert.equal(parseDollarRate(xml,'2026-12-11'),null);
 assert.equal(parseDollarRate(xml.replace('USD','XYZ'),date),null);
 assert.equal(parseDollarRate(xml.replace('82,7937','0'),date),null);
 await refreshDollarRate(overlay,date,async()=>({ok:true,text:async()=>xml}));
 await refreshDollarRate(overlay,date,async()=>({ok:false}));
 assert.deepEqual(overlay.usdRub,{date,rate:82.7937});
 setLivePrices({schemaVersion:1,usdRub:{date,rate:-1}});
 assert.equal(getLivePrices().usdRub,undefined);
 assert.equal(sourceLink({store:'Apltech',url:'https://www.apltech.ru/tovar/717656/'}),'Apltech');
 assert.equal(sourceLink({store:'Archived',url:'https://mixpcshop.ru/catalog/bloki-pitaniya/20106/'}),'Archived');
});
