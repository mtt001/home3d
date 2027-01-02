// 洗手, at the basin where he washes his face: the same tap, stream, rail and towel (life_facewash.js),
// plus a pump bottle and a little foam. Coordinates are the basin's: +z to the mirror, +x his left.
// Palm space: +Y to the fingertips, -Z the palm face.
import {basinSet,wristLimit} from './life_facewash.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(t,a,b,r)=>smooth((t-a)/r)*smooth((b-t)/r);
const mix=(a,b,k)=>a+(b-a)*k;
export const HANDWASH_SECONDS=20, HANDWASH_STOW=3.4;
// When each hand pose is reached, and how long the move into it takes.
const KEYS=[[0,'rest',0],[0,'tapOn',1.05],[1.15,'low',.55],[1.7,'wet',.5],[3,'soap',.85],[4.8,'rub',.75],[7.25,'backR',.65],
  [9.25,'backL',.75],[11.35,'rinse',.75],[13.3,'low',.45],[13.75,'tapOff',.5],[14.55,'grab',.85],[15.45,'dryR',.75],
  [16.95,'dryL',.65],[18.15,'grab',.6],[18.75,'clear',.45],[19.2,'rest',.75]];
const STREAM={x:0,z:-1.3,top:95.3};
const PUMP={x:17,z:-7};

export function handwashBeat(t,stow=null){
  const out=stow==null?0:clamp(stow/HANDWASH_STOW);
  const lever=pulse(t,.95,14.55,.35)*(1-smooth((stow??0)-1.65)/1);
  const press=Math.max(pulse(t,3.85,4.25,.2),pulse(t,4.35,4.75,.2))*(1-smooth(out*4));
  const foam=smooth((t-4.4)/2.6)*(1-smooth((t-11.7)/1.6))*(1-smooth((stow??0)/1.1));
  const held=smooth((t-15.15)/.75)*smooth((18.6-t)/.75)*(1-smooth((stow??0)/1.1));
  const bend=smooth((t-.15)/1.2)*smooth((19.9-t)/1.15)*(1-smooth((out-.45)/.55));
  return {lever,press,foam,held,bend,out};
}

export function handwashRig(T,root,arms,model){
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen');
  const {base,face}=basinSet(T,root,head);
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const X=V(1,0,0),Y=V(0,1,0);
  const constrain=wristLimit(T,arms);
  // The bottle stays on the basin, like the rail; the soap and foam are only there while he washes.
  const stand=new T.Group();stand.name='handwash-bottle-stand';stand.visible=false;base.add(stand);
  const group=new T.Group();group.name='handwash-things';base.add(group);
  const add=(parent,geo,color,name,opts={})=>{
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.45,...opts}));m.name=name;parent.add(m);return m;
  };
  // The pump bottle on the rim at his left, its spout towards the bowl.
  const bottle=add(stand,new T.CylinderGeometry(2.6,2.9,10,18),0xd9b98c,'handwash-bottle');
  bottle.position.set(PUMP.x,90,PUMP.z);
  add(stand,new T.CylinderGeometry(1.2,1.2,2,12),0xf4f1ea,'handwash-neck').position.set(PUMP.x,96,PUMP.z);
  const pump=new T.Group();pump.name='handwash-pump';stand.add(pump);
  add(pump,new T.CylinderGeometry(.45,.45,3,8),0xf4f1ea,'handwash-stem').position.set(PUMP.x,97.5,PUMP.z);
  add(pump,new T.CylinderGeometry(1.7,1.7,1.2,14),0xf4f1ea,'handwash-cap').position.set(PUMP.x,99,PUMP.z);
  add(pump,new T.BoxGeometry(11,.8,1),0xf4f1ea,'handwash-spout').position.set(PUMP.x-6,98.8,PUMP.z);
  const soap=add(group,new T.SphereGeometry(1,10,8),0xf7f3e6,'handwash-soap');
  // Foam sits on the skin: places on the palm face and the back of the hand.
  const white=new T.MeshStandardMaterial({color:0xffffff,roughness:.9,transparent:true,opacity:.9});
  const ball=new T.SphereGeometry(1,8,6);
  const SPOTS=[[-1.6,3.2,-2],[.6,4.6,-2],[2.2,6.4,-1.7],[-.4,7.4,-2.1],[-3,6.6,-2],[1.2,9.6,-1.4],[-1.8,9.4,-1.6],
    [-1.4,4,1.2],[1.4,5.6,1.2],[-.2,8,1.1],[2.4,8.4,.9],[-2.6,7.4,1],[.6,2.6,1.3],[3.2,4.8,0]];
  const foam=['l','r'].map(()=>SPOTS.map(()=>{const m=new T.Mesh(ball,white);m.name='handwash-foam';group.add(m);return m;}));

  const basis=(finger,palm)=>{
    const z=palm.clone().normalize().negate(),y=finger.clone().addScaledVector(z,-finger.dot(z)).normalize();
    return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z));
  };
  // A hand by the middle of its palm.
  const CENTRE=V(0,6,0);
  const hand=(at,finger,palm)=>{const q=basis(finger,palm);return {p:at.clone().sub(CENTRE.clone().applyQuaternion(q)),q};};
  // Two hands meeting at `c`: `up` runs from the lower to the upper one.
  function pair(c,up,lower,low,high,{turnLow=false,turnHigh=true,slide=V(),gap=.4,sep=5}={}){
    const n=up.clone().normalize();
    const L={palm:n.clone(),finger:low[1]},U={palm:n.clone(),finger:high[1]};
    if(turnLow)L.palm.negate();
    if(turnHigh)U.palm.negate();
    const a=hand(c.clone().addScaledVector(n,-sep/2).addScaledVector(slide,-.35),low[1],L.palm);
    const b=hand(c.clone().addScaledVector(n,sep/2).addScaledVector(slide,.65),high[1],U.palm);
    const left=lower==='l'?a:b,right=lower==='l'?b:a;
    return {L:left,R:right,meet:{n,lower:lower==='l'?0:1,gap,w:1}};
  }
  const rest=i=>{
    const inv=base.getWorldQuaternion(Q()).invert(),rootQ=root.getWorldQuaternion(Q());
    const q=inv.multiply(rootQ).multiply(Q().setFromAxisAngle(Y,i?Math.PI/2:-Math.PI/2))
      .multiply(Q().setFromAxisAngle(V(0,0,1),Math.PI));
    return {p:base.worldToLocal(root.localToWorld(V(i?26:-26,85-root.position.y,-7))),q};
  };
  const tapHand=()=>{
    const q=Q().setFromAxisAngle(X,-Math.PI/2);
    return {p:V(-12,103,-3).sub(V(0,5,-2.2).applyQuaternion(q)),q};
  };
  const waiting=(s,y=97)=>hand(V(s*10,y,-12),V(-s*.4,-.4,.8),V(-s,0,0));
  // Palm to palm, the fingers of one hand across the other's.
  function rubbing(c,t,reach){
    const a=t*Math.PI*2/.85,slide=V(Math.sin(a)*.4*reach,0,Math.cos(a)*reach);
    return pair(c,V(.4,.92,0),'r',[0,V(.5,-.15,.85)],[1,V(-.5,-.15,.85)],{slide});
  }
  function backOf(c,t,lower){
    const s=lower==='r'?1:-1,a=t*Math.PI*2/.9;
    // The upper palm strokes along the back of the lower hand.
    const under=V(s*.35,-.25,.9),over=V(-s*.75,-.25,.6);
    return pair(c,V(0,1,0),lower,[0,under],[1,over],{turnLow:true,slide:V(s*Math.sin(a)*.8,0,Math.sin(a)*1.9),sep:4.2});
  }
  function drying(t,lower){
    const s=lower==='l'?1:-1,a=t*Math.PI*2/.75;
    return pair(V(0,101.8,-12.5),V(0,1,0),lower,[0,V(-s*.5,-.15,.85)],[1,V(s*.5,-.15,.85)],
      {slide:V(Math.sin(a)*2,0,Math.cos(a)*1.6),gap:1.5,sep:5.6});
  }
  const POSES={
    rest:()=>({L:rest(0),R:rest(1)}),
    tapOn:()=>({L:waiting(1),R:tapHand()}),
    tapOff:()=>({L:waiting(1),R:tapHand()}),
    // Down from the lever and in under the spout from below.
    clear:()=>({L:hand(V(15,97,-13),V(-.3,-.3,.9),V(-1,0,0)),R:hand(V(-17,97,-13),V(.3,-.3,.9),V(1,0,0))}),
    low:()=>({L:waiting(1),R:hand(V(-9,97,-11),V(.35,-.2,.92),V(1,0,0))}),
    wet:t=>rubbing(V(0,92.9,-5.2),t*.75,1.2),
    rinse:t=>rubbing(V(0,92.9,-5.2),t,2),
    rub:t=>rubbing(V(0,94,-10),t,2.3),
    backR:t=>backOf(V(0,93.5,-10),t,'r'),
    backL:t=>backOf(V(0,93.5,-10),t,'l'),
    // The right hand is under the spout while the left presses the pump.
    soap:(t,b)=>({
      R:hand(V(PUMP.x-13,93.8,PUMP.z-1),V(.65,-.1,.75),V(0,1,0)),
      L:hand(V(PUMP.x,101.9-b.press,PUMP.z),V(-.35,-.1,.93),V(0,-1,0))
    }),
    grab:()=>({L:hand(V(-8.5,101,-15.6),V(-.75,0,.65),V(0,0,1)),R:hand(V(-17,101,-15.6),V(-.2,.1,.97),V(0,0,1))}),
    dryR:t=>drying(t,'l'),
    dryL:t=>drying(t,'r')
  };
  // The pose at t: the latest key reached, blended from the one before. Hands pass wide of each other.
  function poseAt(t,b){
    let k=1;while(k+1<KEYS.length&&KEYS[k+1][0]<=t)k++;
    const [at,name,span]=KEYS[k],from=KEYS[k-1][1];
    const u=smooth((t-at)/span),goal=POSES[name](t,b);
    if(u>=1)return goal;
    return blend(POSES[from](t,b),goal,u,from,name);
  }
  function blend(a,z,u,from,to){
    const out={};
    // Out from or back to his sides, and to and from the towel, the hands go up and round.
    const far=from==='rest'||to==='rest'?1:0,towel=from==='grab'||to==='grab'?1:0;
    const pairs=a.meet&&z.meet?1:0,bump=Math.sin(Math.PI*u);
    for(const [i,k] of ['L','R'].entries()){
      const s=i?-1:1,p=a[k].p.clone().lerp(z[k].p,u);
      p.y+=(far*(i?13:21)+(towel?2:0))*bump;
      p.x+=s*(pairs*5+far*(i?8:11))*bump;
      p.z+=far*(i?6:8)*bump;
      p.z-=(pairs*2+(/^tap/.test(from+to)||/tap(On|Off)/.test(to)||to==='wet'||to==='soap'||to==='rub'||to==='low'||from==='rinse'?7:0))*bump;
      if(to==='wet'||from==='rinse')p.y+=6*bump;
      if(to==='grab'&&!i)p.z+=6*bump;
      if(to==='tapOff'&&i)p.y+=8*bump;
      if(from==='rub'||to==='soap')p.y+=3*bump;
      if(pairs&&a.meet.lower!==z.meet.lower&&to!=='rinse'||from==='wet'&&to==='soap')p.y+=4*bump;
      if(pairs)p.y+=(a.meet.lower===i?1:-1)*(a.meet.lower!==z.meet.lower?-1:0)*bump;
      out[k]={p,q:a[k].q.clone().slerp(z[k].q,u)};
    }
    // Contact is held only while both ends of the move are the same hold.
    const m=z.meet&&u>.5?z.meet:a.meet;
    if(m){
      const w=a.meet&&z.meet?(a.meet.lower===z.meet.lower?1:Math.abs(1-2*u)**2):smooth(u>.5&&z.meet?(u-.6)/.4:(.4-u)/.4);
      out.meet={...m,w:m.w*w,gap:a.meet&&z.meet?mix(a.meet.gap,z.meet.gap,u):m.gap};
    }
    return out;
  }
  // Stopped: the towel goes back, the tap is turned off, then his hands come down.
  function stowed(t,b,stow){
    const was=poseAt(t,handwashBeat(t));
    const keys=[[0,was,'was']];
    if(handwashBeat(t).held>0||t>14.55&&t<19.2)keys.push([1,POSES.grab(),'grab'],[1.75,POSES.clear(),'clear']);
    if(handwashBeat(t).lever>0){const from=keys.at(-1)[0];keys.push([from+.55,POSES.low(),'low'],[from+1.1,POSES.tapOff(),'tapOff'],[from+1.4,POSES.tapOff(),'tapOff']);}
    const last=keys.at(-1)[0];
    keys.push([Math.min(HANDWASH_STOW,Math.max(last+1.05,2)),POSES.rest(),'rest']);
    let k=1;while(k+1<keys.length&&keys[k][0]<stow)k++;
    const [at,goal,name]=keys[k],[from,prior,before]=keys[k-1];
    const u=smooth((stow-from)/(at-from));
    return u>=1?goal:blend(prior,goal,u,before,name);
  }

  // The drawn hands, measured along `n`: the top of one and the underside of the other, cell by cell.
  // While they meet the fingers hold still, so each hand is read from the skin once, in palm space.
  const CELL=.5;
  // (The drawn thumbs ease into place, so a reading is kept only briefly.)
  const point=V(),skin=[null,null];let read_at=-1;
  const onSkin=[null,null];
  function read(mesh,side){
    const count=mesh.geometry.attributes.position.count/2,bone=arms.sides[side?'R':'L'].palm;
    const o=bone.getWorldPosition(V()),q=bone.getWorldQuaternion(Q()).invert(),out=[];
    // The mesh holds the right hand first. The cuff (inside the sleeve) follows the forearm: left out.
    for(let j=side?0:count;j<(side?count:2*count);j++)
      out.push(mesh.getVertexPosition(j,V()).applyMatrix4(mesh.matrixWorld).sub(o).applyQuaternion(q));
    return out.filter(p=>p.y>2.5);
  }
  function surfaces(mesh,n,lower){
    const u=V(0,0,1).addScaledVector(n,-n.z).normalize(),w=n.clone().cross(u);
    const maps=[new Map(),new Map()];
    const inv=base.matrixWorld.clone().invert();
    if(Math.abs(clock-read_at)>.12){skin.fill(null);read_at=clock;}
    for(const side of [0,1]){
      skin[side]??=read(mesh,side);
      const bone=arms.sides[side?'R':'L'].palm,low=side===lower,map=maps[low?0:1];
      const o=bone.getWorldPosition(V()).applyMatrix4(inv),q=base.getWorldQuaternion(Q()).invert().multiply(bone.getWorldQuaternion(Q()));
      for(const local of skin[side]){
        point.copy(local).applyQuaternion(q).add(o);
        const key=Math.floor(point.dot(u)/CELL)*1000+Math.floor(point.dot(w)/CELL),h=point.dot(n);
        const old=map.get(key);
        if(old===undefined||(low?h>old:h<old))map.set(key,h);
      }
    }
    let gap=Infinity;
    for(const [key,h] of maps[0]){
      const top=maps[1].get(key);
      if(top!==undefined)gap=Math.min(gap,top-h);
    }
    return {gap,u,w,low:maps[0],high:maps[1]};
  }

  const last=[null,null],lastQ=[null,null];let clock=null,lift=0,measured=null;
  function idle(){
    group.visible=false;face.idle();clock=null;
  }
  const apply=(pose,x,z,cx=0,cy=0)=>{
    const t=pose.t||0,stow=pose.stow??null,b=handwashBeat(t,stow),weight=pose.weight;
    const time=t+(stow??0),dt=clock==null?Infinity:time-clock,near=dt>=0&&dt<=.12;
    if(!near){last.fill(null);lastQ.fill(null);lift=0;}
    clock=time;
    const bend=b.bend*weight;
    if(bend)arms.stoop?.(3.6*bend,null,0,true);
    if(spine)arms.turn(spine,Q().setFromAxisAngle(V(1,0,0).applyQuaternion(root.quaternion),-.5*bend));
    face.stand(pose,x,z,cx,cy);
    face.idle();
    group.visible=stand.visible=true;
    const baseQ=base.getWorldQuaternion(Q());
    const goal=stow==null?poseAt(t,b):stowed(t,b,stow);
    const mesh=root.getObjectByName('owner-hands');
    const targets=['L','R'].map((k,i)=>{
      const p=base.localToWorld(goal[k].p.clone()),q=baseQ.clone().multiply(goal[k].q);
      if(near&&last[i]){
        const d=last[i].distanceTo(p),step=170*dt;
        if(d>step)p.lerp(last[i],1-step/d);
        q.copy(lastQ[i].clone().rotateTowards(q,8*dt));
      }
      (last[i]??=V()).copy(p);(lastQ[i]??=Q()).copy(q);
      return {p,q};
    });
    const tap=pulse(t,.1,1.95,.6)+pulse(t,13.2,15,.6);
    const solve=(i,offset,free=false)=>{
      const side=i?'R':'L',p=targets[i].p.clone();
      if(offset)p.add(offset);
      const pole=V(i?1:-1,-.85,-.1).applyQuaternion(root.quaternion);
      arms.reachTo(p,side,{hand:targets[i].q,bend:pole,bendWeight:1,weight});
      // Leave room for the small turn the closing of the gap adds.
      if(!free)constrain(side,!!i&&tap>0,goal.meet?26:29.5);
    };
    for(const i of [0,1]){
      solve(i);
      // Fingers easy and nearly straight, so the palms can meet.
      arms.grip(i?'R':'L',.2*weight,-1.6+(goal.meet?0:2.4)*(1-b.bend));
    }
    // Close the two drawn hands to the gap between them.
    const meet=goal.meet;measured=null;
    if(mesh&&meet&&meet.w>0){
      const n=meet.n.clone(),axis=n.clone().applyQuaternion(baseQ);
      let want=0;
      // Keep the turn each wrist could make, so closing the gap only moves the hands.
      for(const i of [0,1])arms.sides[i?'R':'L'].palm.getWorldQuaternion(targets[i].q);
      for(let pass=0;pass<4;pass++){
        base.updateWorldMatrix(true,false);
        measured=surfaces(mesh,n,meet.lower);
        if(!Number.isFinite(measured.gap)||Math.abs(meet.gap-measured.gap)<.06)break;
        want+=(meet.gap-measured.gap)*meet.w;
        // Each hand takes half, the lower one the other way.
        for(const i of [0,1])solve(i,axis.clone().multiplyScalar((i===meet.lower?-.5:.5)*want),true);
      }
      measured=surfaces(mesh,n,meet.lower);
    }
    // Tap and water.
    face.lever.rotation.z=-.22*b.lever*weight;
    const flow=b.lever*weight,waterTime=t+(stow??0);
    let floor=85.25;
    const inv=base.matrixWorld.clone().invert();
    const frames=['L','R'].map(s=>arms.sides[s].palm).map(bone=>({o:bone.getWorldPosition(V()),q:bone.getWorldQuaternion(Q())}));
    // The stream ends on whatever hand is under it.
    if(mesh&&flow>.01){
      const m=inv.clone().multiply(mesh.matrixWorld);
      for(let j=0;j<mesh.geometry.attributes.position.count;j+=7){
        mesh.getVertexPosition(j,point).applyMatrix4(m);
        if(point.y>floor&&point.y<STREAM.top-.2&&Math.hypot(point.x-STREAM.x,point.z-STREAM.z)<1.3)floor=point.y;
      }
    }
    const top=STREAM.top,bottom=mix(top,floor,smooth(flow));
    face.stream.visible=flow>.015;
    face.stream.position.set(STREAM.x,(top+bottom)/2,STREAM.z);
    face.stream.scale.set(1,Math.max(.001,top-bottom),1);
    const splash=floor>86?flow:0;
    for(let j=0;j<face.drops.length;j++){
      const d=face.drops[j],k=(waterTime*1.7+j*.6180339)%1;
      d.visible=flow>.15&&(j<10||splash>.15);
      if(j<10){
        const edge=smooth(k/.12)*smooth((1-k)/.12);
        d.position.set(.45*Math.sin(j*2.1+waterTime*9),top-(top-bottom)*k,STREAM.z+.45*Math.cos(j*2.1+waterTime*9));
        d.scale.set(.2*edge,.65*edge,.2*edge);
      }else{
        const a=j*2.4;
        d.position.set(Math.cos(a)*4*k,floor+4*k-6*k*k,STREAM.z+Math.sin(a)*4*k);
        d.scale.setScalar(.28*splash*smooth(k/.15)*(1-k));
      }
    }
    // Pump, soap and foam.
    pump.position.y=-b.press*weight;
    const drop=pulse(t,3.95,4.95,.15)*(stow==null?1:1-smooth(stow*3));
    const fall=smooth((t-4)/.35);
    soap.visible=drop>.02;
    const cup=frames[1].o.clone().add(V(0,6,-2.4).applyQuaternion(frames[1].q)).applyMatrix4(inv);
    soap.position.set(PUMP.x-11,98.2,PUMP.z).lerp(cup,fall);
    soap.scale.set(.7*drop,.45*drop,.7*drop);
    // Each dab is set on the nearest point of the drawn skin, once, in palm space.
    if(mesh&&b.foam>0)for(const i of [0,1])onSkin[i]??=(skinNow=>SPOTS.map(a=>{const want=V(i?a[0]:-a[0],a[1],a[2]);
      return skinNow.reduce((best,p)=>p.distanceToSquared(want)<best.distanceToSquared(want)?p:best);}))(read(mesh,i).filter(p=>p.y<8.5&&Math.abs(p.x)<2.8));   // the palm: fingers and thumb move
    for(const [i,set] of foam.entries())for(const [j,m] of set.entries()){
      const size=b.foam*weight*(.5+.25*((j*7)%4)/3)*(.9+.1*Math.sin(t*5+j));
      m.visible=size>.04;
      if(!m.visible)continue;
      if(!onSkin[i]){m.visible=false;continue;}
      m.position.copy(onSkin[i][j]).applyQuaternion(frames[i].q).add(frames[i].o).applyMatrix4(inv);
      m.scale.setScalar(size);
    }
    // The towel comes off the rail into his hands and goes back.
    if(b.held>0){
      const k=b.held*weight,m=measured?.gap<Infinity?measured:null;
      const grips=frames.map(f=>f.o.clone().add(V(0,7,-2.6).applyQuaternion(f.q)).applyMatrix4(inv));
      const c=grips[0].clone().add(grips[1]).multiplyScalar(.5);
      face.shape((p,px,py,layer)=>{
        const rx=face.anchor.x+p.x,ry=face.anchor.y+p.y,rz=face.anchor.z+p.z;
        const dx=px*.62,dz=py*.55;
        const out=Math.max(0,Math.hypot(dx*.8,dz)-4.5);
        let y=c.y+.3-out*.95+layer*.35;
        const hx=c.x+dx*(1-.012*out*out),hz=c.z+dz*(1-.02*out);
        // Over the lower hand and under the upper one.
        if(m){
          const key=Math.floor(V(hx,y,hz).dot(m.u)/CELL)*1000+Math.floor(V(hx,y,hz).dot(m.w)/CELL);
          const low=m.low.get(key),high=m.high.get(key);
          if(high!==undefined)y=Math.min(y,high-.5+layer*.35);
          if(low!==undefined)y=Math.max(y,low+.2+layer*.35);
        }
        p.set(mix(rx,hx,k),mix(ry,y,k)+3*Math.sin(Math.PI*k),mix(rz,hz,k)-4*Math.sin(Math.PI*k));
      });
    }
  };
  apply.idle=()=>{if(group.visible)idle();};
  return apply;
}
