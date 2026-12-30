import test from 'node:test';
import assert from 'node:assert/strict';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// The least distance on the floor between two body axes.
const apart=(p,q,r,t)=>{let m=Infinity;for(let i=0;i<=10;i++)for(let k=0;k<=10;k++)m=Math.min(m,Math.hypot(
  p[0]+(q[0]-p[0])*i/10-r[0]-(t[0]-r[0])*k/10,p[1]+(q[1]-p[1])*i/10-r[1]-(t[1]-r[1])*k/10));return m;};
const axis=d=>{const h=((d.item.d||58)-(d.item.w||24))/2,c=Math.cos(d.heading)*h,n=Math.sin(d.heading)*h;return [[d.x-c,d.z-n],[d.x+c,d.z+n]];};

for(const brief of [false,true])test('the two dogs take turns at the door and keep off his legs, short='+brief,{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup();
  let dogs=Infinity,legs=Infinity,shortOut=Infinity,shortGap=Infinity,at='',legAt='';
  for(const fps of [60,30])for(const span of ['out','back'])run(C,{fps,brief,span,onFrame(o){
    const {time,limbs}=o,[x,z]=[o.owner.x,o.owner.z];
    // About the door, on either side of it.
    const door=d=>d.x>820&&d.x<1100&&d.z>470;
    const A=o.dogs.map(axis);
    if(o.dogs.every(door)){const gap=apart(...A[0],...A[1]);
      if(brief&&span==='out')shortGap=Math.min(shortGap,gap);else if(gap<dogs){dogs=gap;at=span+' '+time.toFixed(2);}}
    // Both dogs on every frame they pass him, the short way out included.
    if(x>860&&z>500&&!['clip','release'].includes(o.seg.act))
      o.dogs.forEach((d,i)=>{if(door(d))for(const l of limbs.slice(2)){
          const v=apart(...A[i],[l.a.x,l.a.z],[l.b.x,l.b.z]);
          if(brief&&span==='out')shortOut=Math.min(shortOut,v);
          if(v<legs){legs=v;legAt=span+' '+time.toFixed(2)+' '+(o.seg.act??o.seg.type)+' dog '+i;}}});
  }});
  assert.ok(dogs>=23,'the dogs come within '+dogs.toFixed(1)+' cm, '+at);
  assert.ok(legs>=12,'a dog passes '+legs.toFixed(1)+' cm from the middle of his leg, '+legAt);
  if(brief){
    assert.ok(shortOut>=15,'short departure passes '+shortOut.toFixed(1)+' cm from his leg');
    // The short way has no time for one dog to wait for the other: they pass the door close together.
    assert.ok(shortGap>=15,'short departure brings the dogs within '+shortGap.toFixed(1)+' cm');
  }
});
