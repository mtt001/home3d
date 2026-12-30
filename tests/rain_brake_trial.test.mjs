import test from 'node:test';
import assert from 'node:assert/strict';
test('support ankle on flat ground, walking to a stop', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)}, async()=>{
const root=process.cwd();
const {load}=await import(root+'/tools/motion_fixture.mjs');
const {createJourney}=await import(root+'/docs/world/journey.js');
const st=await import(root+'/docs/world/journey_stairs.js');
const {createJourneyPoseGuard}=await import(root+'/docs/world/journey_pose_guard.js');
const {THREE:T,avatar,feet}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
const soles=feet.map((f,i)=>{const p=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]),inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(f)];
 return Array.from({length:p.vertexCount},(_,j)=>new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,p.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));});
const guard=createJourneyPoseGuard(T,avatar.root);
const q=(a,p)=>a.length?+[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))].toFixed(1):null;
// frames(): yields {x,y,z,yaw,walkDistance,stairAt,floor(x,z,y),walking,warm}
function probe(frames,fps,playback=1,hold=[1,1]){
  avatar.hide();guard.reset();for(let k=0;k<30;k++)avatar.update({visible:true,x:frames[0].x,z:frames[0].z,yaw:frames[0].yaw,dt:1/fps});
  const steps=[];const cur=[null,null];let prev=null,support=null,naive=[],nv=[null,null],t=0;
  for(const [frameIndex,f] of frames.entries()){
    const g=avatar.update({visible:true,x:f.x,z:f.z,yaw:f.yaw,walking:f.walking!==false,walkDistance:f.walkDistance,playback,dt:1/fps,holdLeash:hold,stairAt:f.stairAt??null,stairBackwards:process.env.RAIN_BASE_STAIR?undefined:f.backwards,dogs:[],turnIn:false,stepFacing:false,time:t+=1/fps});
    avatar.root.position.y=f.y;avatar.root.updateMatrixWorld(true);guard.step(0,true,null,false,1/fps);avatar.root.updateMatrixWorld(true);
    if(f.stairAt?.feet)support=(f.stairAt.feet.phase>=.25&&f.stairAt.feet.phase<.75?0:1)^(f.backwards?1:0);else if(g.contact)support=g.contact.side==='left'?0:1;
    const pts=feet.map((b,i)=>soles[i].map(v=>v.clone().applyMatrix4(b.matrixWorld)));
    const ank=feet.map(b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld));const hs=pts.map(a=>a.map(v=>v.y-f.floor(v.x,v.z,f.y)));
    for(const i of [0,1]){
      const on=frameIndex>=fps&&i===support&&Math.min(...hs[i])<=1&&Math.min(...hs[i])>-6&&!f.warm;
      if(on){
        if(cur[i]&&f.stairAt?.feet&&prev?.support!==support){steps.push({net:Math.hypot(cur[i].x,cur[i].z),...cur[i]});cur[i]=null;}cur[i]??={ax:0,az:0,info:f.info,x:0,z:0,path:0,n:0,v:f.v,at:f.at};
        if(prev&&prev.on[i]){const A=ank[i],B=prev.ank[i];cur[i].ax+=A.x-B.x;cur[i].az+=A.z-B.z;
          // the lowest vertex that is down in both frames
          let best=-1,h=1.0001;for(let k=0;k<pts[i].length;k++){const m=Math.max(hs[i][k],prev.hs[i][k]);if(m<h){h=m;best=k;}}
          if(best>=0){const dx=pts[i][best].x-prev.pts[i][best].x,dz=pts[i][best].z-prev.pts[i][best].z;cur[i].x+=dx;cur[i].z+=dz;cur[i].path+=Math.hypot(dx,dz);cur[i].n++;}
        }
      }else if(cur[i]){if(cur[i].n>2)steps.push({net:Math.hypot(cur[i].x,cur[i].z),...cur[i]});cur[i]=null;}
      cur[i]&&(cur[i].on=true);
    }
    // worker's metric
    const low=pts.map(a=>a.reduce((b,v)=>v.y<b.y?v:b)),sn=low[0].y<=low[1].y?0:1;
    for(const i of [0,1]){if(i===sn&&!f.warm){if(!nv[i])nv[i]={s:0};else{const b=pts[i][nv[i].k];nv[i].s+=Math.hypot(b.x-nv[i].p.x,b.z-nv[i].p.z);}nv[i].k=pts[i].indexOf(low[i]);nv[i].p=low[i];}else if(nv[i]){naive.push(nv[i].s);nv[i]=null;}}
    prev={ank,support,pts,hs,on:[0,1].map(i=>!!cur[i])};
  }
  return {steps,naive};
}
const sum=r=>`ANKLE med/p95/max ${q(r.steps.map(s=>Math.hypot(s.ax,s.az)),.5)}/${q(r.steps.map(s=>Math.hypot(s.ax,s.az)),.95)}/${q(r.steps.map(s=>Math.hypot(s.ax,s.az)),1)} `+`steps ${r.steps.length} net med/p95/max ${q(r.steps.map(s=>s.net),.5)}/${q(r.steps.map(s=>s.net),.95)}/${q(r.steps.map(s=>s.net),1)} path med/max ${q(r.steps.map(s=>s.path),.5)}/${q(r.steps.map(s=>s.path),1)} | lowest-vertex med/max ${q(r.naive,.5)}/${q(r.naive,1)}`;
const tread=()=>Object.assign(()=>0,{y:0,solve:true,most:0});
// the worker's own outdoor fixture, my metric
const seed=createJourney({access:"stairs",route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0,leave:{brief:false,gear:true}});const exit=seed.segments.find(s=>s.type==='outdoor-route').points[0];
for(const slope of [0,1])for(const withTreads of [false])for(const leash of [[1,1]]){
 const path=[[0,0,0],[-12,0,0],[-24,0,0],[-36,0,0],[-48,1.5*slope,0],[-60,3*slope,0]].map(([x,y,z])=>[(exit[0]+x*100)/100,(exit[1]+y*100)/100,(exit[2]+z*100)/100]);
 const j=createJourney({access:'lift',route:{p:path.map(p=>[p[0],p[2]]),path3d:path,total:120},crossings:[],toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0,leave:{brief:false,gear:true}});
 const seg=j.segments.find(s=>s.type==='outdoor-route'),fps=60,fr=[];let pv=null,yw=0;const h=(x)=>{const d=(exit[0]-x)/100;return exit[1]+(d>36?(d-36)/8*100*slope:0);};
 for(let i=0;i<seg.duration*fps;i++){const s=j.seek(seg.start+i/fps);const [x,y,z]=s.position;const v=pv?Math.hypot(x-pv[0],z-pv[1])*fps:0;pv=[x,z];const a=Math.atan2(s.direction[0],-s.direction[2]);if(Number.isFinite(a))yw=a;
  const tr=withTreads?Object.assign((a)=>h(a)-y,{y,solve:true,most:0}):null;
  fr.push({x,y,z,yaw:yw,walkDistance:s.walkDistance,walking:s.moving,stairAt:tr,floor:a=>h(a),warm:i<fps,v,at:i/fps});}
 const r=probe(fr,fps,1,leash);
 if(!slope)for(const v of r.steps)assert.ok(Math.hypot(v.ax,v.az)<=6,`ankle slid ${Math.hypot(v.ax,v.az).toFixed(1)} cm`);
 console.log('fixture',slope?'slope':'flat','treads',withTreads,'leash',leash[0],'speeds',Math.min(...fr.map(f=>f.v)).toFixed(0),Math.max(...fr.map(f=>f.v)).toFixed(0),'y',exit[1].toFixed(0),sum(r),'worst',JSON.stringify(r.steps.sort((a,b)=>b.net-a.net).slice(0,3).map(s=>[+s.net.toFixed(1),Math.round(s.v),s.at?.toFixed(1)])));
}

});
