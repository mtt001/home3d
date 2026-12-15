// Building core coordinates and heights are in plan centimetres.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rect = (x0,x1,z0,z1) => ({x0,x1,z0,z1});
const contains = (r,x,z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export function buildCorePlan(c) {
  const surfaces=[], walls=[];
  const flat=(r,y,kind='floor')=>surfaces.push({...r,height:()=>y,kind});
  const wall=(x0,x1,z0,z1,y0,y1,kind='wall')=>walls.push({x0,x1,z0,z1,y0,y1,kind});
  const {tower:t,lift:l,stairs:s,lobby:b,entry4C:e,floorHeights:f}=c;
  for(let i=0;i<f.length;i++){
    const y=f[i], top=f[i+1]??y+300;
    flat(rect(t.west,t.east-15,s.south,s.landingSouth-15),y);
    flat(rect(t.west+15,s.x0-10,l.z1,s.south),y);
    // Outer walls have openings at the apartment and ground-floor passage.
    const gap=i===3?[e.z0,e.z1]:i===0?[480,680]:null;
    if(gap){
      wall(t.west,t.west+15,t.north,gap[0],y,top);
      wall(t.west,t.west+15,gap[1],t.south,y,top);
    } else wall(t.west,t.west+15,t.north,t.south,y,top);
    wall(t.east-15,t.east,t.north,t.south,y,top);
    wall(t.west,t.east,t.north,t.north+15,y,top);
    wall(t.west,t.east,t.south-15,t.south,y,top);
    wall(l.x1,l.x1+15,l.z0,l.z1,y,top);
    wall(t.west+15,l.x0,l.z0,l.z1,y,top);
    wall(l.x0,l.doorX0,l.z1-10,l.z1,y,top);
    wall(l.doorX1,l.x1,l.z1-10,l.z1,y,top);
    wall(l.doorX0,l.doorX1,l.z1-10,l.z1,y+220,top);
    // Divider between the two flights, with open turn and floor landings.
    if(i<f.length-1) {
      const mid=(y+top)/2;
      surfaces.push({...rect(s.x0,s.x1,s.turn,s.south),kind:'stairs',height:(x,z)=>y+(s.south-z)/(s.south-s.turn)*(mid-y)});
      surfaces.push({...rect(s.x2,s.x3,s.turn,s.south),kind:'stairs',height:(x,z)=>mid+(z-s.turn)/(s.south-s.turn)*(top-mid)});
      flat(rect(s.x0,s.x3,t.north+15,s.turn),mid,'turn');
      wall(s.x1,s.x2,s.turn,s.south,y,top,'rail');
    }
  }
  flat(rect(b.west,t.west+15,b.north,s.landingSouth-15),f[0],'lobby');
  flat(rect(b.west,b.doorX1,b.north,-200),f[0],'lobby');
  wall(b.west,b.west+15,b.north,s.landingSouth-15,f[0],f[0]+300);
  wall(b.west,b.doorX0,b.north,b.north+15,f[0],f[0]+300);
  wall(b.doorX1,b.doorX1+15,b.north,t.north,f[0],f[0]+300);
  wall(b.doorX0,b.doorX1,b.north,b.north+15,f[0]+230,f[0]+300);
  wall(t.west,b.west+15,s.landingSouth-15,s.landingSouth,f[0],f[0]+300);
  // Three shallow entrance steps lead to the pavement.
  surfaces.push({...rect(b.doorX0,b.doorX1,b.north-150,b.north),kind:'steps',
    height:(x,z)=>b.grade+(f[0]-b.grade)*clamp((z-(b.north-150))/150,0,1)});
  // Courtyard ends before the driveway ramp at z=-1340.
  flat(rect(-94,1500,-1305,b.north-150),b.grade,'courtyard');
  flat(rect(-850,-94,-1600,1400),b.grade,'street');
  wall(-104,-84,-2244,-1320,b.grade,b.grade+12,'curb');
  wall(-104,-84,-910,1593,b.grade,b.grade+12,'curb');
  wall(0,220,-950,-760,b.grade,b.grade+260,'management');
  wall(15,205,-742,-703,b.grade,b.grade+76,'planting');
  return {surfaces,walls};
}
export function createCoreNav(c) {
  const plan=buildCorePlan(c), l=c.lift;
  function free(x,z,y,lift) {
    if (![x,z,y].every(Number.isFinite)) return false;
    const r=13;
    for(const w of plan.walls) {
      if(y+155<=w.y0 || y+(w.kind==='curb'?2:15)>=w.y1) continue;
      if(x>w.x0-r && x<w.x1+r && z>w.z0-r && z<w.z1+r) return false;
    }
    // Closed landing doors block the threshold at every storey.
    if(x>l.doorX0-r && x<l.doorX1+r && Math.abs(z-l.z1)<r+5) {
      const floor=c.floorHeights.findIndex(h=>Math.abs(h-y)<30);
      if(floor<0 || !lift || lift.floor!==floor || lift.open<0.92 || lift.moving) return false;
    }
    // The apartment and lobby doors are controlled separately.
    if(Math.abs(x-c.entry4C.x)<r+5 && z>c.entry4C.z0-r && z<c.entry4C.z1+r &&
       Math.abs(y-c.floorHeights[3])<30 && !lift?.entryOpen) return false;
    if(Math.abs(z-c.lobby.north)<r+5 && x>c.lobby.doorX0-r && x<c.lobby.doorX1+r && !lift?.lobbyOpen) return false;
    return true;
  }
  function height(x,z,previous,lift) {
    const candidates=[];
    for(const s of plan.surfaces) if(contains(s,x,z)) candidates.push(s.height(x,z));
    if(x>=l.x0 && x<=l.x1 && z>=l.z0 && z<=l.z1) candidates.push(lift?.height??c.floorHeights[3]);
    let best=null, dist=Infinity;
    for(const h of candidates) if(Math.abs(h-previous)<dist){best=h;dist=Math.abs(h-previous);}
    return dist<=12 ? best : null;
  }
  function move(p,dx,dz,lift) {
    let {x,z,y}=p;
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/4));
    const tryAt=(a,b)=>{
      const h=height(a,b,y,lift);
      if(h===null || !free(a,b,h,lift)) return false;
      x=a;z=b;y=h;return true;
    };
    for(let i=0;i<n;i++) {
      const sx=dx/n, sz=dz/n;
      if(!tryAt(x+sx,z+sz)){tryAt(x+sx,z);tryAt(x,z+sz);}
    }
    return {x,y,z};
  }
  return {plan,free,height,move};
}
// Door motion must finish before travel. The cabin carries its occupants continuously.
export function createLift(c) {
  const floors=c.floorHeights;
  let floor=3, target=3, height=floors[3], open=0, phase='idle', hold=0;
  function request(n) {
    if(!Number.isInteger(n)||n<0||n>=floors.length||phase==='travel') return false;
    target=n;
    if(target===floor && phase!=='travel'){phase='opening';return true;}
    phase='closing';return true;
  }
  function update(dt,occupiedThreshold=false) {
    dt=clamp(dt,0,.1);
    if(phase==='closing'){
      if(occupiedThreshold) return;
      open=Math.max(0,open-dt*1.8);
      if(open===0) phase='travel';
    } else if(phase==='travel'){
      const d=floors[target]-height, step=c.lift.speed*dt;
      if(Math.abs(d)<=step){height=floors[target];floor=target;phase='opening';}
      else height+=Math.sign(d)*step;
    } else if(phase==='opening'){
      open=Math.min(1,open+dt*1.8);
      if(open===1){phase='hold';hold=0;}
    } else if(phase==='hold'){
      hold+=dt;
      if(hold>10&&!occupiedThreshold){target=floor;phase='closing';}
    } else if(phase==='closing' && target===floor) phase='opening';
  }
  // Closing at the same floor must never start a trip.
  function tick(dt,occupiedThreshold=false) {
    update(dt,occupiedThreshold);
    if(phase==='travel' && height===floors[target]) {floor=target;phase='opening';}
  }
  return {request,update:tick,get state(){return {floor,target,height,open,phase,moving:phase==='travel'};}};
}
