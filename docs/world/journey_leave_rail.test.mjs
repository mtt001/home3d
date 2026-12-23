import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {createLeaveActs} from './journey_leave_act.js';
import {HOOKS} from './journey_leave.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;

test('leads reach his hands even when the rail is installed after the walker was built',{skip:!three},async()=>{
  const T=await import(three);
  const scene=new T.Scene(),party=new T.Group();scene.add(party);
  const acts=createLeaveActs({T,scene,party,cx:0,cy:0});
  acts.prepare();   // idle build, before dog_care.js has put up its rail
  const root=new T.Group();root.name='dog-care-props';scene.add(root);
  const rail=new T.Group();rail.position.set(HOOKS[0],0,HOOKS[1]);root.add(rail);
  const hung=new T.Group();rail.add(hung);
  for(const z of [-16,16]){const m=new T.Mesh(new T.BoxGeometry(1,30,1),new T.MeshBasicMaterial());m.position.z=z;m.geometry.translate(0,0,z);hung.add(m);}
  const j=createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{brief:false}});
  const s=j.seek(0);
  acts.props(j.segments,s,[new T.Vector3(),new T.Vector3()]);
  acts.props(j.segments,s,[new T.Vector3(),new T.Vector3()]);
  assert.equal(party.children.filter(o=>/^leave-lead-/.test(o.name)).length,2);
});
