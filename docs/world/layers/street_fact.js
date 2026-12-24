// Fact-check additions within ~80 m of the home building (HOME3D-STREET-FACTCHECK, 2026-12-18).
// Written fact list only (tools/street-real-20261218.md); every dimension and position is an estimate (推估).
// All parts go into the shared 'front' / 'lamp' instanced batches: no new draw calls, no lettering of any kind
// (the "30" speed marking is built from plain bars, not text).
import {makeKit,headingYaw} from './detail_kit.js';

// World metres. The gate lane (OSM 420466835, 6 m) runs north-south at x = -10.55; its mouth meets the cross
// street at z ~ -24.1. The corner kerb rounds with radius 3 around CORNER (see front_bend.js).
export const FACT={
  laneX:-10.55,
  corner:{cx:-16.55,cz:-21.1,kerbR:3,wallR:2.55,wallW:.5,wallH:.84,panels:7},
  speed:{x:-10.55,z:-15.5,h:1.6,w:.62,gap:.34,stroke:.13,y:.172},
  rock:{x:-15.35,z:-23.77},
  trees:[[-15.75,-22.0],[-14.55,-23.05]],
  bollards:[[-7.3,-22.2],[-7.25,-9.2]],
  mossZ:[-22.4,-0.8],mossStep:1.55
};
// Shared with the courtyard boundary (gate_fence.js) so the planter wall, railing and ferns read as one family.
export const PLANTER_PALETTE=Object.freeze({
  foot:0x84827c,tones:Object.freeze([0x9b9a95,0xa8a7a1]),cap:0xb6b4ad,speck:Object.freeze([0x5f5e5a,0xcfcdc6,0x7a7873]),
  white:0xf2efe2,ferns:Object.freeze([0x3f7d3b,0x56923f,0x6aa24a])
});
// One railing bay's half circle as straight pieces: [s0,y0,s1,y1] along the bay (s) and up (y), n pieces.
export function archSegments(cx,spring,r,n=5){
  const out=[];
  for(let k=0;k<n;k++){
    const t0=Math.PI*k/n,t1=Math.PI*(k+1)/n;
    out.push([cx-r*Math.cos(t0),spring+r*Math.sin(t0),cx-r*Math.cos(t1),spring+r*Math.sin(t1)]);
  }
  return out;
}
const frac=v=>v-Math.floor(v);
const rnd=(a,b=0)=>frac(Math.sin(a*12.9898+b*78.233)*43758.5453);

const SEG={ // seven-segment bars of the painted numerals: [u0,u1,v0,v1] in units of glyph width / height
  top:[0,1,.9,1],mid:[0,1,.45,.55],bot:[0,1,0,.1],
  ul:[0,.2,.5,1],ll:[0,.2,0,.5],ur:[.8,1,.5,1],lr:[.8,1,0,.5]
};
const DIGITS={'3':['top','mid','bot','ur','lr'],'0':['top','bot','ul','ll','ur','lr']};

// Pure plan (world metres) so it can be tested without Three.js.
export function planFact(){
  const S=FACT.speed,C=FACT.corner,paint=[],wall=[],posts=[],arches=[],ferns=[],domes=[],moss=[];
  // 1. The painted speed limit: two digits read from the lane mouth (heading +z); reading direction is -x.
  const total=2*S.w+S.gap;
  ['3','0'].forEach((d,k)=>{
    const u0=-total/2+k*(S.w+S.gap);
    for(const name of DIGITS[d]){
      const [a,b,c,e]=SEG[name];
      // Stroke thickness is fixed; segment spans stretch to the glyph box.
      const w=Math.max((b-a)*S.w,S.stroke),h=Math.max((e-c)*S.h,S.stroke);
      const uc=u0+(a+b)/2*S.w,vc=-S.h/2+(c+e)/2*S.h;
      paint.push({x:S.x-uc,z:S.z+vc,w,d:h});
    }
  });
  // 2. Curved planter at the lane corner: aggregate wall, white arch railing, ferns, three dome lamps.
  const P=(r,a)=>[C.cx+r*Math.cos(a),C.cz-r*Math.sin(a)];
  const step=Math.PI/2/C.panels;
  for(let i=0;i<C.panels;i++){
    const a=i*step,b=a+step;
    wall.push({a:P(C.wallR,a),b:P(C.wallR,b),i});
    posts.push(P(C.wallR,a));
    arches.push({a:P(C.wallR,a),b:P(C.wallR,b),i});
    ferns.push(...[0,1].map(k=>{const q=P(C.wallR-.28-.12*k,a+step*(.3+.4*k));return {x:q[0],z:q[1],i:i*2+k};}));
  }
  posts.push(P(C.wallR,Math.PI/2));
  for(const f of [.22,.5,.78]){const q=P(C.wallR+C.wallW/2,f*Math.PI/2);domes.push({x:q[0],z:q[1],f});}
  // 3. Kerb moss along both lane kerbs (not across the driveway apron).
  for(let z=FACT.mossZ[0],i=0;z<FACT.mossZ[1];z+=FACT.mossStep*(.7+rnd(i,2)*.8),i++){
    for(const side of [-1,1]){
      const x=FACT.laneX+side*3+(-side)*.12;
      if(side>0&&z>-8.4&&z<1.4)continue;
      if(side<0&&z<-20.8)continue; // inside the corner planter
      moss.push({x,z:z+side*.2,rx:.07+.08*rnd(i,side),rz:.12+.18*rnd(i,side+5),side,i});
    }
  }
  return {paint,wall,posts,arches,ferns,domes,moss,rock:FACT.rock,trees:FACT.trees,bollards:FACT.bollards};
}

export function streetFact({ground,transform:t}={}){
  const kit=makeKit();
  if(!ground||!t?.worldToPlan)return kit;
  const plan=planFact(),C=FACT.corner;
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  const box=(x,z,y,w,d,h,c)=>{const [u,v,g]=point(x,z);kit.box('front',u-w*50,u+w*50,g+y*100,g+(y+h)*100,v-d*50,v+d*50,c);};
  const rail=(a,b,y,h,th,c,fin='front')=>{
    const [u,v,g]=point((a[0]+b[0])/2,(a[1]+b[1])/2);
    kit.rbox(fin,u,v,g+y*100,g+(y+h)*100,Math.hypot(b[0]-a[0],b[1]-a[1])*100+.5,th*100,headingYaw(b[0]-a[0],b[1]-a[1]),c);
  };
  const blob=(x,z,y,rx,ry,rz,c,fin='front',crown)=>{const [u,v,g]=point(x,z);kit.blob(fin,u,g+y*100,v,rx*100,ry*100,rz*100,c,crown);};

  // 1. Yellow "30" speed marking, bare numerals painted on the asphalt (bars only).
  for(const p of plan.paint)box(p.x,p.z,FACT.speed.y,p.w,p.d,.017,0xe9bd2a);

  // 2. Planter wall: exposed aggregate in two speckled tones over a darker foot, pebble speckles on the top edge.
  for(const w of plan.wall){
    rail(w.a,w.b,0,.07,C.wallW+.04,PLANTER_PALETTE.foot);
    rail(w.a,w.b,.07,C.wallH-.07,C.wallW,PLANTER_PALETTE.tones[w.i%2]);
    rail(w.a,w.b,C.wallH,.03,C.wallW+.06,PLANTER_PALETTE.cap);
    const mx=(w.a[0]+w.b[0])/2,mz=(w.a[1]+w.b[1])/2;
    for(let k=0;k<3;k++)blob(mx+(rnd(w.i,k)-.5)*.3,mz+(rnd(w.i,k+3)-.5)*.3,C.wallH*.55+k*.07,.045,.03,.04,PLANTER_PALETTE.speck[k]);
  }
  // White cast-iron railing with an arch in every panel (posts, two rails, stiles and a five-piece half circle).
  const white=0xf2efe2,y0=C.wallH+.03,top=1.46;
  for(const p of plan.posts)box(p[0],p[1],y0,.06,.06,top-y0,white);
  for(const s of plan.arches){
    rail(s.a,s.b,top-.04,.04,.04,white);
    rail(s.a,s.b,y0,.04,.04,white);
    const L=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),dx=(s.b[0]-s.a[0])/L,dz=(s.b[1]-s.a[1])/L;
    const at=(sp,y)=>[s.a[0]+dx*sp,s.a[1]+dz*sp,y];
    const r=(L-.1)/2,spring=y0+.3;
    for(const sp of [.05,L-.05])box(s.a[0]+dx*sp,s.a[1]+dz*sp,y0,.025,.025,spring-y0,white);
    for(const [s0,h0,s1,h1] of archSegments(L/2,spring,r,5)){
      const p0=at(s0,h0),p1=at(s1,h1);
      const [u,v,g]=point((p0[0]+p1[0])/2,(p0[1]+p1[1])/2);
      const len=Math.hypot(p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]);
      kit.rbox('front',u,v,g+((p0[2]+p1[2])/2)*100-1.2,g+((p0[2]+p1[2])/2)*100+1.2,len*100,2.4,headingYaw(dx,dz),white);
      kit.items.at(-1).slope=Math.atan2(p1[2]-p0[2],Math.hypot(p1[0]-p0[0],p1[1]-p0[1]));
    }
  }
  // 3. Boston ferns spilling over the wall top, a large rock and two slim trunks rising through the bed.
  for(const f of plan.ferns){
    blob(f.x,f.z,C.wallH+.16,.42,.2,.4,f.i%2?0x3f7d3b:0x56923f);
    blob(f.x+.12,f.z-.08,C.wallH+.34,.24,.17,.24,0x6aa24a);
  }
  // Street View 26-28: big ferns spill over the outer face of the granite wall.
  for(const w of plan.wall){
    const mx=(w.a[0]+w.b[0])/2-C.cx,mz=(w.a[1]+w.b[1])/2-C.cz,l=Math.hypot(mx,mz)||1,r=C.wallR+C.wallW/2+.12;
    blob(C.cx+mx/l*r,C.cz+mz/l*r,C.wallH-.04,.3,.2,.3,w.i%2?0x56923f:0x3f7d3b);
  }
  // Stack outside the curved wall, away from the trunks inside the bed.
  const rx=plan.rock.x,rz=plan.rock.z;
  for(const [dx,dz,y,w,h,d,color] of [
    [0,0,.29,.55,.27,.45,0x494944],[-.46,-.07,.27,.34,.24,.34,0x55544b],
    [.11,.03,.62,.36,.37,.33,0x383b36],[-.22,-.08,.55,.27,.24,.25,0x636154],
    [.06,0,.91,.28,.13,.25,0x505645],[.22,-.1,.96,.12,.07,.13,0x657044]
  ])blob(rx+dx,rz+dz,y,w,h,d,color);
  for(const [x,z] of plan.trees){
    box(x,z,0,.14,.14,3.1,0x594c3d);
    blob(x,z,3.5,.95,.8,.9,0x486f3b,'front',true);
  }
  // 4. Three white dome wall lamps built into the planter wall face (glow at dusk through the lamp batch).
  for(const d of plan.domes){
    blob(d.x,d.z,.3,.09,.07,.09,0xf4f0e0,'lamp');
    const [u,v,g]=point(d.x,d.z);
    kit.box('lamp',u-3.5,u+3.5,g+27,g+34,v-3.5,v+3.5,0xf4f0e0);
  }
  // 5. Moss along the lane kerbs.
  for(const m of plan.moss)blob(m.x,m.z,.05,m.rx,.018,m.rz,m.i%3?0x5d7a43:0x728f4a);
  // 6. Yellow-black striped bollards beside the lane mouth and the driveway.
  for(const [x,z] of plan.bollards){
    box(x,z,0,.13,.13,1.0,0x767977);
    box(x,z,0,.16,.16,.08,0x303536);
    const [u,v,g]=point(x,z);
    box(x,z,.08,.16,.16,.9,0xe6b32d);
    for(let face=0;face<4;face++){
      const yaw=face*Math.PI/2;
      for(let k=0;k<4;k++){
        const mid=g+20+k*20;
        kit.rbox('front',u+8.4*Math.sin(yaw),v+8.4*Math.cos(yaw),mid-4,mid+4,14,.6,yaw,0x303536);
        kit.items.at(-1).slope=.55;
      }
    }
  }
  return kit;
}
