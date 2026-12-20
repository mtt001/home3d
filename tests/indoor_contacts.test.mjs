// Exercise contacts in 4C, using the same dressed owner and floor as the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as lighting from '../docs/indoor_light.js';
import * as exercise from '../docs/avatar_exercise.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
async function setup(t) {
  const { avatar, THREE:T }=await load();
  const old=globalThis.document, canvas=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  t.after(()=>{ if(old===undefined)delete globalThis.document; else globalThis.document=old; });
  const scene=new T.Scene(),sun=new T.DirectionalLight(),hemisphere=new T.HemisphereLight();
  const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  let depth;
  const renderer={shadowMap:{enabled:true,render:(_,root)=>{depth=root.children[0];}}};
  const light=lighting.createIndoorLight?.({T,scene,renderer,sun,hemisphere,M,cx:450,cy:340});
  light.owner(avatar.root);
  const quad=scene.getObjectByName('Indoor foot contacts'),mesh=avatar.root.getObjectByName('outfit-baked');
  const frame={inside:true,furniture:true,day:1,items:[],groups:new Map()};
  let time=0;
  function stand(id, at, yaw) {
    const move=exercise.FITNESS.find(m=>m.id===id)??{id};
    const pose=exercise.movePose?.(exercise.makePose?.(),move,at);
    avatar.hide();
    for(let i=0;i<32;i++) avatar.update({visible:true,x:43,z:-17,dt:1/60,time:time+=1/60,yaw,exercise:{pose}});
  }
  function sample(params=frame) {
    light.update(params);
    renderer.shadowMap.render([sun],scene,{});
    const at=(mesh,i)=>{
      const m=new T.Matrix4();
      mesh.getMatrixAt(i,m);
      assert.ok(m.elements.every(Number.isFinite));
      if(mesh===quad) {
        // Projected contact patches must stay on the floor. Limb
        // orientation from a prior instance may not tip the next patch.
        assert.ok(Math.abs(m.elements[1])+Math.abs(m.elements[9])<1e-5,
          'contact is not horizontal at '+i);
        assert.ok(m.elements[5]>.99,'contact is upside down at '+i);
      }
      const p=new T.Vector3().setFromMatrixPosition(m);
      p.alpha=mesh.geometry.getAttribute('contactProfile')?.getX(i);
      p.height=p.y+.5*(Math.abs(m.elements[1])+Math.abs(m.elements[5])+Math.abs(m.elements[9]));
      p.width=new T.Vector3().setFromMatrixColumn(m,0).length();
      return p;
    };
    return {
      feet:Array.from({length:quad.count},(_,i)=>at(quad,i)),
      boxes:Array.from({length:depth.count},(_,i)=>at(depth,i))
    };
  }
  // Average the actual vertices within 8 mm of the lowest point. This
  // reference does not use the lighting code's model of the sole.
  function center(match) {
    const points=[];
    let low=Infinity;
    avatar.root.updateMatrixWorld(true);
    for(const p of mesh.userData.parts.filter(p=>match.test(p.name))) {
      for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++) {
        const v=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
        points.push(v); low=Math.min(low,v.y);
      }
    }
    assert.ok(low<=.85, 'not in contact '+match+' '+low);
    const pad=points.filter(v=>v.y<=low+.8);
    return pad.reduce((v,w)=>v.add(w),new T.Vector3()).divideScalar(pad.length);
  }
  return {avatar,T,scene,quad,stand,sample,center,frame,light};
}

test('push-ups put four separate contacts under the meshes and lower the depth proxy to the real pose', {skip}, async t=>{
  const {stand,sample,center,quad,scene}=await setup(t);
  for(const [move,sec,yaw] of [['pushup',0,0],['pushup',1.4,.82],['plank',2,-1.28]]) {
    stand(move,sec,yaw);
    const {feet,boxes}=sample();
    assert.equal(feet.length,5);
    assert.equal(boxes.length,10);
    assert.ok(boxes.every(b=>b.height<90),'no standing proxy while on the floor');
    const used=new Set();
    for(const side of ['l','r'])for(const match of [new RegExp('sneaker-sole-'+side),new RegExp('(smooth-hand|finger|thumb)-'+side+'(-|$)')]) {
      const p=center(match);
      const hit=feet.find(q=>Math.hypot(p.x-q.x,p.z-q.z)<2.5);
      assert.ok(hit && hit.y>0 && hit.y<.2 && hit.alpha>.45,String(match));
      used.add(hit);
    }
    assert.equal(used.size,4);
    assert.ok(quad.isInstancedMesh && scene.children.filter(c=>c===quad).length===1);
  }
});

test('a lunge separates both contacts, and jumping lightens and spreads the two shoe shadows', {skip}, async t=>{
  const {stand,sample,center}=await setup(t);
  stand('lunge',1,2.5);
  const ground=sample().feet.filter(q=>q.width<65);
  assert.equal(ground.length,2);
  assert.ok(ground[0].distanceTo(ground[1])>50);
  for(const side of ['l','r']){
    const p=center(new RegExp('sneaker-sole-'+side));
    assert.ok(ground.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<2.5));
  }
  stand('jacks',.25,1.3);
  const flight=sample().feet.filter(q=>q.width<65);
  assert.equal(flight.length,2);
  assert.ok(flight.every(q=>q.alpha>0&&q.alpha<.4&&q.width>ground[0].width));
});

test('owner visibility, room switching and seated dogs share one batch without stale footprints', {skip}, async t=>{
  const {stand,sample,quad,light,T,avatar,frame}=await setup(t);
  stand('pushup',.6,.4);
  const dogs=[new T.Group(),new T.Group()];
  dogs[0].position.y=43;
  dogs.forEach((g,id)=>{frame.items.push({id,category:'dog'});frame.groups.set(id,g);});
  const result=sample();
  assert.equal(result.feet.length,7);
  assert.ok(Math.abs(result.feet[0].y-43.65)<.01);
  avatar.hide();
  assert.equal(sample().feet.length,2);
  dogs[1].userData.airborne=true;
  assert.equal(sample().feet.length,1);
  light.owner(new T.Group());
  assert.equal(sample().feet.length,2);
  light.update({...frame,inside:false});
  assert.equal(quad.visible,false);
});
