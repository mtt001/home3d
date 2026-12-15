// Local coordinates are metres east (x) and south (z) of the world origin.
export const summit = {lat:25.07843, lon:121.60409, elevation:141.9};
// The hike marker is the route's start and finish, in longitude/latitude order.
export const home = [121.6040957,25.0740449];
// Published hike distances in routes.json, before sidewalk adjustment.
export const hikeDistances = [4066,3684];

export function project(lat,lon,origin){
  return [(lon-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180),
    (origin.lat-lat)*110540];
}

function closestIndex(points,target){
  let best=Infinity,index=-1;
  points.forEach(([x,z],i)=>{
    const d=Math.hypot(x-target[0],z-target[1]);
    if(d<best){best=d;index=i;}
  });
  return [index,best];
}

export function createOutdoorRoute(world,id=0){
  if(id!==0&&id!==1)throw Error('未知的戶外路線');
  const source=world.routes[id].p;
  const peak=project(summit.lat,summit.lon,world.origin);
  const start=project(home[1],home[0],world.origin);
  const bridge=world.roads.find(r=>r.n==='錦帶橋'&&r.br);
  if(!bridge)throw Error('找不到錦帶橋');
  const points=source.map(p=>p.slice());
  if(id===0){
    const [peakIndex,peakGap]=closestIndex(source,peak);
    const ends=bridge.p.map(p=>closestIndex(source,p));
    const [endIndex,endGap]=ends.reduce((a,b)=>a[0]>b[0]?a:b);
    if(peakGap>10||endGap>5||peakIndex>=endIndex)throw Error('路徑 1 與山頂或橋梁不連續');
    points[peakIndex]=peak.slice();
  }
  points[0]=start.slice();points[points.length-1]=start.slice();
  const distances=[0];
  for(let i=1;i<points.length;i++)
    distances.push(distances[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=distances.at(-1);
  let previous=0;
  const stops=[];
  const wps=world.routes[id].wps.map(([name,x,z])=>{
    const i=source.findIndex(([a,b],k)=>k>=previous&&a===x&&b===z);
    if(i<0)throw Error('找不到路標 '+name);
    previous=i+1;
    stops.push({name,d:distances[i]});
    return [name,...points[i]];
  });
  stops.push({name:'家',d:total});
  function sample(distance){
    const d=Math.max(0,Math.min(total,distance));
    let lo=1,hi=distances.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(distances[mid]<d)lo=mid+1;else hi=mid;
    }
    const a=points[lo-1],b=points[lo],t=(d-distances[lo-1])/(distances[lo]-distances[lo-1]||1);
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  return {points,distances,total,stops,wps,sample,peak,home:start,bridge:bridge.p};
}

export function approachAngle(current,target,dt){
  const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  return current+delta*(1-Math.exp(-7*dt));
}

export function nearSummit(stops,distance){
  const peak=stops.find(stop=>stop.name==='白鷺鷥山頂');
  return !!peak&&Math.abs(distance-peak.d)<12;
}

export function advanceManual(distance,direction,dt,total){
  return Math.max(0,Math.min(total,distance+Math.sign(direction)*dt*1.65));
}

export function returnHref(params){
  const query=new URLSearchParams({entry:'street'});
  if(params.has('device'))query.set('device',params.get('device'));
  return '../world_core.html?'+query.toString();
}

export function createProgressReporter(target){
  let last=-Infinity;
  return (now,detail)=>{
    if(now-last<100)return;
    last=now;
    target.dispatchEvent(new CustomEvent('home3d-walk-progress',{detail}));
  };
}

// Small signs use local canvas textures and share the scene's lighting.
export function addOutdoorSigns(T,scene,route,floorAt){
  function sign(x,z,title,subtitle,color){
    const y=floorAt(x,z),group=new T.Group();
    group.position.set(x,y,z);
    for(const dx of [-.78,.78]){
      const post=new T.Mesh(new T.CylinderGeometry(.075,.095,1.9,8),
        new T.MeshLambertMaterial({color:0x62452e}));
      post.position.set(dx,.95,0);group.add(post);
    }
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=224;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=color;ctx.fillRect(0,0,512,224);
    ctx.strokeStyle='#f5e4b8';ctx.lineWidth=8;ctx.strokeRect(9,9,494,206);
    ctx.textAlign='center';ctx.fillStyle='#fff9e6';
    ctx.font='bold 54px PingFang TC, sans-serif';ctx.fillText(title,256,94,466);
    ctx.font='32px PingFang TC, sans-serif';ctx.fillText(subtitle,256,163,466);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const board=new T.Mesh(new T.BoxGeometry(2.15,.94,.12),
      new T.MeshLambertMaterial({color:0x62452e}));
    board.position.y=1.62;group.add(board);
    const face=new T.Mesh(new T.PlaneGeometry(2.08,.88),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
    face.position.set(0,1.62,.065);group.add(face);
    scene.add(group);
  }
  sign(route.peak[0]+3,route.peak[1],'白鷺鷥山頂','海拔 141.9 公尺', '#345b43');
  sign(route.bridge[0][0]+3,route.bridge[0][1],'錦帶橋','大湖公園', '#943d2c');
}
