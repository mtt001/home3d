import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {outings,formation,signalStep,crossings,scentAhead} from '../docs/walk3d/outing.js';
import {measurePath} from '../docs/world/mobility_paths.js';
import {createWalkSpace,repairWalkPath} from '../docs/walk3d/dog_walk.js';
import {clearBodies,fillLeashCenters,createWorldLeashes} from '../docs/avatar_leashes.js';
import {fadeObstruction,followFocus} from '../docs/world/walk_fade.js';

const world=JSON.parse(readFileSync(new URL('../docs/walk3d/world.json',import.meta.url)));
const [loop,park]=outings(world);
const space=createWalkSpace(world);
test('outings follow existing lanes and finish at home or the park bridge',()=>{
  const lanePoints=world.roads.flatMap(r=>r.p);
  for(const [x,z] of loop.p)assert.ok(lanePoints.some(([a,b])=>x===a&&z===b));
  assert.deepEqual(loop.p[0],loop.p.at(-1));
  assert.deepEqual(park.p.at(-1),world.routes[1].wps.find(([n])=>n.includes('錦帶橋')).slice(1));
  for(const r of [loop,park]){
    const path=measurePath(repairWalkPath(r.p,world,space).points);
    assert.ok(r.park?path.length>1600&&path.length<1800:path.length>330&&path.length<350);
  }
});
test('red stops fast advances both ways, green holds until the party clears',()=>{
  const zones=crossings(park.p,world.crosswalks);
  assert.ok(zones.length);
  const {at,end}=zones[0];
  assert.equal(signalStep(zones,at-1,at+2,1).distance,at);
  assert.equal(signalStep(zones,end+1,end-2,1).distance,end);
  assert.equal(signalStep(zones,at,at+1,6).distance,at+1);
  assert.equal(signalStep(zones,at+1,at+2,12).green,true);
  assert.equal(signalStep(zones,at,at,2).heel,1);
});
test('walk, pull, heel, sniff and play maintain two separated tracks and pinned ropes',()=>{
  const dir={x:1,z:0},p={x:0,z:0};
  const [scent]=scentAhead(measurePath([[0,0],[12,0]]),[[4,2],[7,5]]);
  assert.equal(scent.dog,1);
  const nodes=Array.from({length:11},()=>({}));
  for(const [heel,play,sniff] of [[0,0,false],[1,0,false],[0,0,true],[0,1,false]]){
    let prev;
    for(let frame=0;frame<360;frame++){
      const pair=[0,1].map(k=>formation(p,dir,k,frame/60,heel,play,sniff?{...scent,x:0}:null));
      assert.ok(pair[1].z-pair[0].z>.8);
      for(const [k,q] of pair.entries()){
        if(prev)assert.ok(Math.hypot(q.x-prev[k].x,q.z-prev[k].z)<.045);
        if(heel)assert.equal(q.x,0);
        const hand={x:0,z:k?.24:-.24,y:1},tip={x:q.x,z:q.z,y:.4};
        clearBodies(fillLeashCenters(nodes,hand,tip,.11),p,{...pair[1-k],y:.4},.01);
        assert.deepEqual(nodes[0],hand);
        assert.ok(Math.hypot(nodes[10].x-tip.x,nodes[10].y-tip.y,nodes[10].z-tip.z)<1e-8);
        assert.ok(nodes.every(n=>n.y>=.39&&Math.hypot(n.x,n.z)>.2));
      }
      prev=pair;
    }
  }
});
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('r160 moving rope buffers and selective camera aperture',{skip:!modulePath},async()=>{
  const T=await import(modulePath),scene=new T.Scene(),rope=createWorldLeashes({THREE:T,scene,scale:.01});
  const hands=[-1,1].map(s=>new T.Vector3(0,1,s*.24));
  const buffers=rope.meshes.map(m=>m.geometry.attributes.position.array);
  for(let i=0;i<180;i++){
    const tips=[-1,1].map(s=>new T.Vector3(.7+.4*Math.sin(i/30),.4,s*.55));
    rope.update({hands,tips,body:{x:0,z:0},dt:1/60,taut:[i>90,false]});
    rope.meshes.forEach((m,k)=>{
      assert.ok(m.visible&&buffers[k]===m.geometry.attributes.position.array);
      assert.ok(buffers[k].every(Number.isFinite));
    });
  }
  rope.dispose();assert.equal(scene.children.length,0);
  const shader={...T.ShaderLib.lambert,uniforms:{}};
  fadeObstruction(new T.MeshLambertMaterial()).onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/noise<.82/);
  followFocus(hands[0],100);assert.equal(shader.uniforms.walkFocus.value[3],100);
  followFocus(null);assert.equal(shader.uniforms.walkFocus.value[3],0);
});
