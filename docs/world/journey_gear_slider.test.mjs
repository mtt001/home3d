import test from 'node:test';
import assert from 'node:assert/strict';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// The slider dragged into the middle of putting on or taking off, then playing: the thing never jumps, at the
// hand-over to the worn one either, and his thumb or fingers are on it wherever it moves.
for(const brief of [false,true])test('playing on after a drag into a gear act, short='+brief,{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup('real'),{T,avatar}=C,v=()=>new T.Vector3(),p=v();
  const {createJourney}=await import('./journey.js');
  const S=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true,brief}}).segments;
  const digits={L:[],R:[]};
  avatar.root.traverse(o=>{
    if(!o.isSkinnedMesh||/hike-/.test(o.name)||!o.visible)return;
    const si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight;
    for(let i=0;i<si.count;i++){
      let best=0,name='';for(let k=0;k<4;k++)if(sw.getComponent(i,k)>best){best=sw.getComponent(i,k);name=o.skeleton.bones[si.getComponent(i,k)].name;}
      for(const side of ['L','R'])if(new RegExp('^(Thumb\\d'+side+'|fseg-'+side.toLowerCase()+'-.*|Fingers'+side+'|MiddleHand'+side+')$').test(name))digits[side].push([o,i]);
    }
  });
  for(const side of ['L','R'])digits[side]=digits[side].filter((_,i,all)=>i%Math.ceil(all.length/140)===0);
  for(const fps of [60,120])for(const act of ['packOn','capOn','packOff'])for(const share of [.14,.3,.34,.38,.6]){
    const seg=S.find(s=>s.gear===act),name=act.startsWith('pack')?'pack':'cap',side=name==='pack'?'R':'L';
    let last=null,step=0,gap=0,n=0;
    run(C,{fps,brief,drag:[seg.start+seg.duration*share,seg.start+seg.duration-1/fps],onFrame({s,gear}){
      const item=gear.item(name),worn=item.source.visible,mesh=worn?item.source:item.mesh;mesh.updateWorldMatrix(true,false);
      const points=[];for(let i=0;i<mesh.geometry.attributes.position.count;i+=3)points.push(mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));
      const centre=points.reduce((a,q)=>a.add(q),v()).divideScalar(points.length),moved=last?centre.distanceTo(last):0;
      last=centre;step=Math.max(step,moved*fps/60);
      // Hung up, the pack's straps still settle under a hand that is leaving.
      if(!n++||worn||moved<=.1||act==='packOff'&&s.t>=.84)return;
      let near=Infinity;
      for(const [o,i] of digits[side]){o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);for(const q of points)near=Math.min(near,p.distanceToSquared(q));}
      gap=Math.max(gap,Math.sqrt(near));
    }});
    const where=', '+act+' from '+share+' at '+fps+' fps';
    assert.ok(step<=5,'it jumps '+step.toFixed(1)+' cm in a 60th'+where);
    assert.ok(gap<=2.5,'the hand is '+gap.toFixed(1)+' cm off'+where);
  }
});

// A slow drag: the slider goes on a little every other frame, paused. What is drawn right after a seek is the
// final picture: the frames between two seeks do not move him again.
test('a slow drag at home draws each place once',{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup('real'),{T}=C;
  const {createJourney}=await import('./journey.js');
  const S=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true}}).segments;
  const watched=[['hips',4],['footl',8],['footr',8],['palmr',8],['palml',8]].map(([name,most])=>[name,C.bone(name),most]);
  for(const seg of S.filter(s=>s.gear||s.act==='take'||s.act==='keys'))for(const share of [.1,.5,.8]){
    const from=seg.start+seg.duration*share;
    let last=null;
    run(C,{drag:[from,from+.18],slide:{every:4,step:.03},onFrame({f,s}){
      const now=watched.map(([,bone])=>bone.getWorldPosition(new T.Vector3()));
      // The frames that follow a seek.
      if(f%4)now.forEach((p,i)=>assert.ok(p.distanceTo(last[i])<=watched[i][2],
        watched[i][0]+' moves '+p.distanceTo(last[i]).toFixed(1)+' cm after the seek to '+s.time.toFixed(2)+' ('+(seg.gear??seg.act)+')'));
      last=now;
    }});
  }
});
