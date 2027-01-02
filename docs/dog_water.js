// 狗狗換水: he squats, takes the dogs' water bowl in both hands, pours the old water into the kitchen sink,
// rinses and fills it at the tap, carries it back level and sets it down; a dog then drinks. At night the dogs
// sleep on and he just does it. Loaded late by dog_care.js. No tap sound exists here, so there is none.
import {findMapPath} from './fpv_map_path.js';
import {createNav} from './fpv_nav.js';
import {createArmContinuity} from './arm_continuity.js';
import {quietHour} from './dog_bath.js';
import {kitchenSink} from './kitchen_static.js';

// Plan cm. The bowl stands on the floor just east of the feeding place, clear of the cart and chair; he squats east of it.
export const WATER={
  bowl:{x:552,y:470}, stand:{x:592,y:470,yaw:-Math.PI/2},
  // Where the bowl is from him while held: to his right, height of the rim, ahead (cm). `above`: over the sink's rim.
  carry:{r:0,h:100,f:32}, over:{r:0,above:13,f:71},
  floorView:{eye:{x:618,y:130,z:338},aim:{x:568,y:40,z:468}},
  // From the far side of him once he stands: his head, the bowl and the drinking dog.
  standView:{eye:{x:641,y:165,z:307},aim:{x:576,y:88,z:462}},
  // At the sink, in the sink's own frame (x along the counter, z to the wall): from his side.
  sinkView:{eye:[-86,152,-24],aim:[0,118,-24]},
  // How far in front of the cabinet he stands.
  back:35,
  // Extra size of the gate for his way past it (his stride and arms reach past the walker's circle).
  room:12
};
/** The drawn sink where `item` (廚房-8) now is: where he stands, the tap's mouth, the basin, the side view. Plan cm. */
export function sinkSite(T,item){
  const g=kitchenSink(T,item.w,item.d,item.h,false),{spout,basin}=g.userData,a=item.angle||0;
  g.position.set(item.x,0,item.y);g.rotation.y=-a;g.updateMatrixWorld(true);
  const at=(x,y,z)=>g.localToWorld(new T.Vector3(x,y,z));
  const stand=at(-1.5,0,-item.d/2-WATER.back),{eye,aim}=WATER.sinkView;
    return {group:g,stand:{x:stand.x,y:stand.z,yaw:Math.PI+a},spout:at(...spout),rim:basin.rim,floor:basin.floor,
    basin,view:{eye:at(...eye),aim:at(...aim)}};
}
export const BOWL={w:23,d:15,h:6};
const TUNE={gx:1.8,gy:-2,gz:2,fy:-.5,fz:-.9,grip:.16};
const NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ramp=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const TILT=75*Math.PI/180,tip=u=>ramp(u/.4)*ramp((1-u)/.3);

/** The rectangular enamel bowl of the feeding place (index.html), open, as a third one. Origin: rim top. */
export function createBowl(T){
  const group=new T.Group();group.name='dog-water-bowl';group.userData.excludeFromAR=true;
  const enamel=new T.MeshStandardMaterial({color:'#f8f8f5',roughness:.4,transparent:true});
  const blue=new T.MeshStandardMaterial({color:'#7cbedd',roughness:.2,transparent:true});
  const add=(w,h,d,x,y,z,m=enamel)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.raycast=()=>{};group.add(o);return o;};
  const {w,d,h}=BOWL;
  add(w-1,1,d-1,0,.5-h,0);
  for(const s of [-1,1]){add(1.6,h,d,s*(w/2-.8),-h/2,0);add(w-3.2,h,1.6,0,-h/2,s*(d/2-.8));}
  const water=add(w-3.4,.4,d-3.4,0,-2,0,blue);water.name='dog-water';water.castShadow=false;
  return {group,water,materials:[enamel,blue]};
}

// A water-carrying owner has priority over a dog's next walking step.
export function entersWaterOwner(from,to,owner){
  const before=(from.x-owner.x)**2+(from.y-owner.y)**2;
  const after=(to.x-owner.x)**2+(to.y-owner.y)**2;
  return after<24**2&&after<before;
}

// Stopped at his legs while he fetches the water. She edges round him, or takes
// another way; with neither, a stroll is given up, and an errand goes on after a
// moment, or he and she would wait for each other for good.
export function meetHim(a,p,step,owner,rate,dt,{nav,CELL,findPath,clearFloor,release}){
  const far=Math.hypot(p.x-a.item.x,p.y-a.item.y);
  if(!entersWaterOwner(a.item,{x:a.item.x+(p.x-a.item.x)*step/far,y:a.item.y+(p.y-a.item.y)*step/far},owner))return '';
  const ox=a.item.x-owner.x,oy=a.item.y-owner.y,r=Math.hypot(ox,oy)||1,side=(ox*(p.y-a.item.y)-oy*(p.x-a.item.x))>=0?1:-1;
  if(!(a.clock-a.atHimAt<.5))a.atHimFor=0;
  a.atHimAt=a.clock;a.atHimFor+=dt;
  if(a.atHimFor>1.5){
    if(a.play||a.chase||a.reserved||a.nextAction==='eat')return '';
    if(a.life)release(a);
    a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;a.state='idle';a.until=a.clock+3+a.index;a.speedTarget=0;
    return 'wait';
  }
  if(!(a.clock<a.roundHimAt)&&!a.goal?.entry){
    a.roundHimAt=a.clock+.5;
    const keepOut=new Set();
    for(const id of nav.cells)if(Math.hypot(nav.minX+id%nav.cols*CELL-owner.x,nav.minY+Math.floor(id/nav.cols)*CELL-owner.y)<28)keepOut.add(id);
    const way=findPath(a.item,a.path[a.path.length-1],keepOut,true);
    if(way.length){a.path=way;a.pathIndex=0;return 'wait';}
  }
  // Along the edge of his circle, nose first.
  const h=Math.atan2(ox*side,-oy*side),k=step/r,c=Math.cos(k*side),n=Math.sin(k*side),out=Math.max(r,Math.min(24,r+step))/r;   // never thrown out in one frame
  const x=owner.x+(ox*c-oy*n)*out,y=owner.y+(ox*n+oy*c)*out;
  // From inside it any step out will do; on it, only one that brings her nearer.
  if(r>=23.9&&Math.hypot(x-p.x,y-p.y)>=far-step*.2||!clearFloor(x,y))return 'wait';
  const turn=wrap(h-(a.item.angle||0));
  a.item.angle=wrap((a.item.angle||0)+clamp(turn,-rate*dt,rate*dt));
  if(Math.abs(turn)>.8)return 'wait';
  a.item.x=x;a.item.y=y;a.atHimFor=Math.max(0,a.atHimFor-2*dt);
  return 'round';
}

export function waterDogAhead(d,pos,dx,dy){
  const x=d.x-pos.x,y=d.y-pos.y,along=x*dx+y*dy;
  return along>0&&along<38&&Math.abs(x*dy-y*dx)<20;
}

/**
 * ctx: T, fpv, brain(), M, items(), cx, cy, scene, hour(), stopPlay().
 * start(ticket) returns '' or why not; cancel() puts the bowl back and empties his hands.
 */
export function createWater(ctx){
  const {T,fpv,cx,cy}=ctx,bowl=createBowl(T);
  const stream=new T.Mesh(new T.CylinderGeometry(.7,.7,1,8),new T.MeshBasicMaterial({color:'#a9d8ee',transparent:true,opacity:.75}));
  stream.name='dog-water-stream';stream.visible=false;stream.raycast=()=>{};
  ctx.scene.add(bowl.group,stream);
  const floorAt=new T.Vector3(WATER.bowl.x-cx,BOWL.h,WATER.bowl.y-cy);
  const floorQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-WATER.stand.yaw);
  bowl.group.position.copy(floorAt);bowl.group.quaternion.copy(floorQ);
  const held=new T.Vector3(),turned=new T.Quaternion(),tipQ=new T.Quaternion(),X=new T.Vector3(1,0,0);
  const at=new T.Vector3(),fingers=new T.Vector3(),face=new T.Vector3(),hand=new T.Quaternion(),palm=new T.Vector3(0,.2,-.075);
  const gazeAt=new T.Vector3(),lip=new T.Vector3();
  const reach={weight:0,hand,contact:palm,palmWeight:0,elbowOut:.2};
  const v={low:0,hands:0,hold:0,lean:0,reach:0,tilt:0,level:.45,run:false,opacity:1};
  const gesture={phase:'',age:0,bend:0,weight:0,hand:0,target:null,normal:null,reaches:[],look:{x:WATER.bowl.x,y:WATER.bowl.y},
    carrying:false,low:0,view:null,gazeTarget:undefined,sill:null};
  const pos={x:0,y:0,yaw:0},actor={position:pos,walking:false,gesture},freed={gesture};
  let armRoot=null,limit=null;
  gesture.smoothArms=(dt,walking)=>{
    const root=fpv.avatarRoot;if(!root)return;
    if(root!==armRoot){armRoot=root;limit=createArmContinuity(root);}
    return limit(dt,walking);
  };
  // The bowl, from the floor place to his hands, and the water with it.
  function place(root){
    const h=ramp(v.hold),a=WATER.carry,b=WATER.over,k=ramp(v.reach),over=(site?.rim??a.h)+b.above;
    bowl.group.position.copy(floorAt);bowl.group.quaternion.copy(floorQ);
    if(h>0&&root){
      held.set(a.r+(b.r-a.r)*k,0,-(a.f+(b.f-a.f)*k)).applyQuaternion(root.quaternion).add(root.position);
      held.y=a.h+(over-a.h)*k;
      bowl.group.position.lerp(held,h);
      bowl.group.quaternion.slerp(turned.copy(root.quaternion),h);
    }
    if(v.tilt)bowl.group.quaternion.multiply(tipQ.setFromAxisAngle(X,-v.tilt));
    bowl.group.updateMatrixWorld(true);
    water();
  }
  function water(){
    const w=bowl.water;
    w.visible=v.level>.02;w.position.y=-BOWL.h+1.2+3.3*v.level;
    // Tipped, what is left lies along the low side.
    w.rotation.x=v.tilt*.9;w.scale.z=1-.5*v.tilt/TILT;
    bowl.materials[0].opacity=v.opacity;bowl.materials[1].opacity=.85*v.opacity;
    const pouring=v.tilt>.6&&v.level>.02;
    stream.visible=v.run||pouring;
    if(!stream.visible)return;
    let top,bottom;
    if(pouring){bowl.group.localToWorld(lip.set(0,0,-BOWL.d/2));stream.position.x=lip.x;stream.position.z=lip.z;top=lip.y;bottom=site.floor;}
    else{
      const s=site.spout;stream.position.x=s.x-cx;stream.position.z=s.z-cy;top=s.y;
      // Into the bowl while it is under the mouth, else down to the basin.
      bottom=Math.hypot(bowl.group.position.x-stream.position.x,bowl.group.position.z-stream.position.z)<BOWL.d/2?
        bowl.group.position.y-BOWL.h+1.5+3*v.level:site.floor;
    }
    stream.position.y=(top+bottom)/2;stream.scale.y=top-bottom;
  }
  // owner_play.js's own-pose hook (window_sill.js): the bowl first, then both palms on its end walls.
  gesture.sill={pose(rig){
    const root=fpv.avatarRoot;
    rig.pitch(rig.parts.abdomen,-.62*v.lean);rig.pitch(rig.parts.torso,-.3*v.lean);rig.pitch(rig.neck,.25*v.lean);
    place(root);
    if(!(v.hands>0))return;
    const w=ramp(v.hands),{arms}=rig;
    for(const side of ['L','R']){
      const s=side==='L'?-1:1;
      bowl.group.localToWorld(at.set(s*(BOWL.w/2+TUNE.gx),TUNE.gy,TUNE.gz));
      fingers.set(0,TUNE.fy,TUNE.fz).normalize().applyQuaternion(bowl.group.quaternion);
      face.set(-s,0,0).applyQuaternion(bowl.group.quaternion);
      rig.handFrame(hand,fingers,face);
      reach.weight=reach.palmWeight=w;
      arms.reachTo(at,side,reach);
      arms.grip(side,TUNE.grip*w);
    }
  }};

  let site=null,steps=[],index=-1,age=0,ticket=null,path=null,speed=0,dog=null,token=null,drank=0,gone=null;
  const active=()=>index>=0;
  const owner=()=>fpv.playOwner;
  const night=()=>quietHour(ctx.hour?.()??(new Date().getUTCHours()+8)%24);

  // --- walking: his own pace, round the furniture and the dogs ------------------------------------
  const blockers=[];
  // His stride and arms reach past the walker's circle: more room round the gate's wire, the counter and the coffee cabinet.
  let wide=true;
  const roomy=list=>wide?list.map(i=>i.category==='doggate'?{...i,d:i.d+16,y:i.y-WATER.room/2,w:i.w+WATER.room}:i.id==='廚房-8'?{...i,y:i.y-3,d:i.d+6}:i.id==='廚房-13'?{...i,w:i.w+38,d:i.d+38}:i):list;
  const nav=createNav(ctx.M,()=>roomy(blockers.length?[...ctx.items(),...blockers]:ctx.items()));
  // Standing by the gate (a hand would swing into its wire as he turned): first straight away from it,
  // facing as he is, his shoes stepping; only then does he turn.
  function wayOut(){
    const g=ctx.items().find(i=>i.category==='doggate'&&i.visible!==false);
    if(!g)return null;
    const c=Math.cos(g.angle||0),s=Math.sin(g.angle||0),x=pos.x-g.x,y=pos.y-g.y,lx=x*c+y*s,ly=y*c-x*s;
    const ox=lx-clamp(lx,-g.w/2,g.w/2),oy=ly-clamp(ly,-g.d/2,g.d/2),far=Math.hypot(ox,oy);
    const [big]=roomy([g]),inside=q=>{
      const x=q.x-big.x,y=q.y-big.y;
      return Math.abs(x*c+y*s)<big.w/2+13&&Math.abs(y*c-x*s)<big.d/2+13;
    };
    if(!far||!inside(pos))return null;
    const ux=(ox*c-oy*s)/far,uy=(ox*s+oy*c)/far;
    // 8 cm past the extra room, so that turning there does not carry a hand back over the wire.
    const at=k=>({x:pos.x+ux*k,y:pos.y+uy*k,back:true});
    let k=1;while(k<40&&inside(at(k)))k++;
    for(const over of [8,0]){const q=at(k+over);if(!inside(q)&&nav.free(q.x,q.y))return q;}
    return null;
  }
  function plan(goal,avoid=null){
    blockers.length=0;wide=true;
    for(const d of ctx.brain()?.poses??[])if(dist(d,goal)>34&&dist(d,pos)>30)blockers.push({x:d.x,y:d.y,w:22,d:22,h:40,solid:true,category:'box'});
    const fixed=avoid?{x:avoid.x,y:avoid.y,w:16,d:16,h:40,solid:true,category:'box'}:null;
    for(;;){
      if(fixed&&!blockers.includes(fixed))blockers.push(fixed);
      nav.refresh();
      // Starting inside the extra room, step out of it and keep it for the rest of the way.
      const out=wide?wayOut():null;
      let from=out??(wide?nav.nearestFree(pos):pos);
      if(!out&&dist(from,pos)>20)from=pos;
      const found=findMapPath(nav,from,goal,ctx.M);
      if(found?.length&&dist(found.at(-1),goal)<9){found[found.length-1]={x:goal.x,y:goal.y};if(from!==pos)found.unshift(from);return found;}
      if(blockers.length>(fixed?1:0))blockers.length=0;else if(wide)wide=false;else return null;
    }
  }
  const clear=q=>{for(let i=1,n=Math.ceil(dist(pos,q)/2);i<=n;i++)if(!nav.free(pos.x+(q.x-pos.x)*i/n,pos.y+(q.y-pos.y)*i/n))return false;return true;};
  const dogAhead=(dx,dy)=>ctx.brain()?.poses.find(d=>waterDogAhead(d,pos,dx,dy));
  const stops=(a,p,step,rate,dt,paws)=>meetHim(a,p,step,pos,rate,dt,paws);
  let waited=0,settled=0,blocked=0;const aside=new Map(),stopped=new Map();
  const segmentGap=(p,a,b)=>{
    const x=b.x-a.x,y=b.y-a.y,t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
    return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
  };
  // Choose a reachable patch clear of every remaining segment, including the
  // turn at the sink. A snapped grid point can otherwise leave her in his way.
  function asidePoint(b,d){
    const route=[pos,...(path??[])],other=b.poses.filter(q=>q.id!==d.id);
    let best=null,cost=Infinity;
    for(const radius of [55,75,95])for(let i=0;i<16;i++){
      const h=i*Math.PI/8,q=b.playPoint({x:d.x+radius*Math.cos(h),y:d.y+radius*Math.sin(h)});
      if(!q||dist(q,d)<35||other.some(o=>dist(o,q)<45))continue;
      if(route.slice(1).some((v,k)=>segmentGap(q,route[k],v)<40))continue;
      // Leave room to turn and walk away from the stopping place.
      let exits=0;
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4,p={x:q.x+26*Math.cos(a),y:q.y+26*Math.sin(a)},n=b.playPoint(p);
        if(n&&dist(n,p)<8&&dist(n,pos)>32&&!other.some(o=>dist(n,o)<35))exits++;
      }
      if(exits<3)continue;
      const way=b.findDogPath(d.id,q);
      if(!way.length||dist(way.at(-1),q)>10)continue;
      let length=0,open=true;
      for(let j=1;j<way.length&&open;j++){
        const a=way[j-1],z=way[j];length+=dist(a,z);
        // The initial position may already be close to him. Allow only
        // increasing separation until she is clear.
        for(let k=1,n=Math.max(1,Math.ceil(dist(a,z)/4));k<=n;k++){
          const p={x:a.x+(z.x-a.x)*k/n,y:a.y+(z.y-a.y)*k/n};
          if(dist(p,pos)<Math.min(26,dist(a,pos)-.1)||other.some(o=>dist(p,o)<28)){open=false;break;}
        }
      }
      if(open&&length<cost){best=q;cost=length;}
    }
    return best;
  }
  // If her route starts too close to him, give her room by stepping back.
  function makeRoom(d,b){
    let best=null,score=Infinity;
    for(let i=0;i<16;i++){
      const h=i*Math.PI/8,q={x:pos.x+32*Math.cos(h),y:pos.y+32*Math.sin(h)};
      if(dist(q,d)<dist(pos,d)+16||!clear(q))continue;
      if(b.poses.some(o=>segmentGap(o,pos,q)<Math.min(26,dist(o,pos)-.1)))continue;
      const cost=dist(q,path[0]);
      if(cost<score){score=cost;best=q;}
    }
    if(best)path.unshift(best);
    return !!best;
  }
  // A search that finds no way round is the slowest one there is (a second on a
  // fast Mac): not again until she or he stands somewhere else.
  let shut=null;
  function detourRound(goal,d){
    if(shut&&shut.id===d.id&&shut.goal===goal&&dist(shut.dog,d)<10&&dist(shut.him,pos)<10)return;
    const detour=plan(goal,d);
    shut=detour?null:{id:d.id,goal,dog:{x:d.x,y:d.y},him:{x:pos.x,y:pos.y}};
    if(detour)path=detour;
  }
  function walk(s,dt){
    actor.walking=false;
    if(!path){
      settled=0;
      if(dist(pos,s.goal)<5)path=[];
      else if(!(path=plan(s.goal))){fail('主人走不過去，請清出通道');return false;}
    }
    // Look ahead along the way, but never cut a corner into the furniture.
    while(path.length>1&&!path[0].back&&dist(pos,path[0])<20&&(dist(pos,path[0])<3||
      clear(path[1])&&!(ctx.brain()?.poses??[]).some(d=>segmentGap(d,pos,path[1])<26)))path.shift();
    const to=path[0],left=to?dist(pos,to)+(path.length-1)*4:0;
    let want=s.goal.yaw,dx=0,dy=0;
    if(to&&left>.3){const d=dist(pos,to);dx=(to.x-pos.x)/d;dy=(to.y-pos.y)/d;want=to.back?pos.yaw:Math.atan2(dx,-dy);}
    const off=wrap(want-pos.yaw),turn=clamp(off*6,-2,2);
    pos.yaw=wrap(pos.yaw+turn*dt);
    if(!to||left<=.3){
      speed=0;
      if(Math.abs(off)>.02)return false;
      // His shoes come to rest before anything else starts.
      pos.yaw=s.goal.yaw;return (settled+=dt)>=.4;
    }
    // One trotting up to him stops short until he is well by.
    const b=ctx.brain();
    for(const q of b?.poses??[]){
      const held=stopped.get(q.id),far=dist(q,pos);
      if(held){if(far>60){b.playEnd(held);stopped.delete(q.id);}}
      else if(far<36&&q.state==='walk'&&!night()&&!b.isPlaying(q.id)){
        const stay={water:q.id};if(b.playHold?.(q.id,q.heading??0,'stand',false,stay))stopped.set(q.id,stay);
      }
    }
    const d=dogAhead(dx,dy);
    if(d){
      speed=0;waited+=dt;
      if((blocked+=dt)>20){fail('狗狗擋住了路，請先叫開');return false;}
      // She is asked to step out of the way; asleep or busy, he finds a way round.
      if(waited>.4){
        waited=0;
        if(stopped.has(d.id)){b.playEnd(stopped.get(d.id));stopped.delete(d.id);}   // she is the one in the way: let her go on
        const own=aside.get(d.id);
        if(night()||d.state==='sleep'||d.sofa==='sleep'||b.isPlaying(d.id)&&(!own||!b.ownsMove(own))){
          // Keep the dog in place and route around her, even when she is
          // already close to his feet. Never drop this obstacle on fallback.
          detourRound(s.goal,d);
        }else if(!own||!b.ownsMove(own)||d.playArrived){
          const spot=asidePoint(b,d),token=own||{water:true};
          if(spot&&b.playMove(d.id,spot,80,token))aside.set(d.id,token);
          else if(!makeRoom(d,b))detourRound(s.goal,d);
        }
      }
      return false;
    }
    waited=0;
    // With the bowl, turning and going share one budget, so the bowl never races.
    const top=Math.min(s.speed,v.hold?80-Math.abs(turn)*36:s.speed,12+left*3)*clamp(1-(Math.abs(off)-.25)/.9,0,1);
    speed=to.back?40:Math.max(0,Math.min(top,speed+120*dt));
    const step=Math.min(speed*dt,dist(pos,to));
    pos.x+=dx*step;pos.y+=dy*step;
    if((path.length===1||to.back)&&dist(pos,to)<.3){pos.x=to.x;pos.y=to.y;path.shift();if(to.back)speed=0;}
    // Backing or edging away he is not in his walking stride: each shoe is planted, lifted and set down again.
    actor.walking=!to.back&&speed>3;
    return false;
  }

  // --- the act ------------------------------------------------------------------------------------
  const timed=(id,dur,view,label,run)=>({id,dur,view,label,run});
  const go=(id,goal,pace,label)=>({id,goal,speed:pace,view:null,label});
  const F=WATER.floorView;
  // The squat view, moved out to the standing one over 1.5 s as he rises.
  const moving={eye:{...F.eye},aim:{...F.aim}},R=WATER.standView;
  function rising(){
    const k=ramp(age/1.5);
    for(const end of ['eye','aim'])for(const axis of ['x','y','z'])moving[end][axis]=F[end][axis]+(R[end][axis]-F[end][axis])*k;
    return moving;
  }
  function script(){
    const S=site.view;
    return [
      {id:'ready',label:'先放下手上的事',view:null},
      go('toBowl',WATER.stand,110,'走到狗狗的水碗'),
      timed('down',1.5,F,'蹲下拿水碗',u=>{v.low=v.lean=ramp(u);v.hands=ramp((u-.35)/.65);}),
      timed('grab',.35,F,'拿穩水碗',()=>{}),
      timed('up',1.8,rising,'端起水碗',u=>{v.hold=u;v.low=v.lean=1-ramp(u);}),
      go('toSink',site.stand,80,'端去水槽'),
      timed('over',.9,S,'到水槽前',u=>{v.reach=u;v.lean=.5*ramp(u);}),
      timed('empty',1.6,S,'倒掉舊水',u=>{v.tilt=TILT*tip(u);v.level=Math.min(v.level,.45*(1-ramp((u-.3)/.35)));}),
      timed('rinse',1.4,S,'沖一沖水碗',u=>{v.run=u>.05&&u<.85;v.level=.3*ramp((u-.15)/.6);}),
      timed('drain',1.2,S,'倒掉沖碗的水',u=>{v.tilt=TILT*tip(u);v.level=.3*(1-ramp((u-.3)/.35));}),
      timed('fill',2.4,S,'接乾淨的水',u=>{v.run=u>.03&&u<.9;v.level=.85*ramp((u-.05)/.85);}),
      timed('back',.9,S,'端穩',u=>{v.reach=1-u;v.lean=.5*(1-ramp(u));}),
      go('toFloor',WATER.stand,66,'端回去，不要灑出來'),
      timed('set',1.8,F,'蹲下放水碗',u=>{v.low=v.lean=ramp(u);v.hold=1-u;}),
      timed('let',.5,F,'放手',u=>{v.hands=1-u;}),
      timed('rise',1.6,rising,'起身',u=>{v.low=v.lean=1-ramp(u);}),
      {id:'drink',view:R,label:'狗狗來喝水'}
    ];
  }
  // A dog that is awake and free comes to the new water, from the north side of the bowl.
  function callDog(){
    const b=ctx.brain();
    if(!b?.playMove||night())return false;
    const free=b.poses.filter(d=>NAMES[d.id]&&d.state!=='sleep'&&!b.isPlaying(d.id)&&!b.isHeld?.(d.id))
      .sort((p,q)=>dist(p,WATER.bowl)-dist(q,WATER.bowl));
    for(const d of free)for(const [x,y] of [[0,-30],[28,-12],[30,8]]){
      const want={x:WATER.bowl.x+x,y:WATER.bowl.y+y},spot=b.playPoint(want);
      if(!spot||dist(spot,want)>9||dist(spot,pos)<30)continue;
      token={water:d.id,heading:Math.atan2(WATER.bowl.y-spot.y,WATER.bowl.x-spot.x),held:false};
      if(b.playMove(d.id,spot,130,token)){dog=d.id;return true;}
    }
    token=null;return false;
  }
  function drink(dt){
    const b=ctx.brain(),d=b?.poses.find(p=>p.id===dog);
    if(!d||!b.ownsMove(token))return true;
    if(!token.held&&d.playArrived){token.held=true;b.playHold(dog,token.heading,'drink',false,token);}
    gesture.look.x=d.x;gesture.look.y=d.y;
    if(token.held){drank+=dt;v.level=Math.max(.6,v.level-.03*dt);}
    return drank>4||age>18;
  }

  function release(){
    const b=ctx.brain();
    if(token)b?.playEnd(token);   // never without one: that would end every dog's play
    for(const token of aside.values())b?.playEnd(token);aside.clear();for(const held of stopped.values())b?.playEnd(held);stopped.clear();token=null;dog=null;
  }
  function stopWatching(){for(const name of ['home3d:walk-manual','home3d:walk-stopped','home3d:order'])globalThis.removeEventListener?.(name,interrupted);}
  function interrupted(e){if(e.type!=='home3d:order'||e.moves!==false)cancel();}
  function settle(state,why){
    const t=ticket;ticket=null;
    if(t?.state!=='running')return;
    t.stop=()=>{};
    if(state==='done')t.done();else if(state==='fail')t.fail(why);else t.cancel();
  }
  // The end of it, however it came: what is left is put right by `tick` within a second.
  function finish(state,why){
    if(!active())return;
    const started=index>0;
    index=-1;steps=[];path=null;speed=0;actor.walking=false;gesture.view=null;v.run=false;
    release();stopWatching();
    if(started)fpv.endOwnerSync?.();
    if(state!=='done'&&(v.hold||v.hands||v.low||v.tilt))gone??={age:0,low:v.low,lean:v.lean,hands:v.hands,level:v.level};
    else{gesture.carrying=false;if(fpv.playGesture===gesture)fpv.setPlayActor(null);}
    settle(state,why);
  }
  const cancel=()=>finish('cancel');
  const fail=why=>finish('fail',why);
  /** Out of his hands: the bowl fades where it is and comes back in its place; his arms and legs come up. */
  function putAway(dt){
    gone.age+=dt;
    const t=gone.age,k=1-ramp(t/.7);
    // His hands are off it before it leaves them, or they would reach after it.
    v.hands=gone.hands*(1-ramp(t/.3));v.low=gone.low*k;v.lean=gone.lean*k;
    if(t<.3)v.opacity=1-t/.3;
    else{v.hold=v.reach=v.tilt=0;v.level=gone.level;v.opacity=ramp((t-.3)/.35);}
    // Sent somewhere else meanwhile: he is up first (fpv.js holds the way for `releasing`), then goes.
    const theirs=!fpv.active;
    if(theirs&&gesture.carrying){gesture.carrying=false;if(fpv.playGesture===gesture)fpv.setPlayActor(null);}
    else if(gesture.carrying){gesture.low=v.low;gesture.releasing=true;fpv.setPlayActor(freed);}
    // It never moves while it can be seen.
    if(!gesture.carrying){if(t<.3)water();else place(null);}
    if(t<.75)return;
    gone=null;v.opacity=1;v.hands=v.low=v.lean=0;gesture.carrying=gesture.releasing=false;
    // fpv.js does not run the arm limiter while he rises: it would pull his hands back to where it last saw them.
    armRoot=null;
    if(fpv.playGesture===gesture)fpv.setPlayActor(null);
    place(null);
  }

  function enter(){
    age=blocked=0;path=shut=null;
    const s=steps[index];
    ticket?.progress(s.label);
    if(s.id==='drink'&&!callDog())finish('done');
  }
  function tick(dt){
    if(gone)putAway(dt);
    if(index<0)return;
    const s=steps[index],p=owner();
    if(!fpv.active||!p||ctx.brain()?.guiding)return fail('目前不在室內活動');
    age+=dt;
    if(s.id==='ready'){
      if(gone||fpv.ownerSettling){if(age>25)fail('主人還在忙，請稍後再試');return;}
      Object.assign(v,{low:0,lean:0,hands:0,hold:0,reach:0,tilt:0,run:false,opacity:1,level:Math.min(v.level,.45)});
      armRoot=null;   // its last wrists are those of the act before
      pos.x=p.x;pos.y=p.y;pos.yaw=p.yaw;index++;enter();
      return;
    }
    // Someone else has him now: give way.
    if(fpv.walkPath||fpv.ownerActivity||fpv.workoutState||fpv.seated||dist(p,pos)>25)return cancel();
    let done;
    if(s.goal)done=walk(s,dt);
    else if(s.id==='drink')done=drink(dt);
    else{const u=clamp(age/s.dur,0,1);s.run(u);done=u>=1;actor.walking=false;}
    if(index<0)return;
    gesture.age+=dt;gesture.view=typeof s.view==='function'?s.view():s.view;gesture.low=v.low;
    gesture.carrying=v.hands>0||v.low>0;
    if(s.id!=='drink'){gesture.look.x=bowl.group.position.x+cx;gesture.look.y=bowl.group.position.z+cy;}
    gesture.gazeTarget=s.goal?undefined:gazeAt.set(gesture.look.x-cx,bowl.group.position.y-(s.id==='drink'?0:4),gesture.look.y-cy);
    if(!gesture.carrying)place(null);
    fpv.syncOwner(pos);fpv.setPlayActor(actor);
    if(done){
      if(++index>=steps.length)finish('done');
      else enter();
    }
  }
  function start(t){
    if(!owner()||!ctx.brain())return '請先回到室內';
    const item=ctx.items().find(i=>i.id==='廚房-8'&&i.visible!==false);
    if(!item)return '找不到水槽';
    finish('cancel');
    site=sinkSite(T,item);
    ctx.stopPlay?.();(fpv.releaseOwner??fpv.stopOwner)?.call(fpv);
    drank=0;waited=0;ticket=t??null;steps=script();index=0;age=0;
    if(ticket)ticket.stop=()=>{ticket=null;cancel();};
    for(const name of ['home3d:walk-manual','home3d:walk-stopped','home3d:order'])globalThis.addEventListener?.(name,interrupted);
    if(!gone)place(null);ticket?.progress(steps[0].label);
    return '';
  }
  place(null);
  return {start,cancel,tick,get active(){return active();},get stepId(){return steps[index]?.id??'';},
    // His way, for the dogs: read here, since dog_play.js clears his gesture each frame before they move.
    get way(){return index>0?{path,stops}:null;},
    get dog(){return dog;},get busy(){return !!gone;},bowl:bowl.group,water:bowl.water,stream,values:v};
}
