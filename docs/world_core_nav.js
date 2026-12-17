import {CORE,coreFlights,coreLanding,plan1FSolids,resolveCore} from './building_core.js';
// Plan coordinates are centimetres, shared with the visible core.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rect=(x0,x1,z0,z1)=>({x0,x1,z0,z1});
const contains=(r,x,z)=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1;
export function buildCorePlan(config){
  const c=resolveCore(config),surfaces=[],walls=[];
  const flat=(r,y,kind='floor')=>surfaces.push({...r,height:()=>y,kind});
  const wall=(x0,x1,z0,z1,y0,y1,kind='wall')=>walls.push({x0,x1,z0,z1,y0,y1,kind});
  const s=CORE.stair,l=CORE.lift,b=c.lobby,e=c.entry4C;
  for(let i=0;i<4;i++){
    const y=c.floorHeights[i],top=c.floorHeights[i+1]??y+300;
    const start=i<3?coreFlights(i)[0].xStart:1051;
    flat(rect(s.x0,start,s.divider1,s.endZ),y,'landing');
    const incoming=i>0?coreFlights(i-1)[1]:null;
    flat(rect(s.x0,incoming?incoming.xEnd+incoming.tread:start+18,s.z0,s.divider0),y,'landing');
    flat(rect(s.x0,start,s.divider0,s.divider1),y,'landing');
    flat(rect(945,1157,212,i===0?CORE.plan1F.lobbyZ1:739),y,'lobby');
    if(i)flat(rect(1157,1339,l.z1+8,739),y,'lobby');
    flat(rect(1157,1339,212,l.z0),y,'lobby');
    if(i===3){
      wall(945,960,-50,e.z0,y,top);wall(945,960,e.z1,739,y,top);
    }else if(i)wall(945,960,-50,739,y,top);
    if(i===0){
      // 1F (P1-30 p07): the stair strip opens onto the 門廳; walls only at its east edge and the lobby end.
      wall(1339,1354,-340,l.z0,y,top);wall(1324,1339,l.z0,CORE.plan1F.lobbyZ1,y,top);
      // 1F rooms (管理室, 茶水間, toilets): walls from the plan, doors are gaps under a lintel.
      flat(rect(945,1157,-60,212),y,'lobby'); // the 門廳 runs unbroken from the north door to the 梯廳
      for(const r of plan1FSolids())wall(r.x0,r.x1,r.z0,r.z1,y+r.h0,y+r.h1,'wall');
      const P=CORE.plan1F,o=P.office;
      flat(rect(o.x0,o.x1,o.z0,o.z1),y,'office');
      flat(rect(P.pantry.x0,P.pantry.x1,P.pantry.z0,P.pantry.z1),y,'pantry');
      flat(rect(P.pantry.x1,P.toilet.x0,P.pantry.inner[0],P.pantry.inner[1]),y,'pantry');
      flat(rect(P.pantry.door[0],P.pantry.door[1],P.lobbyZ1-15,P.lobbyZ1),y,'pantry');
      flat(rect(P.toilet.x0,P.toilet.x1,P.toilet.z0,P.toilet.z1),y,'toilet');
    }else{
      wall(1324,1339,-50,739,y,top);
      // At 2F the north wall stops where the 1F stair strip rises beneath it (see stair1F).
      wall(945,i===1?CORE.stair1F.x0:1339,-50,-35,y,top);wall(945,1339,724,739,y,top);
    }
    if(i)wall(1157,1169,l.z1,535,y,top,'wall'); // hydrant wing wall (2F-4F)
    wall(1329,1337,l.z0,l.z1,y,top,'shaft');
    wall(l.x0,l.x1,l.z0,l.z0+8,y,top,'shaft');
    wall(l.x0,l.x1,l.z1-8,l.z1,y,top,'shaft');
    wall(l.x0,l.x0+10,l.z0,l.doorZ0,y,top,'shaft');
    wall(l.x0,l.x0+10,l.doorZ1,l.z1,y,top,'shaft');
    wall(l.x0,l.x0+10,l.doorZ0,l.doorZ1,y+210,top,'shaft');
    wall(1310,1317,288,396,y,top,'shaft');
    wall(1177,1310,288,294,y,top,'shaft');
    wall(1177,1310,390,396,y,top,'shaft');
    if(i===3)continue;
    const flights=coreFlights(i),mid=flights[1].y;
    const land=coreLanding(i);
    flat(rect(land.x0,land.x1,land.z0,land.z1),mid,'turn');
    if(i===0){
      flat(rect(CORE.stair1F.x0,CORE.stair1F.x1,-340,CORE.stair1F.zStart),y,'landing');
      const a=flights[0],end=a.z1;
      surfaces.push({...rect(a.c0,a.c1,a.z0,end),kind:'stairs',
        height:(x,z)=>a.y+(z-a.z0)/(end-a.z0)*a.risers*a.rise});
    }
    for(const a of i===0?[flights[1]]:flights){
      const end=a.xEnd<a.xStart?a.xEnd+a.tread:a.xEnd;
      surfaces.push({...rect(Math.min(a.xStart,end),Math.max(a.xStart,end),a.z0,a.z1),kind:'stairs',
        height:x=>a.y+(x-a.xStart)/(end-a.xStart)*a.risers*a.rise});
    }
  }
  flat(rect(b.west,930,b.north,CORE.plan1F.office.z0-CORE.plan1F.wall),c.floorHeights[0],'lobby');
  flat(rect(945,b.doorX1,b.north,-50),c.floorHeights[0],'lobby');
  wall(b.west,b.west+15,b.north,CORE.plan1F.office.z0-CORE.plan1F.wall,c.floorHeights[0],-720);
  wall(b.west,b.doorX0,b.north,b.north+15,c.floorHeights[0],-720);
  wall(b.doorX1,1339,b.north,b.north+5,c.floorHeights[0],-720);
  wall(b.doorX0,b.doorX1,b.north,b.north+15,c.floorHeights[0]+230,-720);
  surfaces.push({...rect(b.doorX0,b.doorX1,b.north-150,b.north),kind:'steps',
    height:(x,z)=>b.grade+(c.floorHeights[0]-b.grade)*clamp((z-(b.north-150))/150,0,1)});
  flat(rect(-94,1500,-1305,b.north-150),b.grade,'courtyard');
  flat(rect(-850,-94,-1600,1400),b.grade,'street');
  wall(-104,-84,-2244,-1320,b.grade,b.grade+12,'curb');
  wall(-104,-84,-910,1593,b.grade,b.grade+12,'curb');
  wall(10,300,-1610,-1360,b.grade,b.grade+352,'guardhouse');
  for(const x of [22,296])wall(x-3,x+3,-1240,-1234,b.grade,b.grade+208,'awning');
  wall(-30,30,-1600,-1212,b.grade,b.grade+205,'north fence');
  wall(-30,30,-918,1400,b.grade,b.grade+205,'south fence');
  wall(15,205,-742,-703,b.grade,b.grade+76,'planting');
  return {surfaces,walls};
}
export function createCoreNav(config) {
  const c=resolveCore(config),plan=buildCorePlan(c), l=c.lift;
  function free(x,z,y,lift) {
    if (![x,z,y].every(Number.isFinite)) return false;
    const r=13;
    if(lift?.gateOpen===false && x>-19-r && x<6+r && z>-1212-r && z<-918+r && Math.abs(y-c.lobby.grade)<40)return false;
    for(const w of plan.walls) {
      if(y+155<=w.y0 || y+(w.kind==='curb'?2:15)>=w.y1) continue;
      if(x>w.x0-r && x<w.x1+r && z>w.z0-r && z<w.z1+r) return false;
    }
    // Closed landing doors block the threshold at every storey.
    if(Math.abs(x-l.doorX)<r+5 && z>l.doorZ0-r && z<l.doorZ1+r) {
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

// Plan walls to draw as boxes. The tiled stairwell enclosure (2F-4F) already draws its own W/N/E walls, so the nav boxes are
// clipped to the lobby side (z > 217) instead of being drawn a second time coplanar with them (that z-fought: pink squares).
export function visibleCoreWalls(walls,{stairwell=false,stairZ=217}={}){
  const out=[];
  for(const w of walls){
    // The office kit already draws these solids. Keep the navigation bounds invisible.
    if(['guardhouse','awning','north fence','south fence'].includes(w.kind))continue;
    if(stairwell&&w.kind==='wall'&&w.y0>=CORE.floorHeights[1]-1&&w.x0>=945&&w.x1<=1339&&w.z0<stairZ){
      if(w.z1<=stairZ)continue;
      out.push({...w,z0:stairZ});
    }else out.push(w);
  }
  return out;
}
