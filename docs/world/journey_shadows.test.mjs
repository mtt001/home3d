import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyShadows} from './journey_shadows.js';

class Vector {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z=0){Object.assign(this,{x,y,z});return this;}
  clone(){return new Vector(this.x,this.y,this.z);}
  sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z);}
  copy(v){return this.set(v.x,v.y,v.z);}
  equals(v){return this.x===v.x&&this.y===v.y&&this.z===v.z;}
}
class Node {
  constructor(mesh=false){this.isMesh=mesh;this.castShadow=mesh;this.children=[];this.position=new Vector();}
  add(n){this.children.push(n);n.parent=this;}
  remove(n){this.children=this.children.filter(c=>c!==n);n.parent=null;}
  traverse(fn){fn(this);this.children.forEach(c=>c.traverse(fn));}
}
function setup(isIPad=false){
  const scene=new Node(),party=new Node(),owner=new Node(true),dog=new Node(true),other=new Node(true);
  scene.add(party);party.add(owner);party.add(dog);scene.add(other);
  const root=new Node(),terrain=new Node(true);root.add(terrain);scene.add(root);
  const world={root,layers:new Map([['terrain',{loaded:new Map([['a',terrain]])}]])};
  const sun={position:new Vector(1,2,3),target:new Node(),shadow:{
    camera:{updateProjectionMatrix(){}},mapSize:new Vector(512,512),bias:0,normalBias:0}};
  const renderer={shadowMap:{enabled:false,type:1}};
  const shadows=createJourneyShadows({THREE:{Vector2:Vector,PCFSoftShadowMap:2},scene,renderer,sun,
    setShadowsEnabled:v=>{renderer.shadowMap.enabled=v;},isIPad});
  const update=(dt=1/60)=>shadows.update({outdoors:true,position:[10,20,30],party,actors:[owner,dog],world,dt});
  return {shadows,update,renderer,sun,owner,dog,other,terrain};
}
test('outdoor shadows restrict casters and restore the prior scene',()=>{
  const a=setup();a.update();
  assert.equal(a.renderer.shadowMap.enabled,true);
  assert.equal(a.owner.castShadow,true);assert.equal(a.dog.castShadow,true);
  assert.equal(a.other.castShadow,false);assert.equal(a.terrain.receiveShadow,true);
  a.shadows.stop();
  assert.equal(a.renderer.shadowMap.enabled,false);assert.equal(a.other.castShadow,true);
  assert.deepEqual(a.sun.position,new Vector(1,2,3));
});
test('iPad defaults off and sustained low frame rates disable desktop shadows',()=>{
  const ipad=setup(true);ipad.update();assert.equal(ipad.renderer.shadowMap.enabled,false);
  const desktop=setup();for(let i=0;i<40;i++)desktop.update(.1);
  assert.equal(desktop.renderer.shadowMap.enabled,false);
  desktop.update();assert.equal(desktop.renderer.shadowMap.enabled,false);
});
