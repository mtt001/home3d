// The walk's camera: a limit on one 1/60 s frame, and a section cut that never reaches the party.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {followStep} from './journey_continuity.js';
import {createAimTurn} from './journey_transition.js';
import {keepWhole,NEAR_BAND} from './walk_fade.js';

const player=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');

test('the follow camera moves at most 60 cm and turns at most 4 degrees in one frame at 1x',()=>{
  const rates=player.match(/eased\.camera=continuity\.followStep[^\n]*\?(\d+):(\d+)\)/).slice(1).map(Number);
  for(const rate of rates){
    const to=followStep([0,0,0],[900,200,-700],1/60,rate);
    assert.ok(Math.hypot(...to)<=60,`${rate} cm/s`);
  }
  const turn=createAimTurn(),out=[0,0,0],camera=[0,160,0];
  let last=null,worst=0;
  for(let i=0;i<240;i++){
    const a=i<30?0:2.6; // the wanted aim swings 150 degrees at once
    turn.step(out,camera,[Math.cos(a)*400,100,Math.sin(a)*400],1/60);
    const d=[out[0]-camera[0],out[1]-camera[1],out[2]-camera[2]],n=Math.hypot(...d),dir=d.map(v=>v/n);
    if(last)worst=Math.max(worst,Math.acos(Math.min(1,dir[0]*last[0]+dir[1]*last[1]+dir[2]*last[2]))*180/Math.PI);
    last=dir;
  }
  assert.ok(worst>0&&worst<=4,`${worst} degrees`);
});

// The same arithmetic as the shader lines keepWhole adds, on a normalised depth.
const held=z=>{const nearer=-z-NEAR_BAND;return z<-NEAR_BAND?-(NEAR_BAND+(1-NEAR_BAND)*.95*nearer/(nearer+.2)):z;};

test('party vertices nearer than the near plane stay inside it, in their own order',()=>{
  const near=254,far=200000,ndc=d=>(far+near)/(far-near)-2*far*near/((far-near)*d);
  let last=-Infinity;
  for(let d=150;d<=400;d+=.5){
    const z=held(ndc(d));
    assert.ok(z>-1,`${d} cm would be clipped`);
    assert.ok(z>last,`${d} cm out of order`);
    last=z;
  }
  assert.equal(held(ndc(400)),ndc(400));
});

test('keepWhole patches each party material once and keeps programs apart',()=>{
  const make=body=>({onBeforeCompile:body,customProgramCacheKey(){return this.onBeforeCompile.toString();}});
  const a=make(s=>{s.a=1;}),b=make(s=>{s.b=1;});
  const meshes=[{material:a},{material:[a,b]},{}].map(o=>({frustumCulled:true,...o}));
  const root={traverse:f=>meshes.forEach(f)};
  keepWhole(root);keepWhole(root);
  assert.notEqual(a.customProgramCacheKey(),b.customProgramCacheKey());
  const shader={vertexShader:'void main(){\n#include <project_vertex>\n}'};
  a.onBeforeCompile(shader);
  assert.equal(shader.a,1);
  assert.equal(shader.vertexShader.split('nearer=').length,2);
  assert.ok(!meshes[0].frustumCulled&&!meshes[1].frustumCulled&&meshes[2].frustumCulled);
  assert.match(player,/keepWhole\(party\);\s+for\(const child of renderer\.compileAsync/);
});
