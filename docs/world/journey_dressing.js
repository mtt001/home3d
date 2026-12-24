// Life along the walked route: low path lamps with light pools on the unlit trails and park, grass tufts, flowers and
// leaf litter on bare verges, benches, and manhole covers and drain grates on the paving. Presentation only; nothing is
// an obstacle (everything stands clear of the path) and nothing is built until the party is first outdoors.
// Placement is world metres and deterministic; the meshes hold only what is near the party.
import {DUSK,WET,registerLamps,duskDrive,hash01} from './layers/dusk.js';
import {surface} from './walk_surface.js';
import {createDeckLift} from './journey_deck.js';

export const POST_CLEAR=1.65,LANE_LAMP_SCALE=1.6,LAMP_HEIGHT=2.55,LAMP_SPACING=11,LAMP_OFFSET=1.75,CLEAR=1.02;
const HOME_REACH=75,HOME_LANE=2.4,CELL=12,VEHICLE=new Set(['motorway','trunk','primary','secondary','tertiary','unclassified','residential','service','living_street']);
// Items are gathered within RADIUS of where the window was last filled; small planting grows in between the two FADE
// distances from the party (always inside the window, which moves every 4 m), so nothing pops into view.
import {apronAt} from './journey_pavement.js';

export const RADIUS={tufts:32,flowers:32,litter:27,covers:40,benches:60,lamps:90,pools:45};
export const FADE={tufts:[19,27.5],flowers:[19,27.5],litter:[15,22.5]};
export const CAPACITY={tufts:640,flowers:90,litter:420,covers:48,benches:8,lamps:40,pools:56};
export const DOOR_SPACING=16;
export const DOOR_REACH=12,DOOR_NEAR=1.3,DOOR_EYE=1.3,DOOR_TRIES=3;

// The pool items of one entrance found on a wall: a lit pane, its wash up the wall and the light on the ground before
// it. A low wall (a garden wall) takes a low lamp-lit panel, so nothing hangs in the air above it.
export function doorLight({wx,wz,nx,nz,tall},seed){
  const x=wx+nx*.07,z=wz+nz*.07,wall={ax:-nz,az:nx,nx,nz};
  return [
    {x,z,wall,half:.45+seed*.35,low:tall?(seed>.5?.9:.1):.3,high:tall?2.15:.95,pane:true},
    {x:x+nx*.02,z:z+nz*.02,wall,half:tall?2.3:1.6,low:0,high:tall?3.4:1.2,power:1.15},
    {x:x+nx*1.2,z:z+nz*1.2,rx:2.6,rz:2.6,yaw:0,power:1.3}];
}

function segmentDistance(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
function inside(x,z,p){
  let hit=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function grid(){
  const cells=new Map();
  return {add(minX,minZ,maxX,maxZ,v){
    for(let i=Math.floor(minX/CELL);i<=Math.floor(maxX/CELL);i++)for(let j=Math.floor(minZ/CELL);j<=Math.floor(maxZ/CELL);j++){
      const k=i+','+j;let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(v);
    }
  },at:(x,z)=>cells.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))??[]};
}

// A generator so the caller can spread the work over idle time. Returns the placements; every item has x, z, yaw, seed.
export function* planDressing({path,source,lamps=[],ground=null,home=null}){
  const out={lamps:[],tufts:[],flowers:[],litter:[],covers:[],benches:[],glows:[],spills:[],doors:[]};
  if(!Array.isArray(path)||path.length<2)return out;
  const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
  for(const [x,z] of path){lo[0]=Math.min(lo[0],x-30);lo[1]=Math.min(lo[1],z-30);hi[0]=Math.max(hi[0],x+30);hi[1]=Math.max(hi[1],z+30);}
  const near=p=>p.some(([x,z])=>x>=lo[0]&&x<=hi[0]&&z>=lo[1]&&z<=hi[1]);
  const lines=grid(),solids=grid(),houses=grid(),walked=grid();
  const line=(into,p,half,road)=>{
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],pad=half+9;
      into.add(Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad,{a,b,half,road});
    }
  };
  for(const r of source.roads??[])if(near(r.p))line(lines,r.p,r.w/2,r.w>=3.5&&VEHICLE.has(r.k));
  yield;
  for(const r of source.sidewalks??[])if(near(r.p))line(lines,r.p,r.w/2,false);
  for(const list of [source.buildings??[],source.water??[]]){
    for(const o of list){
      if(!o.p?.length||!near(o.p))continue;
      const xs=o.p.map(p=>p[0]),zs=o.p.map(p=>p[1]);
      const box=[Math.min(...xs)-1,Math.min(...zs)-1,Math.max(...xs)+1,Math.max(...zs)+1];
      solids.add(...box,o.p);if(list===source.buildings)houses.add(...box,o.p);
    }
    yield;
  }
  line(walked,path,0,false);
  const solid=(x,z,pad)=>solids.at(x,z).some(p=>{
    if(inside(x,z,p))return true;
    for(let i=0;i<p.length;i++)if(segmentDistance(x,z,p[i],p[(i+1)%p.length])<pad)return true;
    return false;
  });
  const paved=(x,z,pad)=>lines.at(x,z).some(l=>segmentDistance(x,z,l.a,l.b)<l.half+pad);
  const fromPath=(x,z)=>{
    let d=Infinity;for(const l of walked.at(x,z))d=Math.min(d,segmentDistance(x,z,l.a,l.b));
    return d;
  };
  // The lanes at the home are drawn wider than mapped: nothing grows within a wider margin of them.
  // Nothing grows out of a concrete apron, only in the joint along its kerb and at the foot of the wall.
  const concrete=(x,z)=>{const a=apronAt(source,x,z);return !!a&&Math.abs(a.off-a.joint)>.1&&a.off<a.wall-.55;};
  const open=(x,z,pad,clear=CLEAR)=>fromPath(x,z)>=clear&&!solid(x,z,pad)&&!concrete(x,z)&&
    !paved(x,z,home&&Math.hypot(x-home[0],z-home[1])<HOME_REACH?HOME_LANE:pad);
  // The nearest carriageway beside a path point: distance from its centre, its half width and direction.
  const carriage=(x,z)=>{
    let best=null;
    for(const l of lines.at(x,z)){
      if(!l.road)continue;
      const d=segmentDistance(x,z,l.a,l.b);
      if(!best||d-l.half<best.d-best.half)best={d,half:l.half,a:l.a,b:l.b};
    }
    return best;
  };
  const made=grid(),taken=(x,z,r)=>made.at(x,z).some(q=>Math.hypot(q[0]-x,q[1]-z)<r);
  for(const q of lamps)made.add(q[0]-10,q[1]-10,q[0]+10,q[1]+10,q);
  // Existing street lamps near the walk get a pool that lies on the drawn paving (kerbs and slabs hide the flat one).
  for(const q of lamps){
    const d=fromPath(...q);
    if(d<9)out.glows.push({x:q[0],z:q[1],yaw:0,seed:0});
  }
  const poles=grid(),lit=(x,z,r)=>poles.at(x,z).some(q=>Math.hypot(q[0]-x,q[1]-z)<r);
  for(const q of lamps)poles.add(q[0]-16,q[1]-16,q[0]+16,q[1]+16,q);
  let travelled=0,next=0,step=0,lampNext=3,laneNext=6,benchNext=20,coverNext=7,drainNext=11,side=1,doorNext=5,doorSide=1;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    if(!len)continue;
    const tx=dx/len,tz=dz/len,yaw=Math.atan2(tx,tz);
    for(;next<travelled+len;next+=.5,step++){
      const t=(next-travelled)/len,x=a[0]+dx*t,z=a[1]+dz*t;
      const at=(s,d)=>[x-tz*d*s,z+tx*d*s];
      const road=carriage(x,z),street=!!road&&road.d<road.half+2.5;
      for(const s of [-1,1]){
        for(let k=0;k<2;k++){
          const seed=hash01(step,s,k,1),[px,pz]=at(s,1.12+hash01(step,s,k,2)**1.4*2.6);
          const along=(hash01(step,s,k,3)-.5)*.5,p=[px+tx*along,pz+tz*along];
          if(!open(...p,.3))continue;
          const item={x:p[0],z:p[1],yaw:seed*6.283,seed};
          (hash01(step,s,k,4)<.055?out.flowers:out.tufts).push(item);
        }
        if(hash01(step,s,5)<.55){
          const p=at(s,.5+hash01(step,s,6)*.75);
          if(!paved(...p,home&&Math.hypot(p[0]-home[0],p[1]-home[1])<HOME_REACH?HOME_LANE:.05)&&!solid(...p,.1))out.litter.push({x:p[0],z:p[1],yaw:hash01(step,s,7)*6.283,seed:hash01(step,s,8)});
        }
      }
      if(next>=lampNext&&!street){
        for(const s of [side,-side]){
          const p=at(s,LAMP_OFFSET);
          if(!open(...p,.35,POST_CLEAR)||taken(...p,9.5))continue;
          if(ground&&Math.abs(ground(...p)-ground(x,z))>1.1)continue;
          out.lamps.push({x:p[0],z:p[1],yaw,seed:hash01(step,9)});made.add(p[0]-10,p[1]-10,p[0]+10,p[1]+10,p);
          lampNext=next+LAMP_SPACING;side=-s;break;
        }
      }
      // A lane stretch with no street lamp in reach gets one on a taller pole at the edge of the carriageway.
      if(next>=laneNext&&street&&!lit(x,z,15)){
        for(const s of [side,-side]){
          const spot=[road?Math.max(POST_CLEAR+.05,road.half-road.d+.25):POST_CLEAR+.3,POST_CLEAR+.3,POST_CLEAR+1.4]
            .map(d=>at(s,d)).find(p=>{
              const c=carriage(...p);
              return fromPath(...p)>=POST_CLEAR&&!solid(...p,.15)&&(!c||c.d>c.half-.4)&&!taken(...p,12);
            });
          if(!spot)continue;
          out.lamps.push({x:spot[0],z:spot[1],yaw,seed:hash01(step,16),lane:true});
          made.add(spot[0]-12,spot[1]-12,spot[0]+12,spot[1]+12,spot);laneNext=next+17;side=-s;break;
        }
      }
      // Ground floor windows and shop doors spill warm light on to the pavement in front of them.
      if(step%11===4){
        for(const s of [-1,1]){
          if(hash01(step,s,17)>.7)continue;
          for(let d=2;d<=9;d+=.5){
            const p=at(s,d);
            if(!houses.at(...p).some(h=>inside(...p,h)))continue;
            const q=at(s,d-.95);
            if(!solid(...q,0))out.spills.push({x:q[0],z:q[1],yaw,seed:hash01(step,s,18)});
            break;
          }
        }
      }
      // Every so often along a street, a place to light an entrance or a window: a look sideways from the walk. Where
      // the light goes is measured on what is actually drawn there (garden walls stand in front of mapped houses).
      if(next>=doorNext&&street){
        out.doors.push({x,z,dx:-tz*doorSide,dz:tx*doorSide,seed:hash01(step,19)});
        doorNext=next+DOOR_SPACING+hash01(step,20)*5;doorSide=-doorSide;
      }
      if(next>=benchNext&&!street){
        const s=hash01(step,10)<.5?-1:1,p=at(s,2.35);
        if(open(...p,.9,2)&&!taken(...p,2.5)&&(!ground||Math.abs(ground(...p)-ground(x,z))<.3)){
          out.benches.push({x:p[0],z:p[1],yaw:Math.atan2(x-p[0],z-p[1]),seed:hash01(step,11)});benchNext=next+48;
        }
      }
      // Manholes lie well inside the carriageway, clear of the kerb and pavement slabs that would cut them in half.
      if(next>=coverNext&&street&&road){
        const vx=road.b[0]-road.a[0],vz=road.b[1]-road.a[1],l=Math.hypot(vx,vz)||1,u=((x-road.a[0])*vx+(z-road.a[1])*vz)/(l*l);
        const cx=road.a[0]+vx*u,cz=road.a[1]+vz*u,nx=-vz/l,nz=vx/l,s=(x-cx)*nx+(z-cz)*nz<0?-1:1,off=Math.max(0,road.half-.9-hash01(step,13)*.6);
        const p=[cx+nx*s*off,cz+nz*s*off],c=carriage(...p);
        if(c&&c.d<c.half-.7&&Math.hypot(p[0]-x,p[1]-z)<7&&!solid(...p,.3)){
          out.covers.push({x:p[0],z:p[1],yaw:hash01(step,14)*6.283,seed:0});coverNext=next+17+hash01(step,15)*9;
        }
      }
      if(next>=drainNext&&street&&road){
        // Just inside the kerb on the party's side of the carriageway.
        const vx=road.b[0]-road.a[0],vz=road.b[1]-road.a[1],l=Math.hypot(vx,vz)||1,nx=-vz/l,nz=vx/l;
        const u=((x-road.a[0])*vx+(z-road.a[1])*vz)/(l*l),cx=road.a[0]+vx*u,cz=road.a[1]+vz*u;
        const s=(x-cx)*nx+(z-cz)*nz<0?-1:1,p=[cx+nx*s*(road.half-.22),cz+nz*s*(road.half-.22)];
        if(Math.hypot(p[0]-x,p[1]-z)<6&&!solid(...p,.1)){out.covers.push({x:p[0],z:p[1],yaw:Math.atan2(vx,vz),seed:1});drainNext=next+14;}
      }
      if(step%12===11)yield;
    }
    travelled+=len;
  }
  return out;
}

// Small shared geometries with vertex colours; `parts` are flat triangle lists.
function geometry(T,parts){
  const pos=[],col=[],c=new T.Color();
  for(const [points,colour] of parts){
    c.set(colour);
    for(const p of points){pos.push(...p);col.push(c.r,c.g,c.b);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  return g;
}
function box(T,w,h,d,x,y,z,colour){
  const g=new T.BoxGeometry(w,h,d).translate(x,y,z).toNonIndexed(),p=g.attributes.position;
  const points=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);
  g.dispose();return [points,colour];
}
// A low clump: five short blades that lean apart and three clover leaves lying between them (eight triangles).
function tuftGeometry(T){
  const parts=[];
  for(let i=0;i<5;i++){
    const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),x=dx*.025,z=dz*.025,h=.045+(i%3)*.02,lean=.05+(i%2)*.03;
    parts.push([[[x-dz*.014,0,z+dx*.014],[x+dz*.014,0,z-dx*.014],[x+dx*lean,h,z+dz*lean]],[0x5e7f34,0x6d8c3a,0x87994a][i%3]]);
  }
  for(let i=0;i<3;i++){
    const a=i*2.0944+.6,x=Math.cos(a)*.085,z=Math.sin(a)*.085,c=Math.cos(a)*.036,s=Math.sin(a)*.036,y=.012+i*.004;
    parts.push([[[x-c,y*.4,z-s],[x-s,y,z+c],[x+c,y,z+s]],[0x4f7a32,0x5b8638,0x497030][i]]);
  }
  return geometry(T,parts);
}
function flowerGeometry(T){
  const parts=[];
  for(let i=0;i<5;i++){
    const a=i*2.39996,x=Math.cos(a)*(.05+i*.022),z=Math.sin(a)*(.05+i*.022),h=.13+(i%3)*.04,r=.034;
    parts.push([[[x-.006,0,z],[x+.006,0,z],[x,h,z]],0x5d7a35]);
    parts.push([[[x-r,h,z],[x,h+.008,z+r],[x+r,h,z],[x+r,h,z],[x,h+.008,z-r],[x-r,h,z]],0xffffff]);
  }
  return geometry(T,parts);
}
// Two fallen leaves and a pebble-sized chip.
function litterGeometry(T){
  const leaf=(x,z,a,l)=>{
    const c=Math.cos(a)*l,s=Math.sin(a)*l;
    return [[x-c,0,z-s],[x+s*.5,.012,z-c*.5],[x+c,0,z+s],[x+c,0,z+s],[x-s*.5,.004,z+c*.5],[x-c,0,z-s]];
  };
  return geometry(T,[[leaf(0,0,.3,.065),0xffffff],[leaf(.14,.09,1.9,.05),0xd8c8a0],[leaf(-.11,.13,4,.04),0xbcb4a4]]);
}
function disc(n,r,y){
  const out=[];
  for(let i=0;i<n;i++){
    const a=i/n*6.2832,b=(i+1)/n*6.2832;
    out.push([0,y,0],[Math.cos(b)*r,y,Math.sin(b)*r],[Math.cos(a)*r,y,Math.sin(a)*r]);
  }
  return out;
}
const flat=(w,d,x,z,y)=>[[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x-w/2,y,z-d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]];
// One geometry holds both covers: seed 0 draws the round manhole, seed 1 squashes it into a slotted grate.
function manholeGeometry(T){
  const parts=[[disc(14,.34,0),0x55585a],[disc(14,.27,.002),0x6d6f6e]];
  for(let i=-2;i<=2;i++)parts.push([flat(.34-Math.abs(i)*.06,.028,0,i*.085,.004),0x47494b]);
  return geometry(T,parts);
}
function lampPostGeometry(T){
  return geometry(T,[box(T,.2,.14,.2,0,.07,0,0x3f4a46),box(T,.075,LAMP_HEIGHT,.075,0,LAMP_HEIGHT/2,0,0x46534e),
    box(T,.34,.06,.34,0,LAMP_HEIGHT+.3,0,0x35403c),box(T,.12,.07,.12,0,LAMP_HEIGHT+.36,0,0x35403c)]);
}
function benchGeometry(T){
  const parts=[];
  for(let i=0;i<3;i++)parts.push(box(T,1.5,.04,.12,0,.45,-.13+i*.14,0x9a6e47));
  for(let i=0;i<2;i++)parts.push(box(T,1.5,.11,.035,0,.66+i*.15,-.22-i*.025,0x8c623e));
  for(const x of [-.62,.62])parts.push(box(T,.07,.44,.4,x,.22,0,0x4a5150),box(T,.06,.52,.05,x,.66,-.22,0x4a5150));
  return geometry(T,parts);
}

// Planting grows in by distance from the party; a post the lens comes right up to dissolves instead of filling the view.
function growIn(material,party,near,far){
  material.customProgramCacheKey=()=>'dressing-grow';
  material.onBeforeCompile=shader=>{
    shader.uniforms.uParty=party;shader.uniforms.uNear={value:near};shader.uniforms.uFar={value:far};
    shader.vertexShader='uniform vec2 uParty;uniform float uNear,uFar;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed*=1.0-smoothstep(uNear,uFar,distance(instanceMatrix[3].xz,uParty));');
  };
  return material;
}
export const LENS_FADE=[70,200];   // scene cm from the lens: gone .. solid
function lensFade(material){
  material.customProgramCacheKey=()=>'dressing-lens';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if(smoothstep(${LENS_FADE[0]}.0,${LENS_FADE[1]}.0,length(vViewPosition))<=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;`);
  };
  return material;
}
const POOL_VERTEX=`attribute float reach; attribute float power; varying float vReach,vPower;
void main(){vReach=reach;vPower=power;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const POOL_FRAGMENT=`uniform float uDusk,uWet; varying float vReach,vPower;
void main(){
  float a=pow(max(1.0-vReach,0.0),1.35)*(0.3+0.22*uWet)*vPower*uDusk*uDusk;
  gl_FragColor=vec4(vec3(1.0,0.7,0.36),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const POOL_STEPS=6,POOL_RADIUS=3.3;

export function createJourneyDressing({THREE:T,scene,context,source,cx,cy,path,
  idle=globalThis.requestIdleCallback?f=>globalThis.requestIdleCallback(f,{timeout:200}):f=>setTimeout(f,30)}){
  let plan=null,work=null,dead=false,built=false,unregister=null,lastX=Infinity,lastZ=Infinity,group=null,meshes=null,pools=null;
  let lift=()=>0;
  const heads=[],owned=[];
  const own=o=>{owned.push(o);return o;};
  const floor=(x,z)=>surface(context,x,z,context.ground(x,z)+lift(x,z));
  function build(){
    built=true;party.value=new T.Vector2();
    group=new T.Group();group.name='Walk dressing';
    const origin=context.transform.worldToScene(0,0,0,cx,cy),unit=context.transform.worldToScene(1,1,1,cx,cy);
    group.position.set(...origin);group.scale.set(unit[0]-origin[0],unit[1]-origin[1],unit[2]-origin[2]);
    const lambert=extra=>own(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...extra}));
    const planted=(kind,extra)=>growIn(lambert(extra),party,...FADE[kind]);
    const green=planted('tufts'),leaves=planted('litter',{polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
    const paving=lambert({polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),solid=lambert({side:T.FrontSide});
    const posts=lensFade(lambert({side:T.FrontSide}));
    const glass=own(lensFade(new T.MeshLambertMaterial({color:0xd9d4c2,emissive:0xffbe62,emissiveIntensity:0})));
    const instanced=(name,geo,material,count)=>{
      const m=new T.InstancedMesh(own(geo),material,count);
      m.name=name;m.count=0;m.frustumCulled=false;group.add(m);own(m);return m;
    };
    meshes={
      tufts:instanced('tufts',tuftGeometry(T),green,CAPACITY.tufts),
      flowers:instanced('flowers',flowerGeometry(T),green,CAPACITY.flowers),
      litter:instanced('litter',litterGeometry(T),leaves,CAPACITY.litter),
      covers:instanced('covers',manholeGeometry(T),paving,CAPACITY.covers),
      benches:instanced('benches',benchGeometry(T),solid,CAPACITY.benches),
      lamps:instanced('posts',lampPostGeometry(T),posts,CAPACITY.lamps),
      heads:instanced('lanterns',new T.BoxGeometry(.24,.27,.24).translate(0,LAMP_HEIGHT+.135,0),glass,CAPACITY.lamps)
    };
    duskDrive(meshes.heads,e=>{glass.emissiveIntensity=.05+2.1*e;});
    const n=POOL_STEPS+1,position=new Float32Array(CAPACITY.pools*n*n*3),reach=new Float32Array(CAPACITY.pools*n*n),index=[];
    const power=new Float32Array(CAPACITY.pools*n*n);
    for(let p=0;p<CAPACITY.pools;p++)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      reach[p*n*n+i*n+j]=Math.hypot(i/POOL_STEPS*2-1,j/POOL_STEPS*2-1);
      if(i<POOL_STEPS&&j<POOL_STEPS){const k=p*n*n+i*n+j;index.push(k,k+1,k+n,k+1,k+n+1,k+n);}
    }
    const geo=own(new T.BufferGeometry());
    geo.setAttribute('position',new T.BufferAttribute(position,3));
    geo.setAttribute('reach',new T.BufferAttribute(reach,1));
    geo.setAttribute('power',new T.BufferAttribute(power,1));
    geo.setIndex(index);geo.setDrawRange(0,0);
    const material=own(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5,uniforms:{uDusk:DUSK,uWet:WET},
      vertexShader:POOL_VERTEX,fragmentShader:POOL_FRAGMENT}));
    pools=new T.Mesh(geo,material);pools.name='lamp pools';pools.frustumCulled=false;pools.renderOrder=10;pools.visible=false;
    group.add(pools);scene.add(group);
  }
  // One look a frame, only after dark: the first upright surface from the walk, out to DOOR_REACH.
  let ray=null;
  const scenePoint=(x,y,z)=>new T.Vector3(...context.transform.worldToScene(x,y,z,cx,cy));
  function look(d){
    d.tries=(d.tries??0)+1;d.from=party.value.x+party.value.y;
    const eye=floor(d.x,d.z)+DOOR_EYE,from=scenePoint(d.x,eye,d.z),to=scenePoint(d.x+d.dx,eye,d.z+d.dz),dir=to.sub(from);
    const unit=dir.length();dir.normalize();
    const targets=[];
    scene.traverseVisible(o=>{
      if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.parent===group||[].concat(o.material).some(m=>m.transparent))return;
      targets.push(o);
    });
    ray??=new T.Raycaster();ray.set(from,dir);ray.near=DOOR_NEAR*unit;ray.far=DOOR_REACH*unit;
    const hit=ray.intersectObjects(targets,false).find(h=>h.face);
    if(!hit)return null;
    const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const axis=(x,z)=>scenePoint(x,0,z).sub(scenePoint(0,0,0)).normalize();
    let nx=n.dot(axis(1,0)),nz=n.dot(axis(0,1));const up=Math.sqrt(Math.max(0,1-nx*nx-nz*nz)),l=Math.hypot(nx,nz);
    if(up>.45||!l)return null;
    nx/=l;nz/=l;if(nx*d.dx+nz*d.dz>0){nx=-nx;nz=-nz;}
    const m=hit.distance/unit;
    // Tall enough for a doorway? Look again above it.
    ray.set(scenePoint(d.x,eye+.9,d.z),dir);ray.near=DOOR_NEAR*unit;ray.far=(m+.4)*unit;
    return {wx:d.x+d.dx*m,wz:d.z+d.dz*m,nx,nz,tall:ray.intersectObjects(targets,false).length>0};
  }
  function findDoor(wx,wz){
    if(DUSK.value<=.004||!scene.traverseVisible)return;
    for(const d of plan.doors){
      if(d.at||(d.x-wx)**2+(d.z-wz)**2>38**2||(d.tries??0)>=DOOR_TRIES)continue;
      // A miss is looked at again only after the party has moved on: the street may still have been loading.
      if(d.tries&&Math.abs(d.from-wx-wz)<6)continue;
      d.at=look(d);
      if(d.at)lastX=Infinity;
      return;
    }
  }
  function start(){
    lift=createDeckLift(path,context.ground);
    const posts=(source.details?.derived??[]).filter(p=>p.class==='street_lamp').map(p=>p.placement??p.p);
    work=planDressing({path,source,lamps:posts,ground:context.ground,home:context.transform.anchor});
    const slice=()=>{
      if(dead)return;
      const from=performance.now();
      for(;;){
        const r=work.next();
        if(r.done){
          plan=r.value;lastX=Infinity;
          unregister=registerLamps(context,plan.lamps.map(l=>{
            const y=floor(l.x,l.z);return {head:[l.x,y+(LAMP_HEIGHT+.14)*(l.lane?LANE_LAMP_SCALE:1),l.z],ground:[l.x,y,l.z],radius:.001};
          }));
          return;
        }
        if(performance.now()-from>6)break;
      }
      idle(slice);
    };
    idle(slice);
  }
  const object=()=>new T.Object3D();
  const party={value:null};
  let dummy=null,colour=null,pooled=null;
  function fill(x,z){
    dummy??=object();colour??=new T.Color();
    const select=(kind,list)=>{
      const out=[],r=RADIUS[kind]**2;
      for(const q of list){const d=(q.x-x)**2+(q.z-z)**2;if(d<r)out.push({q,d});}
      if(out.length>CAPACITY[kind]){out.sort((a,b)=>a.d-b.d);out.length=CAPACITY[kind];}
      return out;
    };
    const place=(mesh,items,set)=>{
      items.forEach(({q},i)=>{
        dummy.position.set(q.x,floor(q.x,q.z),q.z);dummy.rotation.set(0,q.yaw,0);dummy.scale.set(1,q.lane?LANE_LAMP_SCALE:1,1);
        const tint=set?.(q);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        if(tint!==undefined)mesh.setColorAt(i,colour.set(tint));
      });
      mesh.count=items.length;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    };
    place(meshes.tufts,select('tufts',plan.tufts),q=>{
      dummy.scale.setScalar(.75+q.seed*.75);return [0xffffff,0xf0f4d8,0xfff0b4,0xdce6c4][Math.floor(q.seed*97)%4];
    });
    place(meshes.flowers,select('flowers',plan.flowers),q=>{
      dummy.scale.setScalar(.8+q.seed*.6);return [0xfff6e6,0xffd84a,0xf59ab8,0xc9a6f0][Math.floor(q.seed*89)%4];
    });
    place(meshes.litter,select('litter',plan.litter),q=>{
      dummy.position.y+=.018;dummy.scale.setScalar(.7+q.seed*.7);return [0x9a7440,0x7d5a34,0xb59a58,0x8d877a,0x6f7d3a][Math.floor(q.seed*83)%5];
    });
    place(meshes.covers,select('covers',plan.covers),q=>{
      dummy.position.y+=.045;if(q.seed)dummy.scale.set(.6,1,1.15);return undefined;
    });
    place(meshes.benches,select('benches',plan.benches));
    const lamps=select('lamps',plan.lamps);
    place(meshes.lamps,lamps);place(meshes.heads,lamps);
    heads.length=0;
    for(const {q} of lamps)heads.push(context.transform.worldToScene(q.x,floor(q.x,q.z)+LAMP_HEIGHT*(q.lane?LANE_LAMP_SCALE:1),q.z,cx,cy));
    // One draped mesh for every patch of light: path and lane lamps, existing street lamps and the spill from doors.
    pooled??=[...plan.lamps.map(q=>({q,x:q.x,z:q.z,rx:q.lane?4.8:POOL_RADIUS,rz:q.lane?4.8:POOL_RADIUS,yaw:0,power:q.lane?1.5:1.15})),
      ...plan.glows.map(q=>({x:q.x,z:q.z,rx:5,rz:5,yaw:0,power:1.45})),
      ...plan.spills.map(q=>({x:q.x,z:q.z,rx:1.25+q.seed*.5,rz:1.7+q.seed*1.1,yaw:q.yaw,power:.75+q.seed*.45}))];
    const near=select('pools',[...pooled,...plan.doors.flatMap(d=>d.at?doorLight(d.at,d.seed):[])]),position=pools.geometry.attributes.position,power=pools.geometry.attributes.power,n=POOL_STEPS+1;
    const reach=pools.geometry.attributes.reach;
    near.forEach(({q},p)=>{
      const c=Math.cos(q.yaw),sn=Math.sin(q.yaw),base=q.wall?floor(q.x+q.wall.nx*.5,q.z+q.wall.nz*.5):0;
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){
        const k=p*n*n+i*n+j,a=i/POOL_STEPS*2-1,b=j/POOL_STEPS*2-1;
        if(q.wall){
          position.setXYZ(k,q.x+q.wall.ax*a*q.half,base+q.low+(q.high-q.low)*j/POOL_STEPS,q.z+q.wall.az*a*q.half);
          // A pane is evenly bright, crossed by its frame; the wash fades out from low on the wall.
          reach.setX(k,q.pane?(i===POOL_STEPS/2||j===POOL_STEPS-2?.75:0):Math.hypot(a,(j/POOL_STEPS-.3)/.7));
          power.setX(k,q.pane?2.6:q.power);
        }else{
          const u=a*q.rx,v=b*q.rz,px=q.x+u*c+v*sn,pz=q.z-u*sn+v*c;
          position.setXYZ(k,px,floor(px,pz)+.14,pz);reach.setX(k,Math.hypot(a,b));power.setX(k,q.power);
        }
      }
    });
    power.needsUpdate=true;reach.needsUpdate=true;
    position.needsUpdate=true;pools.geometry.setDrawRange(0,near.length*POOL_STEPS*POOL_STEPS*6);
  }
  return {
    // Scene-space lamp heads near the party, for the walk's shared point lights.
    get heads(){return group?.visible?heads:[];},
    get plan(){return plan;},
    // (wx,wz) world metres of the party; outdoors 0..1. Indoors nothing is built and what exists is hidden.
    update(wx,wz,outdoors){
      if(dead)return;
      if(!(outdoors>0)){if(group)group.visible=false;return;}
      if(!work){start();return;}
      if(!plan)return;
      if(!built){build();return;}
      group.visible=true;pools.visible=DUSK.value>.004;party.value.set(wx,wz);
      findDoor(wx,wz);
      if(Math.hypot(wx-lastX,wz-lastZ)>4){lastX=wx;lastZ=wz;fill(wx,wz);}
    },
    dispose(){
      dead=true;unregister?.();if(group)scene.remove(group);
      for(const o of owned)o.dispose?.();
      heads.length=0;
    }
  };
}
