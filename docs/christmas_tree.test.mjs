import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TREE,taipeiMonth,setFestive,cornerFree,withTree,installChristmasTree,refitDogs} from './christmas_tree.js';
import {COUPLET,CARD,WHITE_WALL} from './wall_couplet.js';
import {createNav} from './fpv_nav.js';
import {makeDogBrain} from './dog_brain.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url),'utf8'));
const items=M.furniture;

test('December is counted in Taipei',()=>{
  assert.equal(taipeiMonth(Date.parse('2026-11-30T16:30:00Z')),12);
  assert.equal(taipeiMonth(Date.parse('2026-12-31T16:30:00Z')),1);
});
test('the tree stands in a free corner, inside the walls, and blocks walkers only while it stands',()=>{
  assert.ok(cornerFree(items));
  assert.ok(TREE.x+TREE.w/2<945.2&&TREE.y+TREE.d/2<379.8);
  setFestive(()=>true);
  const nav=createNav(M,()=>withTree(items));nav.refresh?.();
  assert.equal(nav.free(TREE.x,TREE.y),false);
  assert.ok(nav.free(820,340),'the way past the tree stays open');
  assert.equal(items.some(f=>f.id===TREE.id),false,'never saved with the furniture');
  setFestive(()=>false);
  assert.equal(withTree(items),items);
});
test('furniture moved into the corner wins over the tree',()=>{
  setFestive(()=>true);
  const moved=items.map(f=>f.id==='客廳-3'?{...f,x:905,y:334}:f);
  assert.equal(withTree(moved),moved);
});
test('the couplet and the card hang on the white wall behind the sofa bed, facing the room (owner 12/24)',()=>{
  const sofa=M.furniture.find(f=>f.id==='客廳-2');
  const wall=M.walls.find(w=>w.x0===w.x1&&Math.abs(w.x0-w.t/2-WHITE_WALL.x)<.1&&Math.min(w.y0,w.y1)<WHITE_WALL.from&&Math.max(w.y0,w.y1)>WHITE_WALL.to);
  assert.ok(wall,'one wall all along');
  assert.equal(COUPLET.y,CARD.y,'one under the other');
  assert.ok(COUPLET.y-COUPLET.w/2<sofa.y+sofa.d/2,'behind the end of the sofa');
  assert.ok(COUPLET.y+COUPLET.w/2<TREE.y-TREE.d/2,'clear of the tree');
  for(const it of [COUPLET,CARD]){
    assert.ok(it.y-it.w/2>WHITE_WALL.from&&it.y+it.w/2<WHITE_WALL.to,'on the plain white part');
    assert.ok(it.x<WHITE_WALL.x&&it.x>WHITE_WALL.x-1.5,'just in front of the wall');
    assert.equal(it.turn,-Math.PI/2,'looks into the room, so the writing is not mirrored');
  }
  assert.ok(COUPLET.mid+COUPLET.h/2<M.wallHeight);
  assert.ok(CARD.mid+CARD.h/2<COUPLET.mid-COUPLET.h/2,'the card hangs below the couplet');
});
const lib=process.env.HOME3D_THREE_MODULE;
test('the tree is a few draws and one install',{skip:!lib},async()=>{
  const T=await import(lib);let changes=0;setFestive(()=>true);
  const scene=new T.Scene(),tree=installChristmasTree({T,scene,getItems:()=>items,cx:0,cy:0,changed:()=>changes++});
  let draws=0,tris=0;
  tree.root.traverse(o=>{if(!o.geometry)return;draws++;if(o.isMesh)tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  assert.ok(draws<=7&&tris<26000,`${draws} draws, ${tris} triangles`);
  tree.refresh();assert.equal(changes,1);assert.equal(scene.children.length,1);
  setFestive(()=>false);tree.refresh();assert.equal(tree.root.visible,false);
});

test('the tree steps aside while the camera stands in it',{skip:!lib},async()=>{
  const T=await import(lib);let on=true;setFestive(()=>on);
  const tree=installChristmasTree({T,scene:new T.Scene(),getItems:()=>items,cx:480,cy:300,changed(){}});
  const at=(dx,h)=>tree.see({x:TREE.x+dx-480,y:h,z:TREE.y-300});
  at(200,120);assert.equal(tree.root.visible,true);
  at(20,90);assert.equal(tree.root.visible,false,'inside: nothing but needles');
  tree.refresh();assert.equal(tree.root.visible,false,'the season check does not bring it back');
  at(120,90);assert.equal(tree.root.visible,true);
  at(0,240);assert.equal(tree.root.visible,true,'from above it is just a tree');
  setFestive(()=>taipeiMonth()===12);
});
test('season switch, late-built tree, cutaway and return from outdoors stay in sync',{skip:!lib},async()=>{
  const T=await import(lib);
  const {installFestiveCorner}=await import('./christmas_tree.js');
  const {installCouplet}=await import('./wall_couplet.js');
  let enabled=false,shown=true,changes=0;
  setFestive(()=>enabled&&shown);
  const scene=new T.Scene(),nav=createNav(M,()=>withTree(items));
  const corner=installFestiveCorner({T,scene,getItems:()=>items,cx:0,cy:0,installCouplet,load:()=>new T.Texture(),
    changed(){changes++;nav.refresh();}});
  const {paper,tree,group}=corner;
  const roots=[...scene.children];
  corner.sync(false,true,280);
  assert.equal(tree.root,null);
  assert.ok(paper.mesh.visible && paper.card.visible);
  enabled=true;corner.sync(true,true,280);
  assert.equal(tree.root.parent,roots[0]);
  assert.equal(nav.free(TREE.x,TREE.y),false);
  corner.sync(true,true,150);
  assert.ok(!paper.mesh.visible&&paper.card.visible);
  corner.sync(true,true,120);
  assert.ok(!paper.mesh.visible&&!paper.card.visible);
  group.visible=false;
  const visible=[];scene.traverseVisible(o=>visible.push(o));
  assert.ok(!visible.includes(tree.root)&&!visible.includes(paper.mesh));
  group.visible=true;shown=false;corner.sync(true,false,280);
  assert.equal(tree.root.visible,false);
  assert.ok(nav.free(TREE.x,TREE.y));
  assert.ok(paper.mesh.visible&&paper.card.visible);
  shown=true;corner.sync(true,true,280);
  assert.equal(tree.root.visible,true);
  assert.equal(changes,3);
  assert.equal(scene.children.length,1);
  setFestive(()=>taipeiMonth()===12);
});

test('a failed sheet retries once, never paints a blank panel or hides the other sheet',{skip:!lib},async()=>{
  const T=await import(lib);
  const {installCouplet}=await import('./wall_couplet.js');
  const pending=[];
  class TextureLoader{load(url,done,_,fail){pending.push({url,done,fail});}}
  let top=280;
  const pair=installCouplet({T:{...T,TextureLoader},scene:new T.Scene(),cx:0,cy:0,ceiling:()=>top});
  assert.ok(!pair.mesh.visible&&!pair.card.visible);
  pending[1].fail();assert.match(pending[2].url,/card_2027.webp\?retry=1/);
  pending[2].fail();assert.equal(pending.length,3);
  top=90;pending[0].done(new T.Texture({width:512,height:1024}));
  assert.equal(pair.mesh.visible,false);
  top=280;pair.refresh();
  assert.ok(pair.mesh.visible&&!pair.card.visible);
});

test('the tree appearing on top of him: the nearest free point, and he can walk again',()=>{
  setFestive(()=>true);
  const nav=createNav(M,()=>withTree(items));nav.refresh();
  const at={x:905,y:334},p=nav.nearestFree(at);
  assert.ok(nav.free(p.x,p.y)&&Math.hypot(p.x-at.x,p.y-at.y)<90);
  assert.ok([[-20,0],[0,-20],[0,20],[20,0]].some(([x,y])=>{const q=nav.move(p,x,y);return Math.hypot(q.x-p.x,q.y-p.y)>10;}));
  const open={x:700,y:320};assert.equal(nav.nearestFree(open),open);
  setFestive(()=>false);
  const page=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(page,/changed:\(\)=>\{if\(festiveCorner\)\{fpv\.unstick\?\.\(\);refitFestive\(\);\}\}/);
});

test('the dogs stay where they are when the tree comes, after any dog job; one inside it moves off',()=>{
  setFestive(()=>false);
  const dogs=items.filter(f=>f.category==='dog').map(f=>({...f}));
  const brain=makeDogBrain(M,items.filter(f=>f.category!=='dog').concat(dogs));
  for(let i=0;i<60*40;i++)brain.update(1/30);
  Object.assign(dogs[1],{x:905,y:334});
  const was={x:dogs[0].x,y:dogs[0].y};
  assert.ok(Math.hypot(was.x-items.find(f=>f.id===dogs[0].id).x,was.y-items.find(f=>f.id===dogs[0].id).y)>10,'she has moved from her start');
  let busy=true;const queue=[];
  const refit=refitDogs({brain:()=>brain,dogs:()=>dogs,items:()=>items,busy:()=>busy,later:fn=>queue.push(fn)});
  assert.ok(brain.playHold(dogs[0].id,0,'sit'));
  setFestive(()=>true);refit();refit();
  assert.equal(queue.length,1,'waits, once');
  assert.ok(brain.isPlaying(dogs[0].id),'the job goes on');
  busy=false;queue.shift()();
  const nav=createNav(M,()=>withTree(items));nav.refresh();
  if(nav.free(was.x,was.y))assert.ok(Math.hypot(brain.poses[0].x-was.x,brain.poses[0].y-was.y)<29,'put back, at most one cell of the 20 cm grid away');
  assert.ok(Math.hypot(dogs[1].x-905,dogs[1].y-334)>29,'still inside the tree');
  setFestive(()=>false);
});
test('when the tree comes or goes the dogs still go round the small floor pieces',()=>{
  let got=null;
  const refit=refitDogs({brain:()=>({rebuild:l=>{got=l;}}),dogs:()=>[],items:()=>items,busy:()=>false});
  refit();
  for(const id of ['room-fan','room-stool'])assert.ok(got.some(f=>f.id===id),id);
});
