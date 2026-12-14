import {aioMount} from './aio.js';
import {coolingAnalysis} from './cooling.js';
import {graphicsRow} from './board-mounts.js';
import {gpuSlots} from './layout.js';
import {categories,resolve} from './catalog.js';
import {priceTotals} from './money.js';
import {priceQuality} from './price-quality.js';
export function compatibility(build) {
 const p=resolve(build), errors=[],warnings=[];
 const add=(code,text,parts)=>errors.push({code,text,parts});
 if(p.cpu&&p.motherboard&&p.cpu.socket!==p.motherboard.socket)add('socket',`Процессору нужен сокет ${p.cpu.socket}, а у платы — ${p.motherboard.socket}.`,['cpu','motherboard']);
 if(p.cpu?.legacyAM4&&p.motherboard?.socket==='AM4'&&!p.motherboard.legacyAM4)add('cpu-generation','Для этого процессора выбери плату с поддержкой его поколения, например ASRock A320M-HDV R4.0 или B450M-HDV R4.0.',['cpu','motherboard']);
 if(p.storage?.sata&&p.motherboard?.sataPorts===0)add('sata-port','Нет свободного порта SATA для SSD.',['storage','motherboard']);
 if(p.storage?.sata&&p.psu?.sataConnectors===0)add('sata-power','SSD нужен кабель питания SATA.',['storage','psu']);
 if(p.storage&&!p.storage.sata&&p.motherboard?.m2===false)add('m2-port','На этой плате нет подходящего слота M.2.',['storage','motherboard']);
 if(p.ram&&p.motherboard&&p.ram.memory!==p.motherboard.memory)add('memory',`Память ${p.ram.memory} не подходит к слотам ${p.motherboard.memory} на этой плате.`,['ram','motherboard']);
 if(p.ram&&p.cpu&&!([p.cpu.memory].flat()).includes(p.ram.memory))add('cpu-memory',`Контроллер памяти ${p.cpu.short} рассчитан на ${p.cpu.memory}.`,['ram','cpu']);
 if(p.ram&&p.motherboard&&(p.ram.capacity>p.motherboard.maxRam||p.ram.modules>p.motherboard.slots))add('ram-capacity','Превышено число слотов или поддерживаемый объём памяти.',['ram','motherboard']);
 if(p.motherboard&&p.case&&!p.case.forms.includes(p.motherboard.form))add('board-size','Формат платы не поддерживается корпусом.',['motherboard','case']);
 if(p.gpu&&p.case&&p.gpu.length>p.case.gpuLimit)add('gpu-size',`Видеокарта длиной ${p.gpu.length} мм превышает лимит корпуса ${p.case.gpuLimit} мм.`,['gpu','case']);
 if(p.motherboard&&p.gpu&&p.case?.expansionSlots&&graphicsRow(p.motherboard)+gpuSlots(p.gpu)>p.case.expansionSlots)add('gpu-slots','В корпусе не хватает задних слотов под видеокарту на выбранной плате.',['gpu','motherboard','case']);
 if(p.cooler&&p.cpu&&!p.cooler.sockets.includes(p.cpu.socket))add('cooler-socket','Крепление кулера не подходит к сокету процессора.',['cooler','cpu']);
 if(p.cooler?.maxTdp&&p.cpu?.tdp>p.cooler.maxTdp)add('cooler-tdp','Кулер рассчитан на '+p.cooler.maxTdp+' Вт, TDP процессора — '+p.cpu.tdp+' Вт.',['cooler','cpu']);
 if(p.cooler&&p.case&&p.cooler.height>p.case.coolerLimit)add('cooler-height','Кулер слишком высокий для корпуса.',['cooler','case']);
 const aio=aioMount(p);
 if(p.cooler?.type==='aio'&&p.case){
  if(!aio)add('radiator-size','В корпусе нет подтверждённого места под радиатор '+p.cooler.radiator+' мм.',['cooler','case']);
  if(aio?.wall==='front'&&p.gpu&&p.gpu.length>p.case.gpuLimit-p.cooler.radiatorDimensions[2])add('radiator-gpu','Передний радиатор уменьшает место под видеокарту на '+p.cooler.radiatorDimensions[2]+' мм.',['cooler','case','gpu']);
  if(aio?.wall==='top'&&p.case.id.startsWith('pop-air')&&p.ram?.height>46)add('radiator-ram','Для верхнего радиатора Pop Air высота памяти ограничена 46 мм.',['cooler','ram','case']);
  warnings.push('СЖО: радиатор '+(aio?.wall==='front'?'спереди на вдув':'сверху на выдув')+'. Корпусные вентиляторы в занятой зоне сняты. Перед покупкой проверь толщину радиатора, RAM и VRM по руководству корпуса.');
 }
 if(p.ram?.heightUnknown&&p.cooler)warnings.push('Высота выбранной памяти не подтверждена: проверь зазор с кулером или радиатором.');
 if(p.cooler?.ramClearanceUnknown&&p.ram)warnings.push('Зазор выбранного кулера с памятью не указан производителем: проверь посадку модулей.');
 if(p.cooler&&p.ram&&!p.cooler.ramUnrestricted&&!p.cooler.ramUnrestrictedSockets?.includes(p.cpu?.socket||p.motherboard?.socket)&&p.ram.height>p.cooler.ramClearance){if(p.cooler.adjustableFrontFan){const height=p.cooler.height+p.ram.height-p.cooler.ramClearance;if(p.case&&height>p.case.coolerLimit)add('ram-height','Поднятый над памятью вентилятор кулера не помещается в корпусе.',['cooler','ram','case']);else warnings.push(`Передний вентилятор кулера нужно поднять: общая высота около ${height.toFixed(1)} мм.`);}else add('ram-height','Модули памяти не помещаются под вентилятором кулера.',['cooler','ram']);}
 if(p.psu&&p.case&&Number.isFinite(p.case.psuLimit)&&p.psu.length>p.case.psuLimit)add('psu-size','Блок питания слишком длинный для корпуса.',['psu','case']);
 if(p.psu&&p.case?.psuLimitUnknown)warnings.push('Производитель корпуса не указал предел длины БП: проверь место для блока питания и его кабелей.');
 if(p.gpu?.connectorType==='16pin'&&p.psu&&!p.psu.connector16pin)add('gpu-16pin','Для этой видеокарты выбери БП с нативным кабелем 16 pin. Комплектность переходника здесь не подтверждена.',['gpu','psu']);
 if(p.gpu?.connectorType==='16pin'&&p.psu?.connector16pinWatts&&p.gpu.power>p.psu.connector16pinWatts)add('gpu-cable-power','Мощность видеокарты превышает номинал нативного кабеля 16 pin этого БП.',['gpu','psu']);
 if(p.gpu&&p.psu&&p.gpu.connectorType!=='16pin'&&p.gpu.connectors>p.psu.connectors)add('connectors','У блока питания недостаточно разъёмов PCIe для видеокарты.',['gpu','psu']);
 const peak=(p.cpu?.peakPower||0)+(p.gpu?.power||0)+65;
 const recommended=Math.ceil(Math.max(peak*1.2,p.gpu?.recommendedPsu||0)/50)*50;
 if(p.psu&&p.cpu&&p.gpu&&p.psu.watts<peak)add('power',`Оценка пиковой мощности ${peak} Вт превышает мощность БП ${p.psu.watts} Вт.`,['psu','cpu','gpu']);
 else if(p.psu&&p.cpu&&p.gpu&&p.psu.watts<recommended)add('power-reserve',`Недостаточный запас питания: для этой сборки рекомендуем от ${recommended} Вт.`,['psu']);
 if(p.psu?.rail12W&&p.gpu&&p.cpu&&p.cpu.peakPower+p.gpu.power>p.psu.rail12W)add('power-12v','Общая нагрузка процессора и видеокарты превышает лимит линии +12 В ('+p.psu.rail12W+' Вт).',['psu','cpu','gpu']);
 if(p.cpu?.id==='r3-1200-af'&&p.motherboard?.layout==='asrock-hdv')warnings.push('Для Ryzen 3 1200 AF на этой плате нужен BIOS P3.70 или новее.');
 else if(p.motherboard?.biosNote&&p.cpu&&p.cpu.socket===p.motherboard.socket)warnings.push(p.motherboard.biosNote);
 if(p.ram?.memory==='DDR5'&&p.cpu?.socket==='AM5')warnings.push(`${p.ram.speed} МТ/с — профиль ${p.ram.profile||'EXPO'}. Достижимая скорость зависит от процессора, платы и BIOS.`);
 if(p.case?.usbC&&p.motherboard&&!p.motherboard.usbCHeader)warnings.push('У платы нет внутреннего USB-C: передний USB-C корпуса останется без подключения.');
 if(p.gpu&&p.case&&p.case.gpuLimit-p.gpu.length<10)warnings.push('Очень маленький запас по длине видеокарты. Проверь фактическую посадку и свободное место под кабели.');
 const missing=categories.filter(([key])=>!p[key]).map(([key,name])=>({key,name}));
 return {errors,warnings,missing,ready:!errors.length&&!missing.length,peak,recommended};
}
export const workloads={idle:{name:'Простой',cpu:.08,gpu:.04},game:{name:'Игра',cpu:.48,gpu:.92},video:{name:'Работа с видео',cpu:.86,gpu:.5},stress:{name:'Стресс-тест',cpu:1,gpu:1}};
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
// Equilibrium in watts and degrees Celsius. Coefficients describe a teaching
// model, not benchmark measurements. A limited chip dissipates less power.
function heatBalance(ambient,conductance,base,cpu,gpu){
 const at=(chip,air)=>Math.min(chip.request,Math.max(0,(chip.limit-air)/chip.resistance));
 const airFor=(x,y)=>ambient+(base+cpu.share*x+y)/conductance;
 let low=ambient,high=airFor(cpu.request,gpu.request);
 if(at(cpu,high)<cpu.request||at(gpu,high)<gpu.request){
  // Falling power and rising heat rejection give one intersection.
  while(high-low>.0001){
   const air=(low+high)/2;
   if(airFor(at(cpu,air),at(gpu,air))>air)low=air;
   else high=air;
  }
 }
 return {caseTemp:high,cpuPower:at(cpu,high),gpuPower:at(gpu,high)};
}

export function thermalTargets(build,settings={}) {
 const p=resolve(build);
 const preset=workloads[settings.load]||workloads.idle;
 const loads=settings.componentLoads;
 const fraction=(key,fallback)=>Number.isFinite(loads?.[key])?clamp(loads[key]/100,0,1):fallback;
 const cpuLoad=fraction('cpu',preset.cpu),gpuLoad=fraction('gpu',preset.gpu);
 const ramLoad=fraction('ram',preset.cpu),storageLoad=fraction('storage',settings.load==='video'?1:preset.cpu);
 // Manual sliders describe activity above idle. Memory power is estimated per DIMM.
 const ramPower=(p.ram?.modules||0)*(1+3*ramLoad);
 const storagePower=(p.storage?.power||0)*(.05+.95*storageLoad);
 const ambient=clamp(Number(settings.ambient)||22,10,35);
 const speed=v=>Number.isFinite(Number(v))?clamp(Number(v)/100,0,1):.6;
 const front=speed(settings.front),rear=speed(settings.rear),fan=speed(settings.cpuFan);
 const requestedCPU=(p.cpu?.peakPower||0)*(Number.isFinite(loads?.cpu) ? .08+.92*cpuLoad : cpuLoad);
 const requestedGPU=(p.gpu?.power||0)*(Number.isFinite(loads?.gpu) ? .04+.96*gpuLoad : gpuLoad);
 const cooling=coolingAnalysis(build,settings),effective=cooling.effective;
 const radiator=aioMount(p);
 // Natural convection remains with stopped fans. The top radiator rejects
 // much of its heat directly outside, a front intake warms the case air.
 const conductance=8+9*Math.sqrt(effective);
 const exhaustShare=radiator?.wall==='top'?.86*Math.sqrt(fan):0;
 const cpuR=((radiator?.20:.23)+.48*(1-fan)**1.4)/(p.cooler?.efficiency||.45)*(1+.18*cooling.counterflow);
 const gpuFan=p.gpu?.fans===0?0:.30+.70*gpuLoad;
 const passive=p.gpu?.fans===0;
 const gpuR=passive?.85/(1+.55*Math.sqrt(effective)):
  (.105+.085*(1-gpuFan))*(1+.18/(1+effective));
 const cpuMax=p.cpu?.tmax||95,gpuMax=p.gpu?.tmax||90;
 const {caseTemp,cpuPower,gpuPower}=heatBalance(ambient,conductance,ramPower+storagePower+25,
  {request:requestedCPU,limit:cpuMax,resistance:cpuR,share:1-exhaustShare},
  {request:requestedGPU,limit:gpuMax,resistance:gpuR});
 const cpuThrottle=cpuPower<requestedCPU-.01,gpuThrottle=gpuPower<requestedGPU-.01;
 const power=cpuPower+gpuPower+ramPower+storagePower+45;
 const grade=p.psu?.certification||p.psu?.efficiency||'';
 const nominal=/titanium|platinum/i.test(grade)?.92:/gold/i.test(grade)?.90:.85;
 const efficiency=nominal-.13*(clamp(power/(p.psu?.watts||550),0,1)-.5)**2;
 const psuLoss=p.psu?power*(1/efficiency-1):0;
 const socketHeat=cpuPower*.045/(1+.24*Math.sqrt(effective));
 const driveHeat=storagePower*1.9/(1+.22*Math.sqrt(effective));
 return {cooling,ambient,case:caseTemp,psuLoss,exhaustHeat:cpuPower*exhaustShare,
  coolerTau:radiator?36:14,
  cpu:Math.min(caseTemp+cpuPower*cpuR,cpuMax),gpu:Math.min(caseTemp+gpuPower*gpuR,gpuMax),
  ram:caseTemp+2+ramPower*2/(p.ram?.modules||1),storage:caseTemp+2+driveHeat,
  motherboard:caseTemp+4+socketHeat,cooler:caseTemp+cpuPower*cpuR*.35,psu:ambient+3+psuLoss*.37,
  cpuThrottle,gpuThrottle,cpuPower,gpuPower,ramPower,storagePower,power:Math.round(power),
  cpuLoad:Math.round(cpuLoad*100),gpuLoad:Math.round(gpuLoad*100),flow:Math.round(120.2*effective*.38),
  rpm:{front:Math.round(front*1700),rear:Math.round(rear*1700),cpu:Math.round(fan*(p.cooler?.maxRpm||1850))}
 };
}
export function advanceThermals(current,target,dt) {
 const step=clamp(dt,0,1),out={...current};
 // Separate the rapid die response from slower changes in the heat sink,
 // coolant and enclosure. Integrate exactly for a constant load over the step.
 const rise=(key,tau)=>-Math.expm1(-step/tau)*(target[key]-current[key]);
 for(const [key,tau] of [['case',20],['ram',24],['storage',22],['motherboard',28],['cooler',target.coolerTau||14],['psu',25]]){
  if(current[key]!==undefined)out[key]+=rise(key,tau);
 }
 for(const [key,tau,sink,sinkTau] of [['cpu',4,'cooler',target.coolerTau||14],['gpu',9,'case',20]]){
  if(current[key]===undefined)continue;
  const lag=Number.isFinite(current[sink])?(target[sink]-current[sink])*sinkTau/(sinkTau-tau)*(Math.exp(-step/sinkTau)-Math.exp(-step/tau)):0;
  const next=current[key]+rise(key,tau)-lag;
  out[key]=clamp(next,Math.min(current[key],target[key]),Math.max(current[key],target[key]));
 }
 return out;
}
export function summarizePrices(build,prices,now=Date.now()) {
 const all=Object.values(resolve(build)).filter(Boolean),chosen=all.filter(p=>!p.concept),known=chosen.filter(p=>Number.isFinite(prices[p.id]?.price)&&prices[p.id].price>0);
 const statuses=known.map(p=>priceQuality(prices[p.id],now).status),count=status=>statuses.filter(s=>s===status).length;
 const totals=priceTotals(known.map(p=>prices[p.id]));
 return {total:(totals.RUB||0)+(totals.BYN||0),totals,foreign:known.filter(p=>prices[p.id].currency==='USD').length,known:known.length,count:chosen.length,complete:known.length===chosen.length,concepts:all.length-chosen.length,stale:count('stale'),unavailable:count('unavailable'),invalid:count('invalid'),fresh:count('fresh')};
}
