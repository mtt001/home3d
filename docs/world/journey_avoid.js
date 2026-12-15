// Cheap obstacle avoidance for the outdoor walk. All units are world metres.
// A hashed grid indexes static props; the owner slides sideways around them
// and each dog keeps its side by moving ahead or behind the owner instead.
export const OWNER_R=.3,DOG_R=.25,MARGIN=.08,OWNER_LIMIT=1.5,DOG_GAP=.5,DOG_OWNER_GAP=.5;
const TRAIL=1.4;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function createObstacleIndex(list,cell=4){
  const grid=new Map(),items=[];
  const key=(i,j)=>i*73856093^j*19349663;
  for(const o of list){
    if(!Number.isFinite(o.x)||!Number.isFinite(o.z)||!(o.r>0))continue;
    items.push(o);
    const k=key(Math.floor(o.x/cell),Math.floor(o.z/cell));
    let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(o);
  }
  // Calls the visitor for each prop whose cell touches the search square.
  function each(x,z,reach,visit){
    const i0=Math.floor((x-reach)/cell),i1=Math.floor((x+reach)/cell);
    const j0=Math.floor((z-reach)/cell),j1=Math.floor((z+reach)/cell);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const a=grid.get(key(i,j));
      if(a)for(const o of a)visit(o);
    }
  }
  return {items,each,get size(){return items.length;}};
}

// Keep only props within `range` metres of a polyline of [x,z] points.
export function obstaclesNearPath(list,path,range=8){
  const cell=range,seen=new Set();
  for(const [x,z] of path)seen.add(Math.floor(x/cell)+','+Math.floor(z/cell));
  const near=new Set();
  for(const k of seen){const [i,j]=k.split(',').map(Number);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.add((i+a)+','+(j+b));}
  return list.filter(o=>near.has(Math.floor(o.x/cell)+','+Math.floor(o.z/cell)));
}

// Sideways offset (metres, along the left normal) that clears nearby props.
// `previous` is the offset used a moment ago; staying close to it keeps the
// choice of side stable. Each prop widens into a gentle ramp along the path,
// so the owner eases out and back instead of stepping.
const LATERALS=Array.from({length:121},(_,i)=>(i-60)*.025);
export function ownerOffset(index,x,z,fx,fz,previous=0,ramp=1.5){
  const nx=-fz,nz=fx,near=[];
  index.each(x,z,2.6+ramp+TRAIL,o=>{
    const dx=o.x-x,dz=o.z-z,a=dx*fx+dz*fz,p=dx*nx+dz*nz;
    const B=o.r+OWNER_R+MARGIN,A=B+ramp;
    // Hold the full sidestep until the trailing dogs have passed the prop too.
    const e=a<-TRAIL?a+TRAIL:Math.max(a,0);
    if(Math.abs(e)>=A||Math.abs(p)>=B+OWNER_LIMIT)return;
    near.push([p,B*(1-(e/A)*(e/A))]);
  });
  if(!near.length)return 0;
  let best=0,bestCost=Infinity;
  for(const L of LATERALS){
    let cost=.05*L*L+.04*(L-previous)*(L-previous);
    for(const [p,need] of near){const pen=need-Math.abs(p-L);if(pen>0)cost+=400*pen*pen;}
    if(cost<bestCost){bestCost=cost;best=L;}
  }
  return best;
}

function segmentDistance(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(px-ax-dx*t,pz-az-dz*t);
}

// Candidate spots tried cheapest first: [forward/back shift (m), lateral scale].
// A small scale tucks the dog in behind or ahead of the owner for that stretch.
const cost=([shift,scale])=>Math.abs(shift)*.6+(scale<1?(1-scale)*1.2:(scale-1)*1.4);
const CANDIDATES=[0,-.5,.5,-1,1,-1.5,1.5].flatMap(shift=>[1,.6,.3,0,1.4,1.8].map(scale=>[shift,scale]))
  .sort((a,b)=>cost(a)-cost(b));

export function createJourneyAvoid(list,{cell=4}={}){
  const index=createObstacleIndex(list,cell);
  const dogs=[{shift:0,scale:1,pick:null},{shift:0,scale:1,pick:null}];
  let last=null,lateralState=0;
  function blocked(index,qx,qz,ox,oz,other,near=true){
    let bad=false;
    index.each(qx,qz,3,o=>{
      if(bad)return;
      if(Math.hypot(o.x-qx,o.z-qz)<o.r+DOG_R+MARGIN)bad=true;
      else if(segmentDistance(o.x,o.z,ox,oz,qx,qz)<o.r+.06&&Math.hypot(o.x-ox,o.z-oz)>o.r+.1)bad=true;
    });
    if(bad)return true;
    if(near&&Math.hypot(qx-ox,qz-oz)<DOG_OWNER_GAP+.05)return true;
    if(other&&Math.hypot(other[0]-qx,other[1]-qz)<DOG_GAP+.1)return true;
    return false;
  }
  function pushOut(p,radius){
    for(let k=0;k<3;k++){
      let moved=false;
      index.each(p[0],p[1],radius+2,o=>{
        const dx=p[0]-o.x,dz=p[1]-o.z,d=Math.hypot(dx,dz),min=o.r+radius;
        if(d<min){
          const u=d>1e-6?[dx/d,dz/d]:[1,0];
          p[0]=o.x+u[0]*min;p[1]=o.z+u[1]*min;moved=true;
        }
      });
      if(!moved)break;
    }
  }
  function separate(a,b,gap){
    const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
    if(d>=gap)return;
    const u=d>1e-6?[dx/d,dz/d]:[0,1],push=(gap-d)/2;
    a[0]-=u[0]*push;a[1]-=u[1]*push;b[0]+=u[0]*push;b[1]+=u[1]*push;
  }
  // owner/dogs are [x,z]; dir is the path direction; dt is simulated seconds.
  function step({dt=1/60,owner,dir,dogs:bases}){
    const len=Math.hypot(dir[0],dir[1])||1,fx=dir[0]/len,fz=dir[1]/len,nx=-fz,nz=fx;
    const jump=last&&Math.hypot(owner[0]-last[0],owner[1]-last[1])>3;
    const last2=last;last=owner;
    if(jump)lateralState=0;
    const target=ownerOffset(index,owner[0],owner[1],fx,fz,lateralState);
    // Move at most 2.5 m sideways per metre walked: eased, never a jump.
    const walked=last2?Math.hypot(owner[0]-last2[0],owner[1]-last2[1]):0;
    lateralState+=clamp(target-lateralState,-2.5*walked-.002,2.5*walked+.002);
    const lateral=lateralState;
    const o=[owner[0]+nx*lateral,owner[1]+nz*lateral];
    pushOut(o,OWNER_R+.01);
    const rate=1-Math.exp(-Math.max(0,dt)*12),out=[];
    let taken=null;
    bases.forEach((base,i)=>{
      const b=[base[0]+nx*lateral,base[1]+nz*lateral];
      const f0=(b[0]-o[0])*fx+(b[1]-o[1])*fz,l0=(b[0]-o[0])*nx+(b[1]-o[1])*nz;
      const at=(shift,scale)=>[o[0]+fx*(f0+shift)+nx*l0*scale,o[1]+fz*(f0+shift)+nz*l0*scale];
      const st=dogs[i];
      const free=c=>{
        const q=at(c[0],c[1]);
        // Look ahead so the dog starts moving before the prop reaches it.
        return !blocked(index,q[0],q[1],o[0],o[1],taken)&&!blocked(index,q[0]+fx*.55,q[1]+fz*.55,o[0],o[1],null,false)&&
          !blocked(index,q[0]+fx*1.1,q[1]+fz*1.1,o[0],o[1],null,false);
      };
      // Stay on the current choice while it is free, so dogs do not dither.
      let pick=free(CANDIDATES[0])?CANDIDATES[0]:st.pick&&free(st.pick)?st.pick:null;
      if(!pick)for(const c of CANDIDATES)if(free(c)){pick=c;break;}
      if(!pick){
        // Nothing is free: take the candidate with the most clearance.
        let best=-Infinity;
        for(const c of CANDIDATES){
          const q=at(c[0],c[1]);let m=Infinity;
          index.each(q[0],q[1],3,ob=>{m=Math.min(m,Math.hypot(ob.x-q[0],ob.z-q[1])-ob.r);});
          if(m>best){best=m;pick=c;}
        }
      }
      st.pick=pick;
      if(jump){st.shift=pick[0];st.scale=pick[1];}
      else{
        // Eased, with a top speed so a dog never snaps to its new spot.
        const cap=Math.max(0,dt);
        st.shift+=clamp((pick[0]-st.shift)*rate,-4*cap,4*cap);
        st.scale+=clamp((pick[1]-st.scale)*rate,-2.5*cap,2.5*cap);
      }
      taken=at(pick[0],pick[1]);
      out.push(at(st.shift,st.scale));
    });
    for(const q of out)pushOut(q,DOG_R+MARGIN/2);
    for(let k=0;k<5;k++){
      if(out.length===2)separate(out[0],out[1],DOG_GAP);
      for(const q of out){
        const dx=q[0]-o[0],dz=q[1]-o[1],d=Math.hypot(dx,dz);
        if(d<DOG_OWNER_GAP){const u=d>1e-6?[dx/d,dz/d]:[nx,nz];q[0]=o[0]+u[0]*DOG_OWNER_GAP;q[1]=o[1]+u[1]*DOG_OWNER_GAP;}
        pushOut(q,DOG_R+MARGIN/2);
      }
    }
    return {owner:o,dogs:out,lateral};
  }
  return {index,step,reset(){last=null;lateralState=0;for(const d of dogs){d.shift=0;d.scale=1;d.pick=null;}}};
}

// Debug overlay: one LineSegments object of obstacle circles (and three marker rings).
export function createAvoidDebug(T,parent,circles,toScene,cx,cy){
  const seg=16,pos=[];
  const ring=(x,y,z,r)=>{for(let i=0;i<seg;i++){
    const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
    pos.push(x+Math.cos(a)*r,y,z+Math.sin(a)*r,x+Math.cos(b)*r,y,z+Math.sin(b)*r);}};
  for(const o of circles){const [x,y,z]=toScene(o.x,o.y??0,o.z);ring(x-cx,y+12,z-cy,o.r*100);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xff2244,depthTest:false,transparent:true}));
  lines.renderOrder=120;lines.frustumCulled=false;parent.add(lines);
  const actors=[[OWNER_R,0x22ddff],[DOG_R,0x77ff33],[DOG_R,0xffdd33]].map(([r,color])=>{
    const p=[];for(let i=0;i<24;i++){const a=i/24*Math.PI*2;p.push(Math.cos(a)*r*100,0,Math.sin(a)*r*100);}
    const m=new T.LineLoop(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)),
      new T.LineBasicMaterial({color,depthTest:false,transparent:true}));
    m.renderOrder=121;m.frustumCulled=false;parent.add(m);return m;
  });
  return {
    place(points){points.forEach((p,i)=>actors[i]?.position.set(p[0]-cx,p[1]+14,p[2]-cy));},
    show(on){lines.visible=on;actors.forEach(a=>{a.visible=on;});},
    dispose(){parent.remove(lines);g.dispose();lines.material.dispose();
      actors.forEach(a=>{parent.remove(a);a.geometry.dispose();a.material.dispose();});}
  };
}

// Ground contact for a walking dog. `height(x,z)` is the terrain/sidewalk height under (x,z)
// in the same units as x,z,length,width (the journey player passes scene centimetres). The
// four paws are sampled; the dog is pitched and rolled (pitch <= 0.35 rad along the track, roll <= 0.15 rad, so a bank or stair edge
// never makes the dog lie on a wall) onto that plane and lifted just enough that every paw, measured where it
// really lands after the tilt, sits on or above the surface: it never sinks into a slope
// nor floats above a smooth one. Heading is the facing in radians (local +X = (cos h, sin h)).
export function dogGroundPose(height,x,z,heading,{length=58,width=23.5}={}){
  const fx=Math.cos(heading),fz=Math.sin(heading),lx=-fz,lz=fx;
  const spots=[[.19,-1],[.19,1],[-.27,-1],[-.27,1]].map(([a,b])=>({u:a*length,v:b*width*.2}));
  const at=(u,v,cp=1,sp=0,cr=1,sr=0)=>{
    const px=u*cp+v*sr*sp,pz=v*cr;
    return height(x+fx*px+lx*pz,z+fz*px+lz*pz);
  };
  const flat=spots.map(p=>at(p.u,p.v)),mean=f=>spots.reduce((n,p,i)=>n+(f(p)?flat[i]:0),0)/2;
  const limit=(v,m)=>Math.max(-m,Math.min(m,v));
  const pitch=limit(Math.atan2(mean(p=>p.u>0)-mean(p=>p.u<0),(.19+.27)*length),.35);
  const roll=limit(Math.atan2(mean(p=>p.v<0)-mean(p=>p.v>0),width*.4),.15);
  const sp=Math.sin(pitch),cp=Math.cos(pitch),sr=Math.sin(roll),cr=Math.cos(roll);
  // Rotation order is yaw, then pitch about local Z, then roll about local X. Each paw is
  // judged at its tilted position, fore and aft of its centre by a toe's width.
  const plane=p=>p.u*sp-p.v*sr*cp;
  const reach=length*.025;
  let y=-Infinity;
  for(const p of spots)for(const du of [-reach,0,reach])
    y=Math.max(y,at(p.u+du,p.v,cp,sp,cr,sr)-plane({u:p.u+du,v:p.v}));
  return {y,pitch,roll};
}

// Hillside formation. When the ground beside the path is much higher or lower than the path
// itself (|dh| > 15 units, or a lateral slope over 20 degrees; `unit` is 1 for centimetres,
// .01 for metres) the dogs must not wade off into the bank: `dogSqueeze` returns 0..1, how far
// a dog's side offset is pulled in. It depends only on the terrain, so it is continuous along
// the path; callers add time smoothing. `pathPoint` is the spot on the path the dog hangs off (its
// trail point) and `dog` its nominal [x,z] beside it; `side` is the nominal lateral offset.
export function dogSqueeze(height,pathPoint,dog,side,unit=1){
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  const dh=Math.abs(height(dog[0],dog[1])-height(pathPoint[0],pathPoint[1]))/unit;
  const slope=Math.atan2(dh,Math.abs(side)/unit||1);
  return Math.max(smooth(8,15,dh),smooth(15*Math.PI/180,20*Math.PI/180,slope));
}
// Single file: dog 0 (瑪吉) just ahead of the owner on the left, dog 1 (莎拉) just behind on the
// right, both close to the centreline. `back` is the dog's usual trail point; `dir` the unit
// walking direction [x,z]; distances in the caller's units.
export function singleFileSpot(index,owner,dir,back,{ahead=45,lateral=10}={}){
  const nx=-dir[1],nz=dir[0],sign=index?1:-1;
  const base=index?back:[owner[0]+dir[0]*ahead,owner[1]+dir[1]*ahead];
  return [base[0]+nx*sign*lateral,base[1]+nz*sign*lateral];
}
