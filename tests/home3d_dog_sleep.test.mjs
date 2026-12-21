import test from 'node:test';
import assert from 'node:assert/strict';

const three=process.env.HOME3D_THREE_MODULE;
const skip=!three&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const DOGS=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
const SLEEPS={
  // Sofa nap (brain pose from dog_sofa.js) and the floor nest after the 6.4 s turning ritual (clip state stays 'stand').
  sofa:{state:'down',sofa:'sleep',elevation:0,x:0,y:0,heading:0,speed:0,actionTime:0},
  nest:{state:'stand',activity:'nest',x:0,y:0,heading:0,speed:0},
};

async function sleeper(item,kind){
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  const {root,update}=makeDogRig(T,item),body=root.children.find(c=>c.name==='body');
  for(let t=0;t<14;t+=.05){
    update(.05,{...SLEEPS[kind],actionTime:kind==='nest'?t:0,viewTarget:{x:150,z:-60,y:145}});
  }
  root.updateMatrixWorld(true);
  const box=(object,skip=()=>false)=>{
    const b=new T.Box3(),v=new T.Vector3();
    object.traverse(m=>{
      if(!m.isMesh||skip(m))return;
      const p=m.geometry.attributes.position;
      for(let i=0;i<p.count;i++)b.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));
    });
    return b;
  };
  const inside=(m,parent)=>{for(let o=m;o;o=o.parent)if(o===parent)return true;return false;};
  const legs=body.parent.children.filter(c=>/-hip$/.test(c.name)),head=body.children.find(c=>c.name==='head'),tail=body.children.find(c=>c.name==='tail');
  const torso=box(body,m=>inside(m,head)||inside(m,tail)||legs.some(l=>inside(m,l)));
  const tailPitch=tail.rotation.z;
  // Head pose relative to the body, in body space (head faces +X).
  const rel=new T.Matrix4().copy(body.matrixWorld).invert().multiply(head.matrixWorld);
  const e=new T.Euler().setFromRotationMatrix(rel,'XYZ');
  const nose=new T.Vector3(1,0,0).applyMatrix4(rel);
  const headPos=new T.Vector3().setFromMatrixPosition(rel);
  return {T,root,tailPitch,yaw:Math.abs(e.y),roll:Math.abs(e.x),headDir:new T.Vector3(1,0,0).transformDirection(rel),headPos,legs:legs.map(l=>box(l)),head:box(head),tail:box(tail),torso,all:box(root)};
}

for(const kind of Object.keys(SLEEPS))for(const item of DOGS)
test(`4C sleep · ${item.name} lies down naturally (${kind}): paws below the back, resting on the cushion`,{skip},async()=>{
  const s=await sleeper(item,kind);
  // The old pose squashed a standing frame (nest) or stood the tail straight up (sofa): a leg or the tail poked up above the back like a pole (the tail may arch a few cm).
  for(const [i,leg] of s.legs.entries())assert.ok(leg.max.y<=s.torso.max.y+.5,`leg ${i} top ${leg.max.y.toFixed(1)} above back ${s.torso.max.y.toFixed(1)}`);
  assert.ok(s.tail.max.y<=s.torso.max.y+3,`tail top ${s.tail.max.y.toFixed(1)} above back ${s.torso.max.y.toFixed(1)}`);
  // Head points forward along the body (yaw <= .3), is not lying on its side (roll <= .2), and rests in front of the chest.
  assert.ok(s.yaw<=.3,`head yaw ${s.yaw.toFixed(2)}`);
  assert.ok(s.roll<=.2,`head roll ${s.roll.toFixed(2)}`);
  assert.ok(s.headPos.x>=0,`head behind the chest ${s.headPos.x.toFixed(1)}`);
  assert.ok(-s.head.min.z<=item.w*.75&&s.head.max.z<=item.w*.75,'head pokes out sideways');
  assert.ok(s.head.max.x>=s.torso.max.x-6,'nose behind the chest');
  // The tail tip is never more than 3 cm above the back.
  assert.ok(s.tail.max.y<=s.torso.max.y+3,`tail tip ${(s.tail.max.y-s.torso.max.y).toFixed(1)} above back`);
  // The old curl raised the tail to ~1.46 rad (nearly vertical); asleep it drapes low.
  assert.ok(s.tailPitch<=.3,`tail pitch ${s.tailPitch.toFixed(2)}`);
  // Resting on the cushion: no part sinks more than 1 cm, and the whole dog lies low.
  assert.ok(s.all.min.y>=-1,`sinks ${s.all.min.y.toFixed(2)}`);
  assert.ok(s.all.min.y<=1,`floats ${s.all.min.y.toFixed(2)}`);
  assert.ok(s.torso.max.y<=.68*item.h,`back too high ${s.torso.max.y.toFixed(1)}`);
  // Stays on a 70 x 70 cm cushion centred under the dog.
  assert.ok(Math.max(-s.all.min.x,s.all.max.x,-s.all.min.z,s.all.max.z)<=35,'leaves the cushion footprint');
  // Legs stay beside the body, not splayed far out to the side.
  for(const leg of s.legs)assert.ok(Math.max(-leg.min.z,leg.max.z)<=item.w*.8,'leg splayed sideways');
  for(const b of [s.torso,s.head,...s.legs,s.tail])assert.ok(Number.isFinite(b.min.x+b.max.y+b.min.z));
});

test('4C sniff · a sniffing dog without an explicit excitement stays finite',{skip},async()=>{
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  for(const item of DOGS){
    const {root,update}=makeDogRig(T,item);
    for(let t=0;t<3;t+=.05)update(.05,{state:'sniff',x:0,y:0,heading:0,speed:0});
    root.updateMatrixWorld(true);
    root.traverse(o=>assert.ok(!o.matrixWorld.elements.some(Number.isNaN),`${o.name} NaN`));
  }
});
