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

test('reload frames both active living-room dogs without intercepting special views',async()=>{
 const {openingView,livingPose}=await import('./home_overview.js');
 const {makeDogBrain}=await import('../dog_brain.js');
 const m=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
 const items=structuredClone(m.furniture);
 for(const query of ['','?device=ipad13','?v=cache-bust'])assert.equal(openingView(query,items),'living');
 assert.equal(openingView('?view=planter',items),'planter');
 for(const q of ['?journey=1','?view=overview'])assert.equal(openingView(q,items),'overview');
 assert.equal(openingView('',items.filter(f=>f.category!=='dog')),'overview');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/\nbuildAll\(\);\s*if\(initialView==='living'\) dogBrain\?\.exploreLounge/);
 const brain=makeDogBrain(m,items);
 brain.exploreLounge();
 brain.setLivingRoom({life:true,needs:true,hour:13});
 const moved=new Set(),sniffed=new Set();
 for(let i=0;i<120;i++){
   for(const p of brain.update(1/30)){
     if(p.state==='walk')moved.add(p.id);
     if(p.state==='sniff')sniffed.add(p.id);
     for(const aspect of [1376/860,1133/600,390/844]){
       const {target:[tx,ty,tz],camera:[x,y,z],fov}=livingPose({cx:0,cy:0,aspect});
       const length=Math.hypot(y-ty,z-tz),cos=(z-tz)/length,sin=(y-ty)/length;
       const depth=(y-22)*sin+(z-p.y)*cos;
       const half=depth*Math.tan(fov*Math.PI/360);
       assert.ok(Math.abs(p.x-tx)+36<half*aspect&&Math.abs((22-y)*cos-(p.y-z)*sin)+36<half);
     }
   }
 }
 assert.equal(moved.size,2);assert.equal(sniffed.size,2);
});
