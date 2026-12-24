// Moves the walked line onto the drawn pavement where one runs beside it (world metres, x east, z south).
// Done once, when a route is built. The geometry is the one walk3d/pedestrian.js draws: per sidewalk span, one unit of
// `v` either side of the mapped line, v pointing away from the road (s=-1 the kerb, s=+1 the far edge).
export const BEND=3.5,REACH=2.5,INSIDE=.5,KERB_SIDE=.8,SPACING=1,RAMP=.35,HOME_KEEP=40,ZEBRA_KEEP=3,CLEAR=.3;
// Walking along a road with no pavement: farther than DEEP in from its edge is put back to EDGE, when the line is on
// the same side of that road ASIDE metres before and after (a bulge to the middle, not a change of sides).
export const DEEP=1.5,EDGE=.8,ASIDE=12,EASE=9;
const ROADS=new Set(['primary','secondary','tertiary','residential','service','unclassified','trunk']);
const RADIUS={'street_lamp':.3,'highway=traffic_signals':.3,'emergency=fire_hydrant':.25,'natural=tree':.4,
  'highway=bus_stop':.5,'highway=trailhead':.32,bench:.8,'amenity=shelter':1,'amenity=drinking_water':.3,
  'amenity=telephone':.5,'amenity=bicycle_parking':.5,'amenity=parcel_locker':.6,'amenity=charging_station':.5};
const CELL=16,cellKey=(u,v)=>u+','+v;
const nearOn=(p,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return [t,Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t)];
};
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function grid(pad){
  const cells=new Map();
  return {add(item,a,b=a){
    for(let u=Math.floor((Math.min(a[0],b[0])-pad)/CELL);u<=Math.floor((Math.max(a[0],b[0])+pad)/CELL);u++)
      for(let v=Math.floor((Math.min(a[1],b[1])-pad)/CELL);v<=Math.floor((Math.max(a[1],b[1])+pad)/CELL);v++){
        const k=cellKey(u,v);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);
      }
  },at:p=>cells.get(cellKey(Math.floor(p[0]/CELL),Math.floor(p[1]/CELL)))??[]};
}

// Concrete aprons beside a lane with no mapped pavement (lanes.js draws this one, 3.0 to 5.2 m north of the line):
// he walks on it west of the parked cars. `kerb` and `wall` are its two edges, `off` where he walks.
export const APRONS=[{road:'road:439390361',west:-212,east:-165.5,carsTo:-95,far:-216,kerb:3,joint:3.19,wall:5.2,off:3.9,ramp:6}];
// (x,z) on an apron's concrete: its offset north of the lane line, else null.
export function apronAt(world,x,z){
  for(const a of APRONS){
    if(x<a.far||x>a.carsTo)continue;
    const road=world.roads?.find(r=>r.id===a.road);if(!road)continue;
    let best=null;
    for(let i=1;i<road.p.length;i++){
      const [t,d]=nearOn([x,z],road.p[i-1],road.p[i]);
      if(!best||d<best.d)best={d,c:mix(road.p[i-1],road.p[i],t)};
    }
    if(best&&z<best.c[1]&&best.d>a.kerb&&best.d<a.wall)return {...a,off:best.d};
  }
  return null;
}

// The drawn pavement spans, with the two the pavement layer cuts short or leaves out.
export function drawnSpans(world){
  const roads=new Map((world.roads??[]).map(r=>[r.id,r])),out=[];
  for(const sw of world.sidewalks??[]){
    const road=roads.get(sw.road_id);if(!road)continue;
    for(let [i,start,end] of sw.spans??[]){
      if(sw.id==='sidewalk:23759366:1'&&i===2){start=.81;end=1;}
      if(sw.id==='sidewalk:1323084279:1'&&i===27)continue;
      const end2=t=>{const p=mix(sw.p[i],sw.p[i+1],t),q=mix(road.p[i],road.p[i+1],t),f=1/(road.w/2+1);
        return {p,v:[(p[0]-q[0])*f,(p[1]-q[1])*f]};};
      out.push({a:end2(start),b:end2(end),road});
    }
  }
  return out;
}

export function pavementWalk(points,world){
  if(points.length<2)return points;
  const spans=grid(8),roads=grid(10),props=grid(2),zebras=grid(ZEBRA_KEEP+1);
  for(const s of drawnSpans(world))spans.add(s,s.a.p,s.b.p);
  for(const r of world.roads??[])if(!r.br&&ROADS.has(r.k))for(let i=1;i<r.p.length;i++)roads.add([r.p[i-1],r.p[i],r.w/2],r.p[i-1],r.p[i]);
  for(const o of [...(world.details?.points??[]),...(world.details?.derived??[])])
    if(RADIUS[o.class]){const p=o.placement||o.p;props.add([p,RADIUS[o.class]],p);}
  for(const g of world.tree_groups??[])for(const p of g.points)props.add([p,.4],p);
  for(const c of world.crosswalks??[])zebras.add(c.p,c.p[0],c.p.at(-1));

  const line=[points[0]],corners=new Set(points);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/SPACING));
    for(let k=1;k<=n;k++)line.push(k===n?b:mix(a,b,k/n));
  }
  const room=p=>Math.min(9,...props.at(p).map(([q,r])=>Math.hypot(p[0]-q[0],p[1]-q[1])-r));
  const onRoad=p=>roads.at(p).some(([a,b,half])=>nearOn(p,a,b)[1]<half+.5);
  const zebra=p=>zebras.at(p).some(c=>nearOn(p,c[0],c.at(-1))[1]<ZEBRA_KEEP);
  const home=[points[0],points.at(-1)];

  // Where each sample would go: a vector to a clear spot on the pavement beside it, or null.
  let side=null;
  const want=line.map((p,i)=>{
    if(home.some(h=>Math.hypot(p[0]-h[0],p[1]-h[1])<HOME_KEEP)||zebra(p))return null;
    const a=line[Math.max(0,i-2)],b=line[Math.min(line.length-1,i+2)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    const tx=(b[0]-a[0])/l,tz=(b[1]-a[1])/l;
    let best=null;
    for(const span of spans.at(p)){
      const [u,d]=nearOn(p,span.a.p,span.b.p),sx=span.b.p[0]-span.a.p[0],sz=span.b.p[1]-span.a.p[1],sl=Math.hypot(sx,sz)||1;
      if(Math.abs(sx*tx+sz*tz)/sl<.85)continue;
      const c=mix(span.a.p,span.b.p,u),v=mix(span.a.v,span.b.v,u),unit=Math.hypot(v[0],v[1])||1;
      if(d>REACH+unit)continue;
      const s=((p[0]-c[0])*v[0]+(p[1]-c[1])*v[1])/(unit*unit);
      if(s<-span.road.w/2-.8)continue;                       // the far side of the road
      // the side he was on a metre ago is kept unless the other is clearly nearer
      const score=d-(side===span.road?.6:0);
      if(!best||score<best.score)best={score,c,v,unit,s,road:span.road};
    }
    if(!best||!(onRoad(p)||Math.abs(best.s)<=1.05)){side=null;return null;}
    side=best.road;
    // further in on the kerb side than the far side, where there is room: the dog beside him needs it
    const {c,v,unit,s}=best,low=-1+KERB_SIDE/unit,high=1-INSIDE/unit;
    const at=k=>[c[0]+v[0]*k,c[1]+v[1]*k];
    const prefer=Math.max(low,Math.min(high,s));
    let pick=null;
    for(const k of [prefer,prefer+.2,prefer-.2,0,prefer+.4,prefer-.4,high,low]){
      if(k<low-1e-9||k>high+1e-9)continue;
      const q=at(k),free=room(q);
      if(free>=CLEAR){pick=q;break;}
      if(!pick||free>room(pick))pick=q;
    }
    return [pick[0]-p[0],pick[1]-p[1]];
  });

  // Fill breaks of a few metres in one run of pavement, and drop runs too short to be worth a step aside.
  for(let i=0;i<want.length;){
    if(want[i]){i++;continue;}
    let j=i;while(j<want.length&&!want[j])j++;
    if(i>0&&j<want.length&&j-i<=8&&!line.slice(i,j).some(zebra))
      for(let k=i;k<j;k++)want[k]=mix(want[i-1],want[j],(k-i+1)/(j-i+1));
    i=j;
  }
  for(let i=0;i<want.length;){
    if(!want[i]){i++;continue;}
    let j=i;while(j<want.length&&want[j])j++;
    if(j-i<6)want.fill(null,i,j);
    i=j;
  }
  // Ease in and out: the offset changes by at most RAMP metres a metre, only ever by being smaller than wished.
  const off=want.map(v=>v?[...v]:[0,0]);
  const limit=(i,j)=>{
    const ds=Math.hypot(line[i][0]-line[j][0],line[i][1]-line[j][1]),dx=off[i][0]-off[j][0],dz=off[i][1]-off[j][1],d=Math.hypot(dx,dz);
    if(d>RAMP*ds&&Math.hypot(...off[i])>Math.hypot(...off[j]))off[i]=[off[j][0]+dx*RAMP*ds/d,off[j][1]+dz*RAMP*ds/d];
  };
  for(let pass=0;pass<2;pass++){
    for(let i=1;i<off.length;i++)limit(i,i-1);
    for(let i=off.length-2;i>=0;i--)limit(i,i+1);
  }
  const moved=off.map((v,i)=>{
    if(!want[i])return [0,0];
    let x=0,z=0,n=0;
    for(let k=Math.max(0,i-2);k<=Math.min(off.length-1,i+2);k++){x+=off[k][0];z+=off[k][1];n++;}
    return [x/n,z/n];
  });
  const walked=line.map((p,i)=>moved[i][0]||moved[i][1]?[p[0]+moved[i][0],p[1]+moved[i][1]]:p);
  // The line bulging to the middle of a road where a turn was mapped on its centre line.
  const stray=walked.map(()=>null);
  walked.forEach((p,i)=>{
    if(home.some(h=>Math.hypot(p[0]-h[0],p[1]-h[1])<HOME_KEEP)||zebra(p))return;
    let on=null;
    for(const [a,b,half] of roads.at(p)){
      const [,d]=nearOn(p,a,b);
      if(half-d>DEEP&&(!on||half-d>on.deep))on={a,b,half,deep:half-d};
    }
    if(!on)return;
    const {a,b,half}=on,l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
    const tilt=(u,v)=>Math.abs((v[0]-u[0])*n[0]+(v[1]-u[1])*n[1])/(Math.hypot(v[0]-u[0],v[1]-u[1])||1);
    // a junction (another road at an angle here) is crossed as mapped
    if(roads.at(p).some(([c,d,h])=>nearOn(p,c,d)[1]<h+8&&tilt(c,d)>.5))return;
    const sideAt=step=>{
      let j=i,run=0;
      while(walked[j+step]&&run<ASIDE){run+=Math.hypot(walked[j+step][0]-walked[j][0],walked[j+step][1]-walked[j][1]);j+=step;}
      return (walked[j][0]-a[0])*n[0]+(walked[j][1]-a[1])*n[1];
    };
    const before=sideAt(-1),after=sideAt(1);
    // both ends out towards that side: no farther than they are, so that no new bend is made
    const side=Math.min(Math.abs(before),Math.abs(after));
    if(before*after<=0||side<half-DEEP)return;
    const now=(p[0]-a[0])*n[0]+(p[1]-a[1])*n[1],size=Math.sign(before)*Math.min(half-EDGE,side)-now;
    if(size*before<=0)return;
    const push=[n[0]*size,n[1]*size];
    for(const dir of [-1,1])for(let j=dir<0?i:i+1,run=0;j>=0&&j<walked.length&&run<EASE;j+=dir){
      const w=Math.cos(run/EASE*Math.PI/2)**2,shift=[push[0]*w,push[1]*w];
      if(!stray[j]||Math.hypot(...shift)>Math.hypot(...stray[j]))stray[j]=shift;
      const next=walked[j+dir];if(!next)break;
      run+=Math.hypot(next[0]-walked[j][0],next[1]-walked[j][1]);
    }
  });
  stray.forEach((v,i)=>{
    if(!v)return;
    const p=walked[i];   // fading out towards a zebra: the crossing keeps its line
    const clear=Math.min(9,...zebras.at(p).map(c=>nearOn(p,c[0],c.at(-1))[1]-ZEBRA_KEEP));
    const k=Math.max(0,Math.min(1,clear/6));
    if(k)walked[i]=[p[0]+v[0]*k,p[1]+v[1]*k];
  });

  for(const a of APRONS){
    const road=world.roads?.find(r=>r.id===a.road);if(!road)continue;
    walked.forEach((p,i)=>{
      const w=Math.max(0,Math.min(1,(p[0]-a.west)/a.ramp,(a.east-p[0])/a.ramp));
      if(!w)return;
      let best=null;
      for(let k=1;k<road.p.length;k++){
        const [t,d]=nearOn(p,road.p[k-1],road.p[k]);
        if(!best||d<best.d)best={d,k,c:mix(road.p[k-1],road.p[k],t)};
      }
      if(best.d>a.wall)return;
      const u=road.p[best.k-1],v=road.p[best.k],l=Math.hypot(v[0]-u[0],v[1]-u[1])||1;
      let n=[-(v[1]-u[1])/l,(v[0]-u[0])/l];if(n[1]>0)n=[-n[0],-n[1]];          // north is -z
      const e=w*w*(3-2*w),to=[best.c[0]+n[0]*a.off,best.c[1]+n[1]*a.off];
      walked[i]=[p[0]+(to[0]-p[0])*e,p[1]+(to[1]-p[1])*e];
    });
  }

  // A lamp, tree or post on the pavement: the line bends round it, gently, without leaving the pavement.
  const frame=p=>{
    let best=null;
    for(const span of spans.at(p)){
      const [u,d]=nearOn(p,span.a.p,span.b.p),c=mix(span.a.p,span.b.p,u),v=mix(span.a.v,span.b.v,u),unit=Math.hypot(v[0],v[1])||1;
      const s=((p[0]-c[0])*v[0]+(p[1]-c[1])*v[1])/(unit*unit);
      if(Math.abs(s)<=1.05&&d<=1.1*unit&&(!best||d<best.d))best={d,c,v,unit,s};
    }
    return best;
  };
  const bend=walked.map(()=>null);
  walked.forEach((p,i)=>{
    if(home.some(h=>Math.hypot(p[0]-h[0],p[1]-h[1])<HOME_KEEP)||zebra(p))return;
    for(const [q,r] of props.at(p)){
      const need=r+CLEAR;
      if(Math.hypot(p[0]-q[0],p[1]-q[1])>=need)continue;
      const f=frame(p);if(!f)continue;
      const at=((q[0]-f.c[0])*f.v[0]+(q[1]-f.c[1])*f.v[1])/(f.unit*f.unit),low=-1+INSIDE/f.unit,high=1-INSIDE/f.unit;
      // round the side with room: far enough if the pavement allows, else as far as it goes
      const sides=[at-need/f.unit,at+need/f.unit].map(k=>Math.max(low,Math.min(high,k)));
      const gain=k=>Math.min(Math.abs(k-at)*f.unit,need)*10-Math.abs(k-f.s);
      const k=gain(sides[0])>=gain(sides[1])?sides[0]:sides[1],size=(k-f.s);
      const push=[f.v[0]*size,f.v[1]*size];
      for(const dir of [-1,1])for(let j=dir<0?i:i+1,run=0;j>=0&&j<walked.length&&run<BEND;j+=dir){
        const w=Math.cos(run/BEND*Math.PI/2)**2,shift=[push[0]*w,push[1]*w];
        if(!bend[j]||Math.hypot(...shift)>Math.hypot(...bend[j]))bend[j]=shift;
        const next=walked[j+dir];if(!next)break;
        run+=Math.hypot(next[0]-walked[j][0],next[1]-walked[j][1]);
      }
    }
  });
  const out=walked.map((p,i)=>bend[i]&&frame(p)&&!zebra(p)?[p[0]+bend[i][0],p[1]+bend[i][1]]:p);
  // Where nothing moved, keep the route's own vertices only: extra samples would let the smoothing take a
  // real turn-back for a tiny one and cut it off.
  const moving=i=>i>=0&&i<out.length&&out[i]!==line[i];
  return out.filter((p,i)=>corners.has(line[i])||moving(i-1)||moving(i)||moving(i+1));
}
