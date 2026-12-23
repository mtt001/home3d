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
const OVER=335;                  // cm: a change of rooms goes over the walls (280), not through them
export const GLANCE={every:14,for:4};   // s: 全家 when they are apart
const AZ=[30,-30,55,-55,85,-85,115,-115,150,-150,180,0].map(d=>d*Math.PI/180);
const BAD=110, PATIENCE=.75, REST=3;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t*t*(3-2*t);

/**
 * `clear(x,z,dx,dz)`: the part of the way from (x,z) no wall cuts off. `inside(x,z)`: a spot in a room.
 * `room(x,z)`: which room. `boxes()`: furniture boxes. `cx,cy`: plan centre.
 */
export function createChoiceView({clear,inside,room,boxes,cx,cy}){
  const view={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const want={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const points=[{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:0}];
  const centre={x:0,y:0,z:0}, probe={x:0,y:0,z:0};
  const best={bearing:0,cost:Infinity};
  // The picture last shown, and the glide from it.
  const from={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  let body=null, subject='', count=0, size=1, dist=200, rise=60, facing=0, bearing=null, bad=0, since=REST, check=0;
  let shots=0, glance=0, shown='auto', t=1, lift=0, tan=1, aspect=1.33;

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
    let dx=Math.sin(angle)*dist, dz=Math.cos(angle)*dist;
    const open=clear(centre.x,centre.z,dx,dz);
    dx*=open;dz*=open;
    out.eye.x=centre.x+dx;out.eye.z=centre.z+dz;
    // Pushed close by a wall, it looks down a little more instead.
    out.eye.y=centre.y+rise+(1-open)*70;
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
  function rate(angle){
    const open=place(angle,probeShot), e=probeShot.eye;
    let cost=(1-open)*160+(1-Math.cos(angle-facing))*30;
    if(!inside(e.x,e.z))cost+=300;
    if(e.y>centre.y+rise+80)cost+=80;
    for(let i=0;i<count;i++){
      const seen=look(e,probeShot.aim,points[i]);
      cost+=seen===2?150:seen===1?(i>2?120:i?60:140):0;
    }
    return cost;
  }
  const probeShot={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  function choose(){
    best.cost=Infinity;
    for(const off of AZ){
      const angle=facing+off, cost=rate(angle);
      if(cost<best.cost){best.cost=cost;best.bearing=angle;}
    }
    bearing=best.bearing;bad=since=0;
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
    frameOwner(owner);
    let x0=Math.min(owner.x,owner.head.x),x1=Math.max(owner.x,owner.head.x),
      z0=Math.min(owner.z,owner.head.z),z1=Math.max(owner.z,owner.head.z);
    for(const d of dogs){
      const x=d.x-cx,z=d.y-cy;
      x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
      point(x,(d.elevation||0)+40,z);
    }
    centre.x=(x0+x1)/2;centre.z=(z0+z1)/2;
    const wide=Math.hypot(x1-x0,z1-z0)/2+45;
    dist=clamp(Math.max(wide/(tan*aspect*.8),dist+40),220,420);rise=Math.max(75,owner.head.y+20-centre.y);
  }
  const together=(owner,dogs)=>dogs.length>1&&dogs.every(d=>room(d.x-cx,d.y-cy)===room(owner.x,owner.z));

  function copy(to,source){to.x=source.x;to.y=source.y;to.z=source.z;}
  return {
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
      if(next==='family'&&owner&&!together(owner,dogs)){
        // Apart: stay with him, and look at a dog now and then.
        glance+=dt;
        const cycle=GLANCE.every+GLANCE.for, turn=Math.floor(glance/cycle);
        dog=glance%cycle>=GLANCE.every&&dogs.length&&!held?dogs[turn%dogs.length]:null;
        who=dog?dog.id:'owner';
      }else if(next==='family')who='family';
      else{glance=0;if(dog)who=dog.id;}
      if(next==='auto'||next==='overview'){subject='';bearing=null;return null;}
      const key=id+'/'+who;
      let fresh=key!==subject;
      if(fresh){subject=key;bearing=null;since=REST;}
      view.who=who;
      const fixed=PLACES[next];
      if(fixed){
        view.eye.x=fixed.eye[0]-cx;view.eye.y=fixed.eye[2];view.eye.z=fixed.eye[1]-cy;
        view.aim.x=fixed.aim[0]-cx;view.aim.y=fixed.aim[2];view.aim.z=fixed.aim[1]-cy;
        view.key=key;return view;
      }
      body=dog?owner:null;
      if(dog)frameDog(dog);
      else if(!owner)return null;
      else if(who==='family')frameFamily(owner,dogs);
      else frameOwner(owner);
      if(bearing===null){choose();fresh=true;}
      since+=dt;check-=dt;
      if(!held&&!fresh&&check<=0){
        check=.25;
        bad=rate(bearing)>BAD?bad+.25:0;
        if(bad>=PATIENCE&&since>=REST){
          // Another side only when it is clearly better.
          const old=bearing, current=rate(old);
          choose();
          if(best.cost<current-60){shots++;fresh=true;}else bearing=old;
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
        shown=key;t=0;copy(from.eye,lastEye);copy(from.aim,lastAim);
        const dx=eye.x-from.eye.x,dz=eye.z-from.eye.z;
        lift=clear(from.eye.x,from.eye.z,dx,dz)<1?Math.max(0,OVER-Math.min(from.eye.y,eye.y)):0;
      }
      if(t>=1)return false;
      t=Math.min(1,t+dt/GLIDE);
      const s=ease(t);
      eye.x=from.eye.x+(eye.x-from.eye.x)*s;eye.y=from.eye.y+(eye.y-from.eye.y)*s+lift*Math.sin(Math.PI*s);
      eye.z=from.eye.z+(eye.z-from.eye.z)*s;
      aim.x=from.aim.x+(aim.x-from.aim.x)*s;aim.y=from.aim.y+(aim.y-from.aim.y)*s;aim.z=from.aim.z+(aim.z-from.aim.z)*s;
      return true;
    },
    reset(){subject='';bearing=null;shown='auto';t=1;glance=0;}
  };
}
