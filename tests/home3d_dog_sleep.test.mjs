import test from 'node:test';
import assert from 'node:assert/strict';

const three=process.env.HOME3D_THREE_MODULE;
const skip=!three&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const DOGS=[{id:'狗-1',name:'瑪吉',w:24,d:58,h:42},{id:'狗-2',name:'莎拉',w:23,d:55,h:40}];
const SLEEPS={
  // nap:0 is the side-lying one of the three sleeping poses (dog_rig.js).
  // Sofa nap (brain pose from dog_sofa.js) and the floor nest after the 6.4 s turning ritual (clip state stays 'stand').
  sofa:{state:'down',sofa:'sleep',nap:0,elevation:0,x:0,y:0,heading:0,speed:0,actionTime:0},
  nest:{state:'stand',activity:'nest',nap:0,x:0,y:0,heading:0,speed:0},
};

async function sleeper(item,kind,nap=0){
  const T=await import(three),{makeDogRig}=await import('../docs/dog_rig.js');
  const {root,update}=makeDogRig(T,item),body=root.children.find(c=>c.name==='body');
  for(let t=0;t<14;t+=.05){
    update(.05,{...SLEEPS[kind],nap,actionTime:kind==='nest'?t:0,viewTarget:{x:150,z:-60,y:145}});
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
  const legs=body.children.filter(c=>/-hip$/.test(c.name)),head=body.children.find(c=>c.name==='head'),tail=body.children.find(c=>c.name==='tail');
  const torso=box(body,m=>inside(m,head)||inside(m,tail)||legs.some(l=>inside(m,l)));
  const tailPitch=tail.rotation.z;
  const toRoot=new T.Matrix4().copy(root.matrixWorld).invert();
  const headRoll=Math.abs(new T.Euler().setFromRotationMatrix(toRoot.clone().multiply(head.matrixWorld),'XYZ').x);
  // Head pose relative to the body, in body space (head faces +X).
  const rel=new T.Matrix4().copy(body.matrixWorld).invert().multiply(head.matrixWorld);
  const e=new T.Euler().setFromRotationMatrix(rel,'XYZ');
  const nose=new T.Vector3(1,0,0).applyMatrix4(rel);
  const headPos=new T.Vector3().setFromMatrixPosition(rel);
  return {T,root,rollSigned:body.rotation.x,tailPitch,bodyRoll:Math.abs(body.rotation.x),headRoll,yaw:Math.abs(e.y),roll:Math.abs(e.x),headDir:new T.Vector3(1,0,0).transformDirection(rel),headPos,legs:legs.map(l=>box(l)),head:box(head),tail:box(tail),torso,all:box(root)};
}

for(const kind of Object.keys(SLEEPS))for(const item of DOGS)
test(`4C sleep · ${item.name} sleeps side-lying (${kind}): limbs sideways, resting on the cushion`,{skip},async()=>{
  const s=await sleeper(item,kind);
  // Lateral recumbency: the body is rolled onto its side (about 86 deg), the head rolls with it, cheek on the cushion.
  assert.ok(s.bodyRoll>=1.2,`body roll ${s.bodyRoll.toFixed(2)}`);
  assert.ok(s.headRoll>=1.0,`head roll ${s.headRoll.toFixed(2)}`);
  // Maji lies on her left, Sara on her right.
  assert.equal(Math.sign(s.rollSigned),item.id==='狗-1'?-1:1);
  assert.equal(s.legs.length,4);
  const mid=(s.torso.min.y+s.torso.max.y)/2;
  // No limb points up or rises above the body: each leg's centre is at or below the body's mid-height (the upper pair
  // drapes over the lower one; only the thigh root near the flank reaches higher) and nothing exceeds the top of the body.
  for(const [i,leg] of s.legs.entries()){
    assert.ok((leg.min.y+leg.max.y)/2<=mid+1,`leg ${i} centre ${((leg.min.y+leg.max.y)/2).toFixed(1)} above mid-height ${mid.toFixed(1)}`);
    assert.ok(leg.max.y<=s.torso.max.y+1,`leg ${i} top ${leg.max.y.toFixed(1)} above the body`);
  }
  // The tail extends back along the cushion, no more than 3 cm above the top of its own thickness band.
  assert.ok(s.tail.max.y-s.tail.min.y<=12&&s.tail.max.y<=mid+3,`tail ${s.tail.min.y.toFixed(1)}..${s.tail.max.y.toFixed(1)}`);
  assert.ok(s.tail.min.y<=3,`tail floats ${s.tail.min.y.toFixed(1)}`);
  // The spine is horizontal: the torso is wider than it is tall once rolled, and the head stays in line with it.
  assert.ok(s.head.max.x>=s.torso.max.x-6,'head not in line with the spine');
  // Resting on the cushion: nothing sinks more than 1 cm, nothing floats.
  assert.ok(s.all.min.y>=-1,`sinks ${s.all.min.y.toFixed(2)}`);
  assert.ok(s.all.min.y<=1,`floats ${s.all.min.y.toFixed(2)}`);
  // Footprint: an 80 x 70 cm cushion area centred under the dog (the tail runs behind the rump).
  assert.ok(Math.max(-s.all.min.x,s.all.max.x)<=40&&Math.max(-s.all.min.z,s.all.max.z)<=35,'leaves the cushion footprint');
  for(const b of [s.torso,s.head,...s.legs,s.tail])assert.ok(Number.isFinite(b.min.x+b.max.y+b.min.z));
});

for(const kind of Object.keys(SLEEPS))for(const item of DOGS)for(const nap of [1,2])
test(`sleep ${item.name} ${kind} pose ${nap}: supported and finite`,{skip},async()=>{
  const s=await sleeper(item,kind,nap);
  assert.ok(s.all.min.y>=-1, `sinks ${s.all.min.y}`);
  assert.ok(s.all.min.y<=1, `floats ${s.all.min.y}`);
  assert.ok(Number.isFinite(s.head.min.y+s.torso.max.y));
  assert.ok(s.head.min.y<=5, `chin unsupported ${s.head.min.y}`);
  assert.ok(Math.max(-s.all.min.x,s.all.max.x)<=40&&Math.max(-s.all.min.z,s.all.max.z)<=35,'leaves the cushion footprint');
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
