// Once he has settled in his seat the family view takes turns, like a film editor: wide with everybody,
// then nearer and from before him, where his face and what he does can be seen, and wide again.
// Loaded after the first picture (camera_family.js).
const APART=8, WIDE=10, HELD=11.5;          // s between changes; s before the near view is wanted, and before the wide one
const TURNS=[0,20,-20,35,-35,50,-50], FAR=[235,260,285], HIGH=[135,165];   // near places: degrees from where he faces, cm
const FACE=.55, BESIDE=90;                // cosine of the widest angle to his face; cm: a dog that is with him
const NONE=[];
const SPOTS=TURNS.length*FAR.length*HIGH.length;

// `lens`: place, frame, hidden, inside and the limits of camera_family.js.
export function createTurns({place,frame,hidden,inside,trunk,EDGE}){
  const at=()=>({x:0,y:0,z:0});
  const copy=(to,p)=>{to.x=p.x;to.y=p.y;to.z=p.z;};
  const home=at(), homeAim=at(), pick=at(), trial=at(), near=at(), point=at(), was=at(), dogY=[0,0];
  const cut={eye:null,aim:null};
  let scene=null, solid=null, calm=0, next=-1, low=Infinity, wait=0;

  // A near view looks with the dogs if he stays well inside, else at him.
  function aimAt(e){
    const h=scene.head;
    if(place(e,frame(e,near),h)>.7){near.x=h.x;near.y=h.y-30;near.z=h.z;}
    return near;
  }
  const beside=d=>Math.hypot((d.going?d.tx:d.x)-scene.lap.x,(d.going?d.tz:d.z)-scene.lap.z)<BESIDE;
  function seen(e,ahead,y){
    const l=scene.lap,dogs=scene.dogs;point.x=l.x+l.fx*ahead;point.y=y;point.z=l.z+l.fz*ahead;
    // A dog on his lap may cover him.
    scene.dogs=NONE;const clear=!hidden(e,point);scene.dogs=dogs;
    return clear;
  }
  // How much a near view from `e` lacks; Infinity when his face or body cannot be seen in it.
  function lacks(e){
    const h=scene.head, l=scene.lap, dx=e.x-h.x, dz=e.z-h.z, flat=Math.hypot(dx,dz)||1, far=Math.hypot(flat,e.y-h.y);
    const front=(l.fx*dx+l.fz*dz)/flat;
    if(far<215||far>300||front<FACE||!inside(e.x,e.z))return Infinity;
    for(const {min,max} of solid)
      if(Math.hypot(Math.max(min.x-e.x,0,e.x-max.x),Math.max(min.y-e.y,0,e.y-max.y),Math.max(min.z-e.z,0,e.z-max.z))<25)return Infinity;
    const a=aimAt(e);
    if(place(e,a,h)>.8||hidden(e,h))return Infinity;
    for(const t of trunk)if(!seen(e,t[0],t[1]))return Infinity;
    let cost=(1-front)*100+Math.abs(far-250)*.3+(seen(e,22,75)?0:70)+(seen(e,25,50)?0:70);
    for(const d of scene.dogs){
      if(place(e,a,d)>EDGE){if(beside(d))return Infinity;cost+=150;}
      else if(hidden(e,d))cost+=80;
    }
    return cost;
  }
  function spot(i){
    const l=scene.lap, turn=TURNS[i%TURNS.length]*Math.PI/180, far=FAR[(i/TURNS.length|0)%FAR.length];
    const c=Math.cos(turn), s=Math.sin(turn);
    trial.x=l.x+(l.fx*c-l.fz*s)*far;trial.z=l.z+(l.fz*c+l.fx*s)*far;trial.y=HIGH[i/(TURNS.length*FAR.length)|0];
    return trial;
  }
  const to=(eye,aim)=>{cut.eye=eye;cut.aim=aim;return cut;};

  const turns={
    near:false, aimAt,
    home,
    reset(){turns.near=false;calm=0;next=-1;wait=0;},
    // 0: nothing to do here; 1: busy; 2: a wide view with everybody must be searched; else where to cut.
    step(dt,{scene:now,solid:boxes,shot,since,free,urgent}){
      scene=now;solid=boxes;
      const h=scene.head;
      let still=Math.hypot(h.x-was.x,h.y-was.y,h.z-was.z)<=12*dt;
      for(let n=0;n<dogY.length;n++){const d=scene.dogs[n];if(d&&Math.abs(d.y-dogY[n])>40*dt)still=false;dogY[n]=d?.y??0;}
      copy(was,h);calm=still?calm+dt:0;
      if(turns.near){
        let left=false;
        for(const d of scene.dogs)if(beside(d)&&place(shot.eye,shot.aim,d)>EDGE)left=true;
        if(since<APART||calm<.5||!(since>=HELD||left||urgent)||!free)return 1;
        // Back to the wide view it came from, if that still holds everybody; else another one.
        turns.near=false;
        copy(homeAim,frame(home,homeAim));
        return !hidden(home,h)&&scene.dogs.every(d=>place(home,homeAim,d)<=EDGE)?to(home,homeAim):2;
      }
      if(next<0){
        wait-=dt;
        if(calm<1||wait>0||since<WIDE-1.5)return 0;
        // A wide view that already shows his face from near is both.
        if(lacks(shot.eye)<Infinity){wait=4;return 0;}
        next=0;low=Infinity;return 1;
      }
      if(next<SPOTS){
        // One place a frame, and not beside the check of the running view.
        if(free){const cost=lacks(spot(next++));if(cost<low){low=cost;copy(pick,trial);}}
        return 1;
      }
      if(since<WIDE||calm<1||!free)return 1;
      next=-1;
      if(low<Infinity&&lacks(pick)<Infinity){copy(home,shot.eye);turns.near=true;return to(pick,aimAt(pick));}
      wait=4;return 0;
    }
  };
  return turns;
}
