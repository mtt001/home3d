import {runHomeJumps} from './home_jumps.mjs';

// One episode per fresh page. Open-ended activities are stopped through FPV
// after the observation interval. Finite chores run to their own completion.
export async function auditHomeCase(D,spec) {
  let sent=false, sentAt=0, seen=false, ended=false, capped=false, stopAt=null, lastScene='',lastPhase='',events=[];
  let launched=!spec.prewalk,launchAt=0;
  const first=spec.firstScenes||[],second=spec.secondScenes||[],voice=[],dogs={},moves=new Set();
  {
    const result=await runHomeJumps(D,{commands:spec.prewalk?[]:spec.commands,frames:spec.frames??6000,
      onFrame:({i,cur,next,send})=>{
        if(!launched){
          if(i===0&&!D.fpv.walkOwner(spec.prewalk))throw Error('No path to the open floor');
          if(i>10&&!D.fpv.walkPath){send(spec.commands[0]);launched=true;launchAt=i;}
          return;
        }
        if(spec.progress&&i&&i%600===0)
          fetch('/__data',{method:'POST',body:JSON.stringify({partial:true,frame:i,t:cur.t,scene:cur.scene})});
        if(i===20||sent&&i===sentAt+20||spec.prewalk&&i===launchAt+20){
          const hud=document.querySelector('.voice-hud');
          voice.push({frame:i,mode:hud?.dataset.mode,text:hud?.querySelector('b')?.textContent});
        }
        if(spec.exercise&&i===2)D.fpv.chooseExercise(spec.exercise);
        if(D.fpv.workoutState?.move)moves.add(D.fpv.workoutState.move);
        for(const p of D.brain?.()?.poses||[]){
          const d=dogs[p.id]??={x:p.x,y:p.y,distance:0,states:[]};
          d.distance=Math.max(d.distance,Math.hypot(p.x-d.x,p.y-d.y));
          if(!d.states.includes(p.state))d.states.push(p.state);
        }
        const scenes=sent?second:first,match=scenes.includes(cur.activity)||scenes.includes(cur.scene);
        if(cur.scene!==lastScene||cur.phase!==lastPhase){
          events.push({frame:i,scene:cur.scene,activity:cur.activity,phase:cur.phase});
          lastScene=cur.scene;lastPhase=cur.phase;
        }
        if(match)seen=true;
        if(spec.commands.length>1&&!sent){
          const trigger=first.length?
            first.includes(cur.activity)&&cur.t>=(spec.triggerSeconds??2)||
              i>300&&cur.scene==='-'&&!globalThis.__jumpTicket:
            i>=(spec.switchFrame??180);
          if(trigger){sent=true;sentAt=i;seen=false;next();events.push({frame:i,command:spec.commands[1]});}
          return;
        }
        if(sent&&spec.maxAfterFrames&&i-sentAt>=spec.maxAfterFrames&&stopAt===null){
          D.fpv.stopOwner();stopAt=i;
        }
        const controlled=spec.stopSeconds!=null&&match&&cur.t>=spec.stopSeconds;
        if(controlled&&stopAt===null){D.fpv.stopOwner();stopAt=i;}
        if(stopAt!==null){if(i-stopAt>=(spec.settleFrames??90))ended=true;return;}
        if(scenes.length){
          if(seen&&!match&&!ended){stopAt=i;return;}
          if(globalThis.__jumpTicket&&['fail','cancel'].includes(globalThis.__jumpTicket.state)&&!seen){stopAt=i;}
          if(!seen&&i>900&&cur.scene==='-')stopAt=i;
          if(!seen&&i-(sent?sentAt:0)>(spec.capFrames??1800)){capped=true;stopAt=i;}
        }else if(spec.stopFrame&&i>=spec.stopFrame&&stopAt===null){
          if(spec.endAction==='crouch')document.querySelector('.fpv-events .posture')?.click();
          else D.fpv.stopOwner();
          stopAt=i;
        }else if(!spec.stopFrame&&i-launchAt>=(spec.capFrames??1800)&&stopAt===null){
          capped=true;globalThis.__jumpTicket?.cancel?.();stopAt=i;
        }else if(!spec.stopFrame&&globalThis.__jumpTicket&&
          ['done','fail','cancel'].includes(globalThis.__jumpTicket.state)&&i>60&&stopAt===null){
          stopAt=i;
        }else if(!scenes.length&&!globalThis.__jumpTicket&&i>240&&stopAt===null){
          stopAt=i;
        }
      },stop:()=>ended});
    return {...result,finished:true,seen,ended,capped,sent:spec.commands.length===1||sent,
      ticket:globalThis.__jumpTicket&&{state:globalThis.__jumpTicket.state,detail:globalThis.__jumpTicket.detail},
      events,voice,launchAt,moves:[...moves],dogs:Object.fromEntries(Object.entries(dogs).map(([id,d])=>[id,
        {distance:+d.distance.toFixed(2),states:d.states}]))};
  }
}
