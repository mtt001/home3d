import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContactShadows,CONTACT_STRENGTH} from './journey_contact_shadows.js';
import {createJourneyShadows} from './journey_shadows.js';

const three=process.env.HOME3D_THREE_MODULE;
const skip=three?false:'set HOME3D_THREE_MODULE';

function party(T){
  const avatar=new T.Group();
  for(const [name,z] of [['foot_l',-10],['foot_r',10]]){const b=new T.Bone();b.name=name;b.position.set(0,8,z);avatar.add(b);}
  const rigs=[0,1].map(i=>{const root=new T.Group();root.position.set(100+i*60,0,0);
    root.userData={gait:'idle',pawContacts:[false,false,false,false]};return {root};});
  avatar.updateMatrixWorld(true);
  return {avatar,rigs};
}
const alpha=(mesh,i)=>mesh.instanceColor.getX(i);

test('contact shadows: one instanced draw, soft, no depth write, disposed with the walk',{skip},async()=>{
  const T=await import(three),scene=new T.Scene(),contact=createContactShadows({THREE:T,scene});
  const {avatar,rigs}=party(T),{mesh,input}=contact;
  assert.equal(mesh.visible,false);
  Object.assign(input,{show:true,avatar,rigs,ownerFloor:0});contact.update();
  assert.equal(mesh.visible,true);
  assert.equal(scene.children.filter(o=>o.isMesh).length,1);
  assert.equal(mesh.count,4);assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.transparent,true);
  assert.equal(mesh.castShadow,false);
  for(let i=0;i<4;i++)assert.ok(alpha(mesh,i)>.25&&alpha(mesh,i)<=.35,String(alpha(mesh,i)));
  // A lifted foot and a dog with its paws up fade.
  const standing=alpha(mesh,1);
  avatar.children[1].position.y=24;avatar.updateMatrixWorld(true);
  rigs[0].root.userData.gait='walk';contact.update();
  assert.ok(alpha(mesh,1)<standing*.5);assert.ok(alpha(mesh,2)<alpha(mesh,3));
  // Night and rain are weaker.
  input.time='night';input.rain=true;contact.update();
  assert.ok(alpha(mesh,3)<CONTACT_STRENGTH.night);
  // Outdoor steps and first person.
  input.dogStairs[1]=true;input.ownerVisible=false;contact.update();
  assert.deepEqual([0,1,3].map(i=>alpha(mesh,i)),[0,0,0]);
  input.show=false;contact.update();assert.equal(mesh.visible,false);
  let disposed=0;for(const o of [mesh.geometry,mesh.material,mesh.material.map])o.addEventListener('dispose',()=>disposed++);
  contact.dispose();assert.equal(disposed,3);assert.equal(mesh.parent,null);
});

test('contact shadows follow the dog tilt and only stretch on clear mornings',{skip},async()=>{
  const T=await import(three),contact=createContactShadows({THREE:T,scene:new T.Scene()});
  const {avatar,rigs}=party(T),{mesh,input}=contact,m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
  rigs[0].root.rotation.z=.2;
  Object.assign(input,{show:true,avatar,rigs});contact.update();
  mesh.getMatrixAt(2,m);m.decompose(p,q,s);
  assert.ok(new T.Vector3(1,0,0).applyQuaternion(q).y>.19);
  mesh.getMatrixAt(3,m);const plain=m.elements[0],at=m.elements[12];
  input.sun.x=1;input.sun.amount=1;contact.update();
  mesh.getMatrixAt(3,m);
  assert.ok(m.elements[0]>plain*1.2&&m.elements[12]>at);
});

test('contact shadows show only while the real shadow pass is not running',()=>{
  const player=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(player,/c\.show=s\.type==='outdoor-route'&&!indoorOut&&!shadows\.running;/);
  assert.match(player,/contact\?\.dispose\(\);contact=null;/);
  const shadows=createJourneyShadows({THREE:{},scene:{},renderer:{},sun:{},setShadowsEnabled(){},isIPad:true});
  shadows.update({outdoors:true});
  assert.equal(shadows.running,false);
});
