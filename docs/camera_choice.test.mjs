import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICES,PLACES,createChoice,createChoiceView,createLeapGuard,storedPlaces,headOf,GLIDE} from './camera_choice.js';
import {parse} from './nl_grammar.js';

const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};

test('the choice lasts for the session; a stored 鳥瞰 does not keep a reload out of the home',()=>{
  const s=store(), a=createChoice(s);
  assert.equal(a.id,'auto');
  assert.equal(a.set('nonsense'),false);
  a.set('maji');assert.equal(createChoice(s).id,'maji');
  a.set('overview');assert.equal(createChoice(s).id,'auto');
  assert.equal(createChoice({getItem(){throw new Error('private');},setItem(){throw new Error('private');}}).id,'auto');
});

test('Chinese labels with an English line, and the dog is never written 麻吉',()=>{
  assert.deepEqual(CHOICES.map(c=>c[1]),['自動','主人','瑪吉','莎拉','全家','客廳','廚房','窗邊','鳥瞰']);
  assert.ok(CHOICES.every(c=>c[2]));
});

const open={clear:()=>1,inside:()=>true,boxes:()=>[],cx:0,cy:0};
const owner={x:0,z:0,head:{x:0,y:165,z:0},fx:0,fz:1};
const dogs=[{id:'狗-1',x:80,y:60,heading:0,elevation:0},{id:'狗-2',x:-90,y:40,heading:Math.PI,elevation:0}];
const scene=(extra={})=>({owner,dogs,tan:.74,aspect:1.33,...extra});

test('a dog camera is near her height, slightly above, and follows her from the same side',()=>{
  const view=createChoiceView(open), dog={...dogs[0]};
  const first=view.tick(1/30,'maji',scene({dogs:[dog,dogs[1]]}));
  assert.ok(first.eye.y>60&&first.eye.y<130,'eye height '+first.eye.y);
  const bearing=()=>Math.atan2(first.eye.x-first.aim.x,first.eye.z-first.aim.z), start=bearing();
  for(let i=0;i<90;i++){dog.x+=4;view.tick(1/30,'maji',scene({dogs:[dog,dogs[1]]}));}
  assert.ok(Math.abs(first.aim.x-dog.x)<60);
  assert.ok(Math.abs(bearing()-start)<.25);
});

test('the lens is never left inside furniture',()=>{
  const box={min:{x:-400,y:0,z:-400},max:{x:400,y:100,z:400}};
  const view=createChoiceView({...open,boxes:()=>[box]});
  const shot=view.tick(1/30,'maji',scene());
  assert.ok(shot.eye.y>=box.max.y);
});

test('the fixed places look the same whoever is there',()=>{
  for(const id of ['living','kitchen','window']){
    const view=createChoiceView(open);
    const a=structuredClone(view.tick(1/30,id,scene()));
    const b=view.tick(1/30,id,scene({owner:null,dogs:[]}));
    assert.deepEqual([b.eye,b.aim],[a.eye,a.aim]);
    assert.equal(a.eye.x,PLACES[id].eye[0]);
  }
});

test('全家 holds the dogs that are with him; with a wall between it stays with him',()=>{
  const view=createChoiceView(open);
  assert.equal(view.tick(.1,'family',scene()).who,'family');
  const apart=createChoiceView({...open,clear:(x,z,dx,dz)=>Math.hypot(dx,dz)>500?.5:1});
  const far=scene({dogs:[{...dogs[0],x:600},{...dogs[1],x:-600}]});
  const seen=new Set();
  for(let i=0;i<400;i++)seen.add(apart.tick(.1,'family',far).who);
  assert.deepEqual([...seen],['owner']);
});

test('a stored 客廳 view replaces the built-in one, survives a reload and can be restored',()=>{
  const kept=new Map(), storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)};
  const view=createChoiceView({...open,cx:100,cy:50,storage});
  assert.equal(view.store('living',{x:10,y:180,z:20},{x:30,y:60,z:40}),true);
  assert.equal(view.store('owner',{x:0,y:0,z:0},{x:0,y:0,z:0}),false);
  const again=createChoiceView({...open,cx:100,cy:50,storage}).tick(.1,'living',scene());
  assert.deepEqual([again.eye,again.aim],[{x:10,y:180,z:20},{x:30,y:60,z:40}]);
  view.restorePlaces();
  assert.equal(view.tick(.1,'living',scene()).eye.x,PLACES.living.eye[0]-100);
  kept.set('home3d.places','{"living":{"eye":[1,null,2]}}');
  assert.deepEqual(storedPlaces(storage),{});
});

test('a dog is not filmed past his legs',()=>{
  const view=createChoiceView(open);
  // She stands just ahead of him, facing him: a bearing from behind him would put his legs in front.
  const near={id:'狗-1',x:0,y:45,heading:-Math.PI/2,elevation:0};
  const shot=view.tick(1/30,'maji',scene({dogs:[near]}));
  const him=Math.hypot(shot.eye.x,shot.eye.z), her=Math.hypot(shot.eye.x-shot.aim.x,shot.eye.z-shot.aim.z);
  assert.ok(him>her-20,'he is not between the lens and her: '+him+' '+her);
});

test('a change glides in about a second without a jump, and goes over a wall in the way',()=>{
  for(const [walls,over] of [[1,false],[.5,true]]){
    const view=createChoiceView({...open,clear:()=>walls});
    const lastEye={x:0,y:160,z:0}, lastAim={x:0,y:90,z:100};
    let max=0, top=0, frames=0;
    for(let i=0;i<60;i++){
      const eye={x:500,y:170,z:0}, aim={x:500,y:90,z:100};
      if(view.glide(1/60,'kitchen',eye,aim,lastEye,lastAim))frames++;
      max=Math.max(max,Math.hypot(eye.x-lastEye.x,eye.y-lastEye.y,eye.z-lastEye.z));
      top=Math.max(top,eye.y);Object.assign(lastEye,eye);Object.assign(lastAim,aim);
    }
    assert.equal(lastEye.x,500);
    assert.ok(Math.abs(frames/60-GLIDE)<.05);
    assert.ok(max<25,'step '+max);
    assert.equal(top>280,over);
  }
});

test('the camera commands are whole phrases only',()=>{
  const view=text=>parse(text).steps?.[0];
  for(const [said,id] of [['看主人','owner'],['看瑪吉','maji'],['看莎拉','sara'],['看全家','family'],['看客廳','living'],
    ['看廚房','kitchen'],['看窗邊','window'],['自動鏡頭','auto']])assert.deepEqual([view(said)?.kind,view(said)?.view],['camera',id],said);
  for(const said of ['看電視','看書','看 iPad','看報','瑪吉過來','瑪吉去廚房','去客廳','主人看電視','莎拉上沙發','看瑪吉過來'])
    assert.notEqual(view(said)?.kind,'camera',said);
  assert.equal(view('看電視').kind,'tv');
  assert.equal(view('瑪吉過來').kind,'call');
});

test('a leap of the wanted view is eased; a walk and the viewer’s own drag are not',()=>{
  const guard=createLeapGuard(), aim={x:0,y:90,z:0}, k=(x,direct)=>guard.key('auto',{x,y:170,z:300},aim,1/30,direct);
  const first=k(0);
  assert.equal(k(5),first,'walking pace');
  assert.notEqual(k(120),first,'a cut');
  const after=k(122);
  assert.equal(k(250,true),after,'the hand');
});

test('a sitting dog holds her head over her chest, not out ahead as when she walks',()=>{
  assert.ok(headOf('sit').ahead<headOf('walk').ahead);
  assert.ok(headOf('sit').up<headOf('stand').up);
});
