// The render pipeline (including toon) owns the originals. Only temporary,
// per-mesh copies participate in the alpha ramp.
export function createSightline(T,camera,visible=o=>o.visible,faded=new Map()) {
  const ray=new T.Raycaster(), target=new T.Vector3(), hits=[];
  ray.camera=camera;
  const blocked=new Map();
  let cooldown=0;
  function release(mesh,entry) {
    if (mesh.material===entry.temp) mesh.material=entry.original;
    for (const [copy] of entry.pairs) copy.dispose();
    faded.delete(mesh);
  }
  function restore() {
    for (const pair of faded) release(...pair);
    blocked.clear(); cooldown=0;
  }
  function trace(meshes,origin,end,visit) {
    ray.far=origin.distanceTo(end)-1;
    ray.set(origin,target.subVectors(end,origin).normalize());
    hits.length=0;
    ray.intersectObjects(meshes,false,hits);
    for (const {object,distance} of hits) if (visible(object)) visit(object,distance);
  }
  function update(meshes,feet,{seated,seatOffset=0,seatId,targets=[],dt,demonstrating=false}={}) {
    const instant=dt===undefined;
    cooldown-=dt||0;
    if (instant || cooldown<=0) {
      cooldown=.1;
      blocked.clear();
      // In low exercise views a nearby chair back can fill the entire lens.
      // Retain only a trace in front of the hands, graduating to the normal
      // tint at one metre. The nearest hit wins across body and hand rays.
      function mark(o,d) {
        const u=Math.max(0,Math.min(1,(d-32)/68));
        const opacity=demonstrating ? .035+.215*u*u*(3-2*u) : instant ? .16 : .25;
        if(!blocked.has(o) || opacity<blocked.get(o))blocked.set(o,opacity);
      }
      const head=seated?115+seatOffset:160;
      if (feet) for (const height of [head,seated?85:111,seated?45:16]) {
        target.copy(feet);target.y+=height;
        trace(meshes,camera.position,target,(object,distance)=>{
          if (seatId && height!==head) {
            for (let p=object;p;p=p.parent) if (p.userData?.id===seatId) return;
          }
          mark(object,distance);
        });
      }
      for (const end of targets) trace(meshes,camera.position,end,mark);
    }
    for (const [mesh,entry] of faded) if (mesh.material!==entry.temp) release(mesh,entry);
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
    const k=instant?1:1-Math.exp(-13*dt);
    for (const [mesh,entry] of faded) {
      const goal=blocked.has(mesh)?1:0;
      entry.amount+=(goal-entry.amount)*k;
      if(goal) entry.limit+=(blocked.get(mesh)-entry.limit)*k;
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

// Probe from the requested boom, never from the last corrected angle. This
// avoids hunting between the two sides of the same bookcase.
export function createAvoidance(T,sight) {
  const eye=new T.Vector3();
  let elapsed=0, angle=0, goal=0;
  function reset(){elapsed=angle=goal=0;}
  function choose(dt,pose,feet,meshes) {
    elapsed-=dt;
    if (elapsed<=0) {
      elapsed=.2;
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
    angle+=(goal-angle)*(1-Math.exp(-7*dt));
    return pose(angle);
  }
  return {choose,reset};
}
