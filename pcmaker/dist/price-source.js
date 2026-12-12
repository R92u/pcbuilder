const withdrawn=new Set([
 'https://mixpcshop.ru/catalog/bloki-pitaniya/20106/',
 'https://www.tecno.by/chassis/deepcool/rcc560bkgaa4g2'
]);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function sourceLink(offer){
 const text=escape(offer.store);
 let url;
 try{url=new URL(offer.url);}catch{return text;}
 if(url.protocol!=='https:'||url.username||url.password||withdrawn.has(url.href)||/^(www\.)?apltech\.ru$/.test(url.hostname))return text;
 return `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
}
