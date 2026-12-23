import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as walkSurface from './walk_surface.js';
import {createJourneyAvoid} from './journey_avoid.js';
import {landmarksLayer} from './layers/landmarks.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';

const THREE=process.env.HOME3D_THREE_MODULE;

test('a tilted walk face gives the height under the point, not one corner',()=>{
  const context={};
  walkSurface.register(context,{userData:{}},[[[0,1,0],[0,2,2],[1,2,2],[1,1,0]]]);
  assert.ok(Math.abs(walkSurface.surface(context,.5,1,0)-1.5)<.01);
});

// Route 1 left the summit trail over its downhill edge: a level deck made a 0.9 m wall there.
test('the summit trail deck follows its cross slope: no wall beside it',{skip:!THREE},async()=>{
  const T=await import(THREE);
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const ground=(x,z)=>gridHeight(world.grid,x,z);
  const context={data:world,THREE:T,ground,sceneUnitsPerMeter:100},layer=landmarksLayer(context);
  for(const tile of typeof layer.region==='function'?layer.region(context):layer.region){
    const [a,b,c,d]=tile.bounds;
    if(a<20&&c>10&&b<-510&&d>-520)layer.build(context,tile);
  }
  let last=null;
  for(let z=-514.45;z>-516;z-=.04){
    const y=walkSurface.surface(context,15.04,z,ground(15.04,z)+.125);
    if(last!==null)assert.ok(Math.abs(y-last)<.15,`step ${(y-last).toFixed(2)} at z ${z.toFixed(2)}`);
    last=y;
  }
});

test('a dog left far behind is still kept out of a hedge',()=>{
  const avoid=createJourneyAvoid([{x:20,z:0,r:.35,kind:'lane_hedge'}]);
  avoid.step({dt:1/30,owner:[0,0],dir:[1,0],dogs:[[-1,-.7],[-1,.7]]});
  const p=avoid.keepClear([20,.1]);
  assert.ok(Math.hypot(p[0]-20,p[1])>.6);
});

test('a dog keeps to the owner’s side of a hedge that starts ahead',()=>{
  const hedge=[];for(let x=2;x<8;x+=.7)hedge.push({x,z:1,r:.35,kind:'lane_hedge'});
  const avoid=createJourneyAvoid(hedge);
  let out;
  for(let x=-2;x<5;x+=.05)out=avoid.step({dt:1/30,owner:[x,0],dir:[1,0],dogs:[[x-1,1.6],[x-1,-.7]]});
  assert.ok(out.dogs[0][1]<1,'dog side z '+out.dogs[0][1]);
});
