import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';

const DT=1/60, modulePath=process.env.HOME3D_THREE_MODULE;
for(const mode of ['both','guide','guide-second','original','original-second','live'])test('sleep recall '+mode+' at 60 Hz with real rigs',{skip:!modulePath},async()=>{
  const T=await import(pathToFileURL(modulePath).href),{makeDogRig}=await import('./dog_rig.js');
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture),room={hour:14};b.setLivingRoom(room);
  for(let i=0;i<9600&&!b.poses.every(p=>p.sofa==='sleep');i++)b.update(.05);
  assert.ok(b.poses.every(p=>p.sofa==='sleep'));
  const dogs=m.furniture.filter(f=>f.category==='dog'),rigs=dogs.map(d=>makeDogRig(T,d));
  const pads=rigs.map(r=>['front-near','front-far','rear-near','rear-far'].map(n=>r.root.getObjectByName(n+'-hip')));
  const attachments=pads.map(legs=>legs.map(hip=>hip.position.clone()));
  const soleY=root=>{
    let low=Infinity;
    root.traverse(m=>{
      if(!m.isMesh||!m.layers.mask)return;
      const a=m.geometry.attributes.position,e=m.matrixWorld.elements;
      for(let k=0;k<a.count;k++)low=Math.min(low,a.getX(k)*e[1]+a.getY(k)*e[5]+a.getZ(k)*e[9]+e[13]);
    });
    return low;
  };
  const replay=[],prev=[],priorHeading=[],priorPhase=[],lengths=[],worst={},centers=[],initialCenters=[],initialBodies=[],firstBody=[],firstCenter=[],measure={ground:[],paw:0,body:0,torso:0,center:0,reach:0,seconds:[],exits:[],
    translationFloor:b.poses.map(p=>Math.hypot(p.x-p.surface.x,p.y-p.surface.y)/180)};
  let frame=-60;
  function feed(ps){
    frame++;
    ps.forEach((p,i)=>{
      if(p.sofa==='downhill'&&p.surface&&!measure.exits[i])measure.exits[i]=[p.surface.x,p.surface.y];
      const c=[p.x,p.y,p.elevation||0];
      if(frame===0)initialCenters[i]=c.slice();
      if(frame>0&&initialCenters[i]&&Math.hypot(...c.map((v,j)=>v-initialCenters[i][j]))>.1&&firstCenter[i]===undefined)firstCenter[i]=frame;
      if(centers[i]){
        const delta=Math.hypot(...c.map((v,j)=>v-centers[i][j]));
        measure.center=Math.max(measure.center,delta);
      }
      centers[i]=c;
      const r=rigs[i];r.root.position.y=p.elevation||0;r.update(DT,p);r.root.updateMatrixWorld(true);
      if(p.calledDrop)for(const [j,hip] of pads[i].entries())
        assert.ok(hip.position.distanceTo(attachments[i][j])<=8.5+1e-6,'detached hip '+i+'/'+j);
      if(frame===0&&p.sofa==='sleep')assert.ok(Math.abs(soleY(r.root)-(p.elevation||0))<=1.5,'sleep contact');
      if(frame>0&&priorPhase[i]==='downhill'&&!p.sofa){
        measure.ground[i]=soleY(r.root)-(p.elevation||0);
        assert.ok(Math.abs(measure.ground[i])<=1.5,'landing contact '+JSON.stringify(measure.ground));
      }
      const body=r.root.getObjectByName('body'),h=dogs[i].h,w=dogs[i].w;
      const points=[body.localToWorld(new T.Vector3(0,h*.52,0)),
        ...[-.3,.3].map(x=>body.localToWorld(new T.Vector3(x*h,h*.52,0))),
        ...pads[i].map((hip,j)=>new T.Vector3(w*(j<2?.045:-.023),-h*.401,0).applyMatrix4(hip.matrixWorld))];
      if(frame===0)initialBodies[i]=points[0].clone();
      if(frame>0&&initialBodies[i]&&points[0].distanceTo(initialBodies[i])>.1&&firstBody[i]===undefined)firstBody[i]=frame;
      if(process.env.HOME3D_RECALL_REPLAY_DIR&&frame>0)replay.push({
        frame,dog:i,phase:p.sofa||'floor',heading:p.heading,center:c,
        points:points.map(v=>v.toArray()),delta:prev[i]&&points.map((v,j)=>v.distanceTo(prev[i][j]))
      });
      measure.reach=Math.max(measure.reach,...points.slice(3).map(v=>Math.hypot(v.x-p.x,v.z-p.y)));
      if(prev[i])points.forEach((p,j)=>{
        const delta=p.distanceTo(prev[i][j]),key=j===0?'body':j<3?'torso':'paw';
        if(frame>0&&j===0&&delta>.1&&firstBody[i]===undefined)firstBody[i]=frame;
        if(delta>measure[key]){
          measure[key]=delta;
          worst[key]={frame,dog:i,point:j,phase:ps[i].sofa||'floor',
            heading:ps[i].heading,previousHeading:priorHeading[i]};
        }
        if(frame>0&&(ps[i].sofa==='downhill'||priorPhase[i]==='downhill')){
          lengths[i]??=points.map(()=>0);lengths[i][j]+=delta;
        }
      });
      prev[i]=points;
      priorHeading[i]=p.heading;
      priorPhase[i]=p.sofa;
    });
  }
  for(let i=0;i<60;i++)feed(b.poses);
  if(mode==='both')assert.ok(createDogPlay().start(b,{x:840,y:340,yaw:0},'call'));
  if(mode.startsWith('guide')){
    const p=b.poses[mode.endsWith('second')?1:0];assert.ok(b.setGuideRoute(p.id,[{x:p.x,y:p.y},{x:780,y:240}],60));
  }
  if(mode.startsWith('original'))assert.ok(b.setGuideRoute(b.poses[mode.endsWith('second')?1:0].id,[{x:780,y:180},{x:780,y:240}],60));
  if(mode==='live')room.busy=true;
  const requested=mode.endsWith('second')?[1]:mode.startsWith('guide')||mode.startsWith('original')?[0]:[0,1];
  for(let i=0;i<105;i++){
    const ps=b.update(DT);feed(ps);
    if(mode==='live'&&i===0)for(const p of ps)b.setChaseTarget(p.id,{x:300,y:300});
    for(const j of requested)if(measure.seconds[j]===undefined&&!ps[j].sofa)measure.seconds[j]=(i+1)*DT;
  }
  console.log(mode,JSON.stringify({...measure,worst,firstBody,firstCenter,
    pointPathLowerBoundSeconds:lengths.map(a=>Math.max(...a)/180)}));
  if(process.env.HOME3D_RECALL_REPLAY_DIR){
    writeFileSync(join(process.env.HOME3D_RECALL_REPLAY_DIR,mode+'.jsonl'),replay.map(r=>JSON.stringify(r)).join('\n')+'\n');
    writeFileSync(join(process.env.HOME3D_RECALL_REPLAY_DIR,mode+'-summary.json'),
      JSON.stringify({...measure,worst,pointPathLowerBoundSeconds:lengths.map(a=>Math.max(...a)/180)},null,2));
  }
  for(const i of requested){
    assert.ok(firstBody[i]>=1&&firstBody[i]<=2,'body response dog '+i+' '+JSON.stringify(firstBody));
    assert.ok(firstCenter[i]>=1&&firstCenter[i]<=2,'center response dog '+i+' '+JSON.stringify(firstCenter));
    assert.ok(measure.seconds[i]>0&&measure.seconds[i]<=1,'landing dog '+i+' '+JSON.stringify(measure.seconds));
  }
  assert.ok(measure.reach<=35,'anatomical reach '+JSON.stringify(measure));
  for(const key of ['center','paw','body','torso'])assert.ok(measure[key]<=3,key+' '+JSON.stringify(measure));
});
