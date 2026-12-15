import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {overviewPose,OVERVIEW_PEAK,readWorldPreference,writeWorldPreference} from './home_overview.js';
import {homeFootprint,createTransform} from './world.js';
const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
test('overview faces the named route one summit and looks above the floor',()=>{
 assert.deepEqual(OVERVIEW_PEAK,data.details.points.find(p=>p.class==='natural=peak'&&p.name==='白鷺鷥山').p);
 const t=createTransform(homeFootprint(data),data.grid,-1065);
 const pose=overviewPose({cx:600,cy:350,aspect:4/3});
 const [x,,z]=t.sceneToWorld(pose.camera[0],pose.camera[1],pose.camera[2],600,350);
 const [tx,,tz]=t.sceneToWorld(pose.target[0],pose.target[1],pose.target[2],600,350);
 const a=[tx-x,tz-z],b=[OVERVIEW_PEAK[0]-tx,OVERVIEW_PEAK[1]-tz];
 assert.ok((a[0]*b[0]+a[1]*b[1])/(Math.hypot(...a)*Math.hypot(...b))>.99);
 assert.ok(pose.camera[1]>pose.target[1]&&pose.target[1]>0);
 assert.ok(overviewPose({cx:0,cy:0,aspect:.5}).camera[1]>pose.camera[1]);
});
test('world defaults on and remembers only explicit choices',()=>{
 const map=new Map(),storage=()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});
 assert.equal(readWorldPreference(storage),true);
 writeWorldPreference(false,storage);assert.equal(readWorldPreference(storage),false);
 writeWorldPreference(true,storage);assert.equal(readWorldPreference(storage),true);
 assert.equal(readWorldPreference(()=>{throw Error();}),true);
});
