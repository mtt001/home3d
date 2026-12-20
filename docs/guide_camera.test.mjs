import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createNav} from './fpv_nav.js';
import {planGuide} from './dog_guide_path.js';
import {guidePassage,guideAim} from './guide_camera.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);
nav.refresh();
const passage=guidePassage(nav,M);
const door=M.openings.find(o=>o.name.startsWith('廚房拉門'));
const path=planGuide(passage.nav,nav.spawn(),'廚房',M);
test('4C kitchen approach crosses the open half and clears the stacked frame in both directions',t=>{
  const baseline=planGuide(nav,nav.spawn(),'廚房',M);
  assert.ok(baseline.some(p=>Math.abs(p.y-door.y0)<3&&p.x<passage.edge));
  assert.ok(path.length);
  for(const route of [path,planGuide(passage.nav,path.at(-1),'餐廳',M)]) {
    let min=Infinity,lens=Infinity;
    for(let i=1;i<route.length;i++){
      const a=route[i-1],b=route[i];
      for(let j=1;j<=8;j++){
        const p={x:a.x+(b.x-a.x)*j/8,y:a.y+(b.y-a.y)*j/8};
        if(Math.abs(p.y-door.y0)>8||p.x>door.x1)continue;
        const q=passage.eye(p);
        min=Math.min(min,p.x-passage.edge,door.x1-p.x);
        lens=Math.min(lens,q.x-passage.edge,door.x1-q.x);
        assert.ok(nav.free(q.x,q.y));
      }
    }
    t.diagnostic('frame clearance cm: route '+min.toFixed(1)+', lens '+lens.toFixed(1));
    assert.ok(Number.isFinite(min)&&min>20&&lens>40);
  }
});
const three=process.env.HOME3D_THREE_MODULE;
test('guide stays in the 4:3 frustum around the kitchen turn and aim releases smoothly',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href),camera=new T.PerspectiveCamera(73,4/3,2,30000);
  const aim=guideAim();
  for(let i=0;i<path.length-12;i++) {
    const p=passage.eye(path[i]),dog=path[Math.min(path.length-1,i+30)];
    const focus=aim({...p,height:160},dog,-1.5,0,.05);
    camera.position.set(p.x,160,p.y);camera.rotation.set(focus.pitch,-focus.yaw,0,'YXZ');camera.updateMatrixWorld();
    if (i<10) continue;
    for(const h of [5,40]){
      const ndc=new T.Vector3(dog.x,h,dog.y).project(camera);
      assert.ok(Math.abs(ndc.x)<.95&&Math.abs(ndc.y)<.95&&ndc.z<1,JSON.stringify({p,dog,ndc}));
    }
  }
  for(let i=0;i<60;i++)aim({},null,0,0,.03);
  assert.equal(aim({},null,0,0,.03),null);
});
