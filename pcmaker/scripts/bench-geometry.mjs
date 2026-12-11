import {readFileSync} from 'node:fs';
import {demoBuild} from '../dist/catalog.js';
import {cablesFor} from '../dist/wiring.js';
import {Vector3} from '../dist/vendor/three.module.js';
import {useGeometryKernel,geometryAccelerated} from '../dist/geometry-kernel.js';
import {harnessGeometry,previewTube} from '../dist/cable-geometry.js';

const wasm=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../dist/geometry.wasm',import.meta.url))));
const cables=cablesFor(demoBuild),guide=new Vector3();
function median(times){return times.sort((a,b)=>a-b)[Math.floor(times.length/2)];}
function compare(name,reps,run){
 const times=[[],[]];
 for(let round=0;round<27;round++){
  for(const index of round%2?[1,0]:[0,1]){
   useGeometryKernel(index?wasm:null);
   const start=performance.now();
   run(reps);
   const elapsed=(performance.now()-start)/reps;
   if(index&&!geometryAccelerated())throw Error('WebAssembly backend unavailable');
   if(round>=6)times[index].push(elapsed);
  }
 }
 const [js,rust]=times.map(median);
 console.log(name,'| JS',js.toFixed(3),'ms | Rust/Wasm',rust.toFixed(3),'ms |', (js/rust).toFixed(2)+'x');
}

compare('All installed harnesses',3,reps=>{
 for(let i=0;i<reps;i++)for(const c of cables)harnessGeometry(c).dispose();
});
compare('Cable drag step',24,reps=>{
 const points=[[0,0,0],[.1,0,0],[.6,.5,.75],[1,1,1]];
 let mesh=null;
 for(let i=0;i<reps;i++){
  points[3][0]=1+i*.025;
  const next=previewTube(points,.03,guide,mesh);
  if(mesh!==next)mesh?.dispose();
  mesh=next;
 }
 mesh?.dispose();
});
