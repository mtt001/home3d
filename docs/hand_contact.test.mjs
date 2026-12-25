import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';

const inputs=JSON.parse(readFileSync(new URL('./hand_contact.inputs.json',import.meta.url)));
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

// Independent triangle crossings. The trouser shell has open boundaries, so
// ray parity alone cannot establish penetration.
function inspect(T,root,sides){
  root.updateMatrixWorld(true);
  const mesh=root.getObjectByName('outfit-baked'),idx=mesh.geometry.index,parts=mesh.userData.parts;
  const v=()=>new T.Vector3(),cache=new Map();
  const point=i=>{
    if(!cache.has(i))cache.set(i,mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));
    return cache.get(i);
  };
  function triangles(parts){
    const out=[];
    for(const p of parts)for(let k=p.indexStart;k<p.indexStart+p.indexCount;k+=3){
      const t=new T.Triangle(...[0,1,2].map(j=>point(idx.getX(k+j))));
      out.push({t,box:new T.Box3().setFromPoints([t.a,t.b,t.c])});
    }
    return out;
  }
  const cloth=triangles(parts.filter(p=>/continuous-trouser/.test(p.name)));
  const edges=new Map(),key=p=>p.toArray().map(n=>Math.round(n*1000)).join(',');
  for(const {t} of cloth)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
    const k=[key(a),key(b)].sort().join('|');edges.set(k,(edges.get(k)||0)+1);
  }
  const ray=new T.Ray(),hit=v(),dir=v(),near=v();
  function crosses(a,b,t){
    dir.subVectors(b,a);const len=dir.length();if(len<1e-8)return false;
    ray.set(a,dir.multiplyScalar(1/len));
    return !!ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceTo(a)>1e-5&&hit.distanceTo(a)<len-1e-5;
  }
  const result={boundary:[...edges.values()].filter(n=>n===1).length,
    nonmanifold:[...edges.values()].filter(n=>n>2).length,hands:{}};
  for(const side of sides){
    const hand=triangles(parts.filter(p=>new RegExp('^outfit-(smooth-hand|hand-fingers|thumb|finger)-'+side+'(?:-|$)').test(p.name)));
    let crossings=0,min=Infinity;
    for(const {t,box} of hand){
      // Vertex distances are measured on the actual skinned surface.
      for(const p of [t.a,t.b,t.c]){
        let best=Infinity;
        for(const c of cloth){
          if(c.box.distanceToPoint(p)>=best)continue;
          best=Math.min(best,c.t.closestPointToPoint(p,near).distanceTo(p));
        }
        min=Math.min(min,best);
      }
      for(const c of cloth){
        if(!box.intersectsBox(c.box))continue;
        if([[t.a,t.b],[t.b,t.c],[t.c,t.a]].some(([a,b])=>crosses(a,b,c.t))||
          [[c.t.a,c.t.b],[c.t.b,c.t.c],[c.t.c,c.t.a]].some(([a,b])=>crosses(a,b,t)))crossings++;
      }
    }
    result.hands[side]={crossings,min};
  }
  return result;
}

for(const [name,input] of Object.entries(inputs)){
  test('live cloth support '+name,{skip},async()=>{
    const {avatar,THREE:T}=await load();
    const play=input.play?{...input.play,target:new T.Vector3(input.play.target.x,input.play.target.y,input.play.target.z),
      normal:input.play.normal?new T.Vector3(input.play.normal.x,input.play.normal.y,input.play.normal.z):null}:null;
    avatar.hide();
    // The reduced chair captures begin with a scene-life pose before sitting.
    // This exercises the legacy-seat latch used by the live controller.
    if(input.precedingLife){
      avatar.update(input.precedingLife);
      avatar.update({...input,life:input.precedingLife.life});
    }
    for(let i=0;i<100;i++)avatar.update({...input,play});
    const result=inspect(T,avatar.root,name.startsWith('sit')?['l','r']:['l']);
    console.log(name,JSON.stringify(result));
    assert.ok(result.boundary>0,'open shell identified');
    assert.equal(result.nonmanifold,0);
    for(const [side,{crossings,min}] of Object.entries(result.hands)){
      assert.equal(crossings,0,side+' crosses cloth');
      assert.ok(min<(name==='give'?2.5:name==='pet'?3:5),side+' lacks cloth support '+min);
    }
  });
}

test('neutral sitting at 3.5 seconds keeps both hands outside trousers',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const base={x:0,y:0,z:0,yaw:0,walking:false,crouched:false,seatOffset:0,visible:true,dt:1/30,cx:0,cy:0};
  avatar.hide();
  for(let i=0;i<60;i++)avatar.update(base);
  for(let f=0;f<=105;f++)avatar.update({...base,seated:f/30>=1});
  const result=inspect(T,avatar.root,['l','r']);
  console.log('neutral sit',JSON.stringify(result));
  for(const side of ['l','r']){
    assert.equal(result.hands[side].crossings,0,side+' crosses cloth');
    assert.ok(result.hands[side].min<5,side+' lacks cloth support');
  }
});

test('plain chair at 48.2 cm supports both hands after activity',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const base={x:0,y:0,z:0,yaw:0,visible:true,dt:1/30,seatOffset:48.2-40};
  avatar.hide();
  for(let i=0;i<60;i++)avatar.update({...base,life:{id:'coffee',t:0,weight:0}});
  for(let f=0;f<=183;f++){
    avatar.update({...base,seated:f<165});
    if(![45,105,183].includes(f))continue;
    const {hands}=inspect(T,avatar.root,['l','r']);
    for(const side of ['l','r']){
      assert.equal(hands[side].crossings,0,side+' crosses cloth at '+f);
      if(f!==183)assert.ok(hands[side].min>=.3&&hands[side].min<=1,side+' gap '+hands[side].min+' at '+f);
    }
  }
});
