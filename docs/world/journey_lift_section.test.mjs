// The lift part of the walk: one still side view round the ride, and his feet do not jump as he walks in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import {createJourney} from './journey.js';
import * as lift from './journey_lift.js';
import {liftSectionView,liftOwnerPose,SECTION_CUT_Z} from './journey_lift.js';
import {inJourneyCabin} from './journey_view.js';
import {onScreen} from './journey_aspect.js';
import {createHeadingSmoother} from './journey_stairs.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';

let rig = null;
async function load() {
  if (rig) return rig;
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  // createAvatar loads the GLB with GLTFLoader through the page's import map; map the same names to the local three.
  const hooks = `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base + 'build/three.module.js')},shortCircuit:true};` +
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(base + 'examples/jsm/')}+s.slice(13),shortCircuit:true};return n(s,c);}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  globalThis.ProgressEvent ??= class ProgressEvent extends Event { constructor(type, init) { super(type); Object.assign(this, init); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (request, ...rest) => {
    const url = typeof request === 'string' ? request : request.url;
    return url.startsWith('file:') ? new Response(readFileSync(fileURLToPath(url)), { status: 200 }) : realFetch(request, ...rest);
  };
  const THREE = await import('three');
  const { createAvatar } = await import('../avatar_rig.js');
  const scene = new THREE.Scene();
  const avatar = createAvatar({ THREE, scene, onError: (e) => { throw e; } });
  await avatar.load();
  const bone = (name) => { let found; avatar.root.traverse((n) => { if (n.isBone && n.name.toLowerCase() === name) found = n; }); return found; };
  rig = { THREE, avatar, feet: [bone('footl'), bone('footr')], bone };
  return rig;
}

const journey=()=>createJourney({access:'lift',route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
const rides=j=>j.segments.map((s,i)=>s.type==='lift'?i:-1).filter(i=>i>=0);

test('round both rides one still side view: it only rides up and down, and cuts the car open',()=>{
  const j=journey();
  for(const ride of rides(j)){
    const first=j.segments[ride-3].start,last=j.segments[ride+3].start+j.segments[ride+3].duration;
    let prev=null;
    for(let t=first+.01;t<last;t+=1/30){
      const s=j.seek(t),v=liftSectionView(j.segments,s,4/3);
      assert.ok(v,`side view at ${t}`);
      assert.ok(v.camera[2]>427+100,'outside the shaft');
      assert.equal(v.camera[0],v.target[0]);
      if(prev)assert.deepEqual([v.camera[0],v.camera[2],Math.round(v.camera[1]-v.target[1])],[prev.camera[0],prev.camera[2],Math.round(prev.camera[1]-prev.target[1])]);
      prev=v;
      // Head, feet and the car side by side fit the picture.
      for(const p of [[s.position[0],s.position[1]+185,342],[s.position[0],s.position[1],342]])
        assert.ok(onScreen(v.camera,v.target,p,{fov:v.fov,aspect:4/3}),`he is in the picture at ${t}`);
    }
    assert.ok(SECTION_CUT_Z<390&&SECTION_CUT_Z>342+25,'the cut is between him and the south wall of the car');
  }
  assert.equal(liftSectionView(j.segments,j.seek(j.segments[rides(j)[0]-4].start+1),4/3),null,'waiting at the call button keeps the lobby camera');
  assert.equal(liftSectionView(j.segments,j.seek(40),4/3),null);
});

test('a drag during the ride nudges the side view: he stays in the picture, the lens stays outside the car',()=>{
  const j=journey(),s=j.seek(j.segments[rides(j)[0]].start+3),v=liftSectionView(j.segments,s,4/3);
  for(const drag of [{yaw:3,pitch:1.4},{yaw:-3,pitch:-1.4},{yaw:.1,pitch:0}]){
    const d=lift.liftSectionDrag(v,drag);
    assert.notDeepEqual(d.camera,v.camera);
    assert.ok(d.camera[2]>SECTION_CUT_Z+100,'outside, south of the car');
    for(const h of [0,185])assert.ok(onScreen(d.camera,d.target,[s.position[0],s.position[1]+h,342],{fov:v.fov,aspect:4/3}));
    // Shifted only: the same direction of view, so the near plane stays flat with the car's south side.
    assert.equal(d.camera[2],v.camera[2]);assert.equal(d.target[2],v.target[2]);
    for(const i of [0,1])assert.ok(Math.abs((d.camera[i]-d.target[i])-(v.camera[i]-v.target[i]))<1e-9);
  }
});

test('the player takes the side view only when following, and keeps it over a drag',()=>{
  const player=fs.readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(player,/const liftSide=mode\.value==='follow'\?liftSectionView\(/);
  assert.match(player,/walking:pose\.walking,/);
  assert.match(player,/view=section\?liftSectionDrag\(view,touch\.offset\):touch\.apply\(/);
  assert.match(player,/const orbited=[^;]*&&!section;/);
});

test('walking into the car and out again no foot jumps: under 20 cm a frame',{skip},async()=>{
  const {THREE,avatar,feet}=await load();
  const j=journey(),v=new THREE.Vector3();
  for(const ride of rides(j)){
    const turn=createHeadingSmoother({rate:14});
    let prev=null,worst=0,yaw=0;
    for(let t=j.segments[ride-3].start-1;t<j.segments[ride+3].start;t+=1/30){
      const s=j.seek(t),[x,y,z]=s.position,moving=j.segments[s.segment].type==='indoor-walk';
      const pose=liftOwnerPose(inJourneyCabin(s.position,j.segments[s.segment].type),moving);
      if(moving)yaw=Math.atan2(s.direction[2],s.direction[0]);
      const face=turn.step((pose.faceDoor?Math.PI:yaw)+Math.PI/2,1/30,!prev,14,5);
      avatar.update({x,z,yaw:face,walking:pose.walking,walkDistance:s.walkDistance,visible:true,dt:1/30,holdLeash:true});
      avatar.root.updateMatrixWorld(true);
      const now=feet.map(f=>f.getWorldPosition(v.clone()));
      if(prev&&s.segment>=ride-2)worst=Math.max(worst,...now.map((p,k)=>p.distanceTo(prev[k])));
      prev=now;
    }
    assert.ok(worst<20,`largest foot step ${worst.toFixed(1)} cm`);
  }
});
