import test from 'node:test';
import assert from 'node:assert/strict';
import {frontBend,gateLane} from './layers/front_bend.js';
import {GATE,boxJunctionLines} from './layers/gate.js';
import {withInfill,panelWall,FACADE_STYLES,drawStyle} from './layers/neighbour_facades.js';

test('gate marking spans driveway but stays within the 6 m lane',()=>{
  const {x0,x1,z0,z1}=GATE.box;
  assert.ok(z0<GATE.posts[0]&&z1>GATE.posts[1]);
  assert.equal(boxJunctionLines().length,10);
  for(const [x,z] of boxJunctionLines().flat()){
    assert.ok(x>=x0&&x<=x1&&Math.abs(x/100-4.56+10.55)<3);
    assert.ok(gateLane(-10.55,z/100+6.5));
  }
  assert.ok(!gateLane(-10.55,-27.1));
});

test('kerb returns stay out of driveway, planting is outside the road',()=>{
  const transform={worldToPlan:(x,z)=>[100*x,100*z],gradeCm:0,altitude:0};
  const {items,blobs}=frontBend({transform,ground:()=>0});
  const sloped=items.filter(i=>i.slope>0);
  assert.equal(sloped.filter(i=>i.s[0]>200).length,10);
  assert.equal(sloped.filter(i=>i.s[0]===65).length,30);
  assert.equal(sloped.length,40);
  for(const it of [...items,...blobs]){
    assert.ok(it.s.every(v=>v>0)&&it.c.every(Number.isFinite));
    if(it.c[0]>-800&&it.c[0]<-550&&it.c[2]>-670&&it.c[2]<-260)assert.ok(it.slope);
  }
  assert.ok(blobs.length>30&&blobs.every(b=>b.c[0]+b.s[0]<-1355||b.c[0]-b.s[0]>0));
});

test('only the anchor tile supplies the four opposite fronts and west wing',()=>{
  assert.deepEqual(withInfill([]),[]);
  const infill=withInfill([{osm_id:970983779}]).slice(1);
  assert.equal(new Set(infill.map(f=>f.id)).size,5);
  assert.deepEqual(infill.filter(f=>f.p[2][1]<-30).sort((a,b)=>a.p[0][0]-b.p[0][0]).map(f=>f.style),
    ['rose','brickBands','louvred','brickBands']);
  const s=FACADE_STYLES['480862189'];
  assert.ok(panelWall(s,{len:20,n:[-1,0]}));
  assert.ok(!panelWall(s,{len:6,n:[0,1]}));
  const batch={quad(...q){assert.ok(q.slice(0,4).flat().every(Number.isFinite))}};
  drawStyle(null,batch,batch,{},[{len:6,n:[0,1],a:[6,0],b:[0,0]}],s,
    {floor:0,top:23,storey:23/7,levels:7,seed:19});
});
