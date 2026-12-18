// Street-facing compound boundary of the home building (HOME3D-GATE-FENCE, 2026-12-18), from the written facts only:
// a low exposed-aggregate planter wall (warm grey, speckled, darker foot) with Boston ferns spilling over the top and a
// white cast-iron railing of small half-circle arches above it. Replaces the old granite wall, brick piers and bar fence.
// Built in office.js' local frame (cm, y up, the wall runs along local x at z = WALL.z); every size is an estimate (推估).
// Plain Lambert meshes, one per wall run and colour (shared materials), so home_performance.js merges them with the rest
// of the yard (it ignores vertex colours); no canvases, no lettering.
import {PLANTER_PALETTE as C,archSegments} from './street_fact.js';

export const WALL=Object.freeze({
  z:-730,thick:46,foot:8,top:56,cap:4,panel:60,
  // Wall runs either side of the gate group (the opening between them is never filled).
  runs:Object.freeze([[-950,-510],[300,950]]),
  rail:Object.freeze({bottom:58,rBottom:63,spring:108,radius:8,topRail:124,topRailEnd:129,post:136,bay:96,stile:1.8,bar:2.4}),
  fernEvery:44
});
// The stretch that must stay clear (gate piers, leaves, pedestrian gate, guard house corner).
export const OPENING=Object.freeze([-510,300]);

const frac=v=>v-Math.floor(v);
const rnd=(a,b=0)=>frac(Math.sin(a*12.9898+b*78.233)*43758.5453);

// Pure plan: oriented boxes {c:[x,y,z], s:[sx,sy,sz], rx,ry,rz, color}. Rotation order is Euler XYZ unless `order` says otherwise.
export function planGateFence(){
  const W=WALL,R=W.rail,boxes=[];
  const add=(x0,x1,y0,y1,z0,z1,color,rot={})=>boxes.push({c:[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],s:[x1-x0,y1-y0,z1-z0],rx:0,ry:0,rz:0,...rot,color});
  const hz=W.thick/2,z0=W.z-hz,z1=W.z+hz;
  W.runs.forEach(([a,b],ri)=>{
    // Wall: dark foot, two speckled aggregate tones in panels, light coping.
    add(a,b,0,W.foot,z0-2,z1+2,C.foot);
    const n=Math.max(1,Math.round((b-a)/W.panel)),pw=(b-a)/n;
    for(let i=0;i<n;i++){
      const x0=a+i*pw,x1=x0+pw;
      add(x0,x1,W.foot,W.top,z0,z1,C.tones[(i+ri)%2]);
      for(let k=0;k<4;k++){ // pebbles in the street face
        const px=x0+3+rnd(i+ri*40,k)*(pw-6),py=W.foot+5+rnd(i+ri*40,k+9)*(W.top-W.foot-10),sz=2.4+rnd(i,k+5)*2;
        add(px-sz/2,px+sz/2,py-sz/2,py+sz/2,z0-.8,z0,C.speck[(i+k)%3]);
      }
    }
    add(a,b,W.top,W.top+W.cap,z0-3,z1+3,C.cap);
    // Railing: thin posts every bay, two rails, small half-circle arches in a continuous row.
    const bays=Math.max(1,Math.round((b-a)/R.bay)),bw=(b-a)/bays,zc=W.z;
    const y0=W.top+W.cap;
    for(let i=0;i<=bays;i++){
      const x=a+i*bw,pa=Math.min(Math.max(x,a+3),b-3);
      add(pa-2.5,pa+2.5,y0,R.post,zc-2.5,zc+2.5,C.white);
    }
    add(a,b,R.bottom+2,R.rBottom+2,zc-1.6,zc+1.6,C.white);
    add(a,b,R.topRail,R.topRailEnd,zc-1.8,zc+1.8,C.white);
    const per=Math.max(1,Math.round(bw/(2*R.radius))),pitch=bw/per,r=pitch/2-.5;
    for(let i=0;i<bays;i++)for(let j=0;j<per;j++){
      const xs=a+i*bw+j*pitch,xc=xs+pitch/2;
      if(j>0)add(xs-R.stile/2,xs+R.stile/2,R.rBottom+2,R.spring,zc-R.stile/2,zc+R.stile/2,C.white);
      for(const [s0,h0,s1,h1] of archSegments(xc,R.spring,r,5)){
        const len=Math.hypot(s1-s0,h1-h0)+.4;
        boxes.push({c:[(s0+s1)/2,(h0+h1)/2,zc],s:[len,R.bar,R.bar],rx:0,ry:0,rz:Math.atan2(h1-h0,s1-s0),color:C.white});
      }
    }
  });
  // Boston ferns: fronds fall over the street face, a few lean inward; clusters are staggered along the wall.
  const ferns=[];
  W.runs.forEach(([a,b],ri)=>{
    for(let x=a+W.fernEvery/2,i=0;x<b-16;x+=W.fernEvery*(.8+.4*rnd(i,ri)),i++){
      for(let k=0;k<5;k++){
        const out=k<4?-1:1,fan=(k%4-1.5)*.34,len=22+rnd(i,k+2)*12;
        const col=C.ferns[(i+k)%3];
        const half=len/2,tilt=.95,y=W.top+W.cap+3-half*Math.sin(tilt);
        ferns.push({x,i,k});
        boxes.push({c:[x+fan*14,y,W.z+out*(hz-8+half*Math.cos(tilt))],s:[8,1.4,len],rx:out*tilt,ry:fan,rz:0,order:'YXZ',color:col});
      }
    }
  });
  return {boxes,ferns,wall:W,opening:OPENING};
}

const FACES=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// One BufferGeometry from oriented boxes (default: every box of the plan); colour comes from the mesh material.
export function gateFenceGeometry(T,plan=planGateFence(),boxes=plan.boxes){
  const pos=[],nor=[],idx=[],m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),n3=new T.Matrix3();
  for(const b of boxes){
    e.set(b.rx,b.ry,b.rz,b.order||'XYZ');q.setFromEuler(e);
    m.compose(new T.Vector3(...b.c),q,new T.Vector3(...b.s));n3.getNormalMatrix(m);
    for(const f of FACES){
      const base=pos.length/3,u=f[0]?[0,1,0]:f[1]?[0,0,1]:[1,0,0],w=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];
      for(const [a,bb] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        v.set(f[0]*.5+u[0]*a*.5+w[0]*bb*.5,f[1]*.5+u[1]*a*.5+w[1]*bb*.5,f[2]*.5+u[2]*a*.5+w[2]*bb*.5).applyMatrix4(m);
        pos.push(v.x,v.y,v.z);
        v.set(...f).applyMatrix3(n3).normalize();nor.push(v.x,v.y,v.z);
      }
      idx.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  g.setIndex(idx);
  return g;
}

export function buildGateFence(T,parent){
  const plan=planGateFence(),groups=new Map(),mats=new Map(),made=[];
  for(const b of plan.boxes){
    const run=plan.wall.runs.findIndex(([a,z])=>b.c[0]>=a-30&&b.c[0]<=z+30),key=run+'|'+b.color;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(b);
  }
  for(const [key,boxes] of groups){
    const color=boxes[0].color;
    if(!mats.has(color))mats.set(color,new T.MeshLambertMaterial({color}));
    const mesh=new T.Mesh(gateFenceGeometry(T,plan,boxes),mats.get(color));
    mesh.name='compound planter wall and arch railing';mesh.castShadow=true;mesh.receiveShadow=true;
    parent.add(mesh);made.push(mesh);
  }
  return made;
}
