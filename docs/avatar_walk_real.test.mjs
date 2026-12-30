// The walk of a real person: arms beside the hips, shoulders against the hips, no jumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const DEG=180/Math.PI,range=a=>Math.max(...a)-Math.min(...a),mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const AHEAD={x:0,y:160,z:-1e5};   // no glances aside while measuring

async function rig(){
  const {avatar,bone,feet,THREE:T}=await load();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  const own=v=>avatar.root.worldToLocal(v.clone());
  const settle=(extra={})=>{avatar.hide();for(let i=0;i<90;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,...extra});};
  return {avatar,bone,feet,T,at,own,settle};
}
// Straight ahead at `speed` cm/s; one sample a frame once he is under way.
async function walk(speed,extra){
  const {avatar,bone,feet,T,at,own,settle}=await rig(),rows=[],dt=1/60;
  settle(extra);
  for(let i=0;i<360;i++){
    const d=(i+1)*speed*dt;
    avatar.update({...extra,x:0,z:-d,yaw:0,walking:true,walkDistance:d,lookAt:AHEAD,visible:true,dt});
    avatar.root.updateMatrixWorld(true);
    if(i<150)continue;
    const hips=['l','r'].map(s=>own(at('upperleg'+s))),shoulders=['l','r'].map(s=>own(at('upperarm'+s)));
    const hands=['l','r'].map(s=>own(at('palm'+s)));
    const forward=new T.Vector3(0,0,1).applyQuaternion(bone('head').getWorldQuaternion(new T.Quaternion()));
    const across=v=>v[1].clone().sub(v[0]),hip=across(hips),shoulder=across(shoulders);
    rows.push({hands,hips,out:hands.map((h,k)=>(k?1:-1)*(h.x-hips[k].x)),
      elbow:['l','r'].map(s=>at('lowerarm'+s).sub(at('upperarm'+s)).angleTo(at('palm'+s).sub(at('lowerarm'+s)))*DEG),
      hipYaw:Math.atan2(hip.z,hip.x)*DEG,shoulderYaw:Math.atan2(shoulder.z,shoulder.x)*DEG,
      hipRoll:Math.asin(hip.y/hip.length())*DEG,hipX:(hips[0].x+hips[1].x)/2,hipY:(hips[0].y+hips[1].y)/2,
      headYaw:Math.atan2(-forward.x,-forward.z)*DEG,feet:feet.map(f=>own(f.getWorldPosition(new T.Vector3())))});
  }
  return rows;
}

const WALKS=[['indoors',90,{freeWalk:true}],['brisk',135,{freeWalk:true}],['on his way to a job',90,{freeWalk:true,automatic:true}],
  ['led by the guide',90,{freeWalk:false}],['outdoors with a free hand',110,{}]];

test('a free arm swings fore and aft beside the hip, opposite the leg, with a soft elbow',{skip},async()=>{
  for(const [name,speed,extra] of WALKS){
    const rows=await walk(speed,extra);
    for(const k of [0,1]){
      const fore=rows.map(r=>-r.hands[k].z),side=rows.map(r=>r.hands[k].x),out=Math.max(...rows.map(r=>r.out[k]));
      const travel=range(fore),elbow=rows.map(r=>r.elbow[k]);
      assert.ok(out<=12,`${name}: hand ${out.toFixed(1)} cm outside the hip`);
      assert.ok(travel>=30&&travel<=45,`${name}: hand travels ${travel.toFixed(1)} cm`);
      assert.ok(travel>3*range(side),`${name}: sideways ${range(side).toFixed(1)} of ${travel.toFixed(1)} cm`);
      assert.ok(Math.min(...elbow)>=10&&Math.max(...elbow)<=36,`${name}: elbow ${Math.min(...elbow).toFixed(1)} to ${Math.max(...elbow).toFixed(1)}`);
      assert.ok(elbow[fore.indexOf(Math.max(...fore))]>elbow[fore.indexOf(Math.min(...fore))]+5,`${name}: the elbow bends more in front`);
      const stride=rows.map(r=>r.feet[k].z-r.feet[1-k].z),m=mean(fore);
      const apart=rows.filter((r,i)=>Math.abs(stride[i])>20),opposed=apart.filter(r=>(r.feet[k].z-r.feet[1-k].z)*(-r.hands[k].z-m)>0);
      assert.ok(opposed.length>apart.length*.85,`${name}: arm opposite to leg`);
    }
  }
  const slow=await walk(40,{freeWalk:true}),usual=await walk(90,{freeWalk:true});
  const travel=rows=>range(rows.map(r=>-r.hands[0].z));
  assert.ok(travel(slow)<.75*travel(usual),`slow ${travel(slow).toFixed(1)}, usual ${travel(usual).toFixed(1)} cm`);
});

test('shoulders turn against the hips, the pelvis drops and shifts, the head looks ahead',{skip},async()=>{
  for(const [name,speed,extra] of WALKS){
    const rows=await walk(speed,extra),col=k=>rows.map(r=>r[k]);
    for(const k of ['hipYaw','shoulderYaw']){const half=range(col(k))/2;assert.ok(half>=4&&half<=7,`${name}: ${k} ${half.toFixed(1)}`);}
    assert.ok(mean(rows.map(r=>r.hipYaw*r.shoulderYaw))<0,`${name}: counter-rotation`);
    // The side whose foot is off the floor is the low one, and the weight is over the other.
    for(const k of [0,1]){
      const swing=rows.filter(r=>r.feet[k].y-r.feet[1-k].y>4),drop=(k?-1:1)*mean(swing.map(r=>r.hipRoll));
      assert.ok(drop>=1.5&&drop<=4,`${name}: pelvis drops ${drop.toFixed(1)} on the swing side`);
      const shift=(k?-1:1)*mean(swing.map(r=>r.hipX));
      assert.ok(shift>=1&&shift<=3.5,`${name}: pelvis shifts ${shift.toFixed(1)} cm over the standing foot`);
    }
    assert.ok(range(col('hipY'))>=2&&range(col('hipY'))<=5,`${name}: rise ${range(col('hipY')).toFixed(1)} cm`);
    assert.ok(range(col('headYaw'))<3,`${name}: head turns ${range(col('headYaw')).toFixed(1)} degrees`);
  }
});

for(const fps of [10,30,60])test(`at ${fps} frames a second the planted shoe stays put`,{skip},async()=>{
  const {avatar,feet,T,settle}=await rig(),mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=feet.map((f,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]),inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(f)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));
  });
  settle({freeWalk:true});
  const planted=[null,null],speed=100;let slide=0,held=0;
  for(let i=0;i<fps*6;i++){
    const d=(i+1)*speed/fps;
    avatar.update({freeWalk:true,x:0,z:-d,yaw:0,walking:true,walkDistance:d,visible:true,dt:1/fps});
    if(i<fps*3)continue;
    feet.forEach((f,j)=>{
      f.updateWorldMatrix(true,false);
      const points=soles[j].map(p=>p.clone().applyMatrix4(f.matrixWorld)),k=points.reduce((best,p,n)=>p.y<points[best].y?n:best,0);
      const rotation=f.getWorldQuaternion(new T.Quaternion()),last=planted[j];
      if(Math.abs(points[k].y)>1)planted[j]=null;
      else if(!last||rotation.angleTo(last.rotation)>.5/DEG)planted[j]={rotation,point:points[k],index:k};
      else{const p=points[last.index];if(Math.abs(p.y)<=1){held++;slide=Math.max(slide,Math.hypot(p.x-last.point.x,p.z-last.point.z));}}
    });
  }
  assert.ok(slide<1&&held>=1,`sole slides ${slide.toFixed(2)} cm over ${held} planted frames`);
});

test('setting off, halting, turning on the spot and rounding a bend never jump a hand',{skip},async()=>{
  const {avatar,at,own,settle}=await rig(),dt=1/60,speed=100;
  settle({freeWalk:true});
  let x=0,z=0,yaw=0,d=0,most=0,where='',last=null;const still=[];
  const frame=(part,walking,turn=0)=>{
    yaw+=turn*dt;
    if(walking){d+=speed*dt;x+=Math.sin(yaw)*speed*dt;z-=Math.cos(yaw)*speed*dt;}
    avatar.update({freeWalk:true,x,z,yaw,walking,walkDistance:d,lookAt:AHEAD,visible:true,dt});
    avatar.root.updateMatrixWorld(true);
    const hands=['l','r'].map(s=>own(at('palm'+s)));
    if(last)hands.forEach((h,k)=>{const step=h.distanceTo(last[k]);if(step>most){most=step;where=part;}});
    last=hands;return hands;
  };
  for(let i=0;i<150;i++)frame('setting off',true);
  for(let i=0;i<120;i++)frame('rounding a bend',true,1.1);
  for(let i=0;i<150;i++)frame('halting',false);
  for(let i=0;i<60;i++)still.push(frame('standing',false));
  for(let i=0;i<120;i++)frame('turning on the spot',false,1.6);
  for(let i=0;i<90;i++)frame('setting off again',true);
  assert.ok(most<=5,`${where}: a hand moves ${most.toFixed(1)} cm in a frame`);
  for(const k of [0,1])assert.ok(still[0][k].distanceTo(still.at(-1)[k])<2,'no swing at a standstill');
});
