// Who or where the camera looks, chosen with two taps in the 鏡頭 menu or by voice (owner 12/23).
// 自動 is the old behaviour. A person or a dog is followed from a bearing that stays put in the room;
// dragging keeps the choice and turns round the same subject. The rooms are three fixed views.
// Scene centimetres, y up. Nothing is allocated per frame.
import {boxEntry} from './fpv_workout_view.js';

export const CHOICES=[['auto','自動','Auto'],['owner','主人','Owner'],['maji','瑪吉','Maji'],['sara','莎拉','Sara'],
  ['family','全家','Family'],['living','客廳','Living room'],['kitchen','廚房','Kitchen'],['window','窗邊','Window'],
  ['overview','鳥瞰','Overview']];
export const DOG_OF={maji:'狗-1',sara:'狗-2'};
const KEY='home3d.camera';
const session=()=>{try{return globalThis.sessionStorage??null;}catch{return null;}};
const PLACE_KEY='home3d.places';   // the viewer's own fixed views, kept on this device only
const local=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
const spot=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
/** The fixed views the viewer has stored, {living?:{eye,aim},…} in plan centimetres. */
export function storedPlaces(storage=local()){
  const out={};
  try{
    const kept=JSON.parse(storage?.getItem(PLACE_KEY)||'{}');
    for(const id in PLACES)if(spot(kept?.[id]?.eye)&&spot(kept[id].aim))out[id]=kept[id];
  }catch{}
  return out;
}

/** The choice, kept for this session. A stored 鳥瞰 is not restored: a reload always opens indoors. */
export function createChoice(storage=session()){
  let id='auto';
  try{const kept=storage?.getItem(KEY);if(kept!=='overview'&&CHOICES.some(c=>c[0]===kept))id=kept;}catch{}
  const listeners=new Set();
  return {
    get id(){return id;},
    set(next){
      if(!CHOICES.some(c=>c[0]===next))return false;
      id=next;
      try{storage?.setItem(KEY,next);}catch{}
      for(const run of listeners)run(id);
      return true;
    },
    on(run){listeners.add(run);return ()=>listeners.delete(run);}
  };
}
export const cameraChoice=createChoice();

// Fixed places in plan centimetres, lens height and aim height in cm.
export const PLACES={
  living:{eye:[912,362,205],aim:[700,160,55]},
  kitchen:{eye:[445,605,168],aim:[250,605,90]},
  window:{eye:[880,250,165],aim:[700,40,100]}
};
export const GLIDE=1;            // s for a change of view
const SAME=200;                  // cm: an aim that moved less than this is still on the same spot
const ROUND=110;                   // cm: nearer the point looked at, a straight way goes over the top of him
const ROUND_PACE=350;              // cm/s along that way round, on average
const OVER=335;                  // cm: a change of rooms goes over the walls (280), not through them
const AZ=[30,-30,55,-55,85,-85,115,-115,150,-150,180,0].map(d=>d*Math.PI/180);
const BAD=110, PATIENCE=.75, REST=3;
const LEVEL=[0], LIFTS=[0,55,100], LEVEL_REACH=[1], REACHES=[1,1.35,.8];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t*t*(3-2*t);

/** A sitting or lying dog can carry her head over her chest, well short of where a walking dog has it.
 *  全家 keeps that spot in the picture too: judged only further out, a close lens cut her face off. */
export const sitting=state=>state==='sit'||state==='down';

/**
 * `clear(x,z,dx,dz)`: the part of the way from (x,z) no wall cuts off. `inside(x,z)`: a spot in a room.
 * `boxes()`: furniture boxes. `cx,cy`: plan centre.
 */
export function createChoiceView({clear,inside,boxes,cx,cy,storage=local()}){
  let own=storedPlaces(storage);
  const view={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const want={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const points=[{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0}];
  const centre={x:0,y:0,z:0};
  const best={bearing:0,cost:Infinity,missing:0,lift:0,reach:1};
  // Higher or farther than usual, when that is what it takes to see everyone.
  let lifted=0, reach=1, missing=0, family=false;
  const mates=[], chests=[];
  // The picture last shown, and the glide from it.
  const from={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  // Which way round him the glide goes (+1, -1), or 0: straight there.
  let round=0, swept=0;   // swept: the turn still to make, kept unbroken while the spot aimed for drifts
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // The two spots as bearings and distances from what each looks at.
  function arc(eye,aim){
    const ax=from.eye.x-from.aim.x,az=from.eye.z-from.aim.z,bx=eye.x-aim.x,bz=eye.z-aim.z,a=Math.atan2(az,ax);
    return {a,turn:wrap(Math.atan2(bz,bx)-a),r0:Math.hypot(ax,az),r1:Math.hypot(bx,bz),ax,az,bx,bz};
  }
  const sweep=turn=>turn*round<0&&Math.abs(turn)>.3?turn+round*2*Math.PI:turn;
  function way(eye,aim){
    const {a,turn,r0,r1,ax,az,bx,bz}=arc(eye,aim), dx=bx-ax,dz=bz-az;
    const near=Math.max(0,Math.min(1,-(ax*dx+az*dz)/(dx*dx+dz*dz||1)));
    if(Math.hypot(ax+dx*near,az+dz*near)>=Math.min(ROUND,r0,r1))return 0;
    // The short way round, unless a wall is in it and the long way is freer.
    const blocked=sweep=>[.25,.5,.75].filter(s=>{const t=a+sweep*s,r=Math.max(ROUND,r0+(r1-r0)*s);return clear(aim.x,aim.z,Math.cos(t)*r,Math.sin(t)*r)<1;}).length;
    const short=turn<0?-1:1;
    return blocked(turn-short*2*Math.PI)<blocked(turn)?-short:short;
  }
  let body=null, subject='', count=0, size=1, dist=200, rise=60, facing=0, bearing=null, bad=0, since=REST, check=0;
  let shots=0, shown='auto', t=1, length=GLIDE, lift=0, tan=1, aspect=1.33;

  function look(e,a,p){
    let fx=a.x-e.x,fy=a.y-e.y,fz=a.z-e.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const r=Math.hypot(fx,fz)||1, rx=-fz/r, rz=fx/r, ux=-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy;
    const x=p.x-e.x,y=p.y-e.y,z=p.z-e.z, ahead=x*fx+y*fy+z*fz;
    if(ahead<20||Math.abs(x*rx+z*rz)>.9*ahead*tan*aspect||Math.abs(x*ux+y*uy+z*uz)>.9*ahead*tan)return 2;
    const far=Math.hypot(x,y,z), solid=boxes();
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      if(p.x>box.min.x&&p.x<box.max.x&&p.y>box.min.y&&p.y<box.max.y&&p.z>box.min.z&&p.z<box.max.z)continue;
      if(boxEntry(box,e,x/far,y/far,z/far)<far-6)return 1;
    }
    return body&&behind(e,p)?1:0;
  }
  // He stands between the lens and a dog: an upright post of his height.
  function behind(e,p){
    const x=p.x-e.x,z=p.z-e.z, k=clamp(((body.x-e.x)*x+(body.z-e.z)*z)/(x*x+z*z||1),0,1);
    return k<.9&&Math.hypot(e.x+x*k-body.x,e.z+z*k-body.z)<28&&e.y+(p.y-e.y)*k<body.head.y+18;
  }
  // The lens for a bearing: clipped by the walls, and over any furniture it would be in.
  function place(angle,out){
    let dx=Math.sin(angle)*dist*reach, dz=Math.cos(angle)*dist*reach;
    const open=clear(centre.x,centre.z,dx,dz);
    dx*=open;dz*=open;
    out.eye.x=centre.x+dx;out.eye.z=centre.z+dz;
    // Pushed close by a wall, it looks down a little more instead.
    out.eye.y=centre.y+rise+lifted+(1-open)*70;
    const solid=boxes();
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      if(out.eye.x>box.min.x-12&&out.eye.x<box.max.x+12&&out.eye.z>box.min.z-12&&out.eye.z<box.max.z+12&&
        out.eye.y>box.min.y-12&&out.eye.y<box.max.y+15)out.eye.y=box.max.y+15;
    }
    out.eye.y=Math.min(262,out.eye.y);
    out.aim.x=centre.x;out.aim.y=centre.y;out.aim.z=centre.z;
    return open;
  }
  // His legs in a dog's picture: worst between the lens and her, still large just behind her.
  function looms(e,a){
    const fx=a.x-e.x,fz=a.z-e.z,x=body.x-e.x,z=body.z-e.z,far=Math.hypot(x,z),to=Math.hypot(fx,fz);
    if(!(far>1&&to>1)||far>to*2.6)return 0;
    const across=Math.abs(x*fz-z*fx)/(far*to), along=(x*fx+z*fz)/(far*to);
    if(Math.atan2(across,along)>Math.atan(tan*aspect)+Math.atan2(22,far))return 0;
    return clamp((to*2.6-far)/(to*1.6),0,1)*200;
  }
  function rate(angle){
    const open=place(angle,probeShot), e=probeShot.eye;
    let cost=(1-open)*160+(1-Math.cos(angle-facing))*30+lifted*.25+Math.abs(reach-1)*60;
    if(!inside(e.x,e.z))cost+=300;
    if(e.y>centre.y+rise+lifted+80)cost+=80;
    missing=0;
    for(let i=0;i<count;i++){
      const seen=look(e,probeShot.aim,points[i]);
      cost+=seen===2?150:seen===1?(i>2?120:i?60:140):0;
      // His face and, in 全家, each dog's head: the ones that must be in, the nearest dog above all.
      if(family&&seen&&(i===0||i>2)){missing+=i===3?2:1;cost+=i===3?250:150;}
    }
    // Only whether it is in the frame: what hides it is judged at the point above.
    if(family)for(const p of chests)if(look(e,probeShot.aim,p)===2){missing++;cost+=150;}
    if(body&&!family)cost+=looms(e,probeShot.aim);
    return cost;
  }
  const probeShot={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  function choose(){
    best.cost=Infinity;
    const lifts=body?LIFTS:LEVEL, reaches=family?REACHES:LEVEL_REACH;
    for(let l=0;l<lifts.length;l++)for(let r=0;r<reaches.length;r++){
      lifted=lifts[l];reach=reaches[r];
      for(const off of AZ){
        const angle=facing+off, cost=rate(angle);
        if(cost<best.cost){best.cost=cost;best.bearing=angle;best.missing=missing;best.lift=lifted;best.reach=reach;}
      }
    }
    bearing=best.bearing;lifted=best.lift;reach=best.reach;bad=since=0;
  }
  const point=(x,y,z)=>{const p=points[count++];p.x=x;p.y=y;p.z=z;};
  // His face first (it decides the bearing), then the floor under him and his hands' height.
  function ownerPoints(owner){
    const h=owner.head;
    point(h.x,h.y+10,h.z);
    point(owner.x,8,owner.z);
    point(h.x+owner.fx*25,Math.max(35,h.y-55),h.z+owner.fz*25);
  }
  function dogPoints(d){
    const x=d.x-cx,z=d.y-cy,y=d.elevation||0, c=Math.cos(d.heading??0), s=Math.sin(d.heading??0);
    point(x+24*c,y+40,z+24*s);
    point(x+14*c,y+4,z+14*s);
    point(x-18*c,y+30,z-18*s);
  }
  function frameOwner(owner){
    count=0;ownerPoints(owner);
    const h=owner.head, top=h.y+22;
    centre.x=owner.x*.5+h.x*.5;centre.z=owner.z*.5+h.z*.5;centre.y=top*.52;
    // Head to feet fills about three quarters of the height.
    size=top;dist=clamp(top*.5/(.74*tan),150,260);rise=Math.max(30,h.y+12-centre.y);
    facing=Math.atan2(owner.fx,owner.fz);
  }
  function frameDog(d){
    count=0;dogPoints(d);
    const x=d.x-cx,z=d.y-cy,y=d.elevation||0;
    centre.x=x+6*Math.cos(d.heading??0);centre.z=z+6*Math.sin(d.heading??0);centre.y=y+26;
    dist=120;rise=55;facing=Math.atan2(Math.cos(d.heading??0),Math.sin(d.heading??0));
  }
  function frameFamily(owner,dogs){
    frameOwner(owner);chests.length=0;
    let x0=Math.min(owner.x,owner.head.x),x1=Math.max(owner.x,owner.head.x),
      z0=Math.min(owner.z,owner.head.z),z1=Math.max(owner.z,owner.head.z);
    for(const d of dogs){
      const c=Math.cos(d.heading??0),n=Math.sin(d.heading??0),x=d.x-cx+24*c,z=d.y-cy+24*n;
      // Her body too, not only her head; sitting, the spot over her chest.
      const chest=sitting(d.state),bx=d.x-cx+(chest?6*c:0),bz=d.y-cy+(chest?6*n:0);
      chests.push({x:bx,y:(d.elevation||0)+(chest?34:28),z:bz});
      x0=Math.min(x0,x,bx);x1=Math.max(x1,x,bx);z0=Math.min(z0,z,bz);z1=Math.max(z1,z,bz);
      point(x,(d.elevation||0)+40,z);
    }
    centre.x=(x0+x1)/2;centre.z=(z0+z1)/2;
    const wide=Math.hypot(x1-x0,z1-z0)/2+45;
    dist=clamp(Math.max(wide/(tan*aspect*.8),dist+40),220,420);rise=Math.max(75,owner.head.y+20-centre.y);
  }
  // The dogs in his part of the home: near, with no wall between. Nearest first.
  function around(owner,dogs){
    mates.length=0;
    for(const d of dogs){
      const dx=d.x-cx-owner.x,dz=d.y-cy-owner.z;
      if(Math.hypot(dx,dz)<450&&clear(owner.x,owner.z,dx,dz)>=1)mates.push(d);
    }
    const away=d=>Math.hypot(d.x-cx-owner.x,d.y-cy-owner.z);
    if(mates.length>1&&away(mates[1])<away(mates[0])-40)mates.reverse();
    return mates;
  }
  function copy(to,source){to.x=source.x;to.y=source.y;to.z=source.z;}
  const plan=p=>[Math.round(p.x+cx),Math.round(p.z+cy),Math.round(p.y)];
  return {
    /** Keep the picture now shown (scene cm) as the fixed view `id`. */
    store(id,eye,aim){
      if(!PLACES[id])return false;
      own={...own,[id]:{eye:plan(eye),aim:plan(aim)}};
      try{storage?.setItem(PLACE_KEY,JSON.stringify(own));}catch{return false;}
      return true;
    },
    restorePlaces(){own={};try{storage?.removeItem(PLACE_KEY);}catch{}},
    /**
     * `id`: a choice that applies now ('auto' for none). `scene`: {owner:{x,z,head,fx,fz}|null, dogs (plan),
     * tan, aspect}. `held`: the viewer has turned the view, so the bearing stays. Returns the wanted
     * {eye,aim} with its subject, or null for 自動.
     */
    tick(dt,id,scene,held=false){
      tan=scene.tan;aspect=scene.aspect;
      let next=id, dog=null, who=id;
      const {owner,dogs}=scene;
      if(DOG_OF[id]){
        dog=dogs.find(d=>d.id===DOG_OF[id]);
        if(!dog){next='owner';who='owner';}
      }
      // 全家 stays with him when no dog is in his part of the home; camera_hint.js says where they are.
      if(next==='family')who=owner&&around(owner,dogs).length?'family':'owner';
      else if(dog)who=dog.id;
      if(next==='auto'||next==='overview'){subject='';bearing=null;return null;}
      const key=id+'/'+who+(who==='family'&&mates.length<2?'/'+mates[0]?.id:'');
      let fresh=key!==subject;
      if(fresh){subject=key;bearing=null;since=REST;}
      view.who=who;
      const fixed=own[next]??PLACES[next];
      if(fixed){
        view.eye.x=fixed.eye[0]-cx;view.eye.y=fixed.eye[2];view.eye.z=fixed.eye[1]-cy;
        view.aim.x=fixed.aim[0]-cx;view.aim.y=fixed.aim[2];view.aim.z=fixed.aim[1]-cy;
        view.key=key;return view;
      }
      family=who==='family';body=dog||family?owner:null;
      if(dog)frameDog(dog);
      else if(!owner)return null;
      else if(family)frameFamily(owner,mates);
      else frameOwner(owner);
      if(fresh){lifted=0;reach=1;}
      if(bearing===null){choose();fresh=true;}
      since+=dt;check-=dt;
      if(!held&&!fresh&&check<=0){
        check=.25;
        const lacking=rate(bearing);
        bad=lacking>BAD||family&&missing?bad+.25:0;
        if(bad>=PATIENCE&&since>=(body?1.5:REST)){
          // Another side only when it is clearly better, or shows someone the old one lost.
          const old=bearing, height=lifted, length=reach, current=rate(old), lost=missing;
          choose();
          if(best.cost<current-60||family&&best.missing<lost){shots++;fresh=true;}
          else{bearing=old;lifted=height;reach=length;}
        }
      }
      place(bearing,want);
      if(fresh){copy(view.eye,want.eye);copy(view.aim,want.aim);}
      else{
        const e=1-Math.exp(-5*dt), a=1-Math.exp(-9*dt);
        view.eye.x+=(want.eye.x-view.eye.x)*e;view.eye.y+=(want.eye.y-view.eye.y)*e;view.eye.z+=(want.eye.z-view.eye.z)*e;
        view.aim.x+=(want.aim.x-view.aim.x)*a;view.aim.y+=(want.aim.y-view.aim.y)*a;view.aim.z+=(want.aim.z-view.aim.z)*a;
      }
      view.key=key+'#'+shots;
      return view;
    },
    /**
     * Glide from what was shown into the view about to be shown (`eye`, `aim`, changed in place).
     * `key` names that view; `lastEye`, `lastAim` are what the lens shows now.
     */
    glide(dt,key,eye,aim,lastEye,lastAim){
      if(key!==shown){
        // The automatic view leaping while it still looks at the same spot is the lens going round a
        // corner or into an activity's shot, not a change of room: eased, never lifted over the walls.
        const same=key.startsWith('auto~')&&shown.startsWith('auto')&&Math.hypot(aim.x-lastAim.x,aim.z-lastAim.z)<SAME;
        shown=key;t=0;copy(from.eye,lastEye);copy(from.aim,lastAim);
        const dx=eye.x-from.eye.x,dz=eye.z-from.eye.z;
        // A wide swing takes longer: no faster than 90 degrees a second on average.
        const ax=lastAim.x-lastEye.x,ay=lastAim.y-lastEye.y,az=lastAim.z-lastEye.z, bx=aim.x-eye.x,by=aim.y-eye.y,bz=aim.z-eye.z;
        const swing=Math.acos(clamp((ax*bx+ay*by+az*bz)/(Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz)||1),-1,1))*180/Math.PI;
        length=GLIDE*Math.max(1,swing/90);
        lift=!same&&clear(from.eye.x,from.eye.z,dx,dz)<1?Math.max(0,OVER-Math.min(from.eye.y,eye.y)):0;
        round=same?way(eye,aim):0;
        if(round){const b=arc(eye,aim);swept=sweep(b.turn);length=Math.max(length,Math.abs(swept)*Math.max(ROUND,(b.r0+b.r1)/2)/ROUND_PACE);}
      }
      if(t>=1)return false;
      t=Math.min(1,t+dt/length);
      const s=ease(t), bend=round?arc(eye,aim):null;
      eye.x=from.eye.x+(eye.x-from.eye.x)*s;eye.y=from.eye.y+(eye.y-from.eye.y)*s+lift*Math.sin(Math.PI*s);
      eye.z=from.eye.z+(eye.z-from.eye.z)*s;
      aim.x=from.aim.x+(aim.x-from.aim.x)*s;aim.y=from.aim.y+(aim.y-from.aim.y)*s;aim.z=from.aim.z+(aim.z-from.aim.z)*s;
      if(bend){
        // Round him: the bearing turns the chosen way and the distance never closes to less than ROUND.
        swept+=wrap(bend.turn-swept);
        const a=bend.a+swept*s, straight=bend.r0+(bend.r1-bend.r0)*s;
        const r=straight+Math.max(0,ROUND-straight)*Math.min(1,s*4,(1-s)*4);
        eye.x=aim.x+Math.cos(a)*r;eye.z=aim.z+Math.sin(a)*r;
      }
      return true;
    },
    reset(){subject='';bearing=null;lifted=0;reach=1;shown='auto';t=1;}
  };
}

/**
 * No jump cuts (plan P1-02): when the wanted view leaps between two frames (a door, sitting down, a change
 * of automatic camera), the key changes, so `glide` eases into it. The viewer's own hand is followed at once.
 */
export function createLeapGuard(){
  let had=false, ex=0,ey=0,ez=0, dx=0,dy=0,dz=1, leaps=0;
  return {
    key(name,eye,aim,dt,direct=false){
      let x=aim.x-eye.x,y=aim.y-eye.y,z=aim.z-eye.z;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
      if(had&&!direct){
        const turn=Math.acos(clamp(x*dx+y*dy+z*dz,-1,1))*180/Math.PI;
        if(Math.hypot(eye.x-ex,eye.y-ey,eye.z-ez)>8+500*dt||turn>4+90*dt)leaps++;
      }
      had=true;ex=eye.x;ey=eye.y;ez=eye.z;dx=x;dy=y;dz=z;
      return name+'~'+leaps;
    },
    reset(){had=false;}
  };
}
