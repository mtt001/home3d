import {createOutdoorRoute} from '../walk3d/outdoor.js';
import {createWalkSpace,repairWalkPath} from '../walk3d/dog_walk.js';

// The journey uses uncentered plan centimetres, while the renderer uses
// centered scene coordinates. Keep this boundary in one place.
export function journeyCoordinates(transform,cx,cy){
  return {
    toScene(x,y,z){
      const [a,b,c]=transform.worldToScene(x,y,z,cx,cy);
      return [a+cx,b,c+cy];
    },
    toWorld(x,y,z){return transform.sceneToWorld(x-cx,y,z-cy,cx,cy);}
  };
}

// Use the same sidewalk-adjusted points and clearance repair as walk3d.
export function prepareJourneyRoutes(world){
  const space=createWalkSpace(world);
  return world.routes.map((route,id)=>{
    const source=id<2?createOutdoorRoute(world,id).points:route.p;
    const {points}=repairWalkPath(source,world,space);
    const total=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
    return {...route,p:points,total};
  });
}

// The World owns the shared sidewalk path. Keep its metre elevations intact.
export function withSidewalkPath(route,index,context){
  const path3d=context.sidewalkPath?.(index);
  if(!Array.isArray(path3d)||path3d.length<2)return route;
  const p=path3d.map(([x,,z])=>[x,z]);
  const total=p.slice(1).reduce((n,q,i)=>n+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
  return {...route,p,total,path3d};
}

// Match the bridge and stair decks used by walk3d's road geometry.
export function createJourneyGround(world,ground){
  const decks=[];
  for(const road of world.roads){
    const arch=road.n==='錦帶橋',bridge=road.br||arch||road.n==='九曲橋',steps=road.k==='steps';
    if(!bridge&&!steps)continue;
    const width=arch?3:road.w;
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(!len)continue;
      decks.push({a,b,dx,dz,len,width,arch,bridge,steps});
    }
  }
  const sidewalks=new Map(),roads=new Map(world.roads.map(r=>[r.id,r])),cell=32;
  for(const sw of world.sidewalks??[]){
    const road=roads.get(sw.road_id);
    if(!road)continue;
    for(let k=0;k<sw.spans.length;k++){
      const [i,start,end]=sw.spans[k],a=sw.p[i],b=sw.p[i+1];
      if(!a||!b)continue;
      const prev=sw.spans[k-1],next=sw.spans[k+1];
      const cutA=start>0||!prev||prev[0]!==i-1||prev[2]!==1;
      const cutB=end<1||!next||next[0]!==i+1||next[1]!==0;
      const item={a,b,start,end,cutA,cutB,sw,road,i};
      for(let u=Math.floor((Math.min(a[0],b[0])-3)/cell);u<=Math.floor((Math.max(a[0],b[0])+3)/cell);u++)
        for(let v=Math.floor((Math.min(a[1],b[1])-3)/cell);v<=Math.floor((Math.max(a[1],b[1])+3)/cell);v++){
          const key=u+','+v;if(!sidewalks.has(key))sidewalks.set(key,[]);sidewalks.get(key).push(item);
        }
    }
  }
  return (x,z)=>{
    let height=ground(x,z)+.125,best=Infinity;
    for(const s of decks){
      const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
      const d=Math.hypot(x-s.a[0]-t*s.dx,z-s.a[1]-t*s.dz);
      if(d>s.width/2||d>=best)continue;
      best=d;
      if(s.bridge)height=ground(...s.a)*(1-t)+ground(...s.b)*t+.14+
        (s.arch?5.2*Math.sin(Math.PI*t):s.width<4?1.05:0);
      else{
        const n=Math.ceil(s.len/.38),k=Math.min(n-1,Math.floor(t*n));
        const at=u=>ground(s.a[0]+s.dx*u,s.a[1]+s.dz*u);
        height=Math.max(at(k/n),at((k+1)/n))+.14;
      }
    }
    for(const s of sidewalks.get(Math.floor(x/cell)+','+Math.floor(z/cell))??[]){
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],len=Math.hypot(dx,dz);
      const t=Math.max(s.start,Math.min(s.end,((x-s.a[0])*dx+(z-s.a[1])*dz)/(len*len||1)));
      if(Math.hypot(x-s.a[0]-t*dx,z-s.a[1]-t*dz)>s.sw.w/2)continue;
      const ramp=Math.min(1,s.cutA?(t-s.start)*len:1,s.cutB?(s.end-t)*len:1);
      const base=s.road.br?ground(...s.road.p[s.i])*(1-t)+ground(...s.road.p[s.i+1])*t+.14:ground(x,z)+.11;
      height=Math.max(height,base+s.sw.rise*ramp+.009);
    }
    return height;
  };
}
