import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

// The owner crosses the dogs' route, then stands at the end of it.
test('a dog yields, rests its feet and resumes after the owner passes',t=>{
  for(const seed of [3,39]){
    const random=Math.random;let s=seed*7919+13;
    Math.random=()=>(s=s*16807%2147483647)/2147483647;
    try{
      const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
      const dogs=m.furniture.filter(f=>f.category==='dog');
      Object.assign(dogs[0],{x:480,y:400,angle:0});
      Object.assign(dogs[1],{x:540,y:420,angle:Math.PI});
      const b=makeDogBrain(m,m.furniture,{seed,storage:null});
      let prev=null;const still=[0,0],max=[0,0],travel=[0,0],late=[0,0];
      for(let i=0;i<600;i++){
        b.setLivingRoom({hour:14,life:false,owner:{x:420+Math.min(i*1.5,180),y:400,yaw:0},
          ownerPath:i<120?[{x:600,y:400}]:null});
        if(i===0)b.exploreLounge();
        const poses=b.update(.1);
        for(const [j,p] of poses.entries()){
          const d=prev?Math.hypot(p.x-prev[j].x,p.y-prev[j].y):1;
          travel[j]+=d;if(i>=140)late[j]+=d;
          still[j]=p.state==='walk'&&d<.02?still[j]+.1:0;
          max[j]=Math.max(max[j],still[j]);
        }
        prev=poses.map(p=>({...p}));
      }
      t.diagnostic(`seed ${seed}: longest stationary walks ${max.map(n=>n.toFixed(1))} s; resumed ${late.map(n=>n.toFixed(1))} cm`);
      assert.ok(max.every(t=>t<=3),`seed ${seed}: stationary walks ${max}`);
      assert.ok(late.every(d=>d>50),`seed ${seed}: resumed travel ${late}`);
      assert.ok(travel.every(d=>d>50),`seed ${seed}: neither dog stays frozen`);
    }finally{Math.random=random;}
  }
});
