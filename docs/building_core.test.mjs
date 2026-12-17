import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {plan1FSolids,CORE,coreFlights,coreLanding,stairRoute,flightTreadTop,flightPoint,CORE_WAYPOINTS,resolveCore,buildBuildingCore} from './building_core.js';
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=modulePath?await import(pathToFileURL(modulePath).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE or THREE_MODULE to a Three.js module path'},fn);
test('core aligns with the surveyed plan',()=>{
  assert.equal(CORE.centerX,1142);
  assert.equal(CORE.width,394);
  assert.equal(CORE.east-CORE.west,CORE.width);
  assert.equal((CORE.east+CORE.west)/2,CORE.centerX);
  assert.equal(CORE.stair.endZ-CORE.north,262);
  assert.deepEqual(CORE.lobby.depthParts.reduce((a,b)=>a+b,0),527);
  assert.equal(CORE.lift.x1-CORE.lift.x0,180);
  assert.equal(CORE.lift.z1-CORE.lift.z0,170);
  assert.equal(CORE.lift.doorZ1-CORE.lift.doorZ0,80);
});
t3('lobby landing digits face east with right pointing toward +Z',()=>{
  const root=buildBuildingCore(T,new T.Group(),0,0);root.userData.setLiftState({floor:0,open:0,height:CORE.floorHeights[0],moving:false}); for(const [x,y,z] of [[1150,244,342],[1154.1,125.5,408]]){const digit=root.children.flatMap(o=>o.children).filter(o=>o.isMesh&&Math.abs(o.position.x-x)<.01&&Math.abs(o.position.y-y)<10&&Math.abs(o.position.z-z)<6);assert.equal(digit.length,7); const lit=digit.filter(o=>o.visible);assert.equal(lit.length,2);assert.ok(lit.every(o=>o.position.z>z));}
});
test('flights reach every floor with the specified riser counts',()=>{
  for(let f=0;f<3;f++){
    const flights=coreFlights(f), count=flights.reduce((n,a)=>n+a.risers,0);
    assert.equal(count,[24,16,16][f]);
    assert.ok(Math.abs(flights[1].y+flights[1].risers*flights[1].rise-CORE.floorHeights[f+1])<1e-8);
    for(const a of flights)assert.ok(Math.abs(a.dir*(a.risers-1)*a.tread)===(a.risers-1)*a.tread&&
      (f===0||Math.abs(a.xEnd-a.xStart)===(a.risers-1)*a.tread));
  }
  assert.deepEqual(coreFlights(3),[]);
});
test('named waypoints use the shared elevations',()=>{
  for(const name of ['lift4F','stair4F','lift1F','stair1F','courtyard','guardroom','frontGate'])
    assert.equal(CORE_WAYPOINTS[name].length,3);
  assert.equal(CORE_WAYPOINTS.lift4F[1],CORE.floorHeights[3]);
  assert.equal(CORE_WAYPOINTS.stair1F[1],CORE.floorHeights[0]);
  assert.equal(resolveCore({lift:{speed:180}}).lift.speed,180);
});
test('waypoints and main dimensions are unchanged by the detail layer (except the 1F stair, P1-30 p07)',()=>{
  assert.deepEqual(CORE_WAYPOINTS,{
    lift4F:[1080,0,342],stair4F:[1000,0,212],lift1F:[1080,-1020,342],stair1F:[1248,-1020,-305],
    courtyard:[450,-1065,-850],guardroom:[235,-1065,-1140],frontGate:[-94,-1065,-1115]});
  assert.deepEqual(JSON.parse(JSON.stringify(CORE)),{
    centerX:1142,width:394,west:945,east:1339,north:-50,floorHeights:[-1020,-600,-300,0],
    stair1F:{x0:1157,x1:1339,zStart:-305,landingZ0:-35,landingZ1:85,counts:[16,8],tread:18,westEnd:1031},
    stair:{x0:960,turnX:1219,x1:1324,z0:-35,divider0:80,divider1:90,z1:197,endZ:212,tread:24,landing:120,counts:[24,16,16],firstTread:18},
    lift:{x0:1157,x1:1337,z0:257,z1:427,doorZ0:302,doorZ1:382,doorX:1157,doorHeight:210,pit:180,car:[140,108,220]},
    lobby:{x0:945,x1:1157,clear:200,z0:212,z1:739,depthParts:[205,32,290]},
    entrance:{west:820,north:-340,doorX0:1030,doorX1:1170,grade:-1065,streetZ:-1115},
    plan1F:JSON.parse(JSON.stringify(CORE.plan1F))});
});
test('1F stair is a 182 cm N-S strip east of the lobby with the lift to its south, and meets the 2F landing',()=>{
  const t=CORE.stair1F,[a,b]=coreFlights(0),land=coreLanding(0);
  assert.equal(t.x1-t.x0,182);
  assert.equal(t.x0,CORE.lobby.x1);                       // strip starts where the 梯廳 ends
  assert.equal(CORE.lobby.x1-CORE.lobby.x0,212);
  assert.equal(a.axis,'z');assert.equal(a.dir,1);          // flight A runs south
  assert.ok(land.z1<CORE.lift.z0);                         // lift is south of the whole stair
  assert.ok(a.c0>=CORE.lift.x0&&a.c1<=CORE.lift.x1+2);     // same east strip as the lift shaft
  assert.equal(a.risers+b.risers,24);
  assert.ok(Math.abs(b.y+b.risers*b.rise-CORE.floorHeights[1])<1e-8);
  assert.ok(Math.abs(land.y-(CORE.floorHeights[0]+a.risers*a.rise))<1e-8);
  assert.ok(b.xEnd<CORE.stair.divider1+CORE.stair.x0+200);
  const arrive=b.xEnd-b.tread,incoming=b.xEnd+b.tread;     // 2F west landing slab reaches x=1051
  assert.ok(arrive<1051&&incoming>=1051-2*b.tread);
  assert.ok(b.z1<=CORE.stair.divider1);                    // clear of the 2F flight starting at z=90
  const route=stairRoute(0);
  assert.deepEqual(route[0],CORE_WAYPOINTS.stair1F);
  assert.equal(route.at(-1)[1],CORE.floorHeights[1]);
  assert.ok(CORE_WAYPOINTS.stair1F[2]<CORE.lift.z0);       // foot of the stair north of the lift
});

test('1F plan: 梯廳 ends at z=500 (840 run from z=-340), 212 wide, west wall outside the 212',()=>{
  const P=CORE.plan1F;
  assert.equal(P.lobbyZ1,-340+840);
  assert.equal(CORE.lobby.x1-CORE.lobby.x0,212);
  assert.equal(P.westWall.x1,CORE.lobby.x0);            // wall sits outside the 212 clear width
  const hits=plan1FSolids().filter(r=>r.x0<1157&&r.x1>945&&r.z0>=P.lobbyZ1&&r.z1<739&&r.h0===0);
  assert.ok(hits.length>0);                              // nothing of the old lobby runs on to z=739 except room walls
});
test('1F rooms match the drawing dimensions',()=>{
  const P=CORE.plan1F,o=P.office;
  assert.equal(o.z1-o.z0,619.5);
  assert.equal(o.x1-o.x0,281);   // E-W measured from the drawing scale (推估); the printed 451 is a rotated label, not the E-W width
  assert.equal(P.pantry.z1-P.pantry.z0,168.5);
  assert.equal(P.toilet.z1-P.toilet.z0,176);
  assert.equal(P.toilet.x1-P.toilet.x0,154);
  assert.equal(P.toilet.pier-P.toilet.x1,48);
  assert.equal(P.toiletE.x0,P.toilet.pier);
  // doors are gaps under a 210 lintel; the counter window has a sill and a head
  const solids=plan1FSolids();
  const gap=(x,z)=>!solids.some(r=>r.h0===0&&x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1);
  assert.ok(gap((P.pantry.door[0]+P.pantry.door[1])/2,P.lobbyZ1-5));          // 茶水間 door
  assert.ok(gap((o.door[0]+o.door[1])/2,o.z1+5));                            // 管理室 door
  assert.ok(gap(P.pantry.x1+5,(P.pantry.inner[0]+P.pantry.inner[1])/2));     // toilet door
  assert.ok(!gap(937,(o.window[0]+o.window[1])/2));                          // counter below the window
  assert.ok(solids.some(r=>r.kind==='counter'&&r.h1===o.sill));
});

// Walker y on a route at plan point (x,z): first segment with horizontal length that contains it.
function routeY(route,x,z){
  for(let i=1;i<route.length;i++){
    const [a,b]=[route[i-1],route[i]],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
    if(len<1e-6)continue;
    const t=((x-a[0])*dx+(z-a[2])*dz)/(len*len),px=a[0]+dx*t,pz=a[2]+dz*t;
    if(t>=-1e-9&&t<=1+1e-9&&Math.hypot(px-x,pz-z)<1e-6)return a[1]+(b[1]-a[1])*t;
  }
  return null;
}
test('1F tread height: storey 420 / 24 risers = 17.5 cm, other storeys 300 / 16 = 18.75 cm',()=>{
  const [a,b]=coreFlights(0);
  assert.equal(a.rise,17.5);assert.equal(b.rise,17.5);
  assert.equal(CORE.floorHeights[1]-CORE.floorHeights[0],420);
  for(const f of [1,2])for(const x of coreFlights(f))assert.equal(x.rise,18.75);
});
for(const down of [false,true])test('walker foot y equals tread top (within 2 cm) on every step of every flight, '+(down?'down':'up'),()=>{
  let steps=0;
  for(let f=0;f<3;f++){
    const route=down?stairRoute(f).slice().reverse():stairRoute(f),flights=coreFlights(f);
    for(const a of flights){
      const c=(a.c0+a.c1)/2;
      for(let k=0;k<a.risers-1;k++){                         // risers-1 treads; the last riser lands on the landing/floor
        const s=a.s0+a.dir*(k+.5)*a.tread,[x,,z]=flightPoint(a,s,c,0),y=routeY(route,x,z);
        assert.ok(y!==null,`floor ${f} tread ${k} is on the route`);
        const top=a.y+(k+1)*a.rise;
        assert.ok(Math.abs(y-top)<=2,`floor ${f} tread ${k}: walker ${y} vs tread top ${top}`);
        assert.equal(flightTreadTop(a,s),top);
        steps++;
      }
      // Floor/landing level at both ends of the flight.
      const lo=routeY(route,...(()=>{const p=flightPoint(a,a.s0-a.dir*1,c,0);return [p[0],p[2]];})());
      assert.ok(lo===null||Math.abs(lo-a.y)<=a.rise/2+1e-6);
    }
    const top=CORE.floorHeights[f+1],end=route[down?0:route.length-1],bottom=route[down?route.length-1:0];
    assert.equal(bottom[1],CORE.floorHeights[f]);
    assert.equal(end[1],top);
  }
  assert.equal(steps,22+14+14);
});
test('walker never jumps more than half a riser between route points that have horizontal length',()=>{
  for(let f=0;f<3;f++){
    const r=stairRoute(f);
    for(let i=1;i<r.length;i++){
      const h=Math.hypot(r[i][0]-r[i-1][0],r[i][2]-r[i-1][2]);
      if(h<1e-6)assert.ok(Math.abs(r[i][1]-r[i-1][1])<=9.4+1e-6,'vertical step at '+f+':'+i);
    }
  }
});
// Lift position from the 1/100 drawings (P1-30 p07 1F, p10 4F): shaft centre z, plan cm (推估 +-15). See 技術文件 building-core section.
const LIFT_DRAWING_CENTER_Z=342;
test('lift shaft centre is within 20 cm of the drawing position',()=>{
  assert.ok(Math.abs((CORE.lift.z0+CORE.lift.z1)/2-LIFT_DRAWING_CENTER_Z)<=20);
});
