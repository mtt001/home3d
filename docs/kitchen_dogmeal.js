// The dogs' meal at the coffee corner (owner 12/27): cooked chicken breast snipped with kitchen
// scissors over the two cream dishes, then kibble from the small red-lidded jar. Loaded after the
// first picture. Positions are in the counter's frame (kitchen_coffee.js): cm, y above the worktop.
// Every held thing moves by translation from where it stands (the jar also tips), so it leaves and
// lands exactly where it was.
import { shaftGrip } from './life_tool_grip.js';
import { mergeKitchen,setDishFill } from './kitchen_static.js';
import { STOW, MEAL_SECONDS } from './life_brew_schedule.js';
import { dishFood, MEAL_SPOT } from './kitchen_coffee.js';

// Wrist places while he carries a dish in each hand: [right, forward, up], elbows at about a right angle.
// Carry level above the paper filter until he steps away from the counter.
export const CARRY=[[-13,23,112],[13,23,112]];
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
const track=(t,keys)=>{
  if(t<=keys[0][0])return keys[0][1].slice();
  for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
    const [a,p]=keys[i-1],[b,q]=keys[i];return lerp(p,q,ease((t-a)/(b-a)));
  }
  return keys.at(-1)[1].slice();
};
const up=(p,h)=>[p[0],p[1]+h,p[2]];

const {chicken:C,scissors:S,jar:J,lid:L,bowlA:A,bowlB:B}=MEAL_SPOT;
const LONG=5.5,SHORT=2;                     // chicken below the fingers, before and after
const CUT=[[5.6,9.2],[11.8,15.4]],POUR=[[24.2,26.2],[27.4,29.4]];
const SNIPS=7;
/** How much chicken hangs below the left hand at time t. */
const below=t=>LONG-(LONG-SHORT)*(CUT.reduce((n,[a,b])=>n+clamp((t-a)/(b-a)),0)/2);
// Grip points. A waiting hand hangs in front of him, clear of the worktop.
const IDLE_L=[2,12,-29],IDLE_R=[-17,12,-29];
const over=(dish,h)=>[dish[0],h,dish[2]];
const AT_A=over(A,18),AT_B=over(B,18);
// The scissors' grip, behind the chicken: the blades reach 8 cm toward it.
const snip=(at,t)=>[at[0]-9,at[1]-below(t)+2.2,at[2]];
const pourAt=dish=>[dish[0]-3.1,15,dish[2]];
const WAIT=[13,16,-14];

function gripL(t){
  const drop=[C[0],C[1]-(LONG-SHORT),C[2]];
  return track(t,[[0,IDLE_L],[1.2,up(C,9)],[2,C],[2.4,C],[3.2,up(C,13)],[4.6,AT_A],[9.4,AT_A],[11,AT_B],[15.6,AT_B],
    [16.8,up(drop,13)],[17.6,drop],[18,drop],[18.8,up(drop,11)],[19.6,up(L,7)],[20.3,L],[20.7,L],[21.4,up(L,9)],
    [22.6,WAIT],[30.8,WAIT],[31.8,up(L,9)],[32.6,L],[33,L],[33.8,up(L,7)],[35.2,IDLE_L]]);
}
function gripR(t){
  return track(t,[[0,IDLE_R],[1.6,IDLE_R],[2.8,up(S,9)],[3.6,S],[4,S],[4.6,up(S,13)],[5.4,snip(AT_A,5.4)],
    [9.3,snip(AT_A,9.3)],[9.9,up(snip(AT_A,9.3),8)],[10.9,up(snip(AT_B,10.9),8)],[11.6,snip(AT_B,11.6)],
    [15.5,snip(AT_B,15.5)],[16.8,up(S,14)],[17.8,S],[18.2,S],[19,up(S,11)],[21.4,up(J,11)],[22.2,J],[22.6,J],
    [23.2,up(J,13)],[24.2,pourAt(A)],[26.2,pourAt(A)],[27.4,pourAt(B)],[29.4,pourAt(B)],[30.2,up(J,13)],
    [31,J],[31.4,J],[31.8,up(J,9)],[33,[-15,15,-22]],[35.2,IDLE_R]]);
}
// When each hand has its fingers round something: [from, to].
const HOLDS={chicken:[2,18,0],lid:[20.3,32.8,0],scissors:[3.6,18,1],jar:[22.2,31.2,1]};
const held=(name,t)=>{const [a,b]=HOLDS[name];return ease((t-a)/.25)*ease((b-t)/.25);};
const tilt=t=>1.85*POUR.reduce((n,[a,b])=>n+ease((t-a+.2)/.6)*ease((b+.2-t)/.6),0);

// The end of the counter work: each hand goes to the near end of its dish (left: A), then lifts it.
const TAKE=[35.2,36.4],LIFT=[36.7,MEAL_SECONDS-.2];
const grasped=dish=>[dish[0],1.5,dish[2]-HAND.back-1.5];

// Up from the counter into the walking hold: each dish comes back toward him first, clear of the
// grinder and the cone, and the left one gives way to the right.
const VIA=[[[-16,20],[-14,22]],[[-4,20],[6,20]]];
export function liftPath(at,side,k){
  const u=1-k,[p,q]=VIA[side],end=CARRY[side];
  const on=n=>u*u*u*at[n]+3*u*u*k*p[n]+3*u*k*k*q[n]+k*k*k*end[n];
  return [on(0),on(1),at[2]+(end[2]-at[2])*ease(k*1.7)];
}

/** Everything at one moment; `stow` is the time since he was told to stop. */
export function mealPlan(t,stow=null){
  const clock=Math.min(MEAL_SECONDS,Math.max(0,t));
  const w=stow==null?1:1-ease(stow/STOW);
  const grips=[gripL(clock),gripR(clock)];
  let lean=tilt(clock);
  const holds={};
  for(const name of Object.keys(HOLDS))holds[name]=held(name,clock);
  if(w<1){
    // Finish returning the tool before relaxing the arm. The last part of
    // the stow opens the fingers while the tool stays on its support.
    const release=ease((stow/STOW-.78)/.22);
    for(const name in holds)holds[name]*=1-release;
    lean*=w;
    // What is in a hand goes home over the things on the worktop; an empty hand just comes back.
    const home={chicken:[C[0],C[1]-(LONG-below(clock)),C[2]],lid:L,scissors:S,jar:J};
    const idle=[IDLE_L,IDLE_R];
    for(const side of [0,1]){
      const name=Object.keys(HOLDS).find(n=>HOLDS[n][2]===side&&clock>=HOLDS[n][0]-.2&&clock<HOLDS[n][1]+.2);
      const goal=name?home[name]:idle[side];
      grips[side]=lerp(goal,grips[side],w);
      grips[side][1]+=8*Math.sin(Math.PI*w)*Math.min(1,Math.hypot(grips[side][0]-goal[0],grips[side][2]-goal[2])/8+(name?0:1));
    }
  }
  const take=ease((clock-TAKE[0])/(TAKE[1]-TAKE[0]))*w,lift=ease((clock-LIFT[0])/(LIFT[1]-LIFT[0]))*w;
  return {t:clock,grips,lean,holds,below:below(clock),take,lift,
    snipping:stow==null&&CUT.some(([a,b])=>clock>=a&&clock<b)};
}

function dishShape(T,add,cyl,g){
  const cream='#f2e5c9';
  add(g,cyl(1,.82,3.8,28,true),cream,0,2,0).scale.set(4.4,1,10);
  add(g,cyl(1,1,.45,28),cream,0,.5,0).scale.set(3.7,1,8.5);
  const rim=add(g,new T.TorusGeometry(1,.065,6,28),cream,0,3.9,0);rim.rotation.x=Math.PI/2;rim.scale.set(4.4,10,1);
  for(const s of [-1,1]){
    const loop=add(g,new T.TorusGeometry(1.55,.4,6,16),cream,0,3.25,s*10.2);loop.rotation.x=Math.PI/2;loop.scale.y=.72;
  }
  mergeKitchen(T,g);
}
// The wrist sits this far behind a dish's middle and under its foot: the fingers lie beneath it.
export const HAND={back:9,under:2.6};
/** A full dish for the walk to the feeding place; `fill` takes the food down as a dog eats. */
export function servedDish(T){
  const mats=new Map();
  const mat=c=>{if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.55,side:T.DoubleSide,transparent:true}));return mats.get(c);};
  const add=(g,geo,c,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat(c));m.position.set(x,y,z);g.add(m);return m;};
  const cyl=(a,b,h,n=20,open=false)=>new T.CylinderGeometry(a,b,h,n,1,open);
  const g=new T.Group();g.name='life-served-dish';
  dishShape(T,add,cyl,g);
  const bits=dishFood(0,0);
  const food=new T.InstancedMesh(new T.IcosahedronGeometry(.72,0),new T.MeshStandardMaterial({roughness:.6,transparent:true}),bits.length);
  food.name='life-served-food';food.frustumCulled=false;
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),size=new T.Vector3(),colour=new T.Color();
  bits.forEach((bit,i)=>{
    size.set(1,bit.kind==='kibble'?.75:1,1);
    food.setMatrixAt(i,m.compose(p.set(bit.at[0],bit.at[1],bit.at[2]),q.setFromEuler(e.set(0,bit.a,0)),size));
    food.setColorAt(i,colour.set({chicken:'#e2c19a',kibble:'#523624',greens:'#638b32'}[bit.kind]));
  });
  g.add(food);
  return {group:g,fill:k=>{food.count=Math.round(bits.length*clamp(k));},
    fade:o=>{for(const x of g.children){x.material.opacity=o;x.material.depthWrite=o>=1;}}};
}
/** Palm up, fingers forward, thumbs out: the hand that carries a dish from underneath. */
export function trayHands(T,root,arms){
  const local=['L','R'].map((side,i)=>{
    const {palm,thumb,fingers}=arms.sides[side];
    if(!palm||!thumb)return null;
    palm.updateWorldMatrix(true,true);
    const at=b=>palm.worldToLocal(b.getWorldPosition(new T.Vector3()));
    const roots=fingers.filter(f=>f?.[0]).map(f=>at(f[0]));
    const f=roots.reduce((n,v)=>n.add(v),new T.Vector3()).normalize();
    const t=at(thumb);t.addScaledVector(f,-t.dot(f)).normalize();
    const own=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(f,t,new T.Vector3().crossVectors(f,t))).invert();
    const to=new T.Vector3(0,0,-1),out=new T.Vector3(i?1:-1,.25,0).normalize();
    out.addScaledVector(to,-out.dot(to)).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(to,out,new T.Vector3().crossVectors(to,out))).multiply(own);
  });
  return local[0]&&local[1]?local:null;
}

function build(T){
  const mats=new Map();
  const mat=(c,o=1)=>{const k=c+o;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,roughness:.55,side:T.DoubleSide,transparent:o<1,opacity:o,depthWrite:o===1}));return mats.get(k);};
  const add=(g,geo,c,x=0,y=0,z=0,o=1)=>{const m=new T.Mesh(geo,mat(c,o));m.position.set(x,y,z);g.add(m);return m;};
  const cyl=(a,b,h,n=20,open=false)=>new T.CylinderGeometry(a,b,h,n,1,open);
  const group=name=>{const g=new T.Group();g.name=name;return g;};
  const cream='#f2e5c9',steel='#aab4b8',black='#232629';

  // The two dishes, the same shape as the pair parked on the counter, each about its own middle.
  const pair=[A,B].map((_,i)=>{const g=group('life-meal-dish-'+i);dishShape(T,add,cyl,g);return g;});
  // A small plate for the chicken and a low block the scissor blades lie on.
  const dishes=group('life-meal-dishes');
  add(dishes,cyl(3.2,2.9,.5),cream,C[0],.25,C[2]);
  add(dishes,new T.BoxGeometry(2.4,6.2,2.4),cream,S[0]+6,3.1,S[2]);
  mergeKitchen(T,dishes);

  // Chicken: a strip of cooked breast, held upright. Its lower end is what gets snipped.
  const chicken=group('life-meal-chicken');
  add(chicken,cyl(1.15,1.35,3,12),'#e2c19a',0,1.2,0);
  add(chicken,new T.SphereGeometry(1.15,12,8),'#d9b183',0,2.7,0);
  const tail=group('life-meal-chicken-tail');chicken.add(tail);
  add(tail,cyl(1.35,1.1,1,12),'#e2c19a',0,-.5,0);

  // Scissors: two finger rings on an upright grip, the blades running out level at its foot.
  const scissors=group('life-meal-scissors');
  const blades=[1,-1].map(s=>{
    const arm=group('life-meal-blade');scissors.add(arm);arm.position.set(1.5,-2.6,0);
    add(arm,new T.BoxGeometry(7,.3,.75),steel,3.5,s*.17,0);
    add(arm,new T.BoxGeometry(2,.45,.6),black,-.9,s*.17,0);
    const ring=add(arm,new T.TorusGeometry(1.25,.42,6,16),black,-1.5,s*1.5+2.3,0);
    ring.scale.y=1.15;
    return arm;
  });
  add(scissors,cyl(.5,.5,.9,10),black,1.5,-2.6,0);

  // The kibble jar and its red lid, pivots at the fingers.
  const jar=group('life-meal-jar');
  add(jar,cyl(2.5,2.5,6,18,true),'#a2cbcd',0,0,0,.22);
  add(jar,cyl(2.5,2.5,.3,18),'#a2cbcd',0,-2.85,0,.22);
  const stock=group('life-meal-jar-kibble');jar.add(stock);
  for(let i=0;i<21;i++){
    const layer=Math.floor(i/7),a=(i%7-1)*Math.PI/3+layer*.5,r=i%7?1.4:0;
    add(stock,new T.IcosahedronGeometry(.68,0),'#493020',r*Math.cos(a),-2.15+layer*1.35,r*Math.sin(a));
  }
  mergeKitchen(T,stock);
  const lid=group('life-meal-lid');
  add(lid,cyl(2.7,2.7,1.3),'#c91f22');

  const batch=(name,geo,color,n)=>{
    const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color,roughness:.6}),n);
    m.name=name;m.count=0;m.frustumCulled=false;return m;
  };
  const food={
    chicken:batch('life-meal-pieces',new T.BoxGeometry(1.35,.9,1.6),'#e2c19a',SNIPS*2),
    kibble:batch('life-meal-kibble',new T.IcosahedronGeometry(.66,0),'#523624',42),
    greens:batch('life-meal-greens',new T.IcosahedronGeometry(.75,0),'#638b32',24),
  };
  return {dishes,pair,chicken,tail,scissors,blades,jar,stock,lid,food};
}

export function createDogMeal(T,{base,left,right,root}){
  const {dishes,pair,chicken,tail,scissors,blades,jar,stock,lid,food}=build(T);
  base.add(dishes,...pair,chicken,scissors,jar,lid,...Object.values(food));
  const grips=root&&[shaftGrip(T,false,0),shaftGrip(T)];
  const yaws=[-.25,.3],axis=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1);
  const turn=new T.Quaternion(),roll=new T.Quaternion(),offset=new T.Vector3(),goal=new T.Vector3();
  // From the wrist to the middle of what the fingers wrap, in his frame.
  const hold=[0,1].map(i=>new T.Vector3(i?-2.93:2.93,0,-6.53).applyAxisAngle(axis,yaws[i]));
  const G=hold.map(v=>v.clone());
  let now=null;
  const inBase=(pose,p)=>{
    const a=pose.anchor.angle||0,dx=pose.anchor.x+p[0]*Math.cos(a)+p[2]*Math.sin(a)-pose.end.x,
      dy=pose.anchor.y-p[0]*Math.sin(a)+p[2]*Math.cos(a)-pose.end.y,y=pose.yaw;
    return [dx*Math.cos(y)+dy*Math.sin(y),pose.height+p[1],-dx*Math.sin(y)+dy*Math.cos(y)];
  };
  const put=(pose,obj,p)=>{
    obj.position.set(...inBase(pose,p));
    obj.quaternion.setFromAxisAngle(axis,(pose.anchor.angle||0)+pose.yaw);
  };
  function prepare(t,points,_arms,_weight,pose){
    if(!pose?.anchor||!pose.end)return;
    const plan=mealPlan(t,pose.stow??null);
    now={plan,pose,tray:now?.tray};
    for(const i of [0,1]){
      G[i].copy(hold[i]);
      if(i)G[i].applyAxisAngle(front,plan.lean);
      const p=inBase(pose,plan.grips[i]);
      points[i]=[p[0]-G[i].x,-(p[2]-G[i].z),p[1]-G[i].y];
      // In from his sides over the worktop's edge, and out the same way.
      const rise=Math.sin(Math.PI*clamp(pose.weight??1));
      points[i][1]-=8*rise;points[i][2]+=10*rise;
      // Then both hands to the dishes, and up with them into the walking hold.
      const d=inBase(pose,[i?B[0]:A[0],0,i?B[2]:A[2]]);
      const at=[d[0],-d[2]-HAND.back,d[1]-1];
      const goal=liftPath(at,i,plan.lift);
      // After replacing the jar, pass the empty hand over the counter
      // rather than across his stomach. Support the second dish nearer
      // its centre until it clears the edge.
      if(i)points[i][1]+=16*Math.max(1-ease((t-1.6)/1.2),ease((t-31.5)/2));
      if(i)goal[1]+=HAND.back*(1-ease(plan.lift));
      points[i]=lerp(points[i],goal,plan.take);
      points[i][2]+=7*Math.sin(Math.PI*plan.take)*(1-plan.lift);
    }
    now.tray??=_arms&&root?trayHands(T,root,_arms):null;
  }
  const frames=[0,1].map(i=>{
    if(!grips)return null;
    const frame=grips[i].frame;
    frame.weight=1;frame.close=1;
    return ()=>{
      if(!now)return undefined;
      const {plan,tray}=now;
      if(plan.take>0&&tray){
        root.getWorldQuaternion(turn);
        const hand=turn.clone().multiply(tray[i]);
        frame.hands[i].copy(turn).multiply(roll.setFromAxisAngle(axis,yaws[i])).multiply(grips[i].hand).slerp(hand,plan.take);
        frame.close=.3+(.12-.3)*plan.take;
        return frame;
      }
      root.getWorldQuaternion(turn);
      if(i)turn.multiply(roll.setFromAxisAngle(front,plan.lean));
      frame.hands[i].copy(turn).multiply(roll.setFromAxisAngle(axis,yaws[i])).multiply(grips[i].hand);
      const names=i?['scissors','jar']:['chicken','lid'];
      frame.close=.3+.7*Math.max(...names.map(n=>plan.holds[n]));
      if(!i&&plan.holds.lid>0)frame.close=Math.min(frame.close,.72);
      if(i&&plan.holds.jar>0)frame.close=Math.min(frame.close,.82);
      return frame;
    };
  });
  const matrix=new T.Matrix4(),q=new T.Quaternion(),pos=new T.Vector3(),one=new T.Vector3(1,1,1),euler=new T.Euler();
  function update(){
    if(!now)return;
    const {plan,pose}=now,{t,holds}=plan;
    put(pose,dishes,[0,0,0]);
    // The dishes stand where the food goes in, until his hands have them.
    const moved=[A,B].map((dish,d)=>{
      put(pose,pair[d],dish);
      const from=pair[d].position.clone();
      if(plan.take>0){
        const to=goal.copy((d?right:left).position).sub(base.position);
        // The right palm starts under the side rim. Rotate the support
        // back to the short end as the dish clears the grinder.
        const side=d?HAND.back*.5*(1-ease(plan.lift)):0;
        to.x-=side;to.z-=HAND.back-side;to.y+=HAND.under;
        const k=plan.lift>0?1:ease((plan.take-.9)/.1);
        pair[d].position.lerp(to,k*Math.min(1,plan.take));
        // A dish looks the same turned half round: take the short way to straight ahead.
        turn.setFromAxisAngle(axis,Math.cos(pose.yaw+(pose.anchor.angle||0))<0?Math.PI:0);
        pair[d].quaternion.slerp(turn,plan.lift);
      }
      return pair[d].position.clone().sub(from);
    });
    // A held thing is where the hand is; an idle one stands where it was left.
    const place=(obj,name,rest)=>{
      const k=holds[name],side=HOLDS[name][2],wrist=(side?right:left).position;
      put(pose,obj,rest);
      if(k<=0)return;
      goal.copy(wrist).sub(base.position).add(G[side]);
      obj.position.lerp(goal,k);
    };
    place(chicken,'chicken',t<10?C:[C[0],C[1]-(LONG-plan.below),C[2]]);
    tail.scale.y=Math.max(.05,plan.below);
    place(scissors,'scissors',S);
    const open=plan.snipping?.3*Math.abs(Math.sin(t*Math.PI*2)):.04;
    blades.forEach((b,i)=>b.rotation.y=i?-open:open);
    place(jar,'jar',J);
    jar.quaternion.premultiply(roll.setFromAxisAngle(front.set(0,0,1),plan.lean*holds.jar));
    place(lid,'lid',L);
    const counts={chicken:0,kibble:0,greens:0};
    const add=(kind,p,a,d)=>{
      pos.set(...inBase(pose,p)).add(moved[d]);
      q.setFromEuler(euler.set(0,(pose.anchor.angle||0)+pose.yaw+a,0));
      food[kind].setMatrixAt(counts[kind]++,matrix.compose(pos,q,one));
    };
    let poured=0;
    [A,B].forEach((dish,d)=>{
      setDishFill(d?'bowlB':'bowlA',t>CUT[d][0]+.1,t>POUR[d][0]+.1);
      let nth={chicken:0,kibble:0};
      for(const bit of dishFood(dish[0],dish[2])){
        if(bit.kind==='greens'){add('greens',bit.at,bit.a,d);continue;}
        const [a,b]=(bit.kind==='chicken'?CUT:POUR)[d],total=bit.kind==='chicken'?SNIPS:21;
        const born=a+(b-a-.35)*(nth[bit.kind]++/total);
        // Stop cutting immediately, but let pieces that already left the hand land.
        if(born>t)continue;
        const age=(t-born+(pose.stow??0))/.35;
        if(bit.kind==='kibble')poured++;
        if(age>=1){add(bit.kind,bit.at,bit.a,d);continue;}
        const c=bit.kind==='chicken',at=c?(d?AT_B:AT_A):pourAt(dish);
        const from=c?[at[0],at[1]-below(born),at[2]]:[at[0]+3.1,at[1]-1.2,at[2]];
        const fall=lerp(from,bit.at,age);
        fall[1]=from[1]+(bit.at[1]-from[1])*age*age;
        add(bit.kind,fall,bit.a+age*3,d);
      }
    });
    stock.scale.y=1-.7*poured/42;stock.position.y=-2.7*(1-stock.scale.y);
    for(const [kind,m] of Object.entries(food)){m.count=counts[kind];m.instanceMatrix.needsUpdate=true;}
  }
  update.prepare=prepare;
  if(frames[0]){update.panGrip=()=>frames[0]();update.spatulaGrip=()=>frames[1]();}
  return update;
}
