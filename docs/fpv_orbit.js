const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.4;
const MAX_PITCH = .73;

export function createOrbit({canvas, enabled = () => true, onTap}) {
  const state = {yaw: 0, pitch: 0, scale: 1};
  const pointers = new Map();
  let drag = null;
  let pinchDistance = 0;
  const active = () => Boolean(enabled());
  const capture = event => {
    try { canvas.setPointerCapture?.(event.pointerId); } catch {}
  };
  const distance = () => {
    const points = [...pointers.values()];
    return points.length < 2 ? 0 : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };
  const down = event => {
    if (!active() || event.button > 0) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    capture(event);
    if (pointers.size === 1) drag = {id:event.pointerId, x:event.clientX, y:event.clientY};
    else { drag = null; pinchDistance = distance(); }
  };
  const move = event => {
    if (!active() || !pointers.has(event.pointerId)) return;
    const prev = pointers.get(event.pointerId);
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    if (pointers.size >= 2) {
      const next = distance();
      if (pinchDistance > 0 && next > 0) orbit.zoom(next / pinchDistance);
      pinchDistance = next;
    } else if (drag?.id === event.pointerId) {
      if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8) return;
      drag.moved=true;
      state.yaw = (state.yaw + (event.clientX - prev.x) * 0.01) % (2 * Math.PI);
      state.pitch = clamp(state.pitch + (event.clientY - prev.y) * 0.01, -.36, MAX_PITCH);
    }
  };
  const up = event => {
    if (!pointers.has(event.pointerId)) return;
    const tap = active() && event.type==='pointerup' && drag?.id===event.pointerId && !drag.moved &&
      Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8;
    pointers.delete(event.pointerId); drag = null; pinchDistance = distance();
    if (tap) onTap?.(event.clientX,event.clientY);
  };
  const wheel = event => { if (active()) { orbit.zoom(Math.exp(-event.deltaY * 0.001)); event.preventDefault?.(); } };
  canvas.addEventListener('pointerdown', down, true); canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerup', up, true); canvas.addEventListener('pointercancel', up, true);
  canvas.addEventListener('lostpointercapture', up, true);
  canvas.addEventListener('wheel', wheel, {capture:true, passive:false});
  const orbit = {state, reset() { pointers.clear(); drag=null; pinchDistance=0; state.yaw = 0; state.pitch = 0; state.scale = 1; }, zoom(factor) { if (Number.isFinite(factor) && factor > 0) state.scale = clamp(state.scale * factor, MIN_SCALE, MAX_SCALE); }};
  return orbit;
}

// Plan centimetres. Trim the boom at the near face, including a near-plane allowance.
// Work in each wall's tangent/normal basis so diagonal segments work too.
export function wallFraction(walls, point, dx, dz) {
  let limit = 1;
  for (const wall of walls) {
    const x = wall.x1-wall.x0, z = wall.y1-wall.y0, len = Math.hypot(x,z);
    if (!len) continue;
    const u = x/len, v = z/len, a = point.x-wall.x0, b = point.y-wall.y0;
    const distance = b*u-a*v, velocity = dz*u-dx*v;
    if (distance*velocity >= 0) continue;
    const pad = (wall.t || 12)/2 + 9;
    const t = Math.max(0, (Math.abs(distance)-pad)/Math.abs(velocity));
    if (t >= limit) continue;
    const along = (a+dx*t)*u+(b+dz*t)*v;
    if (along >= -5 && along <= len+5) limit=t;
  }
  return limit;
}

export function followPose({point,yaw,seated,safePoint,seatOffset=0,orbit,walls}) {
  const tv = seated && !safePoint;
  // Beside the viewer, not through the lift lobby behind the sofa.
  const base = safePoint ? Math.atan2(safePoint.x-point.x, safePoint.y-point.y)
    : -yaw - (tv ? 1.29 : 0);
  const angle = base - orbit.yaw;
  const elevation = clamp((seated ? .40 : .32)+orbit.pitch, .04, 1.13);
  const radius = (tv ? 213 : seated ? 180 : 265)/clamp(orbit.scale,.5,2.4);
  const dx = radius*Math.cos(elevation)*Math.sin(angle);
  const dz = radius*Math.cos(elevation)*Math.cos(angle);
  const fraction = wallFraction(walls,point,dx,dz);
  const height = seated ? 105+seatOffset : 134;
  const y = Math.min(252,height+radius*Math.sin(elevation));
  const ahead = tv ? Math.min(100,radius*.5)*(.35+.65*fraction) : 0;
  return {dx:dx*fraction,dz:dz*fraction,y,
    targetX:Math.sin(yaw)*ahead,targetY:height-9,targetZ:-Math.cos(yaw)*ahead};
}

export function orbitButtons(host, orbit, enabled) {
  const bar=document.createElement('div');
  bar.className='fpv-orbit';
  bar.innerHTML=`<style>
    .fpv-orbit{position:absolute;right:max(16px,env(safe-area-inset-right));top:43%;transform:translateY(-50%);z-index:72;display:grid;gap:8px}
    .fpv-orbit[hidden]{display:none}
    .fpv-orbit button{width:48px;height:48px;padding:0;border-radius:50%;color:white;background:#392b21cc;border:1px solid #ffdaafaa;font:500 28px/1 system-ui;touch-action:manipulation}
    .fpv-orbit button:active{background:#ac592d}
    @media(max-height:500px){.fpv-orbit{display:flex;right:22%;top:19%}.fpv-orbit button{width:44px;height:44px}}
  </style>`;
  bar.hidden=true;
  for(const [icon,label,run] of [['+','拉近',()=>orbit.zoom(1.2)],['−','拉遠',()=>orbit.zoom(1/1.2)],['⟲','自動視角',orbit.reset]]){
    const b=document.createElement('button');
    b.type='button'; b.textContent=icon; b.title=label; b.setAttribute('aria-label',label);
    let lastTouch=-Infinity;
    b.onpointerup=e=>{if(enabled()&&e.pointerType==='touch'){lastTouch=performance.now();e.preventDefault();run();}};
    b.onclick=e=>{if(enabled()&&performance.now()-lastTouch>600)run();};
    bar.append(b);
  }
  window.addEventListener('keydown',e=>{
    if (!enabled() || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select')) return;
    if (['+','=','-','−'].includes(e.key)) {
      e.preventDefault();
      orbit.zoom(e.key==='+' || e.key==='=' ? 1.2 : 1/1.2);
    }
  });
  host.append(bar);
  return bar;
}

// Fade only the intersected meshes. Never mutate a material shared with the rest of the room.
export function createSightline(T, camera, visible = object => object.visible) {
  const ray = new T.Raycaster(), target = new T.Vector3(), hits = [];
  ray.camera = camera;
  const faded = new Map(), blocked = new Set();
  function release(object, entry) {
    if (object.material === entry.temp) object.material = entry.original;
    for (const copy of entry.copies) copy.dispose();
    faded.delete(object);
  }
  function restore() {
    for (const [object, entry] of faded) release(object, entry);
  }
  function update(meshes, feet, {seated, seatOffset=0, seatId}) {
    blocked.clear();
    const head = seated ? 115 + seatOffset : 160;
    for (const height of [head, seated ? 85 : 115, seated ? 45 : 12]) {
      target.copy(feet); target.y += height;
      // Cast from the lens so single-sided decorative wall panels facing it are included.
      ray.far = target.distanceTo(camera.position);
      ray.set(camera.position, target.sub(camera.position).normalize());
      hits.length = 0;
      ray.intersectObjects(meshes, false, hits);
      for (const {object} of hits) {
        if (!visible(object)) continue;
        if (seatId && height !== head) {
          let parent = object;
          while (parent && parent.userData?.id !== seatId) parent = parent.parent;
          if (parent) continue;
        }
        blocked.add(object);
      }
    }
    for (const [object, entry] of faded) {
      if (!blocked.has(object) || object.material !== entry.temp) release(object, entry);
    }
    for (const object of blocked) {
      if (faded.has(object)) continue;
      const original = object.material, copies = [];
      function fade(material) {
        if (!material) return material;
        const copy = material.clone();
        copy.transparent = true;
        copy.opacity = Math.min(copy.opacity, .16);
        copy.depthWrite = false;
        copies.push(copy);
        return copy;
      }
      const temp = Array.isArray(original) ? original.map(fade) : fade(original);
      object.material = temp;
      faded.set(object, {original, temp, copies});
    }
  }
  return {update,restore,has:object=>faded.has(object)};
}
