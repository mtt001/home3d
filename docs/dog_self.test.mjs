import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {visitPose,beginVisit,sofaSeats} from './dog_sofa.js';
import {household} from './dog_life.js';
import {makeDogBrain} from './dog_brain.js';
import {game} from './dog_toys.js';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
// The shipped sculpts are plain float GLBs, so no loader is needed here.
function sculpt(T,url){
  const buf=readFileSync(new URL(url,import.meta.url)),n=buf.readUInt32LE(12);
  const json=JSON.parse(buf.subarray(20,20+n)),bin=buf.subarray(28+n);
  const array=i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],size={SCALAR:1,VEC3:3,VEC4:4}[a.type];
    const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    const at=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new T.BufferAttribute(new Type(bin.buffer.slice(at,at+a.count*size*Type.BYTES_PER_ELEMENT)),size);
  };
  const scene=new T.Group();
  for(const node of json.nodes){
    const prim=json.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
    g.setAttribute('position',array(prim.attributes.POSITION));g.setIndex(array(prim.indices));
    const part=new T.Group();part.name=node.name;part.add(new T.Mesh(g,new T.MeshStandardMaterial()));
    scene.add(part);
  }
  return {scene};
}

async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const rig=makeDogRig(T,{id});
  rig.root.userData.mountSculpt(sculpt(T,DOG_SCULPT[id==='狗-1'?'maji':'sara'].url));
  return {T,...rig};
}
test('jumping down: fore paws land first, the chest gives, then the hind legs',{skip},async()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const bed=model.furniture.find(f=>f.id==='客廳-2');
  for(const id of ['狗-1','狗-2']){
    const rig=await dog(id),slot=sofaSeats(bed,'v13')[0];
    const v=beginVisit(slot,slot.approach,()=>.9,false,null);
    Object.assign(v,{phase:'sleep',age:0,heading:v.landing+v.spin,duration:0});
    const low=name=>{
      let y=Infinity;
      rig.root.getObjectByName(name+'-hip').traverse(m=>{
        if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;
        const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
        for(let j=0;j<p.length;j+=3)y=Math.min(y,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13]);
      });
      return y;
    };
    const touch={},chest=[];
    let t=0,apex=false;
    for(let i=0;i<120;i++){
      const p=visitPose(v,1/60,false,false)??{x:v.from.x,y:v.from.y,elevation:0,state:'stand',speed:0,heading:v.heading};
      rig.update(1/60,p);rig.root.updateMatrixWorld(true);
      if(p.sofa==='downhill'&&p.elevation<slot.height*.5)apex=true;
      if(!apex)continue;
      t+=1/60;
      for(const n of ['front-near','front-far','rear-near','rear-far'])
        if(touch[n]==null&&(p.elevation||0)+low(n)<.6)touch[n]=t;
      chest.push(rig.root.getObjectByName('sculpt-body').parent.position.y);
    }
    const fore=Math.max(touch['front-near'],touch['front-far']),hind=Math.min(touch['rear-near'],touch['rear-far']);
    assert.ok(fore+.05<hind,`${id} fore ${fore} hind ${hind}`);
    const dip=Math.min(...chest);
    assert.ok(dip<-1.5&&chest.at(-1)-dip>1.5,`${id} chest ${dip} then ${chest.at(-1)}`);
  }
});

function lone(extra={}){
  const a={item:{id:'狗-1',x:300,y:300,angle:0},index:0,clock:10,path:[],state:'idle',speed:0,random:()=>.9,...extra};
  const h=household({},[a],p=>p,()=>false,null);
  return {a,h};
}
test('waking: front stretch, then the hind legs',()=>{
  const {a,h}=lone({woke:true});
  const room={life:true,dogLife:true,hour:14};
  h.tick(room,false,'active');
  assert.equal(a.life.kind,'stretch');
  a.clock=a.until+.01;h.tick(room,false,'active');
  assert.equal(a.life.kind,'backStretch');
  a.clock=a.until+.01;h.tick(room,false,'active');
  assert.notEqual(a.life?.kind,'backStretch');
});
test('looking up at him: turns on all fours, then sits and holds it',()=>{
  const {a,h}=lone({random:()=>.2});
  const room={life:true,dogLife:true,hour:14,owner:{x:200,y:300,yaw:0}};
  h.tick(room,false,'active');
  assert.equal(a.life.kind,'gaze');assert.equal(a.state,'stand');
  for(let i=0;i<20;i++){a.clock+=.1;h.tick(room,false,'active');}
  assert.equal(a.state,'sit');
  assert.ok(Math.cos(a.item.angle-Math.PI)>.999);
  assert.equal(a.life.target.height,155);
  assert.ok(a.until-a.life.start>=4.9);
});
test('after a throw only 莎拉 stops to look, and never three throws running',()=>{
  const points=[[0,0],[600,0],[600,600],[0,600]];
  const walls=points.map(([x0,y0],i)=>({x0,y0,x1:points[(i+1)%4][0],y1:points[(i+1)%4][1],t:4}));
  const brain=makeDogBrain({walls,rooms:[{name:'客廳',points}]},
    [{id:'狗-1',category:'dog',x:210,y:270},{id:'狗-2',category:'dog',x:380,y:270}]);
  const looked=[],real=brain.playConsider;
  let throwNo=0;
  brain.playConsider=(id,h)=>{looked.push([throwNo,id]);return real(id,h);};
  const g=game(brain,()=>0),o={x:300,y:460,yaw:0};
  for(throwNo=0;throwNo<4;throwNo++){
    assert.ok(g.start('ball',o));
    for(let i=0;i<900&&g.phase;i++){
      const poses=brain.update(1/30);
      g.tick(1/30,o,{x:325,y:450,h:90},id=>{const p=poses.find(p=>p.id===id);
        return {x:p.x+27*Math.cos(p.heading),y:p.y+27*Math.sin(p.heading),h:28};},.9);
    }
    for(let i=0;i<60;i++)brain.update(1/30);
  }
  assert.ok(looked.every(([,id])=>id==='狗-2'));
  assert.deepEqual([...new Set(looked.map(([n])=>n))],[0,1,3]);
});

test('once he stands still one dog looks up at him, the other later, never both at once',()=>{
  const dogs=[0,1].map(index=>({index,item:{id:'狗-'+(index+1),x:index?60:-60,y:80,angle:0},state:'idle',clock:10,random:()=>.8,path:[],speed:0}));
  const life=household({},dogs,p=>p,(a,p)=>{a.path=[p];return true});
  const room={hour:10,dogLife:true,life:true,owner:{x:0,y:0,yaw:0}};
  const first=[];
  for(let i=0;i<120;i++){
    for(const a of dogs)a.clock=10+i*.1;
    life.tick(room,false,'active');
    const looking=dogs.filter(a=>a.life?.kind==='gaze');
    if(looking.length&&!first.length)first.push(...looking.map(a=>a.item.id));
  }
  assert.equal(first.length,1,'one dog first');
  const sara=dogs[1];
  if(sara.life?.kind==='gaze')assert.equal(sara.life.consider,true);
});

test('after eating she licks her nose, but not at night',()=>{
  const a={index:0,item:{id:'狗-1',x:0,y:0},state:'eat',clock:10,random:()=>.8,path:[],speed:0};
  const life=household({},[a],p=>p,()=>true);
  assert.equal(life.afterMeal(a,{life:true,dogLife:true,hour:22}),false);
  assert.equal(life.afterMeal(a,{life:true,dogLife:true,hour:12}),true);
  assert.equal(a.life.kind,'lick');
});

test('looking up stays out of a game, a walk, feeding and the night, and lets go when one starts',()=>{
  const make=()=>[0,1].map(index=>({index,item:{id:'狗-'+(index+1),x:index?60:-60,y:80,angle:0},state:'idle',clock:10,random:()=>.8,path:[],speed:0}));
  const calm={hour:10,dogLife:true,life:true,owner:{x:0,y:0,yaw:0}};
  const run=(dogs,life,room,blocked=false,from=0,to=100)=>{let seen=false;
    for(let i=from;i<to;i++){for(const a of dogs)a.clock=10+i*.1;life.tick(room,blocked,'active');seen||=dogs.some(a=>a.life?.kind==='gaze');}return seen;};
  for(const [name,change,blocked] of [['game',{busy:true}],['walk',{},true],['feeding',{ownerActivity:{id:'feed',x:0,y:0}}],
    ['bedtime',{hour:21}],['small hours',{hour:5}]]){
    const dogs=make(),life=household({},dogs,p=>p,()=>true);
    assert.equal(run(dogs,life,{...calm,...change},blocked),false,name);
    const later=make(),again=household({},later,p=>p,()=>true);
    assert.equal(run(later,again,calm),true);
    run(later,again,{...calm,...change},blocked,100,103);
    if(name!=='game')assert.ok(later.every(a=>a.life?.kind!=='gaze'),name+' ends the look');
  }
  const dogs=make(),life=household({},dogs,p=>p,()=>true);
  for(const a of dogs)a.play={};
  assert.equal(run(dogs,life,calm),false,'a dog in a game is left alone');
});
