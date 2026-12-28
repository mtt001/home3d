import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {createJourneyGear,gearState} from './journey_gear.js';

test('webbing retains its worn length and moves continuously at 60 Hz',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),root=avatar.root,party=new T.Group();
  const gear=createJourneyGear({T,party,avatar});
  const j=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true}});
  let worst=null,maxStep=0,minRatio=Infinity,maxRatio=0;
  const lengths=new Map(),V=()=>new T.Vector3();
  for(const act of ['packOn','packOff']){
    const seg=j.segments.find(s=>s.gear===act);
    let prev=null;
    for(let f=0;f<=Math.ceil((seg.duration+2)*60);f++){
      const st=j.seek(Math.max(0,seg.start-1)+f/60),s=j.segments[st.segment],[x,y,z]=st.position;
      const yaw=s.face?Math.atan2(s.face[0]-x,-(s.face[1]-z)):Math.PI/2,owner={x,z,yaw};
      avatar.setGear({shoes:true,...gearState(j.segments,st)});
      let play=gear.pose(j.segments,st,owner);
      avatar.update({x,z,yaw,visible:true,dt:1/60,play,walking:st.moving,walkDistance:st.walkDistance,time:st.time});
      root.position.y=y;root.updateMatrixWorld(true);
      if(play||s.gear)gear.pose(j.segments,st,owner);
      gear.render(j.segments,st,owner);
      if(st.time<seg.start||st.time>seg.start+seg.duration)continue;
      const pack=gear.item('pack'),mesh=pack.source.visible?pack.source:pack.mesh;
      mesh.updateWorldMatrix(true,false);
      const points=[];
      for(const strap of pack.source.geometry.userData.straps.filter(s=>s.steps===12)){
        const centers=[];
        for(let n=0;n<=strap.steps;n++){
          const c=V();
          for(let k=0;k<4;k++){
            const p=mesh.getVertexPosition(strap.start+4*n+k,V()).applyMatrix4(mesh.matrixWorld);
            points.push(p);c.add(p);
          }
          centers.push(c.multiplyScalar(.25));
        }
        const len=centers.slice(1).reduce((v,c,i)=>v+c.distanceTo(centers[i]),0);
        const key=strap.start;
        if(!lengths.has(key))lengths.set(key,len);
        const ratio=len/lengths.get(key);
        minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
      }
      if(prev)points.forEach((p,i)=>{const d=p.distanceTo(prev[i]);if(d>maxStep){maxStep=d;worst={act,time:st.time,t:st.t,i};}});
      prev=points;
    }
  }
  console.log({maxStep,minRatio,maxRatio,worst});
  assert.ok(maxStep<=8,'webbing vertex step '+maxStep);
  assert.ok(minRatio>=.9&&maxRatio<=1.1,'webbing length ratios '+minRatio+' '+maxRatio);
});
