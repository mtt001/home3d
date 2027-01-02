// While he stands or sits and the viewer leaves the camera alone, the picture should hold his face and
// the heads of the dogs in the room with him (owner 12/23). The view it is given is kept while that is
// true; otherwise the whole room is searched for one spot that holds all of them, a few places per frame.
// Like a camera on a tripod it then stays there and only turns, until it has lost somebody for a while.
// Scene centimetres, y up. Nothing is allocated per frame.
import {boxEntry} from './fpv_workout_view.js';

export const HOLD=4;            // s at least between two changes of view
const STILL=1.2, BAD=1;         // s he must have stopped; s the view must have been lacking
const TK=[[-15,55,0],[-14,90,0]], LG=[[25,50,0],[32,10,-13],[32,10,13]], LEG=120, LO=30, RM=220, PASS=150;
const OUT=3, RETRY=4, GAP=90;
const ONE=0, ALL=1;
const BACK=110;                 // his back to the lens: worse than his side, better than losing a dog beside him
const NEAR=230, AWAY=430;       // a dog this far off is on its own errand: half as much is given up for it
const DULL=3, SETTLED=8, MORE=90;   // everybody is in it, but from behind or far off: after so long it may change once, for so much better
const GOOD=140, GAIN=55;        // what a view may lack; how much better the next must be
const CELL=45, REACH=10, UP=[150,195,225], LOW=[95,130,180];   // the places tried: a grid over the room, at three heights
const SIDE=2*REACH+1;   // LOW: he kneels to stroke a dog; from above his hand hides its head
export const CANDIDATES=SIDE*SIDE*UP.length;
const MANY=16, CALLED=40, SHORT=24;       // places rated per frame, and when somebody has just been called; finalists
const SAME=40, BACKTO=15;       // cm: no change of view for less; s before it may return to the last place
const EDGE=.86, CALM=.6;        // of the half picture: the limit for a head, and where the lens starts to turn
// Somebody slips out of the picture or behind something: the lens first glides a little way to where it sees them.
const GLIDE=45, SOON=.5, STEPS=[60,120,170], WAYS=12;   // cm/s; s before it starts; how far, in how many directions
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const spot=()=>({x:0,y:0,z:0,cost:Infinity});

/**
 * `clear(x,z,dx,dz)`: the part of the way from (x,z) that no wall cuts off. `inside(x,z)`: a spot in a room.
 * `boxes()`: furniture boxes standing in the home. `ownerBlocks(eye,point,head)`: he stands in the way.
 */
export function createFamilyView({clear,inside,boxes,ownerBlocks=()=>false}){
  const shot={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const eye={x:0,y:0,z:0}, aim={x:0,y:0,z:0}, point={x:0,y:0,z:0};
  const finalists=Array.from({length:SHORT},spot);
  const goal={x:0,y:0,z:0,on:false,speed:0};
  let had=null, nudge=0, seen=0, dull=0, job=ONE, back=false, rest=0, hid=false, sh=false, on=false, still=0, since=HOLD, bad=0, check=0, next=0, final=-1, x0=0, z0=0, solid=null, missing=0, alone=0;
  const pace=[0,1].map(()=>({x:0,z:0,lx:0,lz:0,seen:false}));   // how fast each dog goes, cm/s
  function follow(dt){
    const turn=faces.known?1-Math.exp(-dt/1.5):1;
    faces.x+=(scene.fx-faces.x)*turn;faces.z+=(scene.fz-faces.z)*turn;faces.known=true;
    for(let n=0;n<pace.length;n++){
      const v=pace[n], dog=scene.dogs[n];
      if(!dog||!dt){v.seen=false;v.x=v.z=0;continue;}
      const k=1-Math.exp(-4*dt), dx=(dog.x-v.lx)/dt, dz=(dog.z-v.lz)/dt;
      // Another dog in this place of the list is not a leap.
      if(v.seen&&Math.hypot(dx,dz)<400){v.x+=(dx-v.x)*k;v.z+=(dz-v.z)*k;}else v.x=v.z=0;
      v.lx=dog.x;v.lz=dog.z;v.seen=true;
    }
  }
  const faces={x:0,z:0,known:false};   // where he has been looking lately: a glance aside is no reason to move
  // While a place is sought: the dogs where they will be when they arrive, and he turned to the nearest of them.
  const later=[0,1].map(()=>({x:0,y:0,z:0,pet:false})), coming=[], ahead={x:0,z:0};
  const legs={x:0,y:0,z:0}, left={x:0,y:0,z:0};   // `left`: where the last cut went
  const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const sits={x:0,y:118,z:0};   // his face when he has sat dn
  let present=null, stands=null, turned=faces;
  function foresee(){
    present=scene.dogs;stands=scene.head;coming.length=0;turned=faces;
    const seat=scene.seat;
    if(seat){sits.x=seat.x-seat.fx*8;sits.z=seat.z-seat.fz*8;scene.head=sits;ahead.x=seat.fx;ahead.z=seat.fz;turned=ahead;}
    let close=Infinity;
    for(let n=0;n<present.length;n++){
      const d=present[n],q=later[n]??d;
      // He will turn to the dog he strokes, wherever he looks now and also when she stands there already.
      if(scene.low&&d.pet){
        const dx=(d.going?d.tx:d.x)-scene.head.x,dz=(d.going?d.tz:d.z)-scene.head.z,far=Math.hypot(dx,dz)||1;
        close=0;ahead.x=dx/far;ahead.z=dz/far;turned=ahead;
      }
      if(!d.going||q===d){coming.push(d);continue;}
      q.x=d.tx;q.y=d.ty??d.y;q.z=d.tz;q.pet=d.pet;coming.push(q);
      const dx=q.x-scene.head.x,dz=q.z-scene.head.z,far=Math.hypot(dx,dz);
      if(!seat&&scene.greets&&far<NEAR&&far<close){close=far;ahead.x=dx/(far||1);ahead.z=dz/(far||1);turned=ahead;}
    }
    scene.dogs=coming;
  }
  function today(){scene.dogs=present;scene.head=stands;turned=faces;}
  // She is about to hop up where this view would lose her (behind him): time to look for another before she does.
  const perch={x:0,y:0,z:0};
  function losing(e,a){
    for(const d of scene.dogs)if(d.going&&d.up>20){
      perch.x=d.tx;perch.y=d.ty;perch.z=d.tz;
      if(place(e,a,perch)>EDGE||inTheWay(e,perch)||hidden(e,perch))return true;
    }
    return false;
  }
  let scene=null;   // this frame's {head, dogs, fx, fz, tan, aspect}

  // His face is some 15 cm before his legs, and those hide a dog as well.
  function inTheWay(e,p){
    if(ownerBlocks(e,p,scene.head))return true;
    if(!scene.legs||scene.seat)return false;
    legs.x=scene.legs.x;legs.y=scene.head.y;legs.z=scene.legs.z;
    return ownerBlocks(e,p,legs);
  }
  // Does something stand between the lens and `p`? The other dog counts, he is asked about apart.
  function hidden(e,p){
    const x=p.x-e.x,y=p.y-e.y,z=p.z-e.z;
    for(const d of scene.dogs){
      const t=((d.x-e.x)*x+(d.y-10-e.y)*y+(d.z-e.z)*z)/(x*x+y*y+z*z);
      if(t>0&&t<.97&&d!==p&&Math.hypot(d.x-p.x,d.z-p.z)>12&&Math.hypot(e.x+x*t-d.x,e.y+y*t-d.y+10,e.z+z*t-d.z)<17)return true;
    }
    // Walls are taken thicker than they are: a dog resting against one is not behind it.
    const flat=Math.hypot(x,z), far=Math.hypot(flat,y);
    if(clear(e.x,e.z,x,z)*flat<flat-30)return true;
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      // The piece that holds the point (his chair, the table over a dog) does not count.
      if(p.x>box.min.x&&p.x<box.max.x&&p.y>box.min.y&&p.y<box.max.y&&p.z>box.min.z&&p.z<box.max.z)continue;
      if(boxEntry(box,e,x/far,y/far,z/far)<far-6)return true;
    }
    return false;
  }
  // Where `p` lies in the picture: 1 is the edge, more is outside.
  function place(e,a,p){
    let fx=a.x-e.x,fy=a.y-e.y,fz=a.z-e.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const r=Math.hypot(fx,fz)||1, rx=-fz/r, rz=fx/r, ux=-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy;
    const x=p.x-e.x,y=p.y-e.y,z=p.z-e.z, ahead=x*fx+y*fy+z*fz;
    if(ahead<30)return 9;
    return Math.max(Math.abs(x*rx+z*rz)/(ahead*scene.tan*scene.aspect),Math.abs(x*ux+y*uy+z*uz)/(ahead*scene.tan));
  }
  // Turn the lens so that he and the dogs fit. He comes first: a dog that would push him out is let go.
  function frame(e,out){
    const head=scene.head, yaw=Math.atan2(head.x-e.x,head.z-e.z), pitch=Math.atan2(head.y-e.y,Math.hypot(head.x-e.x,head.z-e.z));
    const wide=2*Math.atan(scene.tan*scene.aspect)*EDGE, high=2*Math.atan(scene.tan)*EDGE;
    // Room for his shoulders, not only his face.
    const beside=Math.atan2(48,Math.hypot(head.x-e.x,head.z-e.z));
    let a0=-beside,a1=beside,b0=pitch,b1=pitch;
    for(let pass=0;pass<2;pass++)for(let i=0;i<scene.dogs.length;i++){
      const d=scene.dogs[i], a=wrap(Math.atan2(d.x-e.x,d.z-e.z)-yaw), b=Math.atan2(d.y-e.y,Math.hypot(d.x-e.x,d.z-e.z));
      // The dog nearer to him first.
      const near=scene.dogs.length<2||Math.hypot(d.x-head.x,d.z-head.z)<=Math.hypot(scene.dogs[1-i].x-head.x,scene.dogs[1-i].z-head.z);
      if(near!==(pass===0))continue;
      const l0=Math.min(a0,a),l1=Math.max(a1,a),m0=Math.min(b0,b),m1=Math.max(b1,b);
      if(l1-l0>wide||m1-m0>high)continue;
      a0=l0;a1=l1;b0=m0;b1=m1;
    }
    const turn=yaw+(a0+a1)/2, tilt=scene.dogs.length?(b0+b1)/2:pitch-.12, far=Math.hypot(head.x-e.x,head.y-e.y,head.z-e.z);
    out.x=e.x+Math.sin(turn)*Math.cos(tilt)*far;out.y=e.y+Math.sin(tilt)*far;out.z=e.z+Math.cos(turn)*Math.cos(tilt)*far;
    return out;
  }
  function pen(e){
    sh=false;const lap=scene.lap;let cost=0;
    if(lap)for(let i=0;i<TK.length+LG.length;i++){
      const trunk=i<TK.length, l=trunk?TK[i]:LG[i-TK.length];
      point.x=lap.x+lap.fx*l[0]-lap.fz*l[2];point.y=l[1];point.z=lap.z+lap.fz*l[0]+lap.fx*l[2];
      if(!hidden(e,point))continue;
      if(trunk){if(!sh)cost+=600;sh=true;}else{cost+=job===ALL?LO:LEG;}
    }
    return cost;
  }
  // What it costs not to see a dog: less the further it is from him, so that he is not filmed small or from behind for it.
  function worth(dog){
    const k=Math.max(0,Math.min(1,(Math.hypot(dog.x-scene.head.x,dog.z-scene.head.z)-NEAR)/(AWAY-NEAR)));
    return (260-150*k)*(!scene.lap?1:job===ALL?4:1.4);
  }
  /** How much a view lacks. 0: face and every dog, from a comfortable distance. */
  function rate(e,a,limit=Infinity){
    const head=scene.head, x=e.x-head.x, z=e.z-head.z, flat=Math.hypot(x,z)||1, far=Math.hypot(flat,e.y-head.y);
    const front=(turned.x*x+turned.z*z)/flat;
    // Stroking, measured over whole strokes: from one side his hand never covers her head, from the other up to
    // half the time when the lens is high, from before him a quarter of it.
    const right=(turned.x*z-turned.z*x)/flat;
    let cost=(scene.low?Math.max(0,front-.6)*300+Math.max(0,-.15-front)*170+Math.max(0,-right)*(e.y>140?45:25):(1-front)*45)+BACK*Math.max(0,Math.min(1,(-.1-front)/.35));   // from the side is fine, from behind is not
    cost+=Math.max(0,far-270)*.3+Math.max(0,170-far)*2+Math.max(0,e.y-(scene.low?110:170))*(scene.low?.6:.2);
    const face=place(e,a,head);
    missing=0;hid=face>EDGE;   // how many cannot be seen
    if(face>EDGE){cost+=1200;missing++;}
    let edge=face;
    for(const dog of scene.dogs){
      const at=place(e,a,dog);
      if(at>EDGE){cost+=worth(dog);missing++;}else edge=Math.max(edge,at);
    }
    cost+=Math.max(0,edge-CALM)*220;   // no room to move
    // The Christmas tree close before the lens fills the picture, although it is seen through.
    const tree=scene.tree;
    if(tree){
      const near=Math.hypot(tree.x-e.x,tree.z-e.z);
      point.x=tree.x;point.y=95;point.z=tree.z;
      if(near<240&&near<far+60&&place(e,a,point)<1.3)cost+=190;
    }
    if(cost>limit)return cost;
    if(hidden(e,head)){cost+=600;missing++;hid=true;}
    if(scene.lap&&job!==ALL)cost+=Math.max(0,RM-far)+Math.max(0,.3-front)*250;
    for(const dog of scene.dogs)
      if(place(e,a,dog)<=EDGE&&(inTheWay(e,dog)||hidden(e,dog))){cost+=worth(dog);missing++;}
    if(cost>limit)return cost;
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      if(e.y<box.max.y+20&&Math.hypot(Math.max(box.min.x-e.x,0,e.x-box.max.x),Math.max(box.min.y-e.y,0,e.y-box.max.y),
        Math.max(box.min.z-e.z,0,e.z-box.max.z))<30){cost+=400;break;}
    }
    return cost;
  }
  // They will not stay where they are: a spot that also sees the floor around each dog, and where a
  // walking one will be in two seconds, lasts longer. `a`: where the lens looks.
  function lasting(e,a){
    let lost=0;
    if(scene.seat&&(place(e,a,scene.head)>EDGE||hidden(e,scene.head)))lost+=150;   // his last steps to it are seen too
    for(let n=0;n<scene.dogs.length;n++){
      const v=pace[n], dog=scene.dogs[n];
      if(dog.going){
        // Seen on its way too, but where it will sit matters more.
        if(place(e,a,dog)>EDGE)lost+=70;
        continue;
      }
      if(Math.hypot(v.x,v.z)<12)continue;
      point.x=dog.x+v.x*2;point.y=dog.y;point.z=dog.z+v.z*2;
      if(inside(point.x,point.z)&&(place(e,a,point)>1.05||inTheWay(e,point)||hidden(e,point)))lost+=70;
    }
    for(const dog of scene.dogs)for(let i=0;i<8;i++){
      // Close to his legs a turn of her head is enough to lose it behind them.
      const close=Math.hypot(dog.x-scene.head.x,dog.z-scene.head.z)<90;
      const out=i<4?30:75, way=i%4;
      point.x=dog.x+(way===0?out:way===1?-out:0);point.y=dog.y-10;point.z=dog.z+(way===2?out:way===3?-out:0);
      if(inside(point.x,point.z)&&(inTheWay(e,point)||hidden(e,point)))lost+=i<4?(close?45:22):9;
    }
    return Math.min(scene.seat?260:150,lost);
  }
  // What a place lacks once they have arrived, how long that will last, and who is hidden there meanwhile.
  // `fixed`: a camera that does not turn to them.
  function prospect(e,fixed=null){
    foresee();const a=fixed??frame(e,aim);let cost=rate(e,a);today();
    cost+=lasting(e,a)+pen(e);
    if(scene.lap){
      const h=scene.lap, dx=e.x-h.x, dz=e.z-h.z, flat=Math.hypot(dx,dz)||1, front=(h.fx*dx+h.fz*dz)/flat;
      cost+=Math.max(0,flat-300)*1.2+(1-front)*60+(front<-.25?600:0);
    }
    if(scene.low){rate(e,a);cost+=missing*60;}
    return cost;
  }
  // One place of the grid; false when it is not in the room and cost nothing to look at.
  function tryOne(i){
    const cell=i/UP.length|0;
    eye.x=x0+(cell%SIDE)*CELL;eye.y=(scene.low?LOW:UP)[i%UP.length];eye.z=z0+(cell/SIDE|0)*CELL;
    const head=scene.head, dx=eye.x-head.x, dz=eye.z-head.z, flat=Math.hypot(dx,dz);
    if(flat<110||flat>420||!inside(eye.x,eye.z))return false;
    if(scene.lap&&scene.lap.fx*dx+scene.lap.fz*dz<-.35*flat)return false;   // never from behind him
    let worst=0;
    for(let k=1;k<SHORT;k++)if(finalists[k].cost>finalists[worst].cost)worst=k;
    const cost=rate(eye,frame(eye,aim),finalists[worst].cost);
    if(scene.lap)for(let k=1;k<SHORT;k++){
      const f=finalists[k];
      if(f.cost<Infinity&&Math.hypot(f.x-eye.x,f.z-eye.z)<GAP){worst=k;break;}
    }
    if(cost<finalists[worst].cost){const f=finalists[worst];f.x=eye.x;f.y=eye.y;f.z=eye.z;f.cost=cost;}
    return true;
  }
  // No dog: only a camera blind to him is replaced, or they take turns.
  const blind=()=>(rate(scene.base,scene.baseAim),hid);
  function restart(){had=null;
    next=0;final=-1;for(const f of finalists)f.cost=Infinity;
    // The same grid wherever he stands, so that the choice does not flicker.
    if(scene){x0=(Math.round(scene.head.x/CELL)-REACH)*CELL;z0=(Math.round(scene.head.z/CELL)-REACH)*CELL;}
  }
  // A better place close by, reached in a straight line through the room; false when there is none.
  function nearby(){
    const now0=rate(shot.eye,shot.aim), lack=missing, head=scene.head;
    let best=now0-GAIN, found=false;
    for(const step of STEPS){
      for(let i=0;i<WAYS;i++){
        const a=i/WAYS*2*Math.PI, dx=Math.sin(a)*step, dz=Math.cos(a)*step;
        eye.x=shot.eye.x+dx;eye.z=shot.eye.z+dz;eye.y=Math.min(215,shot.eye.y+(i%2?step*.2:0));
        const flat=Math.hypot(eye.x-head.x,eye.z-head.z);
        if(flat<130||flat>420||!inside(eye.x,eye.z)||clear(shot.eye.x,shot.eye.z,dx,dz)<1)continue;
        const cost=rate(eye,frame(eye,aim),best)+step*.15;
        if(cost<best&&missing<lack){best=cost;goal.x=eye.x;goal.y=eye.y;goal.z=eye.z;found=true;}
      }
      if(found)break;
    }
    return found;
  }
  function glide(dt){
    if(!goal.on)return;
    const dx=goal.x-shot.eye.x,dy=goal.y-shot.eye.y,dz=goal.z-shot.eye.z,far=Math.hypot(dx,dy,dz);
    if(far<.5){goal.on=false;goal.speed=0;return;}
    // Off gently, and gently to a stop.
    goal.speed=Math.min(GLIDE,goal.speed+45*dt,Math.max(3,Math.sqrt(2*30*far)));
    const k=Math.min(1,goal.speed*dt/far);
    shot.eye.x+=dx*k;shot.eye.y+=dy*k;shot.eye.z+=dz*k;
  }
  const gn=[0,0];
  let turns=null;
  const ready=import('./camera_turns.js').then(m=>{turns=m.createTurns({place,frame,hidden,inside,trunk:TK,EDGE});}).catch(()=>{});   // without it the older search goes on
  function cutTo(e,a){copy(shot.eye,e);copy(left,e);copy(shot.aim,a);on=true;since=bad=dull=0;gn.fill(0);goal.on=false;goal.speed=0;nudge=0;restart();}
  function release(){if(on){on=false;since=0;}goal.on=false;goal.speed=0;nudge=0;bad=dull=0;job=ONE;back=false;turns?.reset();rest=0;gn.fill(0);restart();}
  const copy=(a,b)=>{a.x=b.x;a.y=b.y;a.z=b.z;};
  return {
    shot,
    get on(){return on;},
    reset(){release();still=0;since=HOLD;faces.known=false;},
    /** The viewer takes the view in mid-glide: it is held where the lens stands, not where it was going. */
    keep(lens,lensAim){
      if(!on)return;
      copy(shot.eye,lens);copy(shot.aim,lensAim);goal.on=false;goal.speed=0;
    },
    /**
     * `now`: {head, fx, fz, dogs, tan, aspect, base, baseAim, urgent}; `base` is the view to use without
     * this. `urgent`: somebody was called, so do not wait for him to settle. `allowed`: the camera is free
     * for it. `held`: the viewer has taken it, so nothing changes. `cut`: the shot has just jumped.
     */
    cut:false,
    current:0,
    ready,
    tick(dt,now,{allowed,moving,held=false}){
      this.cut=false;
      since+=dt;
      if(!allowed||moving){still=0;release();return false;}
      still+=dt;
      if(held)return on;
      if(!now.urgent&&still<STILL)return on;
      if(!scene){scene=now;restart();}
      scene=now;solid=boxes();follow(dt);
      // The dogs have left the room: back to the camera that films him.
      alone=on&&!scene.dogs.length?alone+dt:0;
      if(alone>2&&!blind()){release();alone=0;return false;}
      if(on){
        turns?.remember(shot.aim);
        glide(dt);
        // The lens turns only when somebody nears the edge, and never lets him go.
        let edge=place(shot.eye,shot.aim,scene.head);
        for(const dog of scene.dogs)edge=Math.max(edge,Math.min(1.2,place(shot.eye,shot.aim,dog)));
        if(turns?.near)copy(aim,turns.aimAt(shot.eye));else frame(shot.eye,aim);
        const k=1-Math.exp(-dt*2.2*Math.max(0,Math.min(1,(edge-CALM)/(EDGE-CALM))));
        shot.aim.x+=(aim.x-shot.aim.x)*k;shot.aim.y+=(aim.y-shot.aim.y)*k;shot.aim.z+=(aim.z-shot.aim.z)*k;
        if(place(shot.eye,shot.aim,scene.head)>.95)copy(shot.aim,aim);
        if(turns?.gliding)turns.limit(shot.eye,shot.aim,dt);
      }
      const dn=!!scene.lap&&!scene.seat, sd=on&&dn, view=on?shot.eye:now.base, at=on?shot.aim:now.baseAim;
      let aw2=false;rest-=dt;
      for(let n=0;n<gn.length;n++){
        const dog=scene.dogs[n];
        gn[n]=dn&&dog&&place(view,at,dog)>EDGE?gn[n]+dt:0;
        if(gn[n]>=OUT&&!dog.going&&Math.hypot(pace[n].x,pace[n].z)<12)aw2=true;
      }
      check-=dt;
      if(check<=0){
        check=.25;
        seen=pen(on?shot.eye:now.base);
        this.current=(on?rate(shot.eye,shot.aim):rate(now.base,now.baseAim))+seen;
        // A spot once taken is kept while it shows everybody, also when he turns his back for a moment.
        bad=(on&&turns?.aside(shot.eye,scene)||(sd||turns?.near?hid||sh:on?missing>0||losing(shot.eye,shot.aim):this.current>GOOD))?bad+.25:0;
        dull=!sd&&on&&!missing&&this.current>GOOD?dull+.25:Math.min(dull,0);
        // Not at once after a cut, and one glide at a time.
        // Nor for a dog on her way: the place was chosen for where she will be.
        let awaited=false;for(const d of scene.dogs)if(d.going)awaited=true;
        if(on&&!scene.lap&&!awaited&&bad>=SOON&&since>1&&!goal.on&&(nudge-=.25)<=0){nudge=.5;if(nearby()){goal.on=true;goal.speed=0;}}
      }
      // Look for another place only when one may be needed, and then fast: they keep moving meanwhile.
      const hold=sd?HOLD:now.hold??HOLD;
      const tired=dull>=DULL&&since>=SETTLED&&!goal.on;
      if(!dn){back=false;turns?.reset();}
      else if(on&&!back&&turns){
        const t=turns.step(dt,{scene,solid,shot,since,free:check<.25,urgent:bad>=BAD});
        if(t===2)back=true;
        else if(t){if(t!==1){cutTo(t.eye,t.aim);this.cut=true;}return on;}
      }
      const want=back||aw2&&rest<=0&&since>=7?ALL:!sd?ONE:bad&&since>=hold-.5?ONE:-1;
      if(want<0||want===ONE&&!sd&&(!bad&&!tired||since<hold-.5&&!(now.urgent&&!on))||!on&&!scene.dogs.length&&!scene.seat&&!blind()){if(next)restart();job=ONE;return on;}
      if(want!=job){job=want;restart();}
      if(next<CANDIDATES){
        foresee();
        for(let left=now.urgent&&(!on||bad)?CALLED:MANY;left>0&&next<CANDIDATES;)if(tryOne(next++))left--;
        today();
        return on;
      }
      if(final<SHORT-1){
        // They have moved on while the places were tried: rate the winners as things stand now.
        for(let left=!scene.lap?8:check<.25?1:0;left>0&&final<SHORT-1;left--){
          const f=finalists[++final];
          if(f.cost===Infinity)continue;
          f.cost=prospect(f);f.lost=hid||sh;const lap=scene.lap;
          if(lap)for(const q of[coming,scene.dogs])for(const d of q)if(!d.going&&place(f,aim,d)>EDGE)f.lost=true;
        }
        return on;
      }
      if(scene.lap&&check>=.25)return on;
      let best=finalists[0], fl=null;
      for(const f of finalists){
        if(f.cost<best.cost)best=f;
        if(f.cost<Infinity&&!f.lost&&(!fl||f.cost<fl.cost))fl=f;
      }
      if(job!=ONE){
        if(since<8&&!back){rest=8-since;}
        else if(fl&&apart(fl,on?shot.eye:now.base)>=SAME){
          copy(shot.aim,frame(fl,aim));cutTo(fl,shot.aim);this.cut=true;
        }else if(back){copy(shot.aim,frame(turns.home,aim));cutTo(turns.home,shot.aim);this.cut=true;}
        else rest=RETRY;
        back=false;
        restart();job=ONE;
        return on;
      }
      if(scene.lap&&fl)best=fl;
      const due=now.settled!==false&&(tired||bad>=(goal.on&&!now.urgent?2.5:BAD)&&since>=hold||now.urgent&&!on&&this.current>GOOD);
      if(had===null){had=on?prospect(shot.eye):prospect(now.base,now.baseAim);if(scene.lap)return on;}   // measured as the others are, or it would be changed for itself
      // Nor back to the place it has just glided away from.
      const same=on&&(apart(best,shot.eye)<SAME||since<BACKTO&&apart(best,left)<SAME);
      let g2=!!scene.lap&&best===fl&&(hid||sh);
      if(scene.lap&&best===fl)for(const d of scene.dogs)if(!d.going&&place(view,at,d)>EDGE)g2=true;
      // A view of the seat waits until he is in its picture, not walking by under the lens.
      let early=false;
      if(due&&scene.seat){
        foresee();frame(best,aim);today();
        early=place(best,aim,scene.head)>1||Math.hypot(best.x-scene.head.x,best.z-scene.head.z)<PASS;
      }
      if(due&&!early&&!same&&(g2||best.cost<had-(tired?MORE:GAIN)&&best.cost<(now.atMost??Infinity))){
        copy(shot.eye,best);copy(left,best);foresee();copy(shot.aim,frame(best,aim));today();
        on=this.cut=true;since=bad=dull=0;gn.fill(0);goal.on=false;goal.speed=0;nudge=0;
      }else if(due&&on&&prospect(now.base,now.baseAim)<Math.min(GOOD,had-GAIN))release();
      // Nothing better now: not another search in every frame.
      else if(tired)dull=-4;
      restart();
      return on;
    }
  };
}
