import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import {findPath} from './fpv_path.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

// He walks about the home; a dog on her way to the sofa steps aside for him. She used to leap from where
// that left her, 201 and 209 cm from the cushion in these two. Her own run-up is 162 cm, a cell more beside the other dog.
test('a dog turned aside on her way to the sofa never leaps from afar',()=>{
  let leaps=0;
  for(const [seed,ticks] of [[5,22700],[12,21700]]){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));applyKitchenPhoto(m.furniture);
    const nav=createNav(m,()=>m.furniture),b=makeDogBrain(m,m.furniture,{seed,storage:null});
    const spots=[[220,640],[120,120],[760,200],[760,450],[560,520],[860,330]].map(([x,y])=>nav.nearestFree({x,y}));
    let o={...spots[5],yaw:0},path=[],k=0;const was=[];
    for(let i=0;i<ticks;i++){
      if(i%450===0)path=[...findPath(nav,o,spots[k++%6])];
      let go=9*(b.ownerStride??1);
      while(go>0&&path.length){
        const p=path[0],d=Math.hypot(p.x-o.x,p.y-o.y);
        if(d<=go){o={...o,x:p.x,y:p.y};path.shift();go-=d;}
        else{o={x:o.x+(p.x-o.x)*go/d,y:o.y+(p.y-o.y)*go/d,yaw:Math.atan2(p.x-o.x,-(p.y-o.y))};go=0;}
      }
      const walking=path.length>0;
      b.setLivingRoom({hour:10+i/36000,life:true,dogLife:true,dogPair:true,needs:b.needs,owner:o,ownerPath:walking?path:undefined,
        ownerActivity:walking?null:{id:'tv',x:o.x,y:o.y,t:5},tv:!walking});
      b.update(.1).forEach((p,j)=>{
        const w=was[j]??={};
        if(p.sofa==='jump'&&w.sofa!=='jump')w.from=[w.x,w.y];
        if(w.from&&p.sofa&&!['jump','crouch'].includes(p.sofa)){
          const d=Math.hypot(p.x-w.from[0],p.y-w.from[1]);leaps++;w.from=null;
          assert.ok(d<190,`seed ${seed}, ${i/10} s: a leap of ${Math.round(d)} cm`);
        }
        w.sofa=p.sofa;w.x=p.x;w.y=p.y;
      });
    }
  }
  assert.ok(leaps>=8,leaps+' leaps');
});
