import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MotionPreference} from '../dist/motion-preference.js';

function fixture(){
 const view=new EventTarget(),store=new Map();
 view.document={documentElement:{dataset:{}}};
 view.localStorage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
 view.matchMedia=()=>({matches:true});
 return {view,store,root:view.document.documentElement};
}

test('Animation is on by default even if the system requests reduced motion',()=>{
 const {view,store,root}=fixture();
 store.set('pcmaker-graphics','eco');
 const motion=new MotionPreference(view);
 assert.equal(motion.matches,false);
 assert.equal(root.dataset.motion,undefined);
 motion.setEnabled(false);
 assert.equal(root.dataset.motion,'off');
 assert.equal(new MotionPreference(view).matches,true);
 motion.setEnabled(true);
 assert.equal(new MotionPreference(view).matches,false);
 assert.equal(root.dataset.motion,undefined);
 assert.equal(store.get('pcmaker-graphics'),'eco');
});

test('A manual preference follows other tabs and changes while a page is in the back-forward cache',()=>{
 const {view,store,root}=fixture(),motion=new MotionPreference(view);
 let changes=0;
 motion.addEventListener('change',()=>changes++);
 const dispatch=(name,data)=>view.dispatchEvent(Object.assign(new Event(name),data));
 dispatch('storage',{key:'pcmaker-graphics',newValue:'off'});
 assert.equal(changes,0);
 dispatch('storage',{key:'pcmaker-animations',newValue:'off'});
 assert.equal(motion.matches,true);
 assert.equal(root.dataset.motion,'off');
 store.clear();
 dispatch('pageshow',{persisted:true});
 assert.equal(motion.matches,false);
 dispatch('storage',{key:null,newValue:null});
 assert.equal(changes,2);
});

test('Without local storage, the animation control still works for the open page',()=>{
 const {view,root}=fixture();
 Object.defineProperty(view,'localStorage',{get(){throw Error('Storage disabled');}});
 const motion=new MotionPreference(view);
 assert.equal(motion.matches,false);
 motion.setEnabled(false);
 assert.equal(root.dataset.motion,'off');
 motion.setEnabled(true);
 assert.equal(motion.matches,false);
});

test('All three pages use the same manual control for styles and scripts',()=>{
 const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
 const sheets=new Set();
 for(const page of ['index.html','workplace.html','market.html']){
  const html=read(page);
  assert.match(html,/<input type="checkbox" id="animations-toggle" checked>/);
  for(const [,name] of html.matchAll(/href="\.\/([^"?]+\.css)/g))sheets.add(name);
 }
 for(const file of [...sheets,'scene.js','assembly-guides.js','assembly-panel.js','motion.js','material-wave.js','notice.js','backgrounds.js']){
  assert.doesNotMatch(read(file),/prefers-reduced-motion/,file);
 }
});
