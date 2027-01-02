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
// The pump bottle stands beside the tap, past his hands as the camera sees them.
export const PUMP={x:15,z:9.5};
// How far the trunk and the neck lean, in radians: nearly upright, looking down at his hands.
// The towel's way round a hand, across and through the palm, in palm space: hanging, under, over.
const WRAP=[[7.5,-9],[6.6,-5.6],[3.8,-3.5],[0,-3.4],[-3.8,-3.3],[-5.9,-1.4],[-5.6,1],[-3.4,2.6],[0,2.8],[2.8,2.5],[5,.9]];
const TOGETHER=[-.05,0,.05,.09];
const LEAN=.31,NECK=.2,HEAD=.14;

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
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen'),neck=model.getObjectByName('Neck');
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
  // A 6 by 15 cm bottle with a short spout towards the bowl.
  const bottle=add(stand,new T.CylinderGeometry(2.7,3,10.5,18),0xd9b98c,'handwash-bottle');
  bottle.position.set(PUMP.x,90.25,PUMP.z);
  add(stand,new T.CylinderGeometry(1.2,1.2,1.6,12),0xf4f1ea,'handwash-neck').position.set(PUMP.x,96.3,PUMP.z);
  const pump=new T.Group();pump.name='handwash-pump';stand.add(pump);
  add(pump,new T.CylinderGeometry(.45,.45,2,8),0xf4f1ea,'handwash-stem').position.set(PUMP.x,97.8,PUMP.z);
  add(pump,new T.CylinderGeometry(1.5,1.5,1.2,14),0xf4f1ea,'handwash-cap').position.set(PUMP.x,99.2,PUMP.z);
  const spout=add(pump,new T.BoxGeometry(3.6,.8,1),0xf4f1ea,'handwash-spout');
  spout.position.set(PUMP.x-2.2,99.2,PUMP.z-1.8);spout.rotation.y=-.7;
  const soap=add(group,new T.SphereGeometry(1,10,8),0xf7f3e6,'handwash-soap');
  // Lather: small flat bubbles of many sizes, close together, one instanced mesh, riding on the skin.
  const EACH=340;
  const lather=new T.InstancedMesh(new T.SphereGeometry(1,8,5),
    new T.MeshStandardMaterial({color:0xffffff,emissive:0x777a7c,roughness:.8,transparent:true,opacity:.8,depthWrite:false}),2*EACH);
  lather.name='handwash-foam';lather.frustumCulled=false;group.add(lather);
  const spots=[null,null];
  // Triangles of one drawn hand, spread over palm, back and fingers.
  function pick(mesh,i){
    const index=mesh.geometry.index.array,half=index.length/2,from=i?0:half;
    const bone=arms.sides[i?'R':'L'].palm,o=bone.getWorldPosition(V()),q=bone.getWorldQuaternion(Q()).invert();
    const out=[],p=V(),corner=V(),{skinIndex,skinWeight}=mesh.geometry.attributes;
    const thumbed=id=>[0,1,2,3].some(c=>skinWeight.getComponent(id,c)>.05&&/thumb/.test(mesh.skeleton.bones[skinIndex.getComponent(id,c)].name));
    // Evenly over the skin, at a point inside each triangle.
    for(let n=0;out.length<EACH&&n<9000;n++){
      const j=from+3*Math.floor((n*.6180339887%1)*half/3),ids=[index[j],index[j+1],index[j+2]];
      let u=n*.7548776662%1,v=n*.5698402909%1;if(u+v>1){u=1-u;v=1-v;}
      const at=[1-u-v,u,v];p.set(0,0,0);
      ids.forEach((id,c)=>p.addScaledVector(mesh.getVertexPosition(id,corner),at[c]));
      p.applyMatrix4(mesh.matrixWorld).sub(o).applyQuaternion(q);
      const apart=out.length<200?.75:.45;
      // (Not the thumb: its two joints are set after this act has run.)
      if(p.y>3.5&&p.y<16.5&&!ids.some(thumbed)&&(n>7000||out.every(k=>k.p.distanceTo(p)>apart)))out.push({ids,y:p.y,p:p.clone(),at});
    }
    return out;
  }
  const A=V(),B=V(),C=V(),N=V(),AB=V(),SIZE=V(),M=new T.Matrix4(),turned=Q(),Z=V(0,0,1);
  // `grown` 0..1 while he rubs; `washed` 0..1 takes it off from the fingertips down.
  function foamUp(mesh,grown,washed,inv){
    const front=18-16*washed;
    for(const i of [0,1]){
      spots[i]??=pick(mesh,i);
      for(let j=0;j<EACH;j++){
        const spot=spots[i][j],birth=j*.7548776662%1;
        const k=spot?smooth((grown-birth*.7)/.3)*smooth((front-spot.y)/1.5):0;
        if(k<.02){lather.setMatrixAt(i*EACH+j,M.makeScale(0,0,0));continue;}
        for(const [v,id] of [[A,spot.ids[0]],[B,spot.ids[1]],[C,spot.ids[2]]])mesh.getVertexPosition(id,v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
        N.copy(C).sub(A).cross(AB.copy(B).sub(A)).normalize();
        const vary=j*.5698402909%1,r=k*(.15+.35*vary*vary),thick=r*.5,w=spot.at;
        A.multiplyScalar(w[0]).addScaledVector(B,w[1]).addScaledVector(C,w[2]).addScaledVector(N,thick*.5);
        turned.setFromUnitVectors(Z,N);
        lather.setMatrixAt(i*EACH+j,M.compose(A,turned,SIZE.set(r,r,thick)));
      }
    }
    lather.instanceMatrix.needsUpdate=true;
  }

  const wrap=new T.SplineCurve(WRAP.map(([x,z])=>new T.Vector2(x,z))),at=new T.Vector2();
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
    const a=hand(c.clone().addScaledVector(n,-sep/2).addScaledVector(slide,-.5),low[1],L.palm);
    const b=hand(c.clone().addScaledVector(n,sep/2).addScaledVector(slide,.5),high[1],U.palm);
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
    return {p:V(-12,105.5,2).sub(V(0,5,-2.2).applyQuaternion(q)),q};
  };
  const waiting=(s,y=97)=>hand(V(s*10,y,-12),V(-s*.4,-.4,.8),V(-s,0,0));
  // Palm to palm, hands nearly along each other, sliding about one and a half times a second.
  function rubbing(c,t,reach,dip=-.25){
    const a=t*Math.PI*3,slide=V(Math.sin(a)*.25*reach,0,Math.sin(a)*reach);
    const q=pair(c,V(.4,.92,0),'r',[0,V(.17,dip,.95)],[1,V(-.17,dip,.95)],{slide});
    q.curl={L:.75,R:.75};
    return q;
  }
  // Low and flat, so they pass under the spout.
  const wetting=(t,reach)=>{const q=rubbing(V(0,91.15,-7.7),t,reach,-.03);q.curl={L:.4,R:.4};return q;};
  function backOf(c,t,lower){
    const s=lower==='r'?1:-1,a=t*Math.PI*3;
    // The upper palm strokes along the back of the lower hand, its fingers over the edge.
    const q=pair(c,V(0,1,0),lower,[0,V(s*.15,-.3,.94)],[1,V(-s*.22,-.3,.93)],
      {turnLow:true,slide:V(s*Math.sin(a)*.5,0,Math.sin(a)*2.4),sep:4.2});
    q.curl=lower==='r'?{L:1.15,R:.25}:{L:.25,R:1.15};
    return q;
  }
  function drying(t,lower){
    const s=lower==='l'?1:-1,a=t*Math.PI*2/.75;
    const q=pair(V(0,101,-12),V(0,1,0),lower,[0,V(-s*.3,-.15,.9)],[1,V(s*.3,-.15,.9)],
      {turnLow:lower==='r',slide:V(Math.sin(a)*1.5,0,Math.cos(a)*2.2),gap:1.2+.5*Math.max(0,Math.sin(a*1.5)),sep:5.4});
    q.curl={L:.55,R:.55};
    return q;
  }
  const POSES={
    rest:()=>({L:rest(0),R:rest(1)}),
    tapOn:()=>({L:waiting(1),R:tapHand()}),
    tapOff:()=>({L:waiting(1),R:tapHand()}),
    // Down from the lever and in under the spout from below.
    clear:()=>({L:hand(V(15,97,-13),V(-.3,-.3,.9),V(-1,0,0)),R:hand(V(-11,98,-9),V(.3,-.3,.9),V(1,0,0))}),
    low:()=>({L:waiting(1),R:hand(V(-5.5,96,-8.5),V(.35,-.2,.92),V(1,0,0))}),
    wet:t=>wetting(t*.75,1.6),
    rinse:t=>wetting(t,2.4),
    rub:t=>rubbing(V(0,96,-11.5),t,2.6),
    backR:t=>backOf(V(0,96,-11.5),t,'r'),
    backL:t=>backOf(V(0,96,-11.5),t,'l'),
    // The right hand is under the spout while the left presses the pump.
    soap:(t,b)=>({
      R:hand(V(PUMP.x-7.8,90.8,PUMP.z-5.6),V(-.06,0,1),V(-.25,1,0)),
      L:hand(V(PUMP.x+.5,101.9-b.press,PUMP.z-.5),V(-.3,-.1,.95),V(0,-1,0))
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
      if(from==='rinse')p.y+=6*bump;
      if(to==='wet')p.z-=7*bump;
      if(to==='grab'&&!i)p.z+=6*bump;
      if(to==='tapOff'&&i){p.y+=8*bump;p.z+=4*bump;}
      if(to==='soap')p.z-=6*bump;
      if(from==='rinse'&&!i)p.z-=4*bump;
      if(from==='soap')p.z-=6*bump;
      if(from==='was'&&i)p.z-=7*bump;
      if(from==='rub'||to==='soap')p.y+=3*bump;
      if(pairs&&a.meet.lower!==z.meet.lower&&to!=='rinse'||from==='wet'&&to==='soap')p.y+=4*bump;
      if(pairs)p.y+=(a.meet.lower===i?1:-1)*(a.meet.lower!==z.meet.lower?-1:0)*bump;
      out[k]={p,q:a[k].q.clone().slerp(z[k].q,u)};
    }
    const ca=a.curl??{L:.25,R:.25},cz=z.curl??{L:.25,R:.25};
    out.curl={L:mix(ca.L,cz.L,u),R:mix(ca.R,cz.R,u)};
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
    const lean=(bone,a,axis=X)=>{if(bone&&a)arms.turn(bone,Q().setFromAxisAngle(axis.clone().applyQuaternion(root.quaternion),-a));};
    if(bend)arms.stoop?.(1.2*bend,null,0,true);
    lean(spine,LEAN*bend);
    // The right shoulder comes forward to take the soap from beside the tap.
    lean(spine,-.3*bend*pulse(t,3,5.1,.7)*(stow==null?1:1-smooth(stow)),Y);
    lean(neck,NECK*bend);lean(head,HEAD*bend);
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
    // Fingers together and a little curled round the other hand.
    const fingers=(side,curl)=>{
      const s=arms.sides[side];
      arms.grip(side,weight,curl*b.bend+.4*(1-b.bend));
      const axis=V(0,0,1).applyQuaternion(s.palm.getWorldQuaternion(Q()));
      for(let f=0;f<s.fingers.length;f++)if(s.fingers[f]?.[0])
        arms.turn(s.fingers[f][0],Q().setFromAxisAngle(axis,s.sign*TOGETHER[f]*b.bend*weight));
    };
    const solve=(i,offset,free=false)=>{
      const side=i?'R':'L',p=targets[i].p.clone();
      if(offset)p.add(offset);
      // Elbows in while the hands work together, out at the tap and the towel.
      const pole=V((i?1:-1)*mix(.7,.25,pulse(t,1.6,14,.5)*(1-pulse(t,3,5.6,.7))*(1-smooth((stow??0)*2))),-.85,.45).applyQuaternion(root.quaternion);
      arms.reachTo(p,side,{hand:targets[i].q,bend:pole,bendWeight:1,weight});
      // Leave room for the small turn the closing of the gap adds.
      if(!free)constrain(side,!!i&&tap>0,goal.meet?26:29.5);
    };
    for(const i of [0,1]){
      solve(i);
      fingers(i?'R':'L',goal.curl?.[i?'R':'L']??.25);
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
    const splash=flow;
    // Water also drips from his fingertips while his hands are wet.
    const wet=Math.max(pulse(t,2,3.6,.3),pulse(t,11.6,13.8,.3))*(stow==null?1:1-smooth(stow*2))*weight;
    for(let j=0;j<face.drops.length;j++){
      const d=face.drops[j],k=(waterTime*1.7+j*.6180339)%1;
      d.visible=j<18?flow>.15:wet>.15;
      if(j>=18){
        const f=frames[j&1],from=V((j%4-1.5)*1.3,12+(j%3)*2,-1).applyQuaternion(f.q).add(f.o).applyMatrix4(inv),k2=(waterTime*2.3+j*.6180339)%1;
        d.position.set(from.x,Math.max(85.2,from.y-1-k2*k2*11),from.z);
        d.scale.set(.25*wet,.45*wet,.25*wet);
      }else if(j<10){
        const edge=smooth(k/.12)*smooth((1-k)/.12);
        d.position.set(.45*Math.sin(j*2.1+waterTime*9),top-(top-bottom)*k,STREAM.z+.45*Math.cos(j*2.1+waterTime*9));
        d.scale.set(.2*edge,.65*edge,.2*edge);
      }else{
        const a=j*2.4;
        d.position.set(Math.cos(a)*6*k,floor+7*k-9*k*k,STREAM.z+Math.sin(a)*6*k);
        d.scale.setScalar(.5*splash*smooth(k/.12)*(1-.7*k));
      }
    }
    // Pump, soap and foam.
    pump.position.y=-b.press*weight;
    const drop=pulse(t,3.95,4.95,.15)*(stow==null?1:1-smooth(stow*3));
    const fall=smooth((t-4)/.35);
    soap.visible=drop>.02;
    const cup=frames[1].o.clone().add(V(0,6,-2.4).applyQuaternion(frames[1].q)).applyMatrix4(inv);
    soap.position.set(PUMP.x-3.6,98.6,PUMP.z-2.9).lerp(cup,fall);
    soap.scale.set(.7*drop,.45*drop,.7*drop);
    const grown=smooth((t-4.5)/2.4)*(1-smooth((stow??0)/1.1))*weight,washed=smooth((t-11.7)/1.5);
    lather.visible=!!mesh&&grown>.02&&washed<1;
    if(lather.visible)foamUp(mesh,grown,washed,inv);
    // The towel comes off the rail, lies in his upper palm and goes round that hand, and goes back.
    if(b.held>0){
      const k=b.held*weight,turn=smooth((t-16.95)/.65);
      const wraps=[1,0].map(i=>({o:frames[i].o,q:frames[i].q,e:i?1:-1}));   // right hand first, then left
      const round=(w,s,px)=>{
        // Across the hand: hanging, under the palm, round its edge, over its back.
        const c=wrap.getPoint(clamp(s/30),at);
        // The edges lie a little closer than the middle, so it sits round the hand like cloth.
        const snug=1-.12*(px/14)**2;
        return V(w.e*c.x*snug,9.5+px*.43,c.y*snug).applyQuaternion(w.q).add(w.o).applyMatrix4(inv);
      };
      face.shape((p,px,py,layer)=>{
        const rx=face.anchor.x+p.x,ry=face.anchor.y+p.y,rz=face.anchor.z+p.z;
        const s=py+15+layer*.4,q=round(wraps[0],s,px);
        if(turn>0)q.lerp(round(wraps[1],s,px),turn);
        q.y+=.12*Math.sin(px*.6+py*.35)+layer*.3;
        p.set(mix(rx,q.x,k),mix(ry,q.y,k)+3*Math.sin(Math.PI*k),mix(rz,q.z,k)-4*Math.sin(Math.PI*k));
      });
    }
  };
  apply.idle=()=>{if(group.visible)idle();};
  return apply;
}
