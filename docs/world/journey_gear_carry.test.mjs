import test from 'node:test';
import assert from 'node:assert/strict';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// While the pack or the cap is moving off the body, his thumb or fingers are on it: on every frame, going out and
// coming home, at any frame rate and with either figure. And the hand keeps a person's pace while doing it.
for(const figure of ['real','b'])test('the hand stays on what it moves, figure '+figure,{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(figure),{T,avatar}=C,v=()=>new T.Vector3(),p=v();
  const digits={L:[],R:[]};
  avatar.root.traverse(o=>{
    if(!o.isSkinnedMesh||/hike-/.test(o.name)||!o.visible)return;
    const si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight;
    for(let i=0;i<si.count;i++){
      let best=0,name='';for(let k=0;k<4;k++)if(sw.getComponent(i,k)>best){best=sw.getComponent(i,k);name=o.skeleton.bones[si.getComponent(i,k)].name;}
      for(const side of ['L','R'])if(new RegExp('^(Thumb\\d'+side+'|fseg-'+side.toLowerCase()+'-.*|Fingers'+side+'|MiddleHand'+side+')$').test(name))digits[side].push([o,i]);
    }
  });
  // Every few vertices of each hand are enough: a fingertip has dozens.
  for(const side of ['L','R'])digits[side]=digits[side].filter((_,i,all)=>i%Math.ceil(all.length/140)===0);
  const palm=C.bone('palmr');
  for(const fps of [60,30,120])for(const brief of [false,true]){
    const far={},moved={};let pace=0,paceAt='',jump=0,jumpAt='';
    for(const span of ['out','back']){
      let last=null,lastHand=null;
      run(C,{fps,brief,span,onFrame({seg,s,gear}){
        const act=seg.gear;
        if(!act){last=lastHand=null;return;}
        const name=act.startsWith('pack')?'pack':'cap',side=name==='pack'?'R':'L',item=gear.item(name);
        const worn=item.source.visible,mesh=worn?item.source:item.mesh;mesh.updateWorldMatrix(true,false);
        const points=[];for(let i=0;i<mesh.geometry.attributes.position.count;i+=2)points.push(mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));
        const centre=points.reduce((a,q)=>a.add(q),v()).divideScalar(points.length);
        const step=last?.act===act?centre.distanceTo(last.centre)*fps/60:0;last={act,centre};
        const hand=palm.getWorldPosition(v()).applyMatrix4(avatar.root.matrixWorld.clone().invert());
        if(lastHand&&name==='pack'){const d=hand.distanceTo(lastHand)*fps/60;if(d>pace){pace=d;paceAt=act+' '+s.t.toFixed(3);}}
        lastHand=hand;
        if(name==='pack'&&step>jump){jump=step;jumpAt=act+' '+s.t.toFixed(3);}
        if(worn||step<=.1)return;
        moved[act]=(moved[act]??0)+1;
        let gap=Infinity;
        for(const [o,i] of digits[side]){o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);for(const q of points)gap=Math.min(gap,p.distanceToSquared(q));}
        gap=Math.sqrt(gap);
        if(!far[act]||gap>far[act][0])far[act]=[gap,s.t];
      }});
    }
    const where=', '+(brief?'short ':'full ')+fps+' fps';
    assert.equal(Object.keys(moved).length,4,'all four acts seen'+where);
    for(const [act,[gap,t]] of Object.entries(far))assert.ok(gap<=2.5,act+' '+t.toFixed(3)+': the hand is '+gap.toFixed(1)+' cm off'+where);
    assert.ok(pace<=2.5,'hand '+pace.toFixed(2)+' cm in a 60th, '+paceAt+where);
    // Carried along, or lagging, the pack never jumps to catch the hand up.
    assert.ok(jump<=5,'the pack jumps '+jump.toFixed(1)+' cm in a 60th, '+jumpAt+where);
  }
});
