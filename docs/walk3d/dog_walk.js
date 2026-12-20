// Horizontal clearance checks and route-relative placements. All distances are metres.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function segment(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}
function projection(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  return ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1);
}
function inside(x,z,p){
  let hit=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function touches(x,z,p,r){
  return inside(x,z,p)||p.some((a,i)=>segment(x,z,a,p[(i+1)%p.length])<r);
}
export function createWalkSpace(world){
  // Index only nearby features for per-frame clearance checks.
  const cell=32,tiles=new Map();
  function add(feature,points,pad=1){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    for(let i=Math.floor((Math.min(...xs)-pad)/cell);i<=Math.floor((Math.max(...xs)+pad)/cell);i++)
      for(let j=Math.floor((Math.min(...zs)-pad)/cell);j<=Math.floor((Math.max(...zs)+pad)/cell);j++){
        const key=i+','+j;
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push(feature);
      }
  }
  for(const b of world.buildings)add({kind:'building',p:b.p},b.p);
  for(const w of world.water)add({kind:'water',p:w.p},w.p);
  for(const rd of world.roads){
    const bridge=rd.br||rd.n==='錦帶橋'||rd.n==='九曲橋';
    const width=rd.n==='錦帶橋'?3:rd.w;
    for(let i=1;i<rd.p.length;i++){
      const a=rd.p[i-1],b=rd.p[i];
      add({kind:'road',a,b,width,bridge,footway:!bridge&&rd.k==='footway'?rd.p:null,i},[a,b],width/2+1);
    }
  }
  const nearby=(x,z)=>tiles.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[];
  function safe(x,z,r=.17){
    const features=nearby(x,z);
    if(features.some(f=>f.kind==='building'&&touches(x,z,f.p,r)))return false;
    const deck=features.some(f=>f.kind==='road'&&f.bridge&&segment(x,z,f.a,f.b)<=f.width/2-r);
    if(features.some(f=>f.kind==='water'&&touches(x,z,f.p,r))&&!deck)return false;
    // Keep clear of bridge railings, including just outside the deck.
    if(features.some(f=>f.kind==='road'&&f.bridge&&
      projection(x,z,f.a,f.b)>=0&&projection(x,z,f.a,f.b)<=1&&
      Math.abs(segment(x,z,f.a,f.b)-f.width/2)<r))return false;
    return true;
  }
  function limitToPath(x,z,cx,cz,r=.17,routeSample=false){
    let nearest=null,best=Infinity;
    for(const f of nearby(cx,cz))if(f.kind==='road'&&(f.bridge||f.width<3)){
      const d=segment(cx,cz,f.a,f.b);
      if(d<best&&d<=f.width/2+.25){best=d;nearest=f;}
    }
    // A street route can pass close to an unrelated footpath. Only use
    // its width at a route sample if the mapped centre lines coincide.
    if(!nearest||(routeSample&&!nearest.bridge&&best>.1))return true;
    const {a,b,width,footway,i}=nearest,margin=Math.max(0,width/2-r);
    if(segment(x,z,a,b)<=margin)return true;
    // A leading paw can cross a footway knot before the owner does.
    // Only join immediate neighbours of this same non-bridge path.
    if(!footway)return false;
    return (i>1&&segment(x,z,footway[i-2],a)<=margin)||
      (i+1<footway.length&&segment(x,z,b,footway[i+1])<=margin);
  }
  function clearLine(ax,az,bx,bz){
    const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.16));
    for(let i=0;i<=n;i++)if(!safe(ax+(bx-ax)*i/n,az+(bz-az)*i/n,.025))return false;
    return true;
  }
  function buildingClear(x,z,r){
    return !nearby(x,z).some(f=>f.kind==='building'&&touches(x,z,f.p,r));
  }
  return {safe,limitToPath,clearLine,buildingClear};
}

// At junctions a leading dog can already be on the next path. Try
// narrowing its stance there before moving it behind the walker.
export function guideWalkDog(q,p,dir,sample,distance,sign,space,other){
  const ahead=(q.x-p.x)*dir.x+(q.z-p.z)*dir.z;
  const at=sample(distance+sign*ahead);
  for(let i=0;i<=12;i++){
    const x=q.x+(at.x-q.x)*i/12,z=q.z+(at.z-q.z)*i/12;
    if(Math.hypot(x-p.x,z-p.z)<=.38||other&&Math.hypot(x-other.x,z-other.z)<=.48)continue;
    if(!space.limitToPath(x,z,p.x,p.z)&&
      (Math.hypot(x-at.x,z-at.z)>.74||!space.limitToPath(x,z,at.x,at.z,.17,true)))continue;
    if(space.safe(x,z)&&space.clearLine(p.x,p.z,x,z))return {...q,x,z};
  }
  return null;
}

// Search side positions first, then stagger along the route on narrow sections.
export function placeWalkDog({sample,total,distance,sign,index,space,other=null}){
  const side=index?1:-1;
  const bounded=d=>clamp(d,0,total);
  const center=sample(distance);
  const offsets=[.48,.34,.23,0];
  const trails=[.92+index*.32,1.42+index*.38,.58+index*.18,1.95+index*.28,.34];
  for(const trail of trails)for(const offset of offsets){
    const d=bounded(distance-sign*trail);
    const q=sample(d),a=sample(bounded(d-.3)),b=sample(bounded(d+.3));
    let dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);
    if(!l)continue;
    dx=dx/l*sign;dz=dz/l*sign;
    const x=q.x-dz*side*offset,z=q.z+dx*side*offset;
    if(!space.safe(x,z)||!space.limitToPath(x,z,q.x,q.z)||!space.clearLine(center.x,center.z,x,z))continue;
    if(Math.hypot(x-center.x,z-center.z)<.32)continue;
    if(other&&Math.hypot(x-other.x,z-other.z)<.48)continue;
    return {x,z,dx,dz,d};
  }
  // Some mapped route sections overlap a footprint. Keep dogs outside it
  // and suppress any leash whose straight path would pass through the wall.
  for(const offset of [.7,1,1.5,2,3,4,6,8,12,16,22,30]){
    for(const s of [side,-side])for(const trail of trails){
      const d=bounded(distance-sign*trail),q=sample(d);
      const a=sample(bounded(d-.3)),b=sample(bounded(d+.3));
      const l=Math.hypot(b.x-a.x,b.z-a.z);
      if(!l)continue;
      const dx=(b.x-a.x)/l*sign,dz=(b.z-a.z)/l*sign;
      const x=q.x-dz*s*offset,z=q.z+dx*s*offset;
      if(!space.safe(x,z)||!space.limitToPath(x,z,q.x,q.z))continue;
      if(Math.hypot(x-center.x,z-center.z)<.32)continue;
      if(other&&Math.hypot(x-other.x,z-other.z)<.48)continue;
      return {x,z,dx,dz,d};
    }
  }
  return null;
}

// Repair mapped route segments that pass through building footprints. Keep an
// index for each original waypoint so route controls and labels still work.
export function repairWalkPath(points,world,space){
  const out=[points[0]],indices=[0],margin=.9;
  const clear=(a,b)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.3));
    for(let i=0;i<=n;i++){
      const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n;
      if(!space.buildingClear(x,z,margin)||!space.safe(x,z,.16))return false;
    }
    return true;
  };
  function detour(a,b){
    for(const pad of [12,35,80]){
      const nodes=[a,b];
      const minX=Math.min(a[0],b[0])-pad,maxX=Math.max(a[0],b[0])+pad;
      const minZ=Math.min(a[1],b[1])-pad,maxZ=Math.max(a[1],b[1])+pad;
      for(const building of world.buildings){
        const xs=building.p.map(p=>p[0]),zs=building.p.map(p=>p[1]);
        const l=Math.min(...xs)-1.1,r=Math.max(...xs)+1.1;
        const t=Math.min(...zs)-1.1,u=Math.max(...zs)+1.1;
        if(r<minX||l>maxX||u<minZ||t>maxZ)continue;
        for(const p of [[l,t],[l,u],[r,t],[r,u]])
          if(clear(p,p))nodes.push(p);
      }
      const costs=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),used=new Set();
      costs[0]=0;
      for(;;){
        let k=-1;
        for(let j=0;j<nodes.length;j++)if(!used.has(j)&&(k<0||costs[j]<costs[k]))k=j;
        if(k<0||!Number.isFinite(costs[k]))break;
        if(k===1){
          const path=[];
          for(let j=1;j!==0;j=prev[j])path.unshift(nodes[j]);
          return path;
        }
        used.add(k);
        for(let j=0;j<nodes.length;j++){
          if(used.has(j))continue;
          const cost=costs[k]+Math.hypot(nodes[k][0]-nodes[j][0],nodes[k][1]-nodes[j][1]);
          if(cost<costs[j]&&clear(nodes[k],nodes[j])){costs[j]=cost;prev[j]=k;}
        }
      }
    }
    return null;
  }
  for(let i=1;i<points.length;i++){
    if(clear(points[i-1],points[i])){
      out.push(points[i]);indices[i]=out.length-1;continue;
    }
    let end=i;
    while(end<points.length-1&&!clear(points[end],points[end]))end++;
    const path=detour(points[i-1],points[end]);
    if(!path){
      // Preserve the source route when the map has no traversable detour.
      for(;i<=end;i++){out.push(points[i]);indices[i]=out.length-1;}
      i--;continue;
    }
    out.push(...path);
    for(let j=i;j<=end;j++)indices[j]=out.length-1;
    i=end;
  }
  return {points:out,indices};
}
