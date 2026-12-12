import {fetchPriceData} from './price-feed.js';
import {priceQuality,dateStamp} from './price-quality.js';
import {isApprovedOzonOffer,isOzonOffer} from './ozon-policy.js';

const currencies={ru:'RUB',by:'BYN',usd:'USD'};
const empty=()=>({schemaVersion:1,items:{ru:{},by:{},usd:{}},checks:{ru:{},by:{},usd:{}}});
let current=empty();
export const getLivePrices=()=>current;
export function validLiveOffer(offer,region,now=Date.now()){
 if(!currencies[region]||offer?.currency!==currencies[region]||!offer.store||priceQuality(offer,now).status==='invalid')return false;
 if(isOzonOffer(offer)&&!isApprovedOzonOffer(offer))return false;
 if(!['in-stock','out-of-stock','unknown'].includes(offer.availability))return false;
 try{const u=new URL(offer.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname!=='/'&&!/search/i.test(u.pathname);}catch{return false;}
}
export function sanitizeLivePrices(data,now=Date.now()){
 const result=empty();if(data?.schemaVersion!==1)return result;
 const fx=data.usdRub;
 if(dateStamp(fx?.date)!==null&&priceQuality({date:fx.date,price:fx.rate},now).status!=='invalid')result.usdRub={date:fx.date,rate:fx.rate};
 if(dateStamp(data.checkedAt?.slice(0,10))!==null)result.checkedAt=data.checkedAt;
 for(const region of Object.keys(currencies)){
  for(const [id,offer] of Object.entries(data.items?.[region]||{}))if(validLiveOffer(offer,region,now))result.items[region][id]={...offer};
  for(const [id,check] of Object.entries(data.checks?.[region]||{}))if(check&&['updated','blocked','unavailable','unverified','error'].includes(check.status)&&dateStamp(check.attemptedAt?.slice(0,10))!==null)result.checks[region][id]={...check};
 }return result;
}
export function setLivePrices(data,now=Date.now()){current=sanitizeLivePrices(data,now);return current;}
export async function loadLivePrices(fetcher=fetch){
 try {
  return setLivePrices(await fetchPriceData('live-prices.json', fetcher));
 } catch {
  return current;
 }
}
export function updatedOffer(id,region,base,live=current,now=Date.now()){
 if(isOzonOffer(base)&&!isApprovedOzonOffer(base))base=undefined;
 const update=live?.items?.[region]?.[id],useUpdate=validLiveOffer(update,region,now)&&(!base||priceQuality(base,now).status==='invalid'||update.date>=base.date);
 const offer=useUpdate?update:base;if(!offer)return undefined;
 const check=live?.checks?.[region]?.[id],priceCheck=check?.url===offer.url&&check.attemptedAt?.slice(0,10)>=offer.date?check:undefined;
 return {...offer,currency:offer.currency||currencies[region],...(priceCheck?{priceCheck}:{})};
}
export function updatedOffers(id,base={},live=current,now=Date.now()){
 return Object.fromEntries(Object.keys(currencies).map(region=>[region,updatedOffer(id,region,base[region],live,now)]).filter(([,offer])=>offer));
}
