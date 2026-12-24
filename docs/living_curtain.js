// Living-room curtain (客廳-6): open / close along the rod with folding cloth, state in localStorage.
// One curtain state for everyone: the window lean (docs/window_lean.js) only adds a temporary
// "pull aside" through setLeanPull(k); the owner's open/closed choice stays as it was.
// Plan cm; the curtain group is the editable furniture item (angle 0, right edge fixed by the wall).

export const CURTAIN_STORAGE_KEY = 'home3d.livingCurtain';
const clamp01 = t => Math.max(0, Math.min(1, t));
const ramp = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

/**
 * Pure state: open (1, the photo: gathered at the right) <-> closed (0, drawn across the window).
 * leanPull 0..1 is the window lean's temporary gather (keep = width fraction left when fully pulled).
 */
export function createCurtainState({open = true, seconds = 1.6} = {}) {
  let target = open ? 1 : 0, value = target, lean = 0;
  const api = {
    get open() { return target === 1; },
    get target() { return target; },
    setFraction(k) { if(Number.isFinite(k))target=clamp01(k); },
    get value() { return value; },
    get lean() { return lean; },
    get moving() { return value !== target; },
    setOpen(v) { target = v ? 1 : 0; return api.open; },
    toggle() { return api.setOpen(!api.open); },
    setLeanPull(k) { lean = clamp01(+k || 0); },
    snap() { value = target; },
    step(dt) {
      const d = Math.max(0, dt || 0) / seconds;
      value = target > value ? Math.min(target, value + d) : Math.max(target, value - d);
      return value;
    }
  };
  return api;
}

/** Visible cloth width (cm) for the eased open value and the lean pull. */
export function curtainWidth({restW, closedW, open, lean = 0, keep = .5}) {
  const user = closedW + (restW - closedW) * ramp(open);
  if (!(lean > 0)) return user;
  return Math.min(user, restW * (1 - (1 - keep) * clamp01(lean)));
}

/**
 * Writes the folded cloth into `out` (xyz) from the flat plane `base` (PlaneGeometry w x drop).
 * The right edge stays on the wall; pleats deepen when gathered; `sway` (-1..1, + = opening)
 * lets the lower cloth lag and ripple while the curtain moves. `forward` moves it off the blind.
 */
export function foldCurtain(base, out, {w, drop, width, sway = 0, time = 0, forward = 0}) {
  const depth = 2.1 * Math.max(.7, Math.min(1.9, Math.sqrt(w / Math.max(1, width))));
  for (let i = 0; i < base.length; i += 3) {
    const u = base[i] / w + .5, v = base[i + 1] / drop + .5, low = 1 - v;
    const phase = u * 24 * Math.PI + .5 * Math.sin(10 * u + 3 * v);
    const lag = sway * low * low;
    out[i] = w / 2 - (1 - u) * width + lag * 5 * (1 - u);
    out[i + 1] = base[i + 1];
    out[i + 2] = depth * (Math.sin(phase) + .25 * Math.sin(phase * 2)) - 1.75 + forward +
      sway * 4.5 * Math.pow(low, 1.5) * Math.sin(u * 6 * Math.PI - time * 5);
    // Right-hand folds pass behind the tall cabinet, including during sway.
    const gather = ramp(forward / 6);
    out[i+2] -= gather * Math.max(0, out[i+2] - 4);
  }
  return out;
}

function readStored(storage) {
  try { return storage?.getItem(CURTAIN_STORAGE_KEY); } catch { return null; }
}

/**
 * Runtime: finds the cloth inside groups.get(id) (rebuilt on layout edits), adds a full-length rod,
 * a 「窗簾」 tool button and an FPV tap. tick(dt) after the window lean's tick.
 */
export function clothTransmission(width,rest,sun){
  // As folds compress, more layers overlap and less light passes through.
  return .19*Math.min(1,Math.max(0,sun/1.25))*Math.min(1,width/(2*rest));
}

export function installLivingCurtain({T, groups, sun=null, id = '客廳-6', getItem = () => null, closedLeftX = null,
  keep = .5, canvas = null, camera = null, fpv = null, toolbar = null, after = null, storage = (()=>{try{return globalThis.localStorage;}catch{return null;}})()}) {
  const saved=readStored(storage);
  const state = createCurtainState({open: saved !== 'closed'});
  if(saved==='half'){state.setFraction(.5);state.snap()}
  const att = {group: null, mesh: null, base: null, w: 0, drop: 0, closedW: 0, rod: null, shown: -1};
  let time = 0, lastWidth = 0;
  const FORWARD = 6; // in front of the venetian blind head rail (blind face ~7 cm off the glass)

  let button = null;
  if (toolbar && typeof document !== 'undefined') {
    button = document.createElement('button');
    button.type = 'button'; button.id = 'bcurtain'; button.textContent = '🪟';
    button.dataset.label = '窗簾';
    toolbar.insertBefore(button, after?.nextSibling || null);
    let lastTouch = -Infinity;
    const press = () => choose(state.open ? .5:state.target===.5?0:1);
    button.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { e.preventDefault(); lastTouch = performance.now(); press(); } });
    button.addEventListener('click', e => { if (!e.detail || performance.now() - lastTouch > 600) press(); });
  }
  function label() {
    if (!button) return;
    const open = state.open, text = open ? '窗簾半開' : state.target===.5?'拉上窗簾':'拉開窗簾';
    button.dataset.label=open?'窗簾':state.target===.5?'半開':'已拉上';
    button.setAttribute('aria-pressed', String(!open));
    button.setAttribute('aria-label', text); button.title = text;
  }
  label();
  function toggle() { return choose(state.open?0:1); }
  function choose(value) {
    state.setFraction(value); label();
    try { storage?.setItem(CURTAIN_STORAGE_KEY, state.open ? 'open' : state.target===.5?'half':'closed'); } catch {}
    return state.open;
  }

  function attach(grp) {
    att.group = grp; att.mesh = null; att.shown = -1; att.uvScale = 1;
    if (!grp) return;
    grp.traverse(o => { if (!att.mesh && o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.material?.map) att.mesh = o; });
    if (!att.mesh) return;
    const p = att.mesh.geometry.parameters;
    att.w = p.width; att.drop = p.height;
    att.base = Float32Array.from(att.mesh.geometry.attributes.position.array);
    att.uv = Float32Array.from(att.mesh.geometry.attributes.uv.array);
    // Drawn wider than it hangs: repeat the print instead of stretching the leaves.
    const map = att.mesh.material.map; if (map && map.wrapS !== T.RepeatWrapping) { map.wrapS = T.RepeatWrapping; map.needsUpdate = true; }
    // Animated cloth: a non-default onBeforeRender keeps home_performance batching away from it.
    att.mesh.onBeforeRender = function livingCurtainLive() {};
    att.mesh.userData.livingCurtain = true;
    att.mesh.castShadow = true;
    const f = getItem?.();
    const right = f && !(f.angle) ? f.x + f.w / 2 : null;
    att.closedW = Math.max(att.w, right != null && closedLeftX != null ? right - closedLeftX : att.w * 2);
    // One rod across the drawn width, in front of the blind (the item's own rod stays behind the cloth).
    const rod = new T.Mesh(new T.BoxGeometry(att.closedW + 4, 1.6, 1.6), new T.MeshLambertMaterial({color: '#a59b86'}));
    rod.position.set(att.w / 2 - att.closedW / 2, att.drop + 1.2, FORWARD - 1.5);
    rod.name = 'living curtain rod'; att.mesh.parent.add(rod); att.rod = rod;
  }
  function apply(width, sway) {
    const geo = att.mesh.geometry, pos = geo.attributes.position;
    foldCurtain(att.base, pos.array, {w: att.w, drop: att.drop, width, sway, time, forward: FORWARD});
    const uv = geo.attributes.uv, k = Math.max(1, width / att.w);
    if (uv && att.uvScale !== k) { att.uvScale = k; for (let i = 0; i < uv.array.length; i += 2) uv.array[i] = 1 - (1 - att.uv[i]) * k; uv.needsUpdate = true; }
    pos.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox?.();
  }
  let sway = 0;
  function tick(dt) {
    dt = Math.max(0, Math.min(.1, dt || 0)); time += dt;
    const grp = groups?.get?.(id);
    if (grp !== att.group || (att.mesh && !att.mesh.parent)) attach(grp);
    state.step(dt);
    if (!att.mesh) return;
    const width = curtainWidth({restW: att.w, closedW: att.closedW, open: state.value, lean: state.lean, keep});
    const mat=att.mesh.material;
    if(sun&&mat.emissive){
      const light=clothTransmission(width,att.w,sun.intensity);
      mat.emissive.setRGB(light,light*.86,light*.65);
      mat.opacity=1-light*.55;
    }
    const speed = dt > 0 ? (width - lastWidth) / dt : 0; // + = drawing closed (wider)
    const wantSway = Math.max(-1, Math.min(1, -speed / 120));
    sway += (wantSway - sway) * Math.min(1, dt * 4);
    if (Math.abs(sway) < .004 && Math.abs(wantSway) < .004) sway = 0;
    lastWidth = width;
    if (width === att.shown && sway === 0) return;
    att.shown = width; apply(width, sway);
  }
  /** True when the ray hits the cloth before anything else of the window (used by the window lean tap). */
  function covers(ray) {
    if (!att.mesh || !ray) return false;
    return ray.intersectObject(att.mesh, false).length > 0;
  }

  // Intercept a cloth hit before the stage starts looking or walking.
  // The sleeping HUD still has first refusal at window capture.
  let drag=null;
  const ray=T&&new T.Raycaster(),ndc=T&&new T.Vector2();
  const consume=e=>{e.preventDefault();e.stopImmediatePropagation()};
  canvas?.ownerDocument?.addEventListener('pointerdown',e=>{
    if(e.target!==canvas||!fpv?.active||!camera||!att.mesh||!e.isPrimary||e.button!==0||
       canvas.closest('.fpv-hud-sleep')||!att.group.visible||drag)return;
    const r=canvas.getBoundingClientRect();
    ndc.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    ray.setFromCamera(ndc,camera);
    const hit=ray.intersectObject(att.mesh,false)[0];
    if(!hit||hit.distance>205)return;
    consume(e);
    drag={id:e.pointerId,x:e.clientX,initial:state.target,span:Math.min(260,r.width*.55),moved:false};
    canvas.setPointerCapture?.(e.pointerId);
  },true);
  canvas?.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    consume(e);
    const dx=e.clientX-drag.x;
    if(Math.abs(dx)>7)drag.moved=true;
    if(drag.moved){state.setFraction(drag.initial+dx/drag.span);state.snap()}
  },true);
  function endDrag(e){
    if(drag?.id!==e.pointerId)return;
    consume(e);
    const d=drag;drag=null;
    if(e.type!=='pointerup'||!fpv.active)state.setFraction(d.initial);
    else if(d.moved)choose(Math.round(state.target*2)/2);
    else toggle();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas?.addEventListener(type,endDrag,true);

  return {
    tick, toggle, covers, state,
    setPosition(value) { if([0,.5,1].includes(value))choose(value); },
    setOpen(v) { return choose(v?1:0); },
    setLeanPull(k) { state.setLeanPull(k); },
    get open() { return state.open; },
    get width() { return att.shown; },
    get mesh() { return att.mesh; }
  };
}
