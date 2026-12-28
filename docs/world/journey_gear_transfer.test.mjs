import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {createJourneyGear,gearState} from './journey_gear.js';
import {createJourneyPoseGuard} from './journey_pose_guard.js';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('a seek restores an upright heading after a guarded turn',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),root=avatar.root;
  const guard=createJourneyPoseGuard(T,root),yaw=1.684;
  for(const prior of [-2.8,-.2,2.8]){
    root.quaternion.setFromAxisAngle(new T.Vector3(0,1,0),prior);
    avatar.update({x:880,z:425,yaw,visible:true,dt:0,time:2,snap:guard.snap});
    const want=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-yaw);
    assert.ok(root.quaternion.angleTo(want)<1e-6);
  }
});
test('the carried pack clears the posed shirt at 60 Hz',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),root=avatar.root,party=new T.Group();
  const gear=createJourneyGear({T,party,avatar}),guard=createJourneyPoseGuard(T,root);
  const j=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],
    ground:()=>0,leave:{gear:true}});
  const V=()=>new T.Vector3(),point=V(),nearest=V(),triangle=new T.Triangle();
  avatar.update({x:880,z:425,yaw:Math.PI/2,visible:true,dt:1/60});
  root.updateMatrixWorld(true);gear.render(j.segments,{segment:0,t:0},{x:880,z:425,yaw:Math.PI/2});
  const pack=gear.item('pack'),straps=pack.source.geometry.userData.straps??[];
  const isStrap=i=>straps.some(s=>i>=s.start&&i<s.start+4*(s.steps+1));
  let body=0,strap=0;
  for(const act of ['packOn','packOff']){
    const seg=j.segments.find(s=>s.gear===act);guard.reset();
    for(let f=0;f<=Math.ceil((seg.duration+1)*60);f++){
      const st=j.seek(Math.max(0,seg.start-1)+f/60),s=j.segments[st.segment],[x,y,z]=st.position;
      const yaw=s.face?Math.atan2(s.face[0]-x,-(s.face[1]-z)):Math.PI/2,owner={x,z,yaw};
      avatar.setGear({shoes:true,...gearState(j.segments,st)});
      let play=gear.pose(j.segments,st,owner);
      avatar.update({x,z,yaw,visible:true,dt:1/60,play,walking:st.moving,walkDistance:st.walkDistance,time:st.time});
      root.position.y=y;root.updateMatrixWorld(true);
      if(play||s.gear)play=gear.pose(j.segments,st,owner);
      guard.step(st.time,f>0,play?()=>avatar.pinHands(play.reaches):null);
      root.updateMatrixWorld(true);gear.render(j.segments,st,owner);
      if(st.time<seg.start||st.time>seg.start+seg.duration)continue;
      const cloth=root.getObjectByName('outfit-baked'),part=cloth.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
      const ix=cloth.geometry.index,faces=[],cache=new Map();
      const at=i=>{
        if(!cache.has(i))cache.set(i,cloth.getVertexPosition(i,V()).applyMatrix4(cloth.matrixWorld));
        return cache.get(i);
      };
      for(let k=part.indexStart;k<part.indexStart+part.indexCount;k+=3)
        faces.push([0,1,2].map(n=>at(ix.getX(k+n))));
      const mesh=pack.source.visible?pack.source:pack.mesh;mesh.updateWorldMatrix(true,false);
      for(let i=0;i<mesh.geometry.attributes.position.count;i+=6){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
        let front=0,back=0;
        for(const [a,b,c] of faces){
          const by=b.y-a.y,bz=b.z-a.z,cy=c.y-a.y,cz=c.z-a.z,det=by*cz-bz*cy;
          if(Math.abs(det)<1e-8)continue;
          const dy=point.y-a.y,dz=point.z-a.z,u=(dy*cz-dz*cy)/det,v=(by*dz-bz*dy)/det;
          if(u<0||v<0||u+v>=1)continue;
          const x=a.x+u*(b.x-a.x)+v*(c.x-a.x);
          if(x>point.x)front++;else back++;
        }
        if(front%2&&back%2){
          // Measure the nearest surface, since an axial ray can be long at
          // grazing angles even when the vertex is close to the shirt.
          let squared=Infinity;
          for(const [a,b,c] of faces){
            triangle.set(a,b,c).closestPointToPoint(point,nearest);
            const d=point.distanceToSquared(nearest);
            if(Number.isFinite(d))squared=Math.min(squared,d);
          }
          const depth=Math.sqrt(squared);
          if(isStrap(i))strap=Math.max(strap,depth);else body=Math.max(body,depth);
        }
      }
    }
  }
  assert.ok(body<=1,'pack body enters the shirt by '+body+' cm');
  assert.ok(strap<=4.5,'strap enters the shirt by '+strap+' cm');
});
