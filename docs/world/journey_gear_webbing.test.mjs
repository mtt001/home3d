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
  avatar.setGear({shoes:true,pack:true,cap:true});
  avatar.update({x:880,z:425,yaw:Math.PI/2,visible:true,dt:1/60});
  root.updateMatrixWorld(true);
  const source=root.getObjectByName('hike-pack'),straps=source.geometry.userData.straps.filter(s=>s.steps===12);
  assert.equal(straps.length,2);
  const lengthOf=(mesh,s)=>{
    const c=[];
    for(let j=0;j<=s.steps;j++){
      const p=V();
      for(let k=0;k<4;k++)p.add(mesh.getVertexPosition(s.start+4*j+k,V()).applyMatrix4(mesh.matrixWorld));
      c.push(p.multiplyScalar(.25));
    }
    return c.slice(1).reduce((n,p,i)=>n+p.distanceTo(c[i]),0);
  };
  for(const s of straps){
    const length=lengthOf(source,s);
    assert.ok(Number.isFinite(length)&&length>0);
    lengths.set(s.start,length);
  }
  let maxAttachment=0;
  const tri=new T.Triangle(),near=V();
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
      if(s.gear||s.gearView||j.segments[st.segment-1]?.gear==='capOn'){
        avatar.settleShoes?.(y);
        root.updateMatrixWorld(true);
      }
      gear.render(j.segments,st,owner);
      if(st.time<seg.start-1/60||st.time>seg.start+seg.duration+1/60)continue;
      const pack=gear.item('pack'),mesh=pack.source.visible?pack.source:pack.mesh;
      mesh.updateWorldMatrix(true,false);
      const points=[];
      const all=pack.source.geometry.userData.straps;
      const ix=mesh.geometry.index;
      const vertices=Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld));
      const faces=[];
      for(let i=0;i<ix.count;i+=3){
        const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
        if(!ids.some(id=>all.some(s=>s.steps===12&&id>=s.start&&id<s.start+4*(s.steps+1))))faces.push(ids);
      }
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
        let attachment=Infinity;
        for(const p of [0,1,2,3].flatMap(k=>[points[points.length-4+k],points[points.length-4*(strap.steps+1)+k]]))for(const [a,b,c] of faces){
          tri.set(vertices[a],vertices[b],vertices[c]).closestPointToPoint(p,near);
          const d=p.distanceTo(near);if(Number.isFinite(d))attachment=Math.min(attachment,d);
        }
        assert.ok(Number.isFinite(attachment),'missing attachment surface');
        maxAttachment=Math.max(maxAttachment,attachment);
        const key=strap.start;
        if(!lengths.has(key))lengths.set(key,len);
        const ratio=len/lengths.get(key);
        minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);
      }
      if(prev)points.forEach((p,i)=>{const d=p.distanceTo(prev[i]);if(d>maxStep){maxStep=d;worst={act,time:st.time,t:st.t,i};}});
      prev=points;
    }
  }
  console.log({maxStep,minRatio,maxRatio,maxAttachment,worst});
  assert.ok(maxAttachment<=1,'webbing endpoint gap '+maxAttachment+' cm');
  assert.ok(maxStep<=8,'webbing vertex step '+maxStep);
  assert.ok(minRatio>=.9&&maxRatio<=1.1,'webbing length ratios '+minRatio+' '+maxRatio);
});

test('a guarded gear pose settles on the lower outsole without lifting a planted foot',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),root=avatar.root;
  avatar.setGear({shoes:true,pack:true,cap:true});
  avatar.update({x:880,z:425,yaw:Math.PI/2,visible:true,dt:1/60});
  const mesh=root.getObjectByName('outfit-baked'),p=new T.Vector3();
  const soles=mesh.userData.parts.filter(part=>part.name.startsWith('outfit-sneaker-sole-'));
  assert.equal(soles.length,2);
  function bottom(){
    root.updateMatrixWorld(true);
    let y=Infinity;
    for(const part of soles)for(let i=0;i<part.vertexCount;i++){
      y=Math.min(y,mesh.getVertexPosition(part.vertexStart+i,p).applyMatrix4(mesh.matrixWorld).y);
    }
    return y;
  }
  root.position.y+=1.36-bottom();
  avatar.settleShoes(0);
  assert.ok(Math.abs(bottom())<.001);
  root.position.y-=.1;
  avatar.settleShoes(0);
  assert.ok(Math.abs(bottom()+.1)<.001);
});
