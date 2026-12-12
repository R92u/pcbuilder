import {getLivePrices} from './live-price-data.js';
import {formatMoney,formatTotals} from './money.js';

const fallbackRate={date:'2026-12-12',rate:82.7937};

export function shopOffer(offer,localCurrency='RUB'){
 if(localCurrency!=='RUB'||offer?.currency!=='USD'||!Number.isFinite(offer.price)||offer.price<=0)return offer;
 const usdRub=getLivePrices().usdRub||fallbackRate;
 return {...offer,price:Math.round(offer.price*usdRub.rate),currency:'RUB',usdPrice:offer.price,usdRub};
}

export function shopMoney(offer){
 return (offer.usdPrice?'≈ ':'')+formatMoney(offer.price,offer.currency);
}

export function shopTotal(totals,currency){
 if(currency!=='RUB'||!totals?.USD)return formatTotals(totals);
 const converted=shopOffer({price:totals.USD,currency:'USD'});
 return '≈ '+formatMoney((totals.RUB||0)+converted.price);
}
