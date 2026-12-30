import test from 'node:test';
import assert from 'node:assert/strict';
test('building stairs support ankle stays within 6 cm', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)}, async()=>{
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
// building stairs through the real journey
const make=()=>createJourney({access:'stairs',route:{p:[[0,0],[8,0],[8,8],[0,0]],total:30},toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0,leave:{brief:false,gear:true}});
const {readFileSync}=await import('node:fs');
const src=readFileSync(root+'/docs/world/journey_player.js','utf8'),i0=src.indexOf('function stairFooting('),i1=src.indexOf('\n  }',i0)+4;
const OWNER=5;let sf;try{const {createStairSteps}=await import(root+'/docs/world/journey_stair_steps.js');sf=new Function('steps','T','stairWays','createStairSteps','return '+src.slice(i0,i1))(st,T,new WeakMap(),createStairSteps);}catch(e){console.log('stairFooting',e.message);}
for(const fps of [60,30])for(const target of [55,95,130,160]){
  const j=make();for(const home of [false,true]){const all=[];const segs=j.segments.filter(s=>s.type==='stairs'&&(s.start>j.segments.find(x=>x.type==='outdoor-route').start)===home);
  const res={steps:[],naive:[]};let vs=[];
  for(const seg of segs){const natural=seg.length/seg.duration,v=target??natural;vs.push(natural);const bt=st.createHeadingSmoother({rate:14}),ot=st.createHeadingSmoother({rate:14});const fr=[],n=Math.floor(seg.length/v*fps);
   for(let i=0;i<=n;i++){const s=j.seek(seg.start+seg.duration*Math.min(.9999,i/n));const [x,y,z]=s.position;if(s.type!=='stairs')continue;
     const hd=bt.step(Math.atan2(s.direction[2],s.direction[0])||0,1/fps,i===0);const oy=ot.step(hd+Math.PI/2,1/fps,i===0,14,OWNER);
     fr.push({x,y,z,yaw:oy,walkDistance:s.walkDistance,walking:s.moving,stairAt:sf(j.segments[s.segment],s.pathT,y,0,0),
      floor:(a,b,yy)=>{const c=[st.shoeSurface(a,b,yy),st.landingFootY(a,b,yy)].filter(h=>h!=null);return c.length?c.reduce((m,h)=>Math.abs(h-yy)<Math.abs(m-yy)?h:m):yy;},warm:i<fps,info:seg.label+' '+(100*i/n).toFixed(0)+'% '+(+sf(seg,s.pathT,y,0,0).feet?.climb)+' len'+seg.length.toFixed(0)});}
   if(fr.length>fps*2){
     for(const backwards of [false,true]){
       const seq=backwards?[...fr].reverse().map(f=>({...f,yaw:f.yaw+Math.PI,backwards:true})):fr.map(f=>({...f,backwards:false}));
       const r=probe(seq,fps);res.steps.push(...r.steps);res.naive.push(...r.naive);
     }
   }}
  console.log('flips',globalThis.FLIPS?.length??0,'maxHorizReach',Math.max(...(globalThis.REACH??[0])).toFixed(1));globalThis.FLIPS=[];globalThis.REACH=[];assert.ok(res.steps.length>0);assert.ok(Math.max(...res.steps.map(s=>Math.hypot(s.ax,s.az)))<=6,'ankle slide exceeds 6 cm');console.log('stairs',home?'up':'down',fps,'speed',target??('natural '+vs.map(v=>v.toFixed(0)).join()),sum(res),'over5:',res.steps.filter(s=>s.net>5).length,'of which climb 0:',res.steps.filter(s=>s.net>5&&/% 0 /.test(s.info)).length);if(target!==130)console.log('   ',res.steps.sort((a,b)=>b.net-a.net).slice(0,6).map(s=>s.net.toFixed(0)+'cm (ankle '+Math.hypot(s.ax,s.az).toFixed(0)+') @'+s.info).join(' | '));}
}


});
