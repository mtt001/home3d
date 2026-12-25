// 一起看窗外: while he stands at the living-room window (window_lean.js), 瑪吉 and 莎拉 come and sit at
// his feet looking out with him; now and then he bends to one and strokes her. The sill is 90 cm high,
// far above what either dog can reach on hind legs, so they sit.
const IDS=['狗-1','狗-2'];
// Either side of the lean spot (along 150), close to the wall. `from` leads past the two sides of the
// armchair moved aside for the window; the grid still has that corner as furniture.
export const PLACES=[{id:'狗-1',along:119,inset:52,from:{along:76,inset:82}},{id:'狗-2',along:179,inset:52,from:{along:177,inset:82}}];
export const STROKE={every:7,time:4};
// From over the table. The two chairs are left out of this shot (window_lean.js): their backs would hide both dogs.
export const CAMERA={along:45,inset:200,height:140,target:{along:152,inset:20,height:88}};
export const OUT_OF_SHOT=['客廳-1','客廳-3'];
const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

/** g: windowGeometry. brain(): the dog brain. groups: id → dog rig. */
export function createWindowTogether({T,g,brain,groups,cx,cy}){
  const dogs=[],leaving=[],waiting=[],waking=[];
  let clock=0,next=3,turn=0,stroke=null,on=false;
  const top=new T.Vector3(),target=new T.Vector3(),box=new T.Box3();
  const hand={side:'R',target,weight:0,style:'rest'};
  const spot=p=>g.plan(p.along,p.inset);
  const outward=Math.atan2(-g.ny,-g.nx);
  function stage(){
    const b=brain();if(!b)return;
    for(const [id,along] of [['狗-1',-50],['狗-2',330]]){
      if(b.isSofaRequested?.(id))continue;
      const at=b.playPoint(spot({along,inset:185})),token={soft:true};
      if(at&&b.playMove(id,at,85,token))waiting.push({id,token});
    }
  }
  function ready(){const b=brain();return waiting.every(({id,token})=>!b?.ownsMove(token)||b.poses.some(p=>p.id===id&&p.playArrived&&p.speed<1));}
  function clearWaiting(){const b=brain();for(const {token} of waiting.splice(0))b?.playEnd(token);}
  function begin({newYearGather=false}={}){
    const b=brain();if(!b)return false;
    clearWaiting();end(true);on=true;clock=0;next=3;turn=0;stroke=null;
    for(const place of PLACES){
      if(b.isSofaRequested?.(place.id)){
        if(newYearGather&&b.wakeForGather?.(place.id))waking.push(place);
        continue;
      }
      const token={soft:true},entry=b.playPoint(spot({along:place.from.along,inset:150}));
      if(send(b,place,entry,token))dogs.push({place,token,entry,sat:false});
    }
    return dogs.length>0||waking.length>0;
  }
  // Reach the corridor on the clearance grid before taking the last steps to the sill.
  const send=(b,place,entry,token)=>!!entry&&b.playEnter(place.id,entry,[spot(place.from),spot(place)],85,token);
  // Back to open floor on their own feet; `now` hands them straight back to the brain.
  function end(now=false){
    clearWaiting();waking.length=0;const b=brain();on=false;stroke=null;
    for(const d of dogs.splice(0)){
      if(!b?.ownsMove(d.token))continue;
      // A dog still on its way there is on the grid and can simply be let go.
      const at=b.poses.find(x=>x.id===d.place.id),inCorner=g.local(at).inset<130;
      if(!now&&inCorner&&b.playGo(d.place.id,null,[spot(d.place.from),d.entry],80,d.token))leaving.push({d,age:0});
      else{if(inCorner)b.playCarry(d.token,d.entry);b.playEnd(d.token);}
    }
    if(now)for(const {d} of leaving.splice(0))if(b?.ownsMove(d.token)){b.playCarry(d.token,d.entry);b.playEnd(d.token);}
  }
  function tick(dt){
    const b=brain();
    for(let i=leaving.length-1;i>=0;i--){
      const l=leaving[i];l.age+=dt;
      const p=b?.poses.find(x=>x.id===l.d.place.id);
      if(!b?.ownsMove(l.d.token))leaving.splice(i,1);
      else if(p.playArrived&&l.age>.3||l.age>8){b.playCarry(l.d.token,l.d.entry);b.playEnd(l.d.token);leaving.splice(i,1);}
    }
  }
  function headTop(id){
    const rig=groups.get(id),head=rig?.getObjectByName('sculpt-head')||rig?.getObjectByName('head');
    if(!rig)return false;
    rig.updateWorldMatrix(true,true);
    if(head){box.setFromObject(head);box.getCenter(top);top.y=box.max.y-3;}
    else top.set(rig.position.x,rig.position.y+44,rig.position.z);
    return true;
  }
  /**
   * s: the window sequence's snapshot. `gesture` is the owner's (his hands on the sill); while he strokes,
   * it is changed in place. standing: where he is, plan cm.
   */
  function update(dt,s,gesture,standing,{standOnly=false}={}){
    const b=brain();gesture.bend=0;gesture.look=undefined;
    if(!on||!b)return;
    clock+=dt;
    for(let i=waking.length-1;i>=0;i--){
      const place=waking[i];
      if(b.isPlaying(place.id)){waking.splice(i,1);continue;}
      if(b.isSofaRequested?.(place.id))continue;
      const token={soft:true},entry=b.playPoint(spot({along:place.from.along,inset:150}));
      if(entry&&b.playGo(place.id,entry,[spot(place.from),spot(place)],85,token)){
        dogs.push({place,entry,token,sat:false});waking.splice(i,1);
      }
    }
    for(const d of dogs){
      // Resume after a game releases the dogs, unless a newer sofa request owns them.
      if(!d.sat&&clock<2.5&&!b.ownsMove(d.token)&&!b.isPlaying(d.place.id)&&!b.isSofaRequested?.(d.place.id))
        send(b,d.place,d.entry,d.token={soft:true});
      if(d.sat||!b.ownsMove(d.token))continue;
      const p=b.poses.find(x=>x.id===d.place.id),to=spot(d.place);
      if(p.playArrived&&Math.hypot(p.x-to.x,p.y-to.y)<12){d.sat=true;b.playPose(d.token,{state:'sit',heading:outward});}
    }
    if(standOnly){
      stroke=null;
      // Look out past the window rather than down at the nearby dogs.
      gesture.look=g.plan(150,-1000);
      return;
    }
    if(s.phase!=='look'){stroke=null;return;}
    const ready=dogs.filter(d=>d.sat&&b.ownsMove(d.token));
    if(!stroke&&ready.length&&clock>=next){stroke={d:ready[turn++%ready.length],age:0};}
    if(!stroke)return;
    stroke.age+=dt;
    const {d,age}=stroke,id=d.place.id;
    if(age>=STROKE.time||!b.ownsMove(d.token)||!headTop(id)){stroke=null;next=clock+STROKE.every;return;}
    const w=ramp(age/1.1)*ramp((STROKE.time-age)/.9);
    const p=b.poses.find(x=>x.id===id);
    // Facing out of the window, the dog further along the wall than he is may be on either hand.
    const rx=Math.cos(Math.atan2(-g.nx,g.ny)),ry=Math.sin(Math.atan2(-g.nx,g.ny));
    hand.side=(p.x-standing.x)*rx+(p.y-standing.y)*ry>0?'R':'L';
    target.copy(top);
    // Short strokes from between her ears back towards her neck.
    const along=3*Math.sin(age*4.2);
    target.x+=g.nx*along;target.z+=g.ny*along;
    hand.weight=w;
    gesture.reaches.length=0;gesture.reaches.push(hand);
    gesture.bend=w;gesture.lean=0;gesture.look={x:p.x,y:p.y};
    b.playGreet?.(id,{x:standing.x,y:standing.y,height:150});
  }
  return {stage,ready,begin,end,tick,update,
    get stroking(){return stroke?.d.place.id||null;},get count(){return dogs.length;},get leaving(){return leaving.length;},
    contact:()=>stroke?{id:stroke.d.place.id,target,side:hand.side}:null};
}
