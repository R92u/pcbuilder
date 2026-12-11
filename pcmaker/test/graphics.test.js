import test from 'node:test';
import assert from 'node:assert/strict';
import {AdaptiveGraphics,graphicsMode,renderProfile,renderRatio} from '../dist/graphics.js';

test('Initial profile handles incomplete device hints, GPU limits and manual overrides',()=>{
 assert.equal(renderProfile().id,'balanced');
 assert.equal(renderProfile(0,0).id,'balanced');
 assert.equal(renderProfile(undefined,2).id,'eco');
 assert.equal(renderProfile(4,16,16384).id,'eco');
 assert.equal(renderProfile(16,16,4096).id,'eco');
 assert.equal(renderProfile(16,16,8192).id,'balanced');
 assert.equal(renderProfile(8,8,16384).id,'high');
 assert.equal(graphicsMode('unknown'),'auto');
 const auto=new AdaptiveGraphics(2,2,4096,'high');
 assert.equal(auto.profile.fps,60);
 auto.setMode('auto');
 assert.equal(auto.profile.fps,30);
});

function clock(graphics){
 let time=0;
 return (step,frames)=>{
  for(let i=0;i<frames;i++)graphics.sample(time+=step,true);
 };
}

test('Persistent slow frames lower quality, but inactive gaps and short stalls do not',()=>{
 const g=new AdaptiveGraphics(8,12,16384),run=clock(g);
 run(50,40);g.sample(2300,false);run(50,40);
 assert.equal(g.profile.id,'high');
 run(50,40);
 assert.equal(g.profile.id,'balanced');
 run(50,80);
 assert.equal(g.profile.id,'eco');
 run(33,300);
 assert.equal(g.profile.id,'eco');
 run(33,240);
 assert.equal(g.profile.id,'balanced');
});

test('Eco can scale motion further and recover without crossing the RAM ceiling',()=>{
 const g=new AdaptiveGraphics(2,8,16384),run=clock(g);
 const ratio=moving=>renderRatio(g.profile,1920,1080,2,moving,g.scale);
 const still=ratio(false),moving=ratio(true);
 run(80,140);
 assert.equal(g.scale,.6);
 assert.ok(ratio(true)<moving);
 assert.equal(ratio(false),still);
 run(33,1300);
 assert.equal(g.scale,1);
 assert.equal(g.profile.id,'eco');
});

test('Manual profiles stay fixed; switching back to auto resets samples and resolution',()=>{
 const g=new AdaptiveGraphics(2,2),run=clock(g);
 for(const id of ['high','balanced','eco']){
  g.setMode(id);run(65,400);run(16,1800);
  assert.equal(g.profile.id,id);assert.equal(g.scale,1);
 }
 g.setMode('auto');run(65,80);
 assert.ok(g.scale<1);
 g.setMode('balanced');g.setMode('auto');
 assert.equal(g.profile.id,'eco');assert.equal(g.scale,1);
});
