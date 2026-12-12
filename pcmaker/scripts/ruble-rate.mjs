import {dateStamp} from '../dist/price-quality.js';

export function parseDollarRate(xml, today) {
 const date = xml.match(/<ValCurs\b[^>]*\bDate="(\d{2}\.\d{2}\.\d{4})"/)?.[1].split('.').reverse().join('-');
 if(dateStamp(date)===null || date>today) return null;
 const usd = xml.match(/<Valute\b[^>]*>[\s\S]*?<\/Valute>/g)?.find(block=>block.includes('<CharCode>USD</CharCode>'));
 const nominal = Number(usd?.match(/<Nominal>(\d+)<\/Nominal>/)?.[1]);
 const rate = Number(usd?.match(/<Value>(\d+(?:[,.]\d+)?)<\/Value>/)?.[1].replace(',','.')) / nominal;
 return Number.isFinite(rate) && rate>0 ? {date,rate} : null;
}

export async function refreshDollarRate(overlay, today, fetcher=fetch) {
 try {
  const response = await fetcher('https://www.cbr.ru/scripts/XML_daily.asp?date_req='+today.split('-').reverse().join('/'),{signal:AbortSignal.timeout(6000)});
  const rate = response.ok && parseDollarRate(await response.text(),today);
  if(rate && (!overlay.usdRub || rate.date>=overlay.usdRub.date)) overlay.usdRub=rate;
 } catch {
  console.warn('ЦБ недоступен. Сохранён предыдущий курс.');
 }
}
