import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {pickupStop,pullAhead,crouch,dogsSit,createPickup,PICKUP_SECONDS} from './journey_moments.js';

const make=(crossings=[])=>createJourney({route:{p:[[0,0],[2000,0]],total:2000},toScene:(x,y,z)=>[x*100,y,z*100],ground:()=>0,crossings});
const outdoor=j=>j.segments.find(s=>s.type==='outdoor-route');

test('莎拉 sniffs twice as long as 瑪吉, and once a walk he picks up after her',()=>{
  const j=make(),s=outdoor(j),sniffs=s.stops.filter(v=>v.kind==='sniff');
  for(const v of sniffs)assert.equal(v.duration,v.dog?3.2:1.6);
  const picks=s.stops.filter(v=>v.kind==='pickup');
  assert.equal(picks.length,1);assert.equal(picks[0].dog,1);
  const seen=[];
  for(let t=s.start;t<s.start+400;t+=.5){j.seek(t);const now=j.sample();if(now.pickup)seen.push(now);}
  assert.ok(Math.abs(seen.length*.5-PICKUP_SECONDS)<=1);
  for(const now of seen){assert.equal(now.moving,false);assert.equal(now.label,'撿便便');assert.ok(dogsSit(now));}
  assert.equal(new Set(seen.map(v=>v.walkDistance)).size,1,'he does not walk while down');
});

test('never picked up on or beside a crossing',()=>{
  const sniffs=[{dog:1,distance:5000},{dog:1,distance:20000}];
  assert.equal(pickupStop(sniffs,[{distance:5000,end:6000}],1e6).distance,20200);
  assert.equal(pickupStop(sniffs,[{distance:0,end:30000}],1e6),null);
});

test('瑪吉 goes ahead and comes back without a jump; 莎拉 does not',()=>{
  const sniff={dog:0,distance:1000};let last=0,most=0;
  for(let d=500;d<=1100;d+=5){const a=pullAhead(sniff,d);assert.ok(Math.abs(a-last)<8);last=a;most=Math.max(most,a);}
  assert.ok(most>60);assert.equal(last,0);
  assert.equal(pullAhead({dog:1,distance:1000},800),0);assert.equal(pullAhead(null,0),0);
});

test('at the kerb they sit until the light turns',()=>{
  assert.equal(dogsSit({crossing:{waiting:true,green:false}}),true);
  assert.equal(dogsSit({crossing:{waiting:true,green:true}}),false);
  assert.equal(dogsSit({crossing:null}),false);
});

test('he goes down and up again; the bag is in his hand only in between',()=>{
  assert.equal(crouch(0),0);assert.equal(crouch(.5),1);assert.equal(crouch(1),0);
  const added=[];
  const T={Vector3:class{constructor(x,y,z){Object.assign(this,{x,y,z});}},SphereGeometry:class{},MeshStandardMaterial:class{},
    Mesh:class{constructor(){this.position={set(){}};this.scale={set(){}};}}};
  const p=createPickup(T,{add:m=>added.push(m)});
  assert.equal(p.play({},{x:0,z:0,heading:0}),null);
  assert.equal(p.play({pickup:{t:.5}},{x:0,z:0,heading:0}).reaches[0].side,'R');
  for(const [t,shown] of [[.1,false],[.6,true],[.99,false]]){p.bag({pickup:{t}},{x:0,y:80,z:0},true);assert.equal(added[0].visible,shown,t);}
});
