// Calling a dog to him: used by the spoken commands (nl_actions.js, loaded after the first picture) and
// by the play menu (dog_play.js, in the first picture).
export const ids=['狗-1','狗-2'];
// The living room, in plan centimetres.
export const inLiving=p=>p.x>=640&&p.x<=920&&p.y>=75&&p.y<=370;

// With him out of reach (a room behind a door) both spots snap to the same free cell and one dog
// sat inside the other. Give the second dog the nearest free place a body length from the first.
function beside(b,first,second){
  const a=b.playPoint(first),apart=p=>p&&a&&Math.hypot(p.x-a.x,p.y-a.y)>=60;
  let p=b.playPoint(second);
  if(!a||apart(p))return second;
  for(const reach of [70,90,120,160]){
    let best=null,score=Infinity;
    for(let i=0;i<12;i++){
      p=b.playPoint({x:a.x+reach*Math.cos(i*Math.PI/6),y:a.y+reach*Math.sin(i*Math.PI/6)});
      const d=p&&Math.hypot(p.x-second.x,p.y-second.y);
      if(apart(p)&&d<score){best=p;score=d;}
    }
    if(best)return best;
  }
  return second;
}

// A time limit that counts only while the household moves: not through 暫停, nor while the page is away
// (timers there are held back, so one late check counts as a second at most). Returns true once it is up.
export function limit(ms,ctx){
  let left=ms,last=Date.now();
  return ()=>{
    const now=Date.now();
    if(!globalThis.document?.hidden&&ctx.stage?.dataset?.homePaused===undefined)left-=Math.min(1000,now-last);
    last=now;
    return left<0;
  };
}

export function dogCome(step,ctx,ticket){
  const {visible=()=>true}=ctx,dogs=step.dog===2?ids:[ids[step.dog]];
  if(ctx.play?.game?.phase)ctx.play.game.stop();
  const b=ctx.brain(),owner=ctx.fpv.playOwner;
  if(!owner||!b?.playMove||b.guiding||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id)))return ticket.fail('狗狗不在場或正在互動');
  // fpv yaw 0 faces -y, so the spot 55 cm ahead of the owner is at yaw - 90°; two dogs stand side by side.
  const ahead=owner.yaw-Math.PI/2;
  const goals=dogs.map((id,i)=>{
    const side=dogs.length>1?(i?40:-40):0;
    return {x:owner.x+Math.cos(ahead)*55-Math.sin(ahead)*side,y:owner.y+Math.sin(ahead)*55+Math.cos(ahead)*side};
  });
  // Called to be stroked: straight to where he has room to go down beside her.
  if(step.stroke&&goals.length===1)goals[0]=b.petSpot?.(owner,goals[0],66)??goals[0];   // PET_REACH of dog_play.js
  if(goals.length>1&&b.playPoint)goals[1]=beside(b,goals[0],goals[1]);
  // One called while the other already lies on that spot: stop beside her, not inside her.
  const other=goals.length===1&&b.playPoint&&b.poses.find(p=>p.id!==dogs[0]);
  if(other)goals[0]=beside(b,other,goals[0]);
  const jobs=dogs.map((id,i)=>{
    const token={come:true};   // called to him: she stays, also in his way
    return b.playMove(id,goals[i],95,token)?{id,token,sat:null}:null;
  });
  let timer;
  const release=()=>{for(const j of jobs)if(j)b.playEnd(j.sat||j.token);};
  ticket.stop=()=>{clearTimeout(timer);release();};
  const fail=reason=>{ticket.stop();ticket.fail(reason);};
  if(jobs.some(j=>!j))return fail('找不到安全路線，請確認通道');
  const late=limit(30000,ctx);
  function check(){
    if(ticket.state!=='running')return;
    for(const j of jobs){
      if(j.sat)continue;
      if(!b.ownsMove(j.token))return fail('動作被打斷了');
      if(b.poses.find(p=>p.id===j.id).playArrived){
        j.sat=b.playTrick(j.id,'sit');
        if(!j.sat)return fail('動作被打斷了');
      }
    }
    if(jobs.every(j=>j.sat)){
      for(const j of jobs)j.sat.soft=true;
      ticket.stop=()=>{};ticket.done();
      setTimeout(release,9000);
      return;
    }
    if(late())return fail('等待逾時，請清出通道');
    ticket.progress('走向主人');
    timer=setTimeout(check,100);
  }
  // Wait for a frame: pose.playArrived may still describe the previous move.
  ticket.progress('走向主人');
  timer=setTimeout(check,250);
}
