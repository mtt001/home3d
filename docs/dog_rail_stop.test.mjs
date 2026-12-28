import test from 'node:test';
import assert from 'node:assert/strict';
import {createProps,restoreRailOnStop} from './dog_care.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('stopping a walk restores both rail leads before another render', {skip:!three},async()=>{
 const T=await import(three),scene=new T.Scene(),props=createProps(T,scene,0,0);
 const events=new EventTarget(),care={active:false},dispose=restoreRailOnStop(props,care,events);
 const leads=scene.getObjectByName('dog-care-hung-leads');
 assert.ok(leads.children.length>=2,'both leads are built');
 props.hang(false);
 events.dispatchEvent(new Event('home3d:walk-stopped'));
 assert.equal(leads.visible,true,'restored synchronously');
 props.hang(false);care.active=true;
 events.dispatchEvent(new Event('home3d:walk-stopped'));
 assert.equal(leads.visible,false,'ongoing care retains control');
 dispose();care.active=false;events.dispatchEvent(new Event('home3d:walk-stopped'));
 assert.equal(leads.visible,false,'listener disposed');
});
