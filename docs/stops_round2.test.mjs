import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from './nl_grammar.js';
import {houseLife} from './life_house_fx.js';
import {setClock} from './jrt_voice.js';
test('night wipes move standing and sitting awake dogs',()=>{
 for(const h of [21.5,23,2])for(const state of ['stand','sit','down']){
  setClock(()=>new Date(Date.UTC(2026,0,1,h-8)));
  let n=0;
  const brain={poses:[{id:'狗-1',state,x:740,y:160}],isPlaying:()=>false,ownsMove:()=>false,playMove(){n++;return true;}};
  houseLife({sound:{stop(){}}}).tick(.2,{id:'wipe',weight:1,stops:[{end:{x:700,y:200}}]},brain);
  console.log('dog',h,state,n);assert.equal(n,state==='down'?0:1);
 }
 setClock();
});
test('done clauses do not suppress commands',()=>{
 const kinds=s=>parse(s).steps?.map(x=>x.kind)??[];
 for(const [s,want] of [
 ['桌子擦乾淨了，去看電視',['tv']],['打果汁，桌子擦乾淨了',['juice']],
 ['桌子擦乾淨了再去看電視',['tv']],['桌子都擦乾淨了',[]],
 ['客廳的桌子擦乾淨了',[]],['擦桌子了',[]],['幫我把桌子擦好',['wipe']]]){
  console.log('grammar',s,kinds(s));assert.deepEqual(kinds(s),want);
 }
});
test('stowed juice objects clear the wall, counter and one another',
 {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const {s,step,avatar,fadeOut}=await setup('juice');
 let wall=-Infinity,low=Infinity,wa,la,clear=Infinity,ca;
 for(let f=1;f<=520;f++){
  const t=f/10;
  const base={...s,id:'juice',choreography:true,t,weight:1};step(base);
  for(const p of stopFrames(base,1.2,fadeOut)){
   step(Object.assign(base,p));
   for(const [name,r] of [['fruit-bowl',7],['milk',3.3],['glass',3.1],['beaker',3.6],['blender',3.25]]){
    const a=avatar.root.getObjectByName('life-juice-'+name).position;
    if(a.z+r-30>wall){wall=a.z+r-30;wa=[name,t,p.stow,a.toArray()];}if(a.y<low){low=a.y;la=[name,t,p.stow,a.toArray()];}
   }
   const shapes=[['fruit-bowl',7,-2,6],['beaker',3.6,0,16],['milk',3.3,0,12],['glass',3.1,0,10]];
   for(let i=0;i<shapes.length;i++)for(let j=i+1;j<shapes.length;j++){
    const [an,ar,al,ah]=shapes[i],[bn,br,bl,bh]=shapes[j];
    const a=avatar.root.getObjectByName('life-juice-'+an).position;
    const b=avatar.root.getObjectByName('life-juice-'+bn).position;
    const d=Math.max(Math.hypot(a.x-b.x,a.z-b.z)-ar-br,a.y+al-b.y-bh,b.y+bl-a.y-ah);
    if(d<clear){clear=d;ca=[an,bn,t,p.stow];}
   }
  }
 }
 console.log('wall excess / minimum height / prop clearance',wall,low,clear,wa,la,ca);
 assert.ok(wall<=.5&&low>=-.05&&clear>=-.05);
});

test('a requested wipe belongs to its starting day across midnight',async()=>{
 const {createWander}=await import('./owner_wander.js');
 let now=Date.UTC(2026,0,1,15,59),seed=7;
 const w=createWander({select:()=>[12,'tv','TV'],clock:()=>now,random:()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)});
 w.done('wipe');
 now=Date.UTC(2026,0,2,4,30);
 w.begin('wipe');w.done('eat');
 const seen=[];
 for(let i=0;i<20;i++){seen.push(w.item.id);w.done(w.item.id);}
 assert.ok(seen.includes('wipe'),'next noon remains eligible');
});

test('the stopped blender bell lifts clear of the beaker rim before moving sideways',
 {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const {s,step,avatar,fadeOut,T,v}=await setup('juice');
 const obj=n=>avatar.root.getObjectByName('life-juice-'+n);
 const rings=[[-24.8,3.25],[-22.2,2.3],[-19.7,1.35],[-16,1.5],[-12,1.5],
  [-8,2.35],[-3,2.35],[2,2.35],[6.5,2.05]];
 const q=new T.Quaternion(),p=v();let worst=0,at,jump=0,jumpAt;
 for(let f=222;f<=312;f++){
  const t=f/10,base={...s,id:'juice',choreography:true,t,weight:1};let prev=step(base);
  for(const pose of stopFrames(base,1.2,fadeOut)){
   const hands=step(Object.assign(base,pose));
   const d=Math.max(...hands.map((h,i)=>h.distanceTo(prev[i])));
   if(d>jump){jump=d;jumpAt=[t,pose.stow];}prev=hands;
   if(pose.stow>=1.2)break;
   const bl=obj('blender'),b=obj('beaker');q.copy(b.quaternion).invert();
   let inside=Infinity,outside=-Infinity;
   for(let i=1;i<rings.length;i++)for(let u=0;u<=8;u++){
    const k=u/8,y=rings[i-1][0]*(1-k)+rings[i][0]*k,r=rings[i-1][1]*(1-k)+rings[i][1]*k;
    for(let j=0;j<32;j++){
     const a=j*Math.PI/16;
     p.set(r*Math.cos(a),y,r*Math.sin(a)).applyQuaternion(bl.quaternion)
      .add(bl.position).sub(b.position).applyQuaternion(q);
     if(p.y<0||p.y>16.4)continue;
     const d=Math.hypot(p.x,p.z)-(3.15+.45*Math.min(1,p.y/16));
     inside=Math.min(inside,d);outside=Math.max(outside,d);
    }
   }
   const depth=Math.min(-inside,outside);
   if(depth>worst){worst=depth;at=[t,pose.stow];}
  }
 }
 console.log('blender crossing / hand step cm',worst,at,jump,jumpAt);
 assert.ok(worst<=.5&&jump<=8);
});

test('understand preserves non-wipe clauses and skips completed wipes',async()=>{
 const {understand}=await import('./companion.js');
 for(const s of ['瑪吉吃飽了去睡覺','瑪吉吃飽了去陽台','莎拉起床了去玩玩','吃飽了去看電視','起床了去看電視']){
  const {parse}=await import('./nl_grammar.js');
  assert.deepEqual(understand(s),parse(s),s);
 }
 for(const fn of [understand,parse]){
  assert.deepEqual(fn('桌子擦乾淨了再去看電視').steps?.map(x=>x.kind),['tv']);
  assert.ok(fn('桌子擦乾淨了').error);
 }
 // The done clause is left out wherever it stands, and the rest still runs.
 for(const [s,kinds] of [['桌子擦乾淨了，然後去看電視',['tv']],['桌子擦乾淨了再看電視',['tv']],['桌子擦乾淨了再去散步',['walk']],
  ['打果汁然後桌子擦乾淨了',['juice']],['打果汁，桌子擦好了，看電視',['juice','tv']]])
  assert.deepEqual(understand(s).steps?.map(x=>x.kind),kinds,s);
 for(const s of ['桌子擦乾淨了。','擦桌子了'])assert.ok(understand(s).error,s);
});

test('carried glass stays with the hand during stops',
 {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const rig=await setup('juice'),{s,step,avatar,fadeOut}=rig;
 const {juicePlan}=await import('./kitchen_juice.js');
 let peak=0,at;
 for(const fps of [60,30])for(let k=440;k<=512;k++){
  const t=k/10,b={...s,id:'juice',choreography:true,weight:1};let hands;
  const advance=life=>{
   if(fps===60)return step(life);
   const {avatar,hands}=rig;
   avatar.update({visible:true,dt:1/fps,x:s.end.x,z:s.end.y,yaw:s.yaw,life});
   hands.update(life,1/fps,false,avatar.root.userData.juiceThumb);
   avatar.root.userData.juicePost?.(life);avatar.root.parent.updateMatrixWorld(true);
   return [rig.palm('r'),rig.palm('l')];
  };
  for(let f=40;f>=0;f--){b.t=Math.max(0,t-f/fps);hands=advance(b);}
  const glass=avatar.root.getObjectByName('life-juice-glass'),v=hands[0].clone();
  const carried=hands[0].distanceTo(glass.getWorldPosition(v))<5.2;
  let frame=0;
  for(const p of stopFrames({...b},1.2,fadeOut)){
   if(fps===30&&frame++%2===0)continue;
   hands=advance(Object.assign(b,p));
   if(carried&&juicePlan(t).raise*(1-(p.stow/1.2)**2*(3-2*p.stow/1.2))>.6&&p.stow<.78){const d=hands[0].distanceTo(glass.getWorldPosition(v));if(d>peak){peak=d;at=[t,p.stow];}}
  }
 }
 console.log('glass carried gap cm',peak,at);assert.ok(peak<=5.2);
});
