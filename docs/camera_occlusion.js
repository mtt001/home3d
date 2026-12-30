import {nearShare} from './fpv_workout_view.js';
import {createVeil,usedSurface} from './camera_veil.js';
// petShot and orbitShot keep absolute plan centimetres in X/Z. Their Y
// is height above the floor, whereas wallFraction expects plan X/Y.
export function createPetClip(clip){
  const plan={x:0,y:0};
  return (aim,dx,dz)=>{
    plan.x=aim.x;plan.y=aim.z;
    return clip(plan,dx,dz);
  };
}

// The render pipeline (including toon) owns the originals. Only temporary,
// per-mesh copies participate in the alpha ramp.
// Muzzle, back, rump and legs: cm along her heading and above the floor.
const DOG=[[24,36],[0,30],[-18,24],[10,9]];
const CLEAR=.04;   // filming: what a wall or a large panel keeps
// Standing or walking, the middle rays miss a door's edge or a post that hides one side of him
// (owner 12/30): these go to both sides of him too. cm across the line of sight, and above the floor.
const ACROSS=[-18,-9,9,18], HEIGHTS=[145,111,70];
const HAZE=3;
export function createSightline(T,camera,visible=o=>o.visible,faded=new Map()) {
  const ray=new T.Raycaster(), target=new T.Vector3(), near=new T.Vector3(), hits=[];
  ray.camera=camera;
  const blocked=new Map();
  let cooldown=0, haze=false, clearTime=0;
  // A held film shot decides once what to look through, so nothing flickers as he sways.
  let latch=null, last=null;
  const spot=new T.Vector3();
  function release(mesh,entry) {
    if (mesh.material===entry.temp) mesh.material=entry.original;
    for (const [copy] of entry.pairs) copy.dispose();
    faded.delete(mesh);
  }
  function restore() {
    for (const pair of faded) release(...pair);
    blocked.clear(); cooldown=0; latch=null; haze=false; clearTime=0;
  }
  function trace(meshes,origin,end,visit) {
    ray.far=origin.distanceTo(end)-1;
    ray.set(origin,target.subVectors(end,origin).normalize());
    hits.length=0;
    ray.intersectObjects(meshes,false,hits);
    for (const {object,distance} of hits) if (visible(object)) visit(object,distance);
  }
  function update(meshes,feet,{seated,seatOffset=0,seatId,targets=[],dt,demonstrating=false,lens,working=false,dogs,whole,refresh=false,linger=0,using,film,body=false}={}) {
    const instant=dt===undefined;
    cooldown-=dt||0;
    // The shot has ended: the lens moves, he walks off, or the viewer takes over.
    const rest=!!film?.still&&!!feet&&!!last&&camera.position.distanceTo(last)<.5;
    if (film) (last||=new T.Vector3()).copy(camera.position); else last=null;
    if (latch && (!film?.still || !feet || camera.position.distanceTo(latch.eye)>12)) {latch=null;cooldown=0;}
    const settling=rest&&!latch;
    if (settling) latch={eye:camera.position.clone()};
    if (settling || !latch && (instant || refresh || cooldown<=0)) {
      cooldown=.1;
      blocked.clear();
      // In low exercise views a nearby chair back can fill the entire lens.
      // Retain only a trace in front of the hands, graduating to the normal
      // tint at one metre. The nearest hit wins across body and hand rays.
      function mark(o,d) {
        // What he is using stays solid.
        if (usedSurface(o,using)) return;
        const u=Math.max(0,Math.min(1,(d-32)/68));
        const opacity=demonstrating ? .035+.215*u*u*(3-2*u) : instant ? .16 : .25;
        const limit=film&&o.userData.h!==undefined ? CLEAR : opacity;   // a wall across the picture leaves no grey
        if(!blocked.has(o) || limit<blocked.get(o))blocked.set(o,limit);
      }
      const head=seated?115+seatOffset:160;
      // At a counter, table or desk only his head and chest count: what hides
      // his legs is the surface he works at, with everything set into it.
      const low=working?[]:[seated?45:16];
      if (feet) for (const height of [head,seated?85:111,...low]) {
        target.copy(feet);target.y+=height;
        trace(meshes,camera.position,target,(object,distance)=>{
          if (seatId && height!==head) {
            for (let p=object;p;p=p.parent) if (p.userData?.id===seatId) return;
          }
          mark(object,distance);
        });
      }
      if (body && feet) {
        const ax=feet.x-camera.position.x, az=feet.z-camera.position.z, flat=Math.hypot(ax,az)||1;
        for (const height of HEIGHTS) for (const side of ACROSS) {
          target.set(feet.x-az/flat*side,feet.y+height,feet.z+ax/flat*side);
          trace(meshes,camera.position,target,mark);
        }
      }
      for (const end of targets) trace(meshes,camera.position,end,mark);
      // Several points of each dog: one ray slips between the slats of a chair
      // that hides most of her. The whole piece goes, except what he works at.
      if (dogs && feet) for (const dog of dogs) {
        if (Math.hypot(dog.x-feet.x,dog.z-feet.z)>500) continue;
        const c=Math.cos(dog.heading||0), n=Math.sin(dog.heading||0);
        for (const [along,up] of DOG) {
          target.set(dog.x+along*c,dog.y+up,dog.z+along*n);
          trace(meshes,camera.position,target,(object,distance)=>{
            if (working) {
              ray.ray.at(distance,near);
              if (Math.hypot(near.x-feet.x,near.z-feet.z)<75) return;
            }
            for (const mesh of whole?.(object)||[object]) if (visible(mesh)) mark(mesh,distance);
          });
        }
      }
      // His whole working area, with room to sway: head, chest and both hands.
      if (settling) {
        const fx=Math.sin(film.yaw), fz=-Math.cos(film.yaw), top=film.head;
        for (const side of [-30,0,30]) for (const [ahead,up] of [[0,top],[0,top*.65],[35,Math.min(105,top*.65)]]) {
          spot.set(feet.x+fx*ahead-fz*side,feet.y+up,feet.z+fz*ahead+fx*side);
          trace(meshes,camera.position,spot,(object,distance)=>{
            ray.ray.at(distance,near);
            // The counter, table or seat he works at stays.
            if (near.y<feet.y+110 && Math.hypot(near.x-feet.x,near.z-feet.z)<60) return;
            if (seatId) for (let p=object;p;p=p.parent) if (p.userData?.id===seatId) return;
            mark(object,distance);
          });
        }
      }
      if (lens) for (const mesh of lens()) if (visible(mesh)&&!usedSurface(mesh,using))
        blocked.set(mesh,film&&(mesh.userData.h!==undefined||film.broad?.has(mesh))?CLEAR:.08);
    }
    // Three or more see-through walls lie over one another as a haze (owner 12/30): they are all but
    // taken away instead. The lens does not move for it.
    let walls=0;
    for (const mesh of blocked.keys()) if (mesh.userData.h!==undefined) walls++;
    // A grazing edge may alternate between two and three walls. Keep the
    // reduced opacity until the lower count has remained clear for 1.5 s.
    if(walls>=HAZE){haze=true;clearTime=0;}
    else if(haze){clearTime+=instant?1.5:Math.max(0,dt);if(clearTime>=1.5){haze=false;clearTime=0;}}
    if (haze) for (const [mesh,limit] of blocked) if (mesh.userData.h!==undefined&&limit>CLEAR) blocked.set(mesh,CLEAR);
    for (const [mesh,entry] of faded) if (mesh.material!==entry.temp||usedSurface(mesh,using)) release(mesh,entry);
    for (const [mesh,limit] of blocked) {
      if (faded.has(mesh)) continue;
      const original=mesh.material, pairs=[];
      function clone(m) {
        if (!m?.clone) return m;
        const copy=m.clone();
        copy.transparent=true; copy.depthWrite=false; copy.alphaTest=0;
        pairs.push([copy,m]);
        return copy;
      }
      const temp=Array.isArray(original)?original.map(clone):clone(original);
      mesh.material=temp;
      faded.set(mesh,{original,temp,pairs,limit,amount:0});
    }
    const k=instant?1:1-Math.exp(-13*dt), back=film?1-Math.exp(-8*dt):k;   // filming, a wall returns gently
    for (const [mesh,entry] of faded) {
      // With `linger` a piece comes back only after that long clear, so it does not flicker.
      entry.clear=blocked.has(mesh)?0:(entry.clear||0)+(dt||0);
      const goal=blocked.has(mesh)||entry.clear<(latch?0:linger)?1:0;   // a decided set needs no hold
      entry.amount+=(goal-entry.amount)*(goal?k:back);
      if(blocked.has(mesh)) entry.limit+=(blocked.get(mesh)-entry.limit)*k;
      if (!goal && entry.amount<.01) { release(mesh,entry);continue; }
      for (const [copy,m] of entry.pairs) {
        copy.opacity=m.opacity+(Math.min(m.opacity,entry.limit)-m.opacity)*entry.amount;
      }
    }
  }
  function obstructed(meshes,eye,feet) {
    let hit=false;
    for (const h of [104,155]) {
      target.copy(feet);target.y+=h;
      trace(meshes,eye,target,()=>{hit=true;});
      if (hit) break;
    }
    return hit;
  }
  return {update,restore,obstructed,has:o=>faded.has(o)};
}

// The rays above fade what hides him or the dogs. They miss a piece the boom
// ended inside, which fills the picture beside him (owner 12/22). One cached box
// per piece: no mesh raycasts, nothing allocated unless a piece appears or moves.
// A lens above a piece's top is not in it: the counter, sink and tap he works at
// stay solid however close the camera looks down on them.
export function createLensGuard(T,camera,roots) {
  const cache=new WeakMap();
  const found=[];
  function piece(root) {
    let e=cache.get(root);
    const p=root.position, turn=root.rotation.y, tall=root.scale.y;
    if (e && e.x===p.x && e.y===p.y && e.z===p.z && e.turn===turn && e.tall===tall && e.count===root.children.length) return e;
    e={x:p.x,y:p.y,z:p.z,turn,tall,count:root.children.length,box:new T.Box3(),meshes:[],parts:[],held:false};
    root.updateWorldMatrix(true,true);
    root.traverseVisible(o=>{if(o.isMesh){
      const part=new T.Box3().expandByObject(o);
      e.meshes.push(o);e.parts.push(part);e.box.union(part);
    }});
    cache.set(root,e);
    return e;
  }
  function pick() {
    found.length=0;
    const eye=camera.position;
    for (const root of roots()) {
      const data=root.userData;
      if (!root.visible || data.isDog || !(data.id || data.furniture)) continue;
      const e=piece(root), {box}=e;
      const reach=e.held?35:25;
      // The whole piece's box is mostly air (a desk under its screen), so a
      // real part of it must be that close too.
      let near=!box.isEmpty() && eye.y<box.max.y+(e.held?8:0) && box.distanceToPoint(eye)<reach;
      if (near) {
        near=false;
        for (const part of e.parts) if (part.distanceToPoint(eye)<reach) {near=true;break;}
      }
      // A tall piece just under the lens (the coffee cabinet beside the fridge) is not in it, but
      // its upper shelves fill the foot of the picture. A counter and its tap stay solid.
      near||=box.max.y>150 && eye.y-box.max.y<40 && eye.x>box.min.x && eye.x<box.max.x && eye.z>box.min.z && eye.z<box.max.z;
      e.held=near;
      if (e.held) for (const mesh of e.meshes) found.push(mesh);
    }
    return found;
  }
  // The street behind an outer wall would only distract: the lens never stands out there.
  pick.veil=createVeil({roots,piece,outer:root=>!!root.userData.exterior});
  const boxes=[];
  // Boxes of the furniture standing in the room, for choosing a clear spot.
  pick.boxes=()=>{
    boxes.length=0;
    for (const root of roots()) {
      const data=root.userData;
      // Walls count too, now that the boom may pass them: a side without one is better.
      const wall=root.isMesh && Math.abs(Math.sin(2*root.rotation.y))<.1;
      if (!root.visible || data.isDog || !(data.id || data.furniture || wall)) continue;
      const {box}=piece(root);
      if (!box.isEmpty() && box.max.y>40) boxes.push(box);
    }
    return boxes;
  };
  // Every solid part standing above the floor, built-in cabinets included, for
  // the workout camera. Walls are bare meshes: the boom is already clipped there.
  pick.solids=()=>{
    const solids=[];
    for (const root of roots()) {
      if (!root.visible || root.isMesh || root.userData.isDog) continue;
      for (const part of piece(root).parts) if (part.max.y>20) solids.push(part);
    }
    return solids;
  };
  // The way from one workout shot to the next can pass behind a cabinet. While
  // near furniture fills more than a tenth of the picture, hand it to the fade.
  const crowd=[], solid=[], owners=new Map(), forward=new T.Vector3();
  let crowded=false;
  pick.crowding=target=>{
    crowd.length=solid.length=0;owners.clear();
    for (const root of roots()) {
      if (!root.visible || root.isMesh || root.userData.isDog) continue;
      const {parts,meshes}=piece(root);
      parts.forEach((part,i)=>{if (part.max.y>20) {solid.push(part);owners.set(part,meshes[i]);}});
    }
    forward.copy(target).sub(camera.position);
    const limit=forward.length()-40;
    forward.normalize();
    const hit=new Set();
    const {near}=nearShare({eye:camera.position,forward,limit,boxes:solid,seen:box=>hit.add(box),
      tan:Math.tan(camera.fov*Math.PI/360)/camera.zoom,aspect:camera.aspect});
    crowded=near>(crowded?.08:.1);
    if (crowded) for (const part of hit) crowd.push(owners.get(part));
    return crowd;
  };
  pick.whole=object=>{
    for (let o=object;o;o=o.parent) if (o.userData.id || o.userData.furniture) return piece(o).meshes;
    return null;
  };
  return pick;
}

// Probe from the requested boom, never from the last corrected angle. This
// avoids hunting between the two sides of the same bookcase. Given the
// furniture boxes it may also come closer: a clear spot is better than fading
// more things (owner 12/22).
// What stands between the lens and him, in plan centimetres: walls, the pieces above the doors, the
// glass cabinet and the sliding screens. It is faded, but two of them together hide him (owner 12/23).
export function createPartitions(M,cx=0,cy=0) {
  const slabs=[], add=(w,low,high,x1=w.x1)=>{
    // A slab has thickness: a line past the very end of it still meets its edge.
    const dx=x1-w.x0, dy=w.y1-w.y0;
    slabs.push({x:w.x0,y:w.y0,dx,dy,end:(w.t||12)/2/(Math.hypot(dx,dy)||1),low,high});
  };
  for (const w of M.walls) add(w,0,w.h||M.wallHeight);
  for (const o of M.openings) {
    const top=o.top||o.h||210;
    if (o.type==='door'||o.type==='slide') { if (top<M.wallHeight) add(o,top,M.wallHeight); }
    if (o.type==='tvwall'||o.type==='cabinet') add(o,0,o.top);
    // The kitchen's glass door stands open: only its fixed leaf is in the way.
    if (o.type==='slide') add(o,0,o.top,o.style==='glass'?(o.x0+o.x1)/2:o.x1);
  }
  // How many stand between the eye (scene coordinates) and his chest or head at x, z.
  const partitions=(ex,eh,ez,x,z)=>{
    const ax=ex+cx, ay=ez+cy, rx=x-ex, ry=z-ez;
    let low=0, high=0;
    for (const s of slabs) {
      const d=rx*s.dy-ry*s.dx;
      if (!d) continue;
      const t=((s.x-ax)*s.dy-(s.y-ay)*s.dx)/d, u=((s.x-ax)*ry-(s.y-ay)*rx)/d;
      if (t<=0||t>=1||u<-s.end||u>1+s.end) continue;
      const chest=eh+(111-eh)*t, head=eh+(160-eh)*t;
      if (chest>=s.low&&chest<=s.high) low++;
      if (head>=s.low&&head<=s.high) high++;
    }
    return Math.max(low,high);
  };
  // A lens can start inside a slab. A ray from that point crosses no
  // centreline, so the crossing count alone cannot detect the wall.
  partitions.contains=(x,y,z)=>{
    x+=cx;z+=cy;
    for(const s of slabs){
      if(y<s.low||y>s.high)continue;
      const d=s.dx*s.dx+s.dy*s.dy;
      if(!d)continue;
      const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.y)*s.dy)/d));
      if(Math.hypot(x-s.x-t*s.dx,z-s.y-t*s.dy)<=s.end*Math.sqrt(d))return true;
    }
    return false;
  };
  // Distance to the finite slab, including its ends and its top.
  partitions.near=(x,y,z,gap)=>{
    x+=cx;z+=cy;
    for(const s of slabs){
      const d=s.dx*s.dx+s.dy*s.dy;
      if(!d)continue;
      const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.y)*s.dy)/d));
      const horizontal=Math.max(0,Math.hypot(x-s.x-t*s.dx,z-s.y-t*s.dy)-s.end*Math.sqrt(d));
      const vertical=Math.max(s.low-y,0,y-s.high);
      if(horizontal*horizontal+vertical*vertical<gap*gap||(!gap&&!horizontal&&!vertical))return true;
    }
    return false;
  };
  partitions.slabs=slabs;partitions.originX=cx;partitions.originZ=cy;
  return partitions;
}

const NEARBY=[0,20,-20,40,-40], ROUND=[...NEARBY,70,-70,100,-100,135,-135,180];
export function createAvoidance(T,sight) {
  const eye=new T.Vector3(), point=new T.Vector3(), hit=new T.Vector3(), ray=new T.Ray();
  let elapsed=0, angle=0, goal=0, reach=1, want=1, fresh=true, walled=0;
  function reset(){elapsed=angle=goal=walled=0;reach=want=1;fresh=true;}
  // Does a box stand between the eye and `point`? One that holds the point
  // (a dog under the table) does not count unless asked for.
  function hidden(boxes,holding) {
    const far=eye.distanceTo(point);
    ray.origin.copy(eye);ray.direction.subVectors(point,eye).normalize();
    for (const box of boxes) {
      if (!holding && box.containsPoint(point)) continue;
      if (ray.intersectBox(box,hit) && hit.distanceTo(eye)<far-4) return true;
    }
    return false;
  }
  // Walking, a spot on his side of the wall; a second one in the way counts far more.
  function behind(v,feet,between) {
    const n=v.level&&between?between(feet.x+v.dx,v.y,feet.z+v.dz,feet.x,feet.z):0;
    return n&&220*n+200*(n-1);
  }
  function score(v,feet,boxes,dogs) {
    eye.set(feet.x+v.dx,v.y,feet.z+v.dz);
    let cost=Math.max(0,170-Math.hypot(v.dx,v.dz));
    // Walking, a lens this near is all head and shoulders: better to come round him.
    if (v.level) cost+=Math.max(0,v.room-Math.hypot(v.dx,v.dz))*5;
    for (const box of boxes) if (eye.y<box.max.y+20 && box.distanceToPoint(eye)<35) {cost+=400;break;}
    for (const h of [104,155]) {
      point.set(feet.x,h,feet.z);
      if (hidden(boxes)) cost+=120;
    }
    if (dogs) for (const dog of dogs) {
      if (Math.hypot(dog.x-feet.x,dog.z-feet.z)>500) continue;
      point.set(dog.x,dog.y+28,dog.z);
      if (hidden(boxes)) cost+=150;
    }
    // Furniture across the bottom corners of the picture.
    const len=Math.hypot(v.dx,v.dz)||1;
    for (let side=-1;side<=1;side+=2) {
      point.set(feet.x+v.dx*.45-side*v.dz/len*85,25,feet.z+v.dz*.45+side*v.dx/len*85);
      if (hidden(boxes,true)) cost+=45;
    }
    return cost;
  }
  // `pose` returns a new object each time, so it is changed in place.
  function closer(v,k) {
    if (k!==1) {v.dx*=k;v.dz*=k;v.y=v.targetY+(v.y-v.targetY)*(v.level?k:.5+.5*k);}
    return v;
  }
  function choose(dt,pose,feet,meshes,{boxes,dogs,between,hold=false,off=false}={}) {
    elapsed-=dt;
    // A wall passing by is nothing; one that stays between them for longer is a reason to move.
    const hid=between&&!off&&!hold&&behind(closer(pose(angle),reach),feet,between)>0;
    if(!hid)walled=0;
    else if((walled+=dt)>.4&&walled-dt<=.4)elapsed=0;
    // Caught close behind him: look for the way round at once, not at the next glance.
    if(elapsed>0){const at=pose(goal);if(at.level&&Math.hypot(at.dx,at.dz)*want<at.room*.8)elapsed=0;}
    // While the viewer steers, nothing new is chosen: their view is the view.
    if (off) {elapsed=goal=0;want=1;}
    else if (elapsed<=0 && !hold) {
      elapsed=.2;
      if (boxes) {
        const held=closer(pose(goal),want), moved=walled>.4;
        const keep=score(held,feet,boxes,dogs)+(moved?behind(held,feet,between):0)+Math.abs(goal)*34+(1-want)*120;
        let best=keep-40, a=goal, r=want;
        const first=pose(goal), cramped=first.level&&Math.hypot(first.dx,first.dz)<first.room;
        for (const k of [1,.8,.62]) for (const degrees of cramped||moved||Math.abs(goal)>.7?ROUND:NEARBY) {
          const offset=degrees*Math.PI/180;
          // Not from one side of him to the other and back: a long swing has to be worth it.
          const extra=Math.abs(degrees)*.6+(1-k)*120+(between&&!fresh?Math.abs(offset-goal)*100:0);
          if (extra>=best) continue;
          const tried=closer(pose(offset),k);
          const cost=extra+score(tried,feet,boxes,dogs)+behind(tried,feet,between);
          if (cost<best) {best=cost;a=offset;r=k;}
        }
        goal=a;want=r;
      } else {
        let best=Infinity;
        for (const degrees of [0,10,-10,20,-20,30,-30,40,-40]) {
          const offset=degrees*Math.PI/180, v=pose(offset);
          eye.set(feet.x+v.dx,v.y,feet.z+v.dz);
          const penalty=Math.max(0,265-Math.hypot(v.dx,v.dz))+Math.abs(degrees)*.5;
          if (penalty>=best) continue;
          const cost=penalty+(sight.obstructed(meshes,eye,feet)?300:0);
          if (cost<best) {goal=offset;best=cost;}
          if (best===0) break;
        }
      }
    }
    const now=pose(angle), short=now.level&&Math.hypot(now.dx,now.dz)<now.room;
    // A walk that begins with its back to a wall starts from the side; one that runs into a corner comes round quickly.
    if(fresh&&now.level){angle=goal;reach=want;}
    fresh=false;
    const ease=1-Math.exp(-(boxes?short||walled>.4?9:3:7)*dt);
    angle+=(goal-angle)*ease;
    reach+=(want-reach)*ease;
    return closer(pose(angle),reach);
  }
  return {choose,reset};
}
