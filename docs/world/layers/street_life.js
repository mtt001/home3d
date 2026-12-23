import {parkedDetail} from './vehicle_detail.js';
// Everyday 內湖 street dressing: parked scooters (instanced), a generic convenience-store light box, trash cans, red/green 郵筒,
// a bus-stop sign, a bench with a seated person and one documented utility pole along the 326 lane.
// Placement is a pure plan (`planStreetLife`) so it can be tested; the static props are merged into ONE vertex-coloured mesh and
// the parked scooters into ONE instanced mesh (2 draw calls for everything here).
import * as parking from './lanes.js';


const TAU=Math.PI*2;
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function segNear(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return [Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t),t];
}
// Deterministic hash in [0,1).
const rnd=(...k)=>{let h=2166136261;for(const v of k){h^=Math.floor(v*1000)+7919;h=Math.imul(h,16777619);}return ((h>>>0)%100000)/100000;};
export const SCOOTER_PALETTE=Object.freeze([0x1d1d1f,0xf2f2f0,0xb9bec2,0xc8342b,0x2f5f9e,0x2c8a86,0xe3892e,0x6b4aa1]);
export const STREET_LIFE={radius:380,routeClear:1.2,zebraClear:6,maxScooters:160,buriedRadius:80};

export function planStreetLife(data,home,segs,{radius=STREET_LIFE.radius}={}){
  const net=parking.laneNetwork?.(data),roads=new Map(data.roads.map(r=>[r.id,r]));
  const routeOk=(p,c=STREET_LIFE.routeClear)=>!segs.some(([a,b])=>segNear(p,a,b)[0]<c);
  const zebraOk=p=>!data.crosswalks.some(c=>segNear(p,c.p[0],c.p[1])[0]<STREET_LIFE.zebraClear);
  const free=(p,c)=>routeOk(p,c)&&zebraOk(p)&&!net.building(p[0],p[1]).inside;
  // Walkable spots along the mapped sidewalks: centre point, unit tangent, unit normal pointing AWAY from the road, half width.
  const spots=[];
  for(const sw of data.sidewalks??[]){
    const road=roads.get(sw.road_id);if(!road||road.br||road.k==='steps'||sw.w<1.5)continue;
    for(const [i,s,e] of sw.spans){
      const a=sw.p[i],b=sw.p[i+1];if(!a||!b)continue;
      const len=Math.hypot(b[0]-a[0],b[1]-a[1])*(e-s);if(len<6)continue;
      const tx=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),tz=(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(let d=2;d<len-2;d+=3){
        const t=s+(e-s)*d/len,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        if(dist(p,home)>radius)continue;
        // Direction to the nearest road centreline point.
        let best=null;for(let k=1;k<road.p.length;k++){const [dd,u]=segNear(p,road.p[k-1],road.p[k]);
          if(!best||dd<best.d)best={d:dd,q:[road.p[k-1][0]+(road.p[k][0]-road.p[k-1][0])*u,road.p[k-1][1]+(road.p[k][1]-road.p[k-1][1])*u]};}
        if(!best||best.d<.5)continue;
        const nx=(p[0]-best.q[0])/best.d,nz=(p[1]-best.q[1])/best.d;
        spots.push({p,tx,tz,nx,nz,w:sw.w,id:sw.id,span:d,len});
      }
    }
  }
  const byHome=[...spots].sort((a,b)=>dist(a.p,home)-dist(b.p,home));
  const pick=(count,gap,filter,at)=>{
    const out=[];
    for(const s of byHome){
      if(!filter(s))continue;
      if(out.some(o=>dist(o.p,s.p)<gap))continue;
      out.push(s);if(out.length>=count)break;
    }
    return at?out:out;
  };
  const at=(s,o)=>[s.p[0]+s.nx*o,s.p[1]+s.nz*o];
  // Trash cans on the building side of the pavement, mailboxes, bus-stop, bench.
  const trash=pick(10,45,s=>free(at(s,s.w/2-.3))&&dist(s.p,home)>25).map(s=>({p:at(s,s.w/2-.3),yaw:Math.atan2(s.nx,s.nz)}));
  const used=new Set(trash.map(t=>t.p.join()));
  const far=(lo,hi)=>s=>{const d=dist(s.p,home);return d>=lo&&d<=hi&&free(at(s,s.w/2-.35))&&!trash.some(t=>dist(t.p,s.p)<4);};
  const mail=pick(1,1,far(60,260))[0],bus=pick(1,1,s=>far(130,330)(s)&&(!mail||dist(s.p,mail.p)>40))[0],
    bench=pick(1,1,s=>far(40,200)(s)&&s.len>10&&(!mail||dist(s.p,mail.p)>12))[0];
  const mailbox=mail&&{p:at(mail,mail.w/2-.35),yaw:Math.atan2(-mail.nx,-mail.nz)};
  const busStop=bus&&{p:at(bus,bus.w/2-.3),yaw:Math.atan2(bus.tx,bus.tz)};
  const benchP=bench&&{p:at(bench,bench.w/2-.45),yaw:Math.atan2(-bench.nx,-bench.nz)};
  // Parked scooter rows (騎樓 fronts / building side of the pavement): clusters of 4-7 every ~16 m.
  const scooters=[],reserve=parking.parkingIndex?.();
  // Reserve lane footprints first, including vehicles just outside the radius.
  for(const lane of net.lanes)for(const sc of parking.laneScooters?.(net,lane,segs)??[])
    if(dist([sc.x,sc.z],home)<radius+3)reserve?.(sc);
  for(const s of byHome){
    if(scooters.length>=STREET_LIFE.maxScooters)break;
    if(Math.floor(s.span/3)%5!==0)continue;
    const cluster=Math.floor(dist(s.p,[0,0])*.37+s.span);
    if(rnd(cluster,1)>.55)continue;
    const n=4+Math.floor(rnd(cluster,2)*4),o=s.w/2-.6;
    for(let k=0;k<n;k++){
      const shift=(k-(n-1)/2)*1.16;
      if(s.span+shift<.5||s.span+shift>s.len-.5)continue;
      const p=[s.p[0]+s.nx*o+s.tx*shift,s.p[1]+s.nz*o+s.tz*shift];
      if(!free(p,.9)||dist(p,home)>radius)continue;
      if(benchP&&dist(p,benchP.p)<1.5)continue;
      if(!reserve?.({x:p[0],z:p[1],tx:s.nx,tz:s.nz}))continue;
      scooters.push({p,yaw:Math.atan2(s.nx,s.nz),color:SCOOTER_PALETTE[(cluster+3*k)%SCOOTER_PALETTE.length]});
    }
  }
  scooters.length=Math.min(scooters.length,STREET_LIFE.maxScooters);
  // Owner field list F21: one pole on the uphill retaining-wall side.
  // OSM gives the road axis only. Estimate the site near 100 m, never
  // extrapolate more poles or a span without a second documented endpoint.
  const poles=[],spans=[],clear=STREET_LIFE.buriedRadius+.7;
  const lane=net.lanes.find(l=>l.id==='road:439390361');
  if(lane){
    const candidates=lane.pts.map(q=>[q.x+q.nx*(lane.w/2+.9),q.z+q.nz*(lane.w/2+.9)])
      .filter(p=>p[0]<-97&&p[0]>-103&&dist(p,home)>clear&&dist(p,[0,0])>clear&&
        !net.building(...p).inside&&routeOk(p,STREET_LIFE.routeClear));
    candidates.sort((a,b)=>Math.abs(a[0]+100)-Math.abs(b[0]+100));
    const p=candidates[0];
    if(p&&dist(p,home)<=radius)poles.push({p,lane:lane.id,side:1});
  }
  // Generic convenience-store light box at the mouth of the 326 lane where it meets the main road.
  let store=null;
  for(const j of net.junctions.filter(j=>j.main&&/326巷/.test(j.lane.name??''))){
    const lane=j.lane,q=lane.pts[j.end?lane.pts.length-1:0],dir=j.end?-1:1;
    for(const side of [1,-1]){
      const p=[q.x+q.nx*side*(lane.w/2+1.4)+q.tx*dir*2,q.z+q.nz*side*(lane.w/2+1.4)+q.tz*dir*2];
      if(free(p,1.5)){store={p,yaw:Math.atan2(q.nx*side,q.nz*side)};break;}
    }
    if(store)break;
  }
  void used;
  return {trash,mailbox,busStop,bench:benchP,scooters,poles,spans,store};
}

// ---- merged vertex-coloured emitter ----
function emitter(T){
  const pos=[],col=[],palette=new Map();
  const colour=c=>{if(!palette.has(c))palette.set(c,new T.Color(c));return palette.get(c);};
  const tri=(a,b,c,k)=>{const q=colour(k);for(const p of [a,b,c]){pos.push(p[0],p[1],p[2]);col.push(q.r,q.g,q.b);}};
  const quad=(a,b,c,d,k)=>{tri(a,b,c,k);tri(a,c,d,k);};
  // Oriented box: base centre (x,y,z), yaw, size w (x), h (y), d (z).
  function box(x,y,z,yaw,w,h,d,k,kTop=k){
    const c=Math.cos(yaw),s=Math.sin(yaw),P=(u,v,hh)=>[x+c*u+s*v,y+hh,z-s*u+c*v],hw=w/2,hd=d/2;
    const b=[P(-hw,-hd,0),P(hw,-hd,0),P(hw,hd,0),P(-hw,hd,0)],t=[P(-hw,-hd,h),P(hw,-hd,h),P(hw,hd,h),P(-hw,hd,h)];
    quad(b[0],b[1],t[1],t[0],k);quad(b[1],b[2],t[2],t[1],k);quad(b[2],b[3],t[3],t[2],k);quad(b[3],b[0],t[0],t[3],k);
    quad(t[0],t[1],t[2],t[3],kTop);
  }
  // Thin crossed ribbon between two 3D points (wires).
  function wire(a,b,k,w=.03){
    quad([a[0],a[1]+w,a[2]],[b[0],b[1]+w,b[2]],[b[0],b[1]-w,b[2]],[a[0],a[1]-w,a[2]],k);
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1,nx=-dz/l*w,nz=dx/l*w;
    quad([a[0]+nx,a[1],a[2]+nz],[b[0]+nx,b[1],b[2]+nz],[b[0]-nx,b[1],b[2]-nz],[a[0]-nx,a[1],a[2]-nz],k);
  }
  return {box,wire,quad,get count(){return pos.length/3;},
    finish(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
      g.computeVertexNormals();return g;
    }};
}

export const LIFE_COLORS={pole:0x8d8f8c,wire:0x1b1b1c,can:0x5d6a66,canLid:0x3f4a47,mailRed:0xc0272d,mailGreen:0x2f7d4f,metal:0x6d7276,
  sign:0x1f5fa8,white:0xf4f4ef,orange:0xf08a1c,green:0x1e9b58,red:0xd23a2e,bench:0x8a6a45,trouser:0x394956,shirt:0xd8a24a,skin:0xc79571,hair:0x3c3430};

export function buildStreetLifeMeshes(T,plan,ground,scooterGeometry){
  const E=emitter(T),C=LIFE_COLORS,y=p=>ground(p[0],p[1]);
  for(const t of plan.trash){const g=y(t.p);E.box(t.p[0],g,t.p[1],t.yaw,.42,.78,.42,C.can,C.canLid);}
  if(plan.mailbox){const {p,yaw}=plan.mailbox,g=y(p);
    for(const [k,o] of [[C.mailRed,-.3],[C.mailGreen,.3]]){const x=p[0]+Math.cos(yaw)*o,z=p[1]-Math.sin(yaw)*o;
      E.box(x,g,z,yaw,.5,1.15,.42,k,k);E.box(x,g+1.15,z,yaw,.54,.12,.46,k,k);}}
  if(plan.busStop){const {p,yaw}=plan.busStop,g=y(p);
    E.box(p[0],g,p[1],yaw,.08,2.7,.08,C.metal);E.box(p[0],g+2.0,p[1],yaw,.6,.7,.05,C.sign,C.white);E.box(p[0],g+2.55,p[1],yaw,.5,.1,.06,C.white);}
  if(plan.bench){const {p,yaw}=plan.bench,g=y(p),c=Math.cos(yaw),s=Math.sin(yaw);
    const part=(u,v,h,w,H,d,color)=>{
      const x=p[0]+c*u+s*v,z=p[1]-s*u+c*v;
      E.box(x,g+h,z,yaw,w,H,d,color);
    };
    for(const v of [-.16,0,.16])part(0,v,.42,1.6,.07,.145,C.bench);
    for(const h of [.59,.76,.93])part(0,-.22,h,1.6,.14,.05,C.bench);
    for(const u of [-.68,.68]){
      part(u,0,0,.07,.42,.4,C.metal);
      part(u,-.24,.39,.05,.64,.05,C.metal);
    }
    // Seated figure, facing local +Z. Shoes follow the grade below the knees.
    part(.25,0,.58,.35,.48,.23,C.shirt);
    part(.25,0,1.06,.11,.08,.11,C.skin);
    part(.25,.02,1.13,.19,.19,.19,C.skin);
    part(.25,0,1.3,.205,.06,.204,C.hair);
    part(.25,-.07,1.2,.20,.13,.09,C.hair);
    for(const side of [-1,1]){
      const u=.25+side*.103,arm=.25+side*.208;
      const foot=ground(p[0]+c*u+s*.42,p[1]-s*u+c*.42)-g;
      part(u,.155,.49,.18,.14,.51,C.trouser);
      part(u,.36,foot+.065,.136,.51-foot,.14,C.trouser);
      part(u,.42,foot,.15,.09,.26,C.hair);
      part(arm,.02,.71,.085,.32,.13,C.shirt);
      part(arm,.151,.66,.08,.085,.31,C.skin);
      part(arm-side*.035,.3,.63,.09,.08,.105,C.skin);
    }
  }
  for(const p of plan.poles){const g=y(p.p);
    E.box(p.p[0],g,p.p[1],0,.2,8.2,.2,C.pole);E.box(p.p[0],g+7.4,p.p[1],0,1.3,.1,.1,C.pole);E.box(p.p[0],g+6.6,p.p[1],0,.7,.1,.1,C.pole);}
  for(const [a,b] of plan.spans)for(const [o,h] of [[-.55,7.5],[0,7.5],[.55,7.5],[-.3,6.7],[.3,6.7]]){
    const A=[a.p[0]+o,y(a.p)+h,a.p[1]],B=[b.p[0]+o,y(b.p)+h,b.p[1]],M=[(A[0]+B[0])/2,(A[1]+B[1])/2-.35,(A[2]+B[2])/2];
    E.wire(A,M,C.wire);E.wire(M,B,C.wire);}
  if(plan.store){const {p,yaw}=plan.store,g=y(p);
    E.box(p[0],g,p[1],yaw,.12,3.3,.12,C.metal);
    // Light box: white body with orange / green / red stripes (generic, no brand).
    E.box(p[0],g+2.2,p[1],yaw,1.1,1.1,.32,C.white,C.white);
    for(const [k,h] of [[C.orange,.24],[C.green,.48],[C.red,.72]])E.box(p[0],g+2.2+h,p[1],yaw,1.14,.14,.36,k,k);}
  const meshes=[];
  for(const {p,yaw} of plan.scooters){
    const tx=Math.sin(yaw),tz=Math.cos(yaw);
    const pt=(u,v)=>{
      const x=p[0]+tx*u-tz*v,z=p[1]+tz*u+tx*v;
      return [x,ground(x,z)+.017,z];
    };
    const stripe=(u,v,a,b)=>E.quad(pt(u,v),pt(a,v),pt(a,b),pt(u,b),C.white);
    for(const side of [-1,1]){
      stripe(-.94,.46*side,.94,.42*side);
      stripe(.94*side,-.42,.90*side,.42);
    }
    // Untinted tail lens, plate and mirror backs in the existing static draw.
    const at=(u,h,v)=>[p[0]+tx*u-tz*v,y(p)+.011+h,p[1]+tz*u+tx*v];
    const badge=(u,h,z,w,H,c)=>E.quad(at(u,h,z-w),at(u,h+H,z-w),at(u,h+H,z+w),at(u,h,z+w),c);
    // Nearby parked rows: indicator lenses, chrome seat rail and contrasting tread.
    // Use the same oriented footprint and paint batch as the existing bay.
    if(Math.hypot(p[0],p[1])<55){
      for(const side of [-1,1]){
        badge(-.846,.55,.15*side,.032,.058,0xe28c31);
        badge(.466,1.043,.18*side,.038,.05,0xffb44a);
        E.wire(at(-.78,.76,.18*side),at(-.52,.82,.18*side),0xb1babd,.012);
      }
      badge(.569,1.015,0,.085,.079,0xffedc3);
    }
    badge(-.847,.55,0,.135,.086,0xd64632);
    badge(-.81,.388,0,.102,.106,C.white);
    for(const side of [-1,1]){
      const v=side*.25;
      E.quad(at(.39,1.08,v*.8),at(.39,1.23,v),at(.39,1.23,v+.015),at(.39,1.08,v*.8+.015),0x34373a);
      badge(.39,1.215,v,.058,.067,0x93a4ae);
    }
  }
  if(E.count){const g=E.finish(),m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));m.frustumCulled=false;m.userData.streetLife=true;meshes.push(m);}
  if(plan.scooters.length&&scooterGeometry){
    // Traffic supplies a fresh rider mesh. Replace its contents only for this
    // parked batch, retaining the existing ownership and disposal path.
    const parts=parking.scooterParts?.();
    if(parts){
      scooterGeometry.setAttribute('position',new T.Float32BufferAttribute(parts.pos,3));
      scooterGeometry.setAttribute('color',new T.Float32BufferAttribute(parts.col,3));
      scooterGeometry.deleteAttribute('normal');
      scooterGeometry.computeVertexNormals();
      scooterGeometry.computeBoundingSphere();
    }
    const m=new T.InstancedMesh(scooterGeometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),plan.scooters.length),d=new T.Object3D(),col=new T.Color();
    if(parts)parkedDetail(m.material,true);
    plan.scooters.forEach((s,i)=>{d.position.set(s.p[0],ground(s.p[0],s.p[1])+.011,s.p[1]);d.rotation.set(0,s.yaw-(parts?Math.PI/2:0),0);d.updateMatrix();m.setMatrixAt(i,d.matrix);
      m.setColorAt?.(i,col.set(s.color));});
    m.frustumCulled=false;m.userData.streetLife=true;meshes.push(m);
  }
  return meshes;
}
export {TAU};
