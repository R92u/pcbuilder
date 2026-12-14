import test from 'node:test';
import {statSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {catalog,demoBuild,resolve} from '../dist/catalog.js';
import {compatibility} from '../dist/engine.js';
import {autoBuild} from '../dist/autobuild.js';
import {games,gamePreset,estimateGame,stability,gamingFit,gameScore,resolutions} from '../dist/game-performance.js';
import {alternative,gameReport} from '../dist/game-report.js';
import {gpuResults,qhdOnly} from '../dist/game-benchmarks.js';

const parts=resolve(demoBuild);
const options={game:'cyberpunk',resolution:1080,target:90};
const now=Date.UTC(2026,11,12);
const pick=(gaming,extra={})=>autoBuild({gaming,budget:160000,prices:{},now,...extra});

test('Published GPU anchors are paired, and simple GPU-bound scenarios reproduce them',()=>{
 for(const id of Object.keys(games))for(const pair of Object.values(gpuResults[id])){
  assert.ok([2,4].includes(pair.length));
  for(let i=0;i<pair.length;i+=2)assert.ok(pair[i]>=pair[i+1]&&pair[i+1]>0);
 }
 const cp=estimateGame(parts,'cyberpunk',1080);
 assert.equal(cp.average,60);assert.equal(cp.low,52);assert.equal(cp.inferred,false);
 const cs=estimateGame(parts,'cs2',1440);
 assert.equal(cs.average,105);assert.equal(cs.low,67);
 assert.ok(estimateGame(parts,'cyberpunk',1440).inferred);
 assert.ok(estimateGame(parts,'cyberpunk',1440).average<cp.average);
});

test('The catalog produces ordered frame metrics or an explicit absence of data',()=>{
 for(const game of Object.keys(games))for(const res of resolutions){
  for(const gpu of catalog.gpu){
   const f=estimateGame({...parts,gpu},game,res);
   if(!f){assert.match(gpu.id,/^gt/);continue;}
   assert.ok(f.average>=f.low&&f.low>0,gpu.id);
  }
  for(const cpu of catalog.cpu){
   const f=estimateGame({...parts,cpu},game,res);
   if(!f){assert.ok(cpu.cores<4);continue;}
   assert.ok(f.average>=f.low&&f.low>0,cpu.id);
  }
 }
 assert.equal(estimateGame({...parts,ram:{capacity:8}},'cs2',1080),null);
 assert.equal(estimateGame({},'cs2',1080),null);
 assert.equal(estimateGame(parts,'unknown',1080),null);
 assert.equal(estimateGame(parts,'cs2',2160),null);
});

test('CPU and memory constrain predictions, stability uses lows, and weak lows lower the score',()=>{
 const fast=estimateGame(parts,'cs2',1080);
 const slow=estimateGame({...parts,cpu:catalog.cpu.find(p=>p.id==='r3-4100')},'cs2',1080);
 const single=estimateGame({...parts,ram:{...parts.ram,modules:1}},'cs2',1080);
 assert.ok(slow.low<fast.low&&single.low<fast.low);
 assert.equal(stability(fast,60),'stable');
 assert.equal(stability({average:112,low:99},90),'stable');
 assert.equal(gameScore({average:112,low:99},90),1);
 assert.equal(stability({average:76,low:61},60),'close');
 assert.equal(stability({average:95,low:40},60),'drops');
 assert.equal(stability({average:58,low:45},60),'below');
 assert.ok(gameScore({average:75,low:62},60)>gameScore({average:112,low:40},60));
});

test('Changing the game and FPS target changes real compatible choices within the budget',()=>{
 const cs=pick({...options,game:'cs2',target:60}),cp=pick(options),all=pick({...options,game:'all'});
 for(const result of [cs,cp,all]){
  assert.equal(result.status,'ok');assert.equal(compatibility(result.build).ready,true);
  assert.ok(result.quote.planned<=result.budget);
  assert.deepEqual(result.forecast,gamingFit(resolve(result.build),result.gaming).fps);
 }
 assert.notDeepEqual(cs.build,cp.build);
 assert.ok(cs.forecast.low>=66);
 assert.equal(cs.quote.planned,cs.minimumStable);
 const higher=pick({...options,game:'cs2',target:144});
 assert.ok(higher.forecast.low>cs.forecast.low);
 assert.ok(higher.quote.planned>cs.quote.planned);
});

test('Invalid games and undersized budgets cannot lead to applicable results',()=>{
 for(const gaming of [{...options,target:0},{...options,game:'__proto__'},{...options,resolution:500},{}]){
  assert.equal(pick(gaming).status,'invalid');
 }
 const small=pick(options,{budget:1000});
 assert.equal(small.status,'over-budget');
 assert.equal(small.build,undefined);
 assert.ok(small.minimum>1000);
 assert.equal(pick(options,{budget:small.minimum}).status,'ok');
 assert.equal(pick(options,{currency:'BYN',budget:5000}).status,'no-data');
 const study=pick(options,{purpose:'study'});
 assert.deepEqual(study,pick(null,{purpose:'study'}));
});

test('Upgrade suggestions fit the original machine, improve the low and do not mutate it',()=>{
 const before=JSON.stringify(demoBuild);
 for(const game of Object.keys(games)){
  const fps=estimateGame(parts,game,1080);
  const match=alternative(demoBuild,parts,game,1080,90,fps);
  if(!match)continue;
  const changed=Object.fromEntries(Object.entries(match.changes).map(([k,p])=>[k,p.id]));
  const build={...demoBuild,...changed};
  assert.ok(compatibility(build).ready);
  assert.ok(match.low>fps.low);
  assert.equal(match.low,estimateGame(resolve(build),game,1080).low);
 }
 assert.equal(JSON.stringify(demoBuild),before);
 assert.match(gameReport({},options),/недостающие детали/);
 assert.match(gameReport({...demoBuild,motherboard:'a520m-a-pro'},options),/сокет/i);
 assert.doesNotMatch(gameReport({},options),/fps-values/);
});

test('Every game has a local card, a detailed forecast and a path back to the list',()=>{
 const ids=Object.keys(games);
 assert.ok(ids.length>=45);
 const logos=new Set();
 const all={...options,game:'all'};
 for(const build of [demoBuild,{}]){
  const list=gameReport(build,all);
  assert.equal((list.match(/class="game-tile /g)||[]).length,ids.length);
  assert.doesNotMatch(list,/fps-values/);
  for(const game of ids){
   assert.ok(list.includes(`data-game-view="${game}"`));
   const detail=gameReport(build,{...options,game});
   assert.ok(detail.includes(games[game].name));
   assert.match(detail,/data-game-view="all"/);
   if(build===demoBuild){
    assert.match(detail,/Средний FPS/);
    assert.match(detail,/1% low/);
    assert.match(detail,/fps-advice/);
    const image=detail.match(/src="(\.\/assets\/games\/[\w-]+\.(?:png|svg))"/)[1];
    assert.ok(statSync(new URL('../dist/'+image,import.meta.url)).size>500);
    logos.add(image);
   }else assert.doesNotMatch(detail,/fps-values/);
  }
 }
 assert.equal(logos.size,ids.length);
});

test('New titles distinguish measured pairs from extrapolation and use the right presets',()=>{
 const full={...parts,cpu:{id:'r9-7950x3d'},gpu:{id:'rtx4090'}};
 assert.equal(estimateGame(full,'spacemarine',1080).average,186);
 assert.equal(estimateGame(full,'spacemarine',1080).inferred,false);
 for(const [game,table] of Object.entries(qhdOnly)){
  for(const [key,[average,low]] of Object.entries(table)){
   const build={...full,gpu:{id:key}};
   const qhd=estimateGame(build,game,1440),fhd=estimateGame(build,game,1080);
   assert.equal(qhd.inferred,false);
   assert.equal(qhd.average,Math.round(average));
   assert.equal(qhd.low,Math.round(low));
   assert.equal(fhd.inferred,true);
   assert.ok(fhd.average>=qhd.average&&fhd.low>=qhd.low);
  }
 }
 assert.equal(estimateGame(parts,'pubg',1080).average,150);
 assert.equal(estimateGame(parts,'helldivers',1440).low,53);
 assert.equal(estimateGame(parts,'wukong',1080).low,23);
 assert.equal(estimateGame(parts,'tlou',1440).inferred,true);
 assert.match(gamePreset('spacemarine',1080),/Quality/);
 assert.match(gamePreset('spacemarine',1440),/TAA Native/);
 for(const game of ['pubg','helldivers','wukong','silenthill','tsushima','ragnarok','tlou','stalker2','horizon','spacemarine']){
  for(const resolution of resolutions){
   const config={game,resolution,target:60};
   const result=gamingFit(parts,config);
   assert.deepEqual(result.fps,estimateGame(parts,game,resolution));
   assert.ok(result.score>0&&result.score<=1);
  }
 }
});
test('The extended game library retains source pairs, separate presets and honest missing results',()=>{
 const suites=JSON.parse(readFileSync(new URL('../research/game-suites.json',import.meta.url)));
 const logos=JSON.parse(readFileSync(new URL('../research/game-logos.json',import.meta.url)));
 assert.equal(Object.keys(suites).length,26);
 for(const [game,refs] of Object.entries(suites)){
  assert.ok(logos[game+'.png'].startsWith('https://shared.fastly.steamstatic.com/'));
  for(const res of resolutions){
   assert.equal(new URL(refs[res].source).hostname,'www.computerbase.de');
   assert.ok(refs[res].chart.includes(res===1440?'2.560':'1.920'));
  }
  for(const [id,pair] of Object.entries(gpuResults[game])){
   const test={...parts,cpu:{id:'r9-7950x3d'},gpu:{id}};
   const fhd=estimateGame(test,game,1080);
   assert.equal(fhd.inferred,false);
   assert.equal(fhd.average,Math.round(pair[0]));
   if(pair.length===4)assert.equal(estimateGame(test,game,1440).inferred,false);
  }
  assert.equal(estimateGame({...parts,gpu:{id:'gt710-1gd3h-lp'}},game,1080),null);
 }
 assert.equal(estimateGame(parts,'battlefield6',1080).average,68);
 assert.equal(estimateGame(parts,'arcraiders',1440).low,47);
 assert.equal(estimateGame(parts,'witcher3',1080).inferred,true);
 assert.match(gamePreset('mafia',1440),/Эпические/);
 assert.match(gamePreset('mafia',1080),/Высокие/);
 assert.match(gamePreset('kcd2',1440),/Native/);
 const swapped={...parts,gpu:{id:'rtx4060',vram:8}};
 assert.equal(estimateGame(swapped,'arcraiders',1080).inferred,false);
 swapped.gpu.id='gt710';
 assert.equal(estimateGame(swapped,'arcraiders',1080),null);
});
