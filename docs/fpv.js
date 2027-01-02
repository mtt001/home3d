import {withTree,treeBoxes} from './christmas_tree.js';
import {openingShot} from './opening_shot.js';
import {withRoomPieces} from './rooms_floor.js';
import {TURN_SPEED} from './avatar_pivot.js';
import {travelSpeed,transitions,seatApproachSteps,advanceSeatSearch} from './life_transition.js';
import {dim} from './life_night.js';
import {createLife,station,direct,storyAt,looking} from './owner_life.js';
import {setMealSet} from './kitchen_static.js';
import {SERVE_SECONDS} from './life_brew_schedule.js';
import {createWander,IDLE_START,STANDING_START,COMPANY_START,STOPPED_START} from './owner_wander.js';
import {createAfterSet,lifeSteps} from './after_set.js';
import {DAILY} from './life_daily.js';
import {refused,taipeiHour,whyNot,houseStation} from './life_house.js';
import {houseLife} from './life_house_fx.js';
import {FOLLOW_AFTER,createQuiet,createDogShots,createCloseShots,closeAllowed,createReturn,settle} from './idle_camera.js';
import {petShot} from './dog_play.js';
import {createGlide,createHeadKeeper,createViewHandoff,petHeadroom} from './camera_glide.js';
import {createFamilyView} from './camera_family.js';
import {createChoiceView,createLeapGuard,cameraChoice} from './camera_choice.js';
import {createCameraHint,whereText} from './camera_hint.js';
import {command,distance,explain,tvLeg} from './command_feedback.js';
import {guidePassage,guideAim} from './guide_camera.js';
import {createAvoidance,createLensGuard,createPetClip,createPartitions} from './camera_occlusion.js';
import {workSurfaces} from './camera_veil.js';
import {createOrbit, followPose, orbitButtons, createSightline} from './fpv_orbit.js';
import { createHomeDogJourney, dogCamera, indoorDepartureTargets } from './home_dog_journey.js';
import { trashBin } from './life_bin.js';
import { createNav } from './fpv_nav.js';
import { createInput } from './fpv_input.js';
import { findPath } from './fpv_path.js';
import { createEvents } from './fpv_events.js';
import { createDogGuide } from './dog_guide.js';
import { planGuide } from './dog_guide_path.js';
import { createMiniMap } from './fpv_map.js';
import { findMapPath } from './fpv_map_path.js';
import { createAvatar } from './avatar_rig.js';
import { createWristContinuity } from './wrist_continuity.js';
import { outfitChoice, createClothingGate, workoutHolds } from './outfit_choice.js';
import { isSeatFurniture, seatPose, standBeside } from './fpv_seats.js';
import { createXRGyro } from './xr_gyro.js';
import { createHUD } from './fpv_hud.js';
import { resolveReticleTarget } from './fpv_target.js';
import { isCoarseQuery, touchCSS } from './touch_parity.js';
import { createFootprints, footstepSound } from './fpv_footprints.js';
import { heard } from './sound_log.js';
import { createStride } from './fpv_stride.js';
import { createStopQueue } from './fpv_stops.js';
import { consumeRoute } from './fpv_route.js';
import * as RouteMotion from './fpv_route.js';
import * as ExerciseSets from './avatar_exercise.js';
import { createExercise } from './avatar_exercise.js';
import { exerciseSpots, viewBarriers, reachSpace } from './fpv_workout.js';
import * as WorkoutFloor from './fpv_workout.js';
import * as Company from './fpv_company.js';
import * as OrbitGeometry from './fpv_orbit.js';

// A raycast needs the meshes that are actually drawn. The world can finish
// loading after FPV starts, batching furniture without changing the owner's
// pose or any item id. Re-index once per generation, never once per frame.
export function createViewMeshIndex({roots,revision,accept,onReplace}) {
  const meshes=[];
  let last,ready=false;
  const visit=object=>{if(object.isMesh && accept(object)) meshes.push(object);};
  function sync(force=false) {
    const current=revision?.();
    if (ready && current===last && !force) return;
    if (ready && current!==last) onReplace();
    meshes.length=0;
    for (const root of roots()) root.traverseVisible(visit);
    last=current;
    ready=true;
  }
  function clear() {meshes.length=0;ready=false;}
  return {meshes,sync,clear};
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
function routeProgress(point, path) {
  let offset=0,best=Infinity,progress=0;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),t=clamp(((point.x-a.x)*dx+(point.y-a.y)*dy)/(length*length||1),0,1);
    const d=Math.hypot(point.x-a.x-dx*t,point.y-a.y-dy*t);
    if(d<best){best=d;progress=offset+length*t;}offset+=length;
  }
  return progress;
}
function routeLength(path) { let length=0;for(let i=1;i<path.length;i++)length+=Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y);return length; }

export function createFPV({THREE, cameraRoots, cameraRevision, loadJogBeat, loadLifeCamera, M, cx, cy, scene, camera, controls, canvas, host, getFurniture, getDogBrain, getDogHarnessTip = () => null, beginDogTravel = () => {}, endDogTravel = () => {}, walkDoors, onWorldEntry, onActiveChange = () => {}, onAvatarError = () => {}, onAvatarLoaded = () => {}}) {
  const nav = createNav(M, () => withTree(withRoomPieces(getFurniture())));
  const worldEntry = document.createElement('button');
  worldEntry.className = 'world-entry-action';
  worldEntry.type = 'button'; worldEntry.textContent = '開啟大門，走出 4C　E';
  worldEntry.hidden = true;
  Object.assign(worldEntry.style, {position:'absolute', left:'50%', bottom:'calc(85px + env(safe-area-inset-bottom))',
    transform:'translateX(-50%)', zIndex:75, padding:'12px 18px', borderRadius:'12px', background:'#173f39', color:'white', border:'1px solid #a4dfcd', fontSize:'16px'});
  host.append(worldEntry);
  let enteringWorld = false, transitionStarted = false;
  const journey = createHomeDogJourney({getBrain:getDogBrain,getDogs:()=>getFurniture().filter(f=>f.category==='dog'&&f.visible!==false)});
  const cancelJourney = () => {journey.cancel();endDogTravel();enteringWorld=false;transitionStarted=false;worldEntry.disabled=false;worldEntry.textContent='開啟大門，走出 4C　E';};
  const cancelButton=document.createElement('button');cancelButton.textContent='取消出門';cancelButton.hidden=true;
  Object.assign(cancelButton.style,{position:'absolute',left:'50%',bottom:'145px',zIndex:76,padding:'10px',transform:'translateX(-50%)'});
  host.append(cancelButton);cancelButton.onclick=()=>{cancelJourney();cancelButton.hidden=true;};
  worldEntry.addEventListener('click', () => {
    if (!active || enteringWorld || worldEntry.hidden || !onWorldEntry) return;
    enteringWorld=true;worldEntry.disabled=true;cancelButton.hidden=false;
    beginDogTravel(false);
    const dogs=getFurniture().filter(f=>f.category==='dog'&&f.visible!==false);
    const targets=indoorDepartureTargets(point,dogs,getDogBrain());
    journey.start(dog=>targets.get(dog.id));
    events.setAvatarEnabled(true);
    // Enable the existing leash control so it binds to the live harness tips.
    const leashControl=host.querySelector('.fpv-events .leashes');
    if(leashControl?.getAttribute('aria-pressed')!=='true')leashControl?.click();
  });
  function updateWorldEntry(dt) {
    const door=M.buildingCore?.entry4C;
    if(enteringWorld){
      journey.update(dt);
      worldEntry.textContent='等待狗狗 '+journey.progress+'%';
      if(journey.failures.length){
        const names=journey.failures.map(id=>getFurniture().find(f=>f.id===id)?.name||id).join('、');
        cancelJourney();cancelButton.hidden=true;worldEntry.textContent=names+' 無法安全到達，請移動後重試';return;
      }
      if(journey.ready && !transitionStarted){
        transitionStarted=true;cancelButton.hidden=true;
        Promise.resolve(onWorldEntry()).catch(error=>{console.error(error);cancelJourney();});
      }
      return;
    }
    if(journey.phase==='return'){journey.update(dt);}
    if(journey.phase==='returned'){journey.cancel();endDogTravel(true);}
    if(!active||!point||!door||!onWorldEntry){worldEntry.hidden=true;return;}
    const dx=door.x-point.x,dz=(door.z0+door.z1)/2-point.y;
    worldEntry.hidden=Math.hypot(dx,dz)>110||dx*Math.sin(yaw)-dz*Math.cos(yaw)<-15;
  }
  window.addEventListener('keydown', e => {
    if (active && !e.repeat && e.key.toLowerCase()==='e' && !worldEntry.hidden) {
      e.preventDefault(); worldEntry.click();
    }
  });

  let povDogId=null, lensDogId=null;
  const dogPicker=document.createElement('select');
  dogPicker.setAttribute('aria-label','選擇狗狗視角');
  // Below the 轉動看四周 button (ends about 153 px down), and a full touch target.
  Object.assign(dogPicker.style,{position:'absolute',right:'12px',top:'168px',zIndex:70,minHeight:'44px',minWidth:'104px',fontSize:'16px',borderRadius:'12px',padding:'0 10px'});
  dogPicker.hidden=true;host.append(dogPicker);
  dogPicker.onchange=()=>{povDogId=dogPicker.value;};
  function updateDogPicker(enabled,dogs){
    enabled=enabled && dogs.length>0;
    if(dogPicker.hidden===!enabled)return;
    dogPicker.hidden=!enabled;
    if(enabled){dogPicker.replaceChildren();for(const d of dogs){const o=document.createElement('option');o.value=d.id;o.textContent=getFurniture().find(f=>f.id===d.id)?.name||d.id;dogPicker.append(o);}povDogId=dogPicker.value;}
  }

  window.addEventListener('pageshow',e=>{if(e.persisted){cancelJourney();cancelButton.hidden=true;}});
  const stops = createStopQueue({plan:(from, to) => findMapPath(nav, from, to, M)});
  let driveX=0,driveY=0,travelled=0,routeSpeed=0;
  let active = false, point = null, yaw = 0, pitch = 0, saved = null;
  let route = [], guidePath = [], autoSeat = null, seatTurn = 0, autoNavigate = null, guideHold = false, arrivalTimer = 0, arrivalName = '', marker = null, walkBob = 0, footAudio = null, footOn = false;
  let seatSearch = null, returningArms=null, armReturn=0;
  let carryRoot=null, carryLimit=null;
  let walkArmsOwner=null, walkArmsLimit=null;
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion={get matches(){return systemMotion.matches||host.hasAttribute('data-reduce');}};
  const mobileStageStyle = document.createElement('style');
  mobileStageStyle.textContent = touchCSS(`@media (any-pointer:coarse) {
    .fpv-stage-touch-fullscreen { position:fixed !important; inset:0 !important; width:100% !important; height:100vh !important; height:100dvh !important; z-index:60 !important; box-sizing:border-box !important;
      background:#e7dfd3; box-shadow:0 0 0 100vmax #e7dfd3; }
    .fpv-stage-touch-fullscreen > canvas { display:block; width:100% !important; height:100% !important; }
    .world-entry-action { left:max(12px,env(safe-area-inset-left)) !important; top:clamp(155px,38vh,340px) !important;
      bottom:auto !important; transform:none !important; max-width:min(46vw,230px); touch-action:manipulation; }
  }`);
  let fullscreenRequested = false, fullscreenEntered = false, fullscreenRequestId = 0;
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  function exitFullscreen() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { const result = exit?.call(document); result?.catch?.(() => {}); } catch {}
  }
  function onFullscreenChange() {
    if (!active || !fullscreenRequested) return;
    if (fullscreenElement() === host) fullscreenEntered = true;
    else if (fullscreenEntered) setActive(false);
  }
  function requestTouchFullscreen() {
    if (!isCoarseQuery()) return true;
    const request = host.requestFullscreen || host.webkitRequestFullscreen;
    if (!request) return true;
    fullscreenRequested = true; fullscreenEntered = false;
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    const requestId = ++fullscreenRequestId;
    try {
      const result = request.call(host);
      if (result?.then) result.then(() => {
        if (requestId !== fullscreenRequestId) { if (fullscreenElement() === host) exitFullscreen(); return; }
        if (fullscreenElement() === host) fullscreenEntered = true;
      }, () => {});
      return true;
    } catch { return true; }
  }
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  raycaster.camera = camera;
  const targetRaycaster = new THREE.Raycaster(), targetNdc = new THREE.Vector2();
  targetRaycaster.camera = camera;
  const rooms = M.rooms || [], tatami = rooms.find(room => /和室/.test(room.name || ''));
  const passage=guidePassage(nav,M), lookAtGuide=guideAim();
  let guide;
  guide = createDogGuide({host, command, model:M, nav:passage.nav, planGuide, findMapPath, getPlayer:()=>point, getFurniture, getDogBrain,
    onRoute:(path, name, hold=false) => {
      if (!active || !point) return;
      if (workout.phase !== 'off') stopWorkout();
      cancelMapNavigation(); route=[]; miniMap?.setRoute?.([]); miniMap?.setStops?.([]);
      route = path.map(p=>({x:p.x,y:p.y})); guidePath=route.map(p=>({...p})); guideHold=hold; autoSeat=null; autoNavigate=hold?null:{goal:path.at(-1),delay:0,guide:true};
      mapTarget=`前往 ${name}`; hud?.setTarget?.(mapTarget); miniMap?.setRoute?.([point,...route]);
      const goal=route.at(-1); if (goal) showMarker(goal.x-cx,goal.y-cy,inRoom(goal.x,goal.y,tatami)?19.5:1.5);
    },
    onArrive:(name,dog) => {
      route=[]; guidePath=[]; autoNavigate=null; guideHold=false; arrivalName=name; mapTarget=''; hud?.setTarget?.(''); miniMap?.setRoute?.([]);
      if (marker) marker.visible=false;
      clearTimeout(arrivalTimer); arrivalTimer=setTimeout(()=>{arrivalName='';hud?.wake?.();},3200); hud?.wake?.();
    },
    onCancel:() => { cancelMapNavigation(); guidePath=[]; guideHold=false; miniMap?.setRoute?.([]); route=[]; if(marker) marker.visible=false; hud?.wake?.(); }});
  const inRoom = (x, y, room) => {
    if (!room) return false;
    let inside = false;
    for (let i = 0, j = room.points.length - 1; i < room.points.length; j = i++) {
      const [xi, yi] = room.points[i], [xj, yj] = room.points[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const roomAt = (x, y) => rooms.find(room => inRoom(x, y, room))?.name?.replace(/[（(].*$/, '') || '室內';
  function cancelMapNavigation() { seatSearch=null; stops.clear(); miniMap?.setStops?.([]); autoNavigate = null; clearTimeout(arrivalTimer); arrivalTimer = 0; arrivalName = ''; mapTarget = ''; hud?.setTarget?.(''); }
  let tapNote = 0;
  function tapScene(x, y) {
    if (cardboard?.isActive()) return;
    // A stray tap while turning the view must not end his exercise: 結束 does that.
    if (workout.phase !== 'off') { tapNote = performance.now() + 2600; return; }
    pendingOffer=null;
    wanderPlay?.drop();
    life.cancel();
    guide.cancel(); cancelMapNavigation(); route = []; autoSeat = null; routeSpeed = 0;
    if (marker) marker.visible = false;
    miniMap.setRoute?.([]); events.manual(); moveToScreen(x, y);
  }
  const orbitEnabled = () => active && events?.avatarEnabled() && !cardboard?.isActive();
  const orbit = createOrbit({canvas,enabled:orbitEnabled,onTap:tapScene,
    rate:()=>2*camera.position.distanceTo(shownAim)*Math.tan(camera.fov*Math.PI/360)/camera.zoom/canvas.clientHeight});
  const orbitBar = orbitButtons(host,orbit,orbitEnabled);
  const cameraWalls = [...M.walls, ...M.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
  let poseKey = '', lifeLook = 0, washPin = null, washAsked = false;
  // The washing is on the pole from the start; the chore code that draws it is fetched for it.
  function hangWash(){
    if(washAsked)return;
    washAsked=true;
    const station=houseStation('takein',getFurniture?.()||[],nav,point);
    if(station)import('./life_chores_rig.js')
      .then(m=>{washPin=m.washOnPole(THREE,scene,{...station,origin:{x:cx,y:cy}});syncOccluders(true);})
      .catch(e=>console.warn('washing',e));
  }
  const input = createInput({
    orbitEnabled,
    canvas, host,
    onExit:() => setActive(false),
    onLook:(deltaYaw, deltaPitch) => {
      if (guide.isGuiding) guide.cancel();
      if (autoNavigate) { cancelMapNavigation(); route = []; miniMap.setRoute?.([]); if (marker) marker.visible = false; }
      yaw += deltaYaw;
      pitch = clamp(pitch + deltaPitch, -Math.PI * 0.42, Math.PI * 0.42);
      events.manual({yaw, pitch});
    },
    onTap:tapScene,
    onManual:(kind) => { window.dispatchEvent(new Event(kind==='move'?'home3d:walk-manual':'home3d:walk-look')); guide.cancel(); cancelMapNavigation(); route = []; autoSeat = null; events.manual(); if (marker) marker.visible = false; miniMap.setRoute?.([]); },
    onFootstepToggle: enabled => { footOn = enabled; if (enabled) unlockAudio(); }
  });
  const gyro = createXRGyro({host, onLook:(deltaYaw, deltaPitch) => {
    if (!active) return;
    if (guide.isGuiding) guide.cancel();
    if (autoNavigate) { cancelMapNavigation(); route=[]; miniMap?.setRoute?.([]); if(marker) marker.visible=false; }
    yaw += deltaYaw;
    pitch = clamp(pitch + deltaPitch, -Math.PI * 0.42, Math.PI * 0.42);
    events.manual({yaw, pitch});
  }});
  gyro.setActive(false);
  const miniMap = createMiniMap({host, M, onNavigate: target => {
    if (!active || !point || !target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return;
    if (guide.isGuiding) guide.cancel();
    if (workout.phase !== 'off') stopWorkout();
    // Already walking a minimap route: append the tap as the next stop (multi-stop, owner 12/14).
    if (autoNavigate && route.length) {
      if (!stops.add(autoNavigate.goal, target)) { hud.setTarget?.('那裡走不到，已略過'); setTimeout(() => { if (autoNavigate) hud.setTarget?.(mapTarget); }, 1600); return; }
      setMapLabel(); drawMapRoute(); return;
    }
    guide.cancel(); autoSeat = null; events.manual(); clearTimeout(arrivalTimer); arrivalName = '';
    const leg = stops.start(point, target);
    if (!leg) { route = []; autoNavigate = null; mapTarget = ''; hud.setTarget?.(''); if (marker) marker.visible = false; miniMap.setRoute?.([]); miniMap.setStops?.([]); return; }
    beginMapLeg(leg, 2);
  }, onClear:() => {
    guide.cancel();
    if (!autoNavigate && !route.length) return;
    cancelMapNavigation(); route = []; autoSeat = null; if (marker) marker.visible = false; miniMap.setRoute?.([]);
    hud.setTarget?.('已清除路線'); setTimeout(() => { if (!autoNavigate) hud.setTarget?.(''); }, 1400);
  }});
  function setMapLabel() {
    if (!autoNavigate) return;
    const goal = autoNavigate.goal, many = stops.total > 1;
    mapTarget = `前往 ${roomAt(goal.x, goal.y)}${many ? `（第 ${stops.index}/${stops.total} 站）` : ''}`; hud.setTarget?.(mapTarget);
  }
  function drawMapRoute() {
    if (!autoNavigate || !route.length) { miniMap.setRoute?.([]); miniMap.setStops?.([]); return; }
    miniMap.setRoute?.([point, ...route, ...stops.pendingPath()]);
    miniMap.setStops?.(stops.total > 1 ? [autoNavigate.goal, ...stops.stopGoals()].map((p, i) => ({x:p.x, y:p.y, n:stops.index + i})) : []);
  }
  function beginMapLeg(leg, delay = 0) {
    route = leg.path.map(p => ({x:p.x, y:p.y}));
    autoNavigate = {goal: leg.goal, delay};
    showMarker(leg.goal.x - cx, leg.goal.y - cy, inRoom(leg.goal.x, leg.goal.y, tatami) ? 19.5 : 1.5);
    setMapLabel(); drawMapRoute();
  }
  let clothingMotion=null;
  const clothingGate=createClothingGate(message=>host.homeNotice?.(message));
  import('./outfit_motion.js').then(m=>{clothingMotion=m.outfitMotion();});
  const avatar = createAvatar({THREE, scene, M, onError:error => console.warn('FPV avatar unavailable', error)});
  // Indoors at home: house slippers, no cap and no day pack (those belong to the walk outside).
  avatar.setGear?.({cap:false, pack:false, shoes:false});
  let leashesEnabled = false;
  const footprints = createFootprints({THREE, scene, M, cx, cy, nav, getFurniture});
  const stride = createStride();
  let stopHeading = null;
  let avatarLoaded = false;
  // Only fetch the workout rig on intent. Ordinary FPV needs no avatar.
  function prepareAvatar(event){
    if(!avatarLoaded&&event.target?.closest?.('[data-action="avatar"],[data-action="workout"]')&&
       new URLSearchParams(globalThis.location?.search).get('stream')!=='0')avatar.load().catch(()=>{});
  }
  host.addEventListener('pointerover',prepareAvatar,{passive:true});
  host.addEventListener('focusin',prepareAvatar);
  let playActor=null;
  // The room's directed pet game and the FPV physics toys update on
  // either side of the avatar step. Never overwrite each other's poses.
  let toyGesture=null,toyLook=null,toyFacing=null,toyReady=false,toyView=null;
  let displayAvatar = false, lastAvatarPoint = null;
  let targetRefresh = 0, targetName = '', mapTarget = '';
  const isAvatarObject = object => { for (let parent = object; parent; parent = parent.parent) if (parent === avatar.root || parent.userData?.isAvatar) return true; return false; };
  const isVisibleObject = object => { for (let parent = object; parent; parent = parent.parent) if (!parent.visible || parent.isSprite) return false; return true; };
  const isExteriorObject = object => { for (let parent = object; parent; parent = parent.parent) if (parent.userData?.isExterior || /outdoor|outside|garden|courtyard|exterior|庭園|庭院|戶外/i.test(parent.name || '')) return true; return false; };
  const isGardenRayObject = object => { for (let parent = object; parent; parent = parent.parent) if (parent.name === 'Site · shared plan coordinates') return true; return false; };
  let targetMeshes = [], targetDoorRoots = [], targetFurnitureSignature = null;
  function refreshTargetMeshes(furniture) {
    const signature = furniture.map(item => item.id).join('\0');
    if (signature === targetFurnitureSignature) return;
    targetFurnitureSignature = signature;
    targetMeshes = []; targetDoorRoots = [];
    const doorRoots = new Set();
    scene.traverse(object => {
      if (!object.isMesh || object === marker || !isVisibleObject(object) || isAvatarObject(object) || isGardenRayObject(object) || object.userData?.label || object.userData?.isLabel) return;
      targetMeshes.push(object);
      for (let parent = object; parent; parent = parent.parent) if (parent.userData?.doorName) doorRoots.add(parent);
    });
    targetDoorRoots = [...doorRoots];
  }
  function isDogPart(object) {
    for(let p=object;p;p=p.parent) if(p.userData?.isDog) return true;
    return false;
  }
  const avatarPosition = new THREE.Vector3();
  const smartCamera=new URLSearchParams(globalThis.location?.search).get('ownerCamera')!=='0';
  const formView = smartCamera ? WorkoutFloor.createFormView?.() : null;
  const formTargets=[new THREE.Vector3(),new THREE.Vector3()];
  function frameDogs(dogs){
    for(let i=0;i<Math.min(dogs.length,formTargets.length);i++){
      const d=dogs[i];
      formTargets[i].set(d.x-cx,20+(d.elevation||0),d.y-cy);
    }
    return dogs.length>=formTargets.length?formTargets:[formTargets[0]];
  }
  const formClip = (p,dx,dz,soft)=>OrbitGeometry.wallFraction?.(cameraWalls,p,dx,dz,soft)??1;
  // The exercise camera also stays this side of the sliding doors: through their lattice he is hardly seen.
  const exerciseClip = (p,dx,dz,soft)=>OrbitGeometry.wallFraction?.(viewBarriers(M),p,dx,dz,soft)??1;
  const sightline = createSightline(THREE, camera, isVisibleObject);
  const avoidance=createAvoidance(THREE,sightline), between=createPartitions(M,cx,cy);
  const petClip=createPetClip(formClip);
  // With what is hung up while the page runs (the washing, the tree), so it is seen through like furniture.
  let hung=false;   // only while life mode films: other views keep the tree and the door papers as they are
  const viewRoots=()=>!cameraRoots?scene.children:hung?[...cameraRoots(),...scene.children.filter(o=>lifeCam.HANGING.includes(o.name))]:cameraRoots();
  const lensGuard=createLensGuard(THREE,camera,viewRoots);
  let fetchCamera=null, filmingFetch=false, fetchHeld=false;
  function resetFetchCamera(){fetchCamera?.reset(camera);filmingFetch=fetchHeld=false;}
  const seenDogs=[], dogMarks=[0,1].map(()=>({x:0,y:0,z:0,heading:0}));
  // The dogs in scene coordinates, reused every frame.
  function markDogs(dogs){
    seenDogs.length=0;
    for(let i=0;i<Math.min(dogs.length,dogMarks.length);i++){
      const d=dogs[i], m=dogMarks[i];
      m.x=d.x-cx;m.y=d.elevation||0;m.z=d.y-cy;m.heading=d.heading??d.angle??0;
      m.pet=!!stroking&&d.id===stroking;m.going=!!d.bound;if(m.going){m.tx=d.bound.x-cx;m.tz=d.bound.y-cy;m.rise=(d.boundRise||0)-(d.elevation||0);}
      seenDogs.push(m);
    }
    return seenDogs;
  }
  // Sliding screens seen on the left of a workout shot from that side of the mat.
  const screens=M.openings.filter(o=>o.type==='slide'||o.type==='tvwall');
  function screenOnLeft(side){
    const a=side*2.08-yaw, dx=-Math.sin(a), dz=-Math.cos(a);
    const ex=point.x-dx*190, ey=point.y-dz*190;
    let n=0;
    for(const o of screens) for(let t=.1;t<1;t+=.2){
      const x=o.x0+(o.x1-o.x0)*t-ex, y=o.y0+(o.y1-o.y0)*t-ey;
      const ahead=x*dx+y*dz, across=(y*dx-x*dz)/ahead;
      if(ahead>40&&ahead<420&&across<-.1&&across>-.7) n++;
    }
    return n*.5;
  }
  // Inside walls no longer stop the follow boom: what is in the way is looked through (owner 12/23).
  // The outer walls still do, or the lens would stand in the stairwell or in the air.
  const beside=(w,side)=>{
    const dx=w.x1-w.x0,dy=w.y1-w.y0,len=Math.hypot(dx,dy)||1,off=(w.t||12)/2+14;
    let n=0;
    for(let i=0;i<9;i++){
      const a=(i+.5)/9,x=w.x0+dx*a-dy/len*off*side,y=w.y0+dy*a+dx/len*off*side;
      if(rooms.some(room=>inRoom(x,y,room)))n++;
    }
    return n;
  };
  const outerWalls=cameraWalls.filter(w=>w.type==='window'||beside(w,1)<7||beside(w,-1)<7);
  const quiet=createQuiet();
  const dogEye=new THREE.Vector3(), dogAim=new THREE.Vector3(), dogRay=new THREE.Ray(), dogHit=new THREE.Vector3();
  let petYaw=null, petView, cutShown, ownerTurn=null, externalOwner=null, externalHeading=null;
  const BACK_SPEED=2.1;   // rad/s, about 120° a second
  // Score the automatic side only once, when she has settled. A manual
  // orbit still clips against walls but may move close to the furniture.
  function petClearance(aim,dx,dz){
    const free=petClip(aim,dx,dz);
    // Keep the width of his shoulders clear of door jambs too.
    const side=24/(Math.hypot(dx,dz)||1);
    if(formClip({x:aim.x-dz*side,y:aim.z+dx*side},dx,dz)<free||
       formClip({x:aim.x+dz*side,y:aim.z-dx*side},dx,dz)<free)return 0;
    dogEye.set(aim.x-cx+dx*free,128,aim.z-cy+dz*free);
    dogAim.set(aim.x-cx,aim.y,aim.z-cy);
    return dogViewCost()?0:free;
  }
  function dogViewCost(){
    const far=dogEye.distanceTo(dogAim);
    dogRay.origin.copy(dogEye);dogRay.direction.subVectors(dogAim,dogEye).normalize();
    let cost=0;
    for(const box of lensGuard.boxes()){
      if(box.distanceToPoint(dogEye)<30)cost+=160;
      if(!box.containsPoint(dogAim)&&dogRay.intersectBox(box,dogHit)&&dogHit.distanceTo(dogEye)<far-4)cost+=110;
    }
    return cost;
  }
  const dogShots=createDogShots({rate(eye,dog){
    if(!rooms.some(room=>inRoom(eye.x,eye.y,room)))return null;
    if((OrbitGeometry.wallFraction?.(outerWalls,dog,eye.x-dog.x,eye.y-dog.y)??1)<1)return null;
    dogEye.set(eye.x-cx,eye.z,eye.y-cy);dogAim.set(dog.x-cx,26+(dog.elevation||0),dog.y-cy);
    const cost=dogViewCost();
    // Rather with him in the background than with her tail to the lens.
    const gaze=(dog.heading??0),ex=eye.x-dog.x,ey=eye.y-dog.y,r=Math.hypot(ex,ey)||1;
    return cost-30*(ex*Math.cos(gaze)+ey*Math.sin(gaze))/r+20*(ex*(point.x-dog.x)+ey*(point.y-dog.y))/r/200;
  }});
  // Now and then, a short close look at what a dog is doing (idle_camera.js). Walls here include the sliding screens.
  const screenWalls=[...cameraWalls,...M.openings.filter(o=>o.type==='slide'||o.type==='cabinet')];
  const closeShots=createCloseShots({cx,cy,solids:()=>lensGuard.solids(),
    clear:(x,y,dx,dy)=>{familyPoint.x=x;familyPoint.y=y;return OrbitGeometry.wallFraction?.(screenWalls,familyPoint,dx,dy)??1;},
    inside:(x,y)=>rooms.some(room=>inRoom(x,y,room))});
  const closeLens={x:0,y:0};let closeShown=false, returned=null;
  const broughtBack=createReturn();
  const chest=new THREE.Vector3(), toyEye=new THREE.Vector3();
  const followDoors=M.openings.filter(o=>o.type==='door'),followFace=new THREE.Vector3();
  const glide=createGlide(), lensEye=new THREE.Vector3(), lensAim=new THREE.Vector3();
  const hv=createViewHandoff(), keeper=createHeadKeeper(), tiltAim=new THREE.Vector3(), crown=new THREE.Vector3();
  // Life mode has its own camera operator (life_camera.js); these are reused every frame.
  // It is fetched after the first picture; until then, or if that fails, the other cameras film.
  let lifeCam=null, operator=null, askedLifeCam=false, filmReach=null;
  function loadLifeCam(){
    if(askedLifeCam||!loadLifeCamera)return;
    askedLifeCam=true;
    loadLifeCamera().then(m=>{
      lifeCam=m;fetchCamera=m.createFetchCamera();
      familySubjects=m.createFamilySubjects({avatar,now:familyNow,marks:familyDogs,point:familyPoint,cx,cy,
        wall:(p,x,z)=>OrbitGeometry.wallFraction?.(screenWalls,p,x,z)??1,
        // The living and dining rooms are open to each other.
        room:(x,z)=>roomAt(x+cx,z+cy).replace('餐廳','客廳'),
        tree:()=>treeBoxes(getFurniture?.()||[],cx,cy)[0]});
      fadePack=m.packFade(THREE,scene,camera);
      operator=m.createOperator({boxes:()=>lensGuard.boxes(),between,inside:(x,z)=>rooms.some(room=>inRoom(x+cx,z+cy,room)),
        standing:()=>{
          const out=treeBoxes(withRoomPieces(getFurniture?.()||[]),cx,cy);
          // His pack on its hook sticks out into the hall at the height of the lens.
          const pack=scene.children.find(o=>o.name==='held-pack'&&o.visible);
          if(pack)out.push(new THREE.Box3().setFromObject(pack));
          return out;
        },
        hanging:()=>m.hangingBoxes(THREE,getFurniture?.()||[],scene,cx,cy)});
    }).catch(e=>console.warn('life camera',e));
  }
  let fadePack;
  let workId,workItem,workFromBrew,workSet;
  const lastWorkAim=new THREE.Vector3();
  const filmAt={dt:0,x:0,z:0,head:172,walking:false,key:null,compose:null,others:[],eye:null,aim:null,still:false,tan:.74,aspect:1};
  let film=null;   // what the operator composes from this frame: {pose, anchor}
  filmAt.compose=t=>lifeCam.shotOf({direct,frame:Company.frame},film.pose,film.anchor,cameraWalls,formClip,t,cx,cy);
  let dip=null;
  // A short dip on a cut, so it reads as one.
  function softCut(){
    if(!dip){
      dip=document.createElement('div');
      dip.style.cssText='position:absolute;inset:0;background:#1a140f;opacity:0;pointer-events:none;z-index:1';
      host.append(dip);
    }
    dip.animate?.([{opacity:.7},{opacity:0}],{duration:320,easing:'ease-out'});
  }
  const lensRoom=(aim,dx,dz)=>OrbitGeometry.wallFraction?.(outerWalls,{x:aim.x+cx,y:aim.z+cy},dx,dz)??1;
  const lensState={weight:0,cut:false,clip:lensRoom};
  let lensOrbit='', viewSteered=false;
  // Standing or seated and left alone: a spot that holds his face and the dogs with him (camera_family.js).
  const HANDS_AT_WORK=['laundry','takein','bed','trash'];   // a look at a dog would hide the chore
  const AT_REST=['tv','pad','read','music','coffee'];   // he sits: the dogs belong in the picture
  const OWN_SHOTS=['feed','sleep','wake','cook','wash','fridge','balcony','eat','laundry','takein','bed','trash'];   // composed already: round the dogs, or past a door, hood or rail
  const familyPoint={x:0,y:0}, familyDogs=[{x:0,y:0,z:0},{x:0,y:0,z:0}], shownAim=new THREE.Vector3(), fSeat={x:0,z:0,fx:0,fz:1};
  const familyNow={head:new THREE.Vector3(),fx:0,fz:1,dogs:[],tan:1,aspect:1,
    lens:camera.position,lensAim:shownAim,base:lensEye,baseAim:lensAim};
  const family=createFamilyView({
    clear(x,z,dx,dz){familyPoint.x=x+cx;familyPoint.y=z+cy;return OrbitGeometry.wallFraction?.(screenWalls,familyPoint,dx,dz)??1;},
    inside(x,z){for(let i=0;i<rooms.length;i++)if(inRoom(x+cx,z+cy,rooms[i]))return true;return false;},
    boxes:()=>lensGuard.boxes(),ownerBlocks:(e,p,h)=>lifeCam?.ownerBlocks(e,p,h)??false
  });
  let halted=null, putAt=null;
  let calling=false, stroking=null, familyScene='', sinceLeap=9;   // s since any camera last jumped
  const choiceView=createChoiceView({
    clear(x,z,dx,dz){familyPoint.x=x+cx;familyPoint.y=z+cy;return OrbitGeometry.wallFraction?.(cameraWalls,familyPoint,dx,dz)??1;},
    inside(x,z){for(let i=0;i<rooms.length;i++)if(inRoom(x+cx,z+cy,rooms[i]))return true;return false;},
    boxes:()=>lensGuard.boxes(), cx, cy
  });
  const choiceOwner={x:0,z:0,head:familyNow.head,fx:0,fz:1};
  const choiceScene={owner:choiceOwner,dogs:null,tan:1,aspect:1};
  let leavingFixedPose=false;
  let thirdShown=false;   // the last picture was the third-person one, so a change can glide from it
  const hint=createCameraHint(host,()=>orbit.reset());
  const leaps=createLeapGuard();
  let apart='', apartCheck=0;
  // The dogs with a wall between them and him, or across the flat.
  function dogsApart(dogs,dt){
    if((apartCheck-=dt)>0)return apart;
    apartCheck=.5;
    familyPoint.x=avatarPosition.x+cx;familyPoint.y=avatarPosition.z+cy;
    return apart=whereText(dogs.filter(d=>{
      const dx=d.x-familyPoint.x,dz=d.y-familyPoint.y;
      return Math.hypot(dx,dz)>=450||(OrbitGeometry.wallFraction?.(cameraWalls,familyPoint,dx,dz)??1)<1;
    }),d=>{const at=roomAt(d.x,d.y);return at===roomAt(familyPoint.x,familyPoint.y)?'':at;});
  }
  cameraChoice.on(()=>{if(active)orbit.reset();});
  /** Why a subject cannot be picked just now, in his words; '' when it can. */
  function cameraBlock(){
    if(journey.phase!=='idle')return '散步中，鏡頭跟著散步';
    if(!active)return '';
    if(cardboard?.isActive())return 'VR 觀看中';
    if(workout.phase!=='off')return '健身中，用健身鏡頭';
    if(events.dogViewEnabled())return '狗狗視角中';
    if(!events.avatarEnabled())return '第一人稱中，先切回第三人稱';
    if(host.dataset.dogToys||guide.isGuiding)return guide.isGuiding?'帶路中':'玩球中，用遊戲鏡頭';
    return '';
  }
  const familyClip=(aim,dx,dz)=>OrbitGeometry.wallFraction?.(outerWalls,{x:aim.x+cx,y:aim.z+cy},dx,dz)??1;
  // A turned view that follows him through a door draws in and out gently, not in one frame.
  const filmClip=(aim,dx,dz)=>{
    const want=familyClip(aim,dx,dz);
    return filmReach=filmReach===null?want:filmReach+(want-filmReach)*(1-Math.exp(-6*filmAt.dt));
  };
  let familySubjects=null;
  const faceOwner=()=>familySubjects?.faceOwner()??false;
  const familyWith=()=>familySubjects?.withDogs(seenDogs);
  const toyBlocked=(dx,h,dz)=>sightline.obstructed(occlusionMeshes,
    toyEye.set(avatarPosition.x+dx,h,avatarPosition.z+dz),avatarPosition);
  const restoreOcclusion = sightline.restore;
  const {meshes:occlusionMeshes,sync:syncOccluders,clear:clearOcclusionMeshes}=createViewMeshIndex({
    roots:()=>cameraRoots?viewRoots():[scene], revision:cameraRevision, onReplace:restoreOcclusion,
    accept:o=>!isDogPart(o) && !isAvatarObject(o) && !isExteriorObject(o) && !isGardenRayObject(o)
  });
  const faded = {has: object => sightline.has?.(object) ?? false};   // tap targeting skips meshes the sightline has faded
  let preAvatarPitch = 0;
  let events;
  function handleAvatarLoadFailure(error) { life.reset(); avatarLoaded = false; avatar.hide(); restoreOcclusion(); clearOcclusionMeshes(); displayAvatar = false; events?.setAvatarEnabled(false); onAvatarError(error); console.warn('FPV avatar load failed', error); }
  function loadAvatar() { if (avatarLoaded) return; avatarLoaded = true; avatar.load().then(() => onAvatarLoaded(avatar.root)).catch(handleAvatarLoadFailure); }
  function approachSeat(item){
    if(!point||!transitions)return false;
    nav.refresh();
    if(!transitions)return false;
    route=[];autoSeat=null;
    seatSearch={item,steps:seatApproachSteps(nav,{...point},item,M),elapsed:0};
    // Look towards the seat while the route is being worked out.
    if(events.avatarEnabled()&&avatar.root.visible){
      const to=Math.atan2(item.x-point.x,point.y-item.y);
      ownerTurn={from:-avatar.root.rotation.y,to};
    }
    return true;
  }
  events = createEvents({host, M, getFurniture, onSeatApproach:approachSeat, onLeashesToggle:enabled => { leashesEnabled = enabled; }, onAvatarToggle:enabled => { orbit.reset(); orbitBar.hidden=true; poseKey=''; gyro.setActive(active && !enabled); if (enabled) { gyro.stop(); preAvatarPitch = pitch; pitch = -22 * Math.PI / 180; loadAvatar(); } else { resetFetchCamera(); leashesEnabled = false; pitch = preAvatarPitch; avatar.hide(); restoreOcclusion(); clearOcclusionMeshes(); } }, getDogBrain, getDogGuideId:() => guide.guidedDogId, nav, getTVScreen:() => globalThis.__tvScreenMesh, originX:cx, originY:cy, onManual:() => { cancelMapNavigation(); miniMap.setRoute?.([]); route = []; autoSeat = null; if (marker) marker.visible = false; }, onPose:pose => {
    stopHeading = null;
    yaw = pose.yaw; pitch = pose.pitch;
    const zoom = pose.tvMode ? (pose.avatarEnabled ? 1 : clamp(1.22 * camera.aspect, 1, 2.6)) : (saved?.zoom ?? camera.zoom);
    if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
  }});
  // The life seat uses the same stand button as a manually selected seat.
  // Listen on the host: the button does not exist yet when this runs.
  host.addEventListener?.('click',e=>{
    if(life.sitting&&e.target?.closest?.('.fpv-events .posture')){e.stopImmediatePropagation();life.cancel(true);}
  },true);
  let tvWalk, pendingOffer;
  // Down on one knee over a dog: he gets up before he goes to sit anywhere.
  const kneeling=()=>{const g=playActor?.gesture;return !!g&&(g.releasing&&!g.ballReturning||(g.phase==='pet'||g.carrying)&&g.bend>.05);};
  function watchTV(){
    const exiting=events.isSeated()&&!events.isFurnitureSeated()||life.sitting?.id==='tv';
    return command(exiting?'leaveTV':'watchTV',exiting?'主人 → 退出電視':'主人 → 坐下看電視',t=>{
      if(!active)return t.fail('請先進入室內走動');
      if(exiting){if(life.sitting?.id==='tv')life.cancel(true);else if(events.isSeated()&&!events.isFurnitureSeated())events.toggleTV();return t.done();}
      if(events.isSeated()&&!events.isFurnitureSeated())return t.done();
      // The screen can be close through a wall while the sofa is across the
      // room. The life approach walks to the seat and lowers him onto it.
      if(events.avatarEnabled()){
        if(life.scene==='tv')return t.done();
        if(workout.phase!=='off')stopWorkout();
        return life.ask('tv')?t.done():t.fail('主人走不到電視座位');
      }
      wanderPlay?.drop();
      life.cancel();   // he leaves his desk or meal first
      if(workout.phase!=='off')stopWorkout();
      if(events.canWatchTV()){
        if (exercise.rising||kneeling()) {
          tvWalk = {ticket:t,leg:{goal:{...point}}};
          t.stop=()=>{if(tvWalk?.ticket===t)tvWalk=null;};
          return;
        }
        events.toggleTV();return t.done();
      }
      const screen=events.tvTarget();
      if(!screen)return t.fail('場景中找不到電視');
      guide.cancel();events.manual();stopWorkout();autoSeat=null;nav.refresh();
      const leg=tvLeg(screen,(x,y)=>nav.free(x,y),target=>stops.start(point,target));
      if(!leg){stops.clear();return t.fail('電視前沒有可到達的空地');}
      beginMapLeg(leg);
      tvWalk={ticket:t,leg:autoNavigate};
      t.stop=()=>{
        if(autoNavigate===tvWalk?.leg){cancelMapNavigation();route=[];miniMap.setRoute([]);if(marker)marker.visible=false;}
        tvWalk=null;
      };
    },'tv');
  }
  function explainAction(action){
    if(action==='tv'){
      if(tvWalk)return watchTV();
      if(!events.tvTarget())return explain('tvHint','坐下看電視','場景中找不到電視');
      return explain('tvHint','坐下看電視','離電視太遠','走過去',watchTV);
    }
    const dogs=getDogBrain()?.poses||[];
    if(!dogs.length)return explain('dogHint','狗狗視角','目前沒有可用的狗狗');
    explain('dogHint','狗狗視角',events.isSeated()?'請先起身':'請先切回第一人稱','切換視角',()=>{
      command('dog','鏡頭 → 狗狗視角',t=>{
        if(!active||!getDogBrain()?.poses?.length)return t.fail('目前沒有可用的狗狗');
        events.manual();events.setAvatarEnabled(false);
        if(!events.dogViewEnabled())events.toggleDogView();
        if(events.dogViewEnabled())t.done();else t.fail('請先離開目前的視角');
      });
    });
  }
  function updateTVWalk(){
    if(!tvWalk)return;
    const {ticket,leg}=tvWalk;
    if(exercise.rising||kneeling()){ticket.progress('起身後看電視');return;}
    if(autoNavigate===leg){ticket.progress('走向電視 '+distance(point,leg.goal));return;}
    tvWalk=null;
    if(!autoNavigate&&Math.hypot(point.x-leg.goal.x,point.y-leg.goal.y)<3&&events.canWatchTV()){
      events.toggleTV();
      if(events.isSeated()&&!events.isFurnitureSeated())return ticket.done();
    }
    ticket.fail('前往電視的路線已中斷');
  }
  const hudActions=() => ({
    posture:() => host.querySelector('.fpv-events .posture')?.click(),
    avatar:() => host.querySelector('.fpv-events .avatar')?.click(),
    footstep:() => host.querySelector('.fpv-input .footstep')?.click(),
    exit:() => setActive(false),
    dog:() => events.toggleDogView(),
    tv:watchTV, explainAction,
    life:()=>life.toggle(),
    workout:() => toggleWorkout(),
    coach:command => {
      if ((command==='again'||command==='dismiss') && workoutRecap) {
        const {minutes}=workoutRecap;
        clearWorkoutNotice();
        if (command==='again' && workout.phase==='off') toggleWorkout(minutes);
        return;
      }
      if (workout.phase==='on' && command==='finish' && exercise.state.course) return toggleWorkout();
      if (command==='rate') command=exercise.state.playback?.rate===.5?'normal':'slow';
      if (workout.phase !== 'on' || !exercise.coach?.(command)) return;
      trackingCut=['next','prev','skip','repeat'].includes(command)||trackingCut;
      const s=exercise.state;
      if (command==='slow') {
        wantsBeat=true;
        previewBeat=!s.area && s.program!=='jog' && !s.course;
        if (beat) beat.arm?.();
        else { if (!appMuted) unlockAudio(); prepareBeat(); }
      }
      if (command==='repeat' || command==='next' || command==='pause' || command==='normal' || command==='slow')
        beat?.suspend?.();
      if (s.program==='jog') {
        if (command==='pause') {
          if (s.playback?.paused) beat?.suspend?.();
          else { beat?.arm?.(); beat?.update?.(s); }
        }
      }
    },
    workoutGo:(id) => {
      if (workout.phase !== 'on' || !exercise.goTo(id)) return;
      trackSelect(id);
      previewBeat=false; workoutPulseKey='';
      wantsBeat = id === 'jog-set' || id === 'jog' || !!exercise.state.course || !!exercise.state.area;
      beat?.setStretch?.(exercise.state.area==='stretch');
      if (wantsBeat) {
        // The context must be unlocked in the user gesture, even on a cold load.
        if (beat) beat.arm?.();
        else { if (!appMuted) unlockAudio(); prepareBeat(); }
      } else beat?.release?.();
    },
    formView:value => {
      if (!formView || workout.phase !== 'on') return;
      formView.setMode?.(value); orbit.reset(); avoidance.reset();
    },
    beatToggle:() => beat?.toggle?.(),
    beatVolume:value => beat?.setVolume?.(value),
    toon:() => document.getElementById('btoon')?.click()
  });
  const hud=createHUD({host,getActions:hudActions});
  // Left alone he alternates the timetable with TV, iPad, coffee, a workout and the dogs (owner 12/23).
  // `handing`: starting one of those himself is not a command that ends it.
  let openSeconds=0; const openLens={eye:{},aim:{}};   // the opening shot
  let handing=false, wanderPlay=null, held=false;   // held: a plan is running (activity_plan.js)
  const byHimself=start=>{handing=true;try{return start();}finally{handing=false;}};
  const query=new URLSearchParams(globalThis.location?.search);
  const wander=query.has('lifeScene')||query.get('life')==='classic'||query.get('wander')==='off'?null:createWander({select:storyAt,run:{
    workout:{
      start:()=>byHimself(()=>{startWorkout();return workout.phase!=='off';}),
      busy:()=>workout.phase!=='off'||!!exercise.rising,
      stop:()=>byHimself(stopWorkout)
    },
    taichi:{
      start:()=>byHimself(()=>{startWorkout();if(workout.phase==='off')return false;workout.requested='taichi-set';return true;}),
      busy:()=>workout.phase!=='off'||!!exercise.rising,
      stop:()=>byHimself(stopWorkout)
    },
    play:{
      ready:()=>!!wanderPlay&&!!avatar.playHand&&!!getDogBrain?.(),
      start:()=>!!wanderPlay&&byHimself(()=>wanderPlay.start()),
      busy:()=>byHimself(()=>!!wanderPlay?.busy()),
      stop:()=>wanderPlay?.stop()
    }
  }});
  const house=houseLife({host});
  // On his feet and in the picture he soon finds something to do; seated, or seen through his own eyes, not.
  const updateTrashBin=trashBin(THREE,scene,cx,cy);
  let toldToStop=false, company=false;
  const life=createLife({host,patience:()=>!thirdShown||events.isSeated()||kneeling()?IDLE_START:toldToStop?STOPPED_START:company?COMPANY_START:STANDING_START,select:storyAt,wander:wander&&{
    get row(){return wander.row;},get item(){return wander.item;},
    done:id=>wander.done(id),begin:after=>{if(!held)wander.begin(after);},open(){if(!held)wander[new URLSearchParams(globalThis.location?.search).has('lifeScene')?'begin':'open']();},refused:()=>wander.refused(),stop(){if(!handing)wander.stop();}
  },getMealDogs:()=>getDogBrain?.()?.poses??[],begin(id,options){
    if(!active||!point||cardboard?.isActive()||journey.phase!=='idle')return null;
    const sat=events.isSeated()&&{x:point.x,y:point.y,yaw};
    if(events.isSeated()&&!events.isFurnitureSeated())events.toggleTV();   // up from the TV seat first
    events.manual();events.setCrouched(false);nav.refresh();
    // Get up beside the seat before planning the next walk.
    if(sat){
      const back=point,open=(x,y)=>{   // open floor from which the rest of the flat can still be reached
        if(!nav.free(x,y))return false;
        const end=findPath(nav,{x,y},back).at(-1);
        return !!end&&Math.hypot(end.x-back.x,end.y-back.y)<7;
      };
      point={...back,...standBeside(open,sat)};
    }
    const next=station(id,getFurniture(),nav,id==='towel'?{...point,yaw}:point,id==='trash'?{...options,dogs:getDogBrain?.()?.poses??[]}:options);
    if(next)next.origin={x:cx,y:cy};
    if(!next){events.showHint('目前沒有可抵達的生活區域');return null;}
    wanderPlay?.drop();
    stopWorkout();guide.cancel();cancelMapNavigation();autoSeat=null;
    if(marker)marker.visible=false;
    if(!events.avatarEnabled())events.setAvatarEnabled(true);
    route=next.path;if(id==='trash')route.pace=next.pace;miniMap.setRoute?.([]);
    return next;
  },stop(){route=[];hud.wake();}});
  // After a finished set (after_set.js). Any command, or a tap that is not on the camera or menus, ends it.
  let afterPet=null, petTicket=null, afterPlanned=null;
  const steps=lifeSteps(life);
  const afterSet=createAfterSet({host,run:{
    start(step){
      if(!active||!point)return false;
      if(step!=='pet')return byHimself(()=>life.ask(step));
      byHimself(()=>life.cancel(true));
      petTicket=afterPet?.()??null;
      return !!petTicket&&petTicket.state!=='fail';
    },
    planned:step=>!!afterPlanned?.(step),
    busy:step=>step==='pet'?petTicket?.state==='running':steps.busy(step),
    lost:step=>step!=='pet'&&steps.lost(step),
    stop(step){if(step==='pet')petTicket?.cancel?.();else byHimself(()=>life.cancel());}
  }});
  const endAfter=e=>{if(afterSet.step&&!(e?.target&&looking(e.target)))afterSet.cancel();};
  for(const name of ['pointerdown','keydown','home3d:command'])window.addEventListener(name,endAfter,{capture:true,passive:true});
  // Bodyweight workout (R6): the HUD button walks to a clear patch of floor if needed, then loops the routine.
  const exercise = createExercise({routine:ExerciseSets.FITNESS,coached:true});
  let workoutNote='', workoutNoticeTime=0, workoutRecap=null;
  // The log and its storage are fetched only after a workout is requested.
  let trackerModule, tracker, trackerSnapshot, trackingOpen=false, trackingId='fitness-set', trackingCut=false;
  const trackingSets=new Set(['fitness-set','warmup-set','stretch-set','mobility-set','baduanjin-set',
    'dynamic-set','taichi-set','yoga-set','jog-set','upper-set','core-set','legs-set','neck-set','stretch-area-set']);
  const needTracker=()=>trackerModule??=import('./workout_tracker.js').catch(()=>{trackerModule=null;return null;});
  function trackStart(){
    trackingOpen=true; trackingId='fitness-set'; trackingCut=true;
    needTracker().then(mod=>{
      if(!mod||!trackingOpen||tracker)return;
      trackerSnapshot=mod.workoutSnapshot; tracker=mod.createWorkoutTracker(); tracker.select(trackingId);
    });
  }
  function trackSelect(id){
    if(!trackingOpen)return;
    trackingCut=true;
    if(trackingSets.has(id)||/^course-(1|3|5)$/.test(id)||
      (trackingId==='fitness-set'||ExerciseSets.FITNESS.some(m=>m.id===trackingId))&&ExerciseSets.FITNESS.some(m=>m.id===id)){
      trackingId=id; tracker?.select(id);
    }
  }
  function trackFinish(){
    trackingOpen=false; tracker?.finish(); tracker=null;
  }
  // Keep the top notice rail clear of the actor for the last standing
  // blend and completion message on compact landscape screens.
  function workoutNotice(message='', summary=null) {
    workoutNote=message;
    workoutRecap=summary;
    workoutNoticeTime=summary ? 12 : 5;
    host.dataset.fpvRecap='1';
  }
  function clearWorkoutNotice() {
    workoutNoticeTime=0; workoutRecap=null;
    delete host.dataset.fpvRecap;
  }
  let workoutTask, beat, wantsBeat = false, loadingBeat = false, appMuted = false, resumeFrame = false, workoutPulseKey='', previewBeat=false;
  async function prepareBeat() {
    if (beat || loadingBeat || !loadJogBeat) return;
    loadingBeat = true;
    try {
      const module = await loadJogBeat();
      beat = module?.createJogBeat?.({unlock:unlockAudio, changed:view => hud.setBeat?.(view)});
      beat?.setStretch?.(exercise.state.area==='stretch');
      beat?.mute?.(appMuted);
      beat?.visibility?.(document.hidden);
      if (workout.phase === 'on' && wantsBeat) beat?.arm?.();
    } catch {
      // Sound is optional. A blocked module or audio API cannot stop the exercise.
      beat = null;
    } finally {
      loadingBeat = false;
      if (!beat) hud.setBeat?.({unavailable:true});
    }
  }
  function muteBeat(value) {
    appMuted = value;
    beat?.mute?.(value);
  }
  window.addEventListener('mute', () => muteBeat(true));
  window.addEventListener('unmute', () => muteBeat(false));
  document.addEventListener('change', event => {
    if (event.target?.matches?.('.settings-sheet input[name="sound"]')) muteBeat(!event.target.checked);
  });
  document.addEventListener('visibilitychange', () => {
    resumeFrame = true;
    beat?.visibility?.(document.hidden);
  });
  let workout = {phase:'off', spot:null}, lastWorkoutMove = null;
  function stopWorkout() {
    // An ordinary tap must never append a destination to the workout walk.
    if (workout.phase === 'walking' && autoNavigate === workout.leg) {
      cancelMapNavigation(); route=[]; miniMap.setRoute?.([]);
      if (marker) marker.visible=false;
    }
    if (workout.phase === 'on' && exercise.state.course) workoutNotice();
    if (workout.phase === 'on') { trackFinish(); exercise.stop(); }
    else if (workout.phase !== 'off') exercise.reset();
    wantsBeat = previewBeat = false; workoutPulseKey=''; beat?.release?.();
    if (!exercise.rising) lastWorkoutMove = null;
    workout = {phase:'off', spot:null};
    host.dataset.fpvWorkout = '';
  }
  function startWorkout() {
    afterSet.cancel();
    clearWorkoutNotice();
    if (!active || !point) return;
    needTracker(); // Use the walk to the mat to load the local recorder.
    if (exercise.rising) {
      // Restart in place, continuing from the exact current support phase.
      guide.cancel(); cancelMapNavigation(); route=[]; autoSeat=null;
      if (marker) marker.visible=false; miniMap.setRoute?.([]);
      workout={phase:'on',spot:null}; host.dataset.fpvWorkout='1';
      exercise.start(); trackStart(); return;
    }
    prepareBeat();
    life.cancel(true);   // the TV remote goes back first; walking waits for him
    events.manual();
    if (!events.avatarEnabled()) events.setAvatarEnabled(true);   // third person, so he can watch himself
    if (events.isSeated() || events.isCrouched()) events.setCrouched(false);   // stand up first
    guide.cancel(); cancelMapNavigation(); route = []; autoSeat = null; if (marker) marker.visible = false; miniMap.setRoute?.([]);
    nav.refresh();
    driveX = driveY = routeSpeed = 0;
    const spots = exerciseSpots(M, nav.free, getFurniture?.() || [], point.x, point.y, yaw);
    for (const spot of spots) {
      const nearby = spot.distance < 1;
      const leg = nearby ? null : stops.start(point, spot);
      if (!nearby && (!leg || Math.hypot(leg.goal.x-spot.x, leg.goal.y-spot.y) > 1)) continue;
      if (leg) beginMapLeg(leg, 0);
      workout = {phase:leg ? 'walking' : 'aligning', spot, leg:autoNavigate};
      host.dataset.fpvWorkout = '1';
      return;
    }
    stops.clear();
    hud.setTarget?.('附近沒有足夠的空地可以運動'); setTimeout(() => hud.setTarget?.(''), 2200);
  }
  function toggleWorkout(replayMinutes=0) {
      const stop=workout.phase!=='off';
      return command(stop?'rest':'workout',stop?'主人 → 停止健身':'主人 → 健身',t=>{
        if(!active)return t.fail('請先進入第一人稱');
        workoutTask=t;
        t.stop=stopWorkout;
        if(stop){stopWorkout();t.done();return;}
        if(workout.phase==='off')startWorkout();
        if(workout.phase==='off')t.fail('附近沒有足夠空地');
        else if ([1,3,5].includes(replayMinutes)) {
          // Recheck the floor as for a fresh workout. The request belongs
          // to this approach only and vanishes if the owner cancels it.
          workout.replay=replayMinutes;
          if(!appMuted) unlockAudio();
        }
        if(workout.phase==='on')t.done();
      },'fitness');
    }
  // Called every frame: any walking or turning input, sitting, dog view or leaving third person ends the workout.
  function workoutGuard(inputLength, turning, dt) {
    const task = workoutTask?.state === 'running' ? workoutTask : null;
    if (workout.phase === 'off') { task?.cancel(); return null; }
    if (inputLength > 0 || turning || events.isSeated() || events.isCrouched() || events.dogViewEnabled() || !events.avatarEnabled()) {
      stopWorkout(); task?.cancel(); return null;
    }
    if (workout.phase === 'on') return null;
    const spot = workout.spot;
    if (workout.phase === 'walking') {
      if (route.length && workout.leg === autoNavigate) {
        task?.progress('走向空地 '+distance(point,spot)); return null;
      }
      if (Math.hypot(point.x-spot.x, point.y-spot.y) > 1) {
        stopWorkout(); task?.cancel(); return null;
      }
      workout.phase='aligning';
    }
    task?.progress('調整站姿');
    const body = avatar.root.visible ? -avatar.root.rotation.y : yaw;
    const turn = WorkoutFloor.alignWorkout?.(yaw, body, spot.yaw, dt);
    yaw = turn?.yaw ?? spot.yaw;
    if (turn && (!turn.ready || !avatar.root.visible)) return turn.bodyYaw;
    // Revalidate at the real feet: furniture can move during the approach.
    nav.refresh();
    if (spot.fits?.(point.x, point.y) === false) {
      stopWorkout(); task?.fail('運動空間已改變，請重新選位'); return null;
    }
    yaw = spot.yaw;
    workout.phase='on'; exercise.start(); trackStart(); task?.done();
    return yaw;
  }
  let mode2EyeOffset = 0;
  let cardboard = null;

  function moveToScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    if (!active || !rect.width || !rect.height) return;
    ndc.set((x - rect.left) / rect.width * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    const furnitureById = new Map((getFurniture?.() || []).map(item => [item.id, item]));
    let clickedSeat = null;
    for (const candidate of hits) {
      let object = candidate.object, id = null, hidden = false, exterior = false;
      for (let parent = object; parent; parent = parent.parent) {
        id ||= parent.userData?.id;
        if (!parent.visible || parent.isSprite) hidden = true;
        if (parent.userData?.isExterior || /outdoor|outside|garden|courtyard|exterior|庭園|庭院|戶外/i.test(parent.name || '')) exterior = true;
      }
      if (hidden || exterior || candidate.object.userData?.label || candidate.object.userData?.isLabel || isAvatarObject(candidate.object) || faded.has(candidate.object)) continue;
      const furniture = id && furnitureById.get(id);
      const p = candidate.point;
      if (!rooms.some(room => inRoom(p.x + cx, p.z + cy, room))) break;
      // Only the first visible indoor surface may offer a seat; never look through a wall.
      if (isSeatFurniture(furniture) && point) {
        clickedSeat = furniture;
        if (Math.hypot(furniture.x-point.x, furniture.y-point.y) <= 240) {
          if (exercise.rising) pendingOffer = furniture;
          else events.offerSeat(furniture);
        }
      }
      break;
    }
    if (clickedSeat && Math.hypot(clickedSeat.x-point.x, clickedSeat.y-point.y) > 240) {
      if(approachSeat(clickedSeat))return;
      return;
    }
    let hit = null;
    for (const candidate of hits) {
      const {object, point: p} = candidate;
      let ignored = object === marker || object.isSprite || object.userData?.label || object.userData?.isLabel || isAvatarObject(object) || faded.has(object);
      for (let parent = object; parent; parent = parent.parent) {
        if (!parent.visible || /label|text|badge|outdoor|outside|garden|courtyard/i.test(parent.name || '')) ignored = true;
      }
      if (ignored) continue;
      const x = p.x + cx, y = p.z + cy;
      if (!rooms.some(room => inRoom(x, y, room))) continue;
      if (Math.abs(p.y) <= 0.6) hit = candidate;
      break;
    }
    if (!hit) return;
    const goal = { x: hit.point.x + cx, y: hit.point.z + cy };
    const path = findPath(nav, point, goal);
    if (!path.length) return;
    route = path;
    const destination = path[path.length - 1];
    showMarker(destination.x - cx, destination.y - cy, inRoom(destination.x, destination.y, tatami) ? 19.5 : 1.5);
  }
  function showMarker(x, z, height) {
    if (!marker) {
      marker = new THREE.Mesh(new THREE.RingGeometry(9, 13, 32), new THREE.MeshBasicMaterial({color:0x7ce8ff, transparent:true, opacity:.9, side:THREE.DoubleSide, depthWrite:false}));
      marker.rotation.x = -Math.PI / 2; marker.userData.baseScale = 1;
      marker.renderOrder = 10; scene.add(marker);
    }
    marker.position.set(x, height, z); marker.visible = true;
  }
  function unlockAudio() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!footAudio || footAudio.ctx.state === 'closed') footAudio = {ctx:new Audio()};
      if (footAudio.ctx.state !== 'running') footAudio.ctx.resume()?.catch?.(() => {});
      return footAudio.ctx;
    } catch { footOn = false; input.setFootstepEnabled(false); return null; }
  }
  function footstep() {
    if (!footOn || !footAudio || footAudio.ctx.state !== 'running') return;
    const tile=['廚房','浴廁','後陽台'].includes(roomAt(point.x,point.y));
    footstepSound(footAudio.ctx, tile);
    heard(tile?'foot-tile':'foot-wood');
  }
  function land(step) {
    footprints.stamp({x:step.x, y:step.y, yaw:step.yaw, side:step.side});
    footstep();
  }

  function aim() {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, -yaw, 0, 'YXZ');
  }

  function setActive(next, options = {}) {
    next = !!next;
    if (next === active) return active;
    if (next) {
      host.classList.add('fpv-stage-touch-fullscreen');
      document.head.append(mobileStageStyle);
      nav.refresh();
      point = options.worldReturn && nav.free(910, 602)
        ? {x:910, y:602, yaw:-Math.PI/2} : nav.spawn();
      // Asked for from the overview: he starts on the living-room rug, turned to the dogs, as at the opening.
      if(options.avatar&&!options.worldReturn){
        const rug=nav.nearestFree?.({x:840,y:340});
        if(rug&&nav.free(rug.x,rug.y))point={...rug,yaw:Math.atan2(790-rug.x,rug.y-270)};
      }
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) { host.classList.remove('fpv-stage-touch-fullscreen'); mobileStageStyle.remove(); return false; }
      saved = {
        position:camera.position.clone(), quaternion:camera.quaternion.clone(), up:camera.up.clone(),
        target:controls.target.clone(), enabled:controls.enabled, autoRotate:controls.autoRotate,
        fov:camera.fov, near:camera.near, zoom:camera.zoom, rotationOrder:camera.rotation.order
      };
      if(options.worldReturn){
        beginDogTravel(true);
        const defaults=getFurniture().filter(f=>f.category==='dog');
        journey.start(d=>defaults.find(f=>f.id===d.id),true);
      }
      yaw = point.yaw || 0; pitch = 0;
      route = []; autoSeat = null; walkBob = 0; stopHeading = null; stride.reset(); footprints.clear(); avatar.hide(); restoreOcclusion();
      cancelMapNavigation(); miniMap.setRoute?.([]);
      if (!marker) {
        marker = new THREE.Mesh(new THREE.RingGeometry(9, 13, 32), new THREE.MeshBasicMaterial({color:0x7ce8ff, transparent:true, opacity:.9, side:THREE.DoubleSide, depthWrite:false}));
        marker.rotation.x = -Math.PI / 2; marker.position.y = 1.5; marker.visible = false; marker.renderOrder = 10;
        scene.add(marker);
      }
      controls.autoRotate = false;
      controls.enabled = false;
      camera.fov = 73;
      camera.near = 2;
      camera.updateProjectionMatrix();
      input.setActive(true);
      gyro.setActive(true);
      driveX=driveY=travelled=routeSpeed=0;
      active = true;
      miniMap.setActive(true);
      events.setActive(true);
      hud.setActive(true);
      mode2EyeOffset = 0;
      if(options.avatar)events.setAvatarEnabled(true);   // asked for from the overview: he and the dogs are in the picture
      guide.setActive(true);
      aim();
      camera.position.set(point.x - cx, 160, point.y - cy);
      targetFurnitureSignature = null;   // re-collect the reticle targets: batched furniture may have changed meshes
      onActiveChange(true);
      cardboard?.refresh();
      hangWash();
      if(options.cinema)return active;
      return requestTouchFullscreen() && active;
    }
    const wasFullscreen = fullscreenElement() === host;
    ++fullscreenRequestId;
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    fullscreenRequested = fullscreenEntered = false;
    worldEntry.hidden = true; dogPicker.hidden=true; cancelButton.hidden=true; cancelJourney();
    wanderPlay?.drop();
    life.reset();
    toyGesture=toyLook=toyFacing=null;toyReady=false;
    toyView?.reset?.();toyView=null;
    active = false; hint.hide(); targetName = ''; targetRefresh = 0; route = []; autoSeat = null;
    // Each teardown step is isolated: one failing module must never trap the user in FPV.
    const safe = (label, fn) => { try { fn(); } catch (error) { console.error(`FPV exit: ${label} failed`, error); } };
    resetFetchCamera();
    safe('navigation', () => { cancelMapNavigation(); miniMap.setRoute([]); });
    safe('cardboard', () => cardboard?.setActive(false));
    tvWalk?.ticket.cancel();
    pendingOffer=null;
    formView?.reset?.();
    workoutTask?.cancel();
    safe('guide', () => guide.setActive(false)); safe('input', () => input.setActive(false)); safe('gyro', () => gyro.setActive(false));
    safe('workout', () => { stopWorkout(); exercise.reset(); clearWorkoutNotice(); });
    safe('events', () => events.setActive(false)); safe('miniMap', () => miniMap.setActive(false)); safe('hud', () => hud.setActive(false));
    safe('doors', () => walkDoors?.reset());
    safe('footprints', () => footprints.clear());
    safe('marker', () => { if (marker) { marker.parent?.remove(marker); marker.geometry.dispose(); marker.material.dispose(); marker = null; } });
    host.classList.remove('fpv-stage-touch-fullscreen'); mobileStageStyle.remove();
    if (wasFullscreen) exitFullscreen();
    orbitBar.hidden=true; orbit.reset();
    avatar.hide(); restoreOcclusion(); footOn = false; input.setFootstepEnabled(false);
    if (footAudio) { try { footAudio.ctx.close()?.catch?.(() => {}); } catch {} footAudio = null; }
    if (saved) {
      camera.position.copy(saved.position);
      camera.up.copy(saved.up);
      camera.fov = saved.fov; camera.near = saved.near; camera.zoom = saved.zoom;
      camera.rotation.order = saved.rotationOrder;
      controls.target.copy(saved.target);
      controls.autoRotate = saved.autoRotate;
      controls.enabled = saved.enabled;
      camera.updateProjectionMatrix();
      controls.update();
      camera.quaternion.copy(saved.quaternion);
    }
    saved = null;
    point = null;
    onActiveChange(false);
    cardboard?.refresh();
    return false;
  }

  // The ticket of a meal asked for: done when the dogs have eaten, given up when he is at something else.
  let meal=null,laid=false;
  function mealWatch(){
    if(!meal)return;
    if(meal.state!=='running'){meal=null;return;}
    const now=life.meal;
    if(now==='eaten'){meal.done();meal=null;}
    else if(now)meal.progress(now==='making'?'在廚房準備':'端過去給狗狗');
    else{
      const t=meal,over=life.pose?.fromKitchen&&life.pose.t>=SERVE_SECONDS-.2;
      meal=null;
      over?t.fail('狗狗沒有過來吃'):t.cancel();
    }
  }

  function update(dt) {
    // A resumed frame must not advance the drawn pose by the whole gap.
    // The next frames continue the motion from this small step.
    if(resumeFrame||dt>.05)dt=Math.min(dt,1/30);
    mealWatch();
    // Out on the street the walk owns the lens and its own figures. The household routine kept running
    // unseen, spent the frame and moved the camera under the walk. He is out, so he is not also at his desk.
    if (document.body?.classList?.contains('journey-active')) { life.cancel(); house.tick(0); avatar.hide(); return; }
    washPin?.();
    if (!active) { updateTrashBin?.(null); house.tick(0); updateDisplayAvatar(dt); return; }
    const {forward, right, turn, elevation} = input.read();
    if(seatSearch){
      if(Math.hypot(forward,right)||turn||elevation)seatSearch=null;
      else{
        seatSearch.elapsed+=Math.min(dt,.1);
        if(seatSearch.elapsed>=.3&&!seatSearch.notified){
          seatSearch.notified=true;events.showHint('正在尋找座位的路');
        }
        const {item,steps,notified}=seatSearch,result=advanceSeatSearch(steps);
        if(result.done){
          seatSearch=null;
          if(notified)events.hideHint();
          const path=result.value;
          if(path===null){
            // Turn in place inside the seat radius. In first person there is
            // no drawn body to turn.
            if(events.avatarEnabled()&&avatar.root.visible)autoSeat=item;
            else events.sit(item);
          }
          else if(!path.length)events.showHint('主人走不到這個座位，請先移開障礙物');
          else{
            route=path;autoSeat=item;
            const dest=path.at(-1);
            showMarker(dest.x-cx,dest.y-cy,inRoom(dest.x,dest.y,tatami)?19.5:1.5);
          }
        }
      }
    }
    if ((turn || elevation) && !exercise.rising && workout.phase!=='on') {
      yaw += turn * Math.max(0, dt) * 1.7;
      mode2EyeOffset = clamp(mode2EyeOffset + elevation * Math.max(0, dt) * 105, -85, 100);
    }
    const startX = point.x, startY = point.y;
    const length = Math.hypot(forward, right);
    const stepTime=Math.min(.1,Math.max(0,dt));
    const workoutYaw = workoutGuard(length, !!turn, stepTime);
    // Do not translate or swivel the planted hands. Preserve a new tap or
    // route until he has walked his hands back, even when stop was manual.
    // Also while he straightens up from a petting that was broken off: he walks once he is up.
    const rising = exercise.rising || !!playActor?.gesture?.releasing&&!playActor.gesture.ballReturning || !!playActor?.gesture?.carrying&&playActor.gesture.bend>.05;
    if (pendingOffer) {
      if (turn || length || route.length || tvWalk || workout.phase!=='off') pendingOffer = null;
      else if (!rising) { events.offerSeat(pendingOffer); pendingOffer = null; }
    }
    if (rising) { driveX=driveY=routeSpeed=0; }
    if(length)wanderPlay?.drop();
    if(length||turn||elevation||cardboard?.isActive()||journey.phase!=='idle')life.cancel(length>0);
    // Seated or crouched counts as left alone too.
    if(!held)wander?.tick(Math.min(.1,dt),{doing:!!life.activity,ready:!life.active&&!life.rising&&!life.holding&&!life.pose&&!route.length&&!rising&&!playActor?.gesture?.carrying});
    life.tick(Math.min(.1,dt),!document.hidden&&!reducedMotion.matches&&
      !events.dogViewEnabled()&&!guide.isGuiding&&
      workout.phase==='off'&&!leashesEnabled&&!host.dataset.dogToys&&!cardboard?.isActive()&&!length&&!turn&&
      (held||route.length||autoNavigate||rising||playActor?.gesture||playActor?.fetchFrame?'wait':true),route.length>0);
    // Laid from the frame of the cut until he has left the kitchen.
    if(life.active)toldToStop=company=false;
    else if(playActor?.gesture)company=true;
    const doing=life.activity?.id;
    laid=doing==='bowls'||laid&&doing!=='brew'&&roomAt(point.x,point.y)==='廚房';
    setMealSet(laid);
    updateTrashBin?.(life.pose);
    house.tick(stepTime,life.pose,getDogBrain?.(),life.wiping);
    if(life.facing!=null)yaw+=Math.atan2(Math.sin(life.facing-yaw),Math.cos(life.facing-yaw))*(1-Math.exp(-dt*6));
    let walking=false,manualYaw=null;
    if(route.length||events.isSeated()||guide.isGuiding){driveX=driveY=0;}
    if(!route.length||length)routeSpeed=0;
    if (!rising && !life.rising && !life.holding && (length > 0 || Math.hypot(driveX,driveY)>.01)) {
      if(length>0){
        guide.cancel(); cancelMapNavigation();
        autoSeat = null; route = []; if (marker) marker.visible = false;
      }
      const f = forward / Math.max(1, length), r = right / Math.max(1, length);
      const distance = 150 * Math.min(0.1, Math.max(0, dt)) * (getDogBrain?.()?.ownerStride??1);
      const ease=1-Math.exp(-stepTime*(length?12:22));
      const x=Math.sin(yaw)*f+Math.cos(yaw)*r,y=-Math.cos(yaw)*f+Math.sin(yaw)*r;
      const onFoot=length>0 && events.avatarEnabled() && avatar.root.visible &&
        !events.isCrouched() && !events.isSeated() && journey.phase==='idle';
      const turned=onFoot && RouteMotion.steerManual?.(nav,point,{x,y,driveX,driveY,
        facing:-avatar.root.rotation.y,dt:stepTime});
      if(turned){
        driveX=turned.x;driveY=turned.y;manualYaw=turned.bodyYaw;
      }else{
        driveX+=(x-driveX)*ease;driveY+=(y-driveY)*ease;
      }
      const dx=driveX*distance,dy=driveY*distance;
      const moved = nav.move(point, dx, dy);
      if (moved && nav.free(moved.x, moved.y) && Math.hypot(moved.x - point.x, moved.y - point.y) > 0.001) { point = moved; route = []; }
    }
    if (!length && autoNavigate?.delay > 0) autoNavigate.delay--;
    const routeWasActive=!!route.length;
    let routeYaw = workoutYaw;
    if (!rising && !life.rising && !length && !life.holding && route.length && !guideHold && (!autoNavigate || autoNavigate.delay <= 0)) {
      const facing = events.avatarEnabled() && avatar.root.visible ? -avatar.root.rotation.y : yaw;
      const maxSpeed = autoNavigate?.guide ? 70 :
        (life.active||autoSeat)&&transitions ? travelSpeed(routeSpeed,point,route,stepTime) : 150;
      if(!autoNavigate?.guide)RouteMotion.goRound?.(point,route,getDogBrain?.()?.ownerBlock,nav.free);
      const pace=autoNavigate?.guide?1:getDogBrain?.()?.ownerStride??1;
      const stridePlan = RouteMotion.steerRoute?.(point, route, {
        yaw, facing, speed:routeSpeed, maxSpeed, dt:stepTime,
        nav:!autoNavigate?.guide&&!leashesEnabled?nav:null, preservePath:Boolean(life.active||autoSeat), stride:pace,
        brakeAtEnd:!autoNavigate && !life.active && !autoSeat
      });
      // Older cached route modules still support plain walking.
      yaw = stridePlan?.yaw ?? yaw;
      routeYaw = stridePlan?.bodyYaw ?? null;
      routeSpeed = stridePlan?.speed ?? Math.min(routeSpeed + 950 * stepTime, maxSpeed);
      let remaining = stridePlan?.distance ?? routeSpeed * stepTime;
      if(!autoNavigate?.guide&&!stridePlan?.strideHandled)remaining*=pace;
      if(autoNavigate?.guide&&guidePath.length>1){
        const dogId=guide.guidedDogId,dog=getDogBrain?.()?.poses?.find(p=>p.id===dogId),total=routeLength(guidePath);
        if(dog){const humanAt=routeProgress(point,guidePath),dogAt=routeProgress(dog,guidePath),limit=dogAt>=total-40?total:Math.max(0,dogAt-38);remaining=Math.min(remaining,Math.max(0,limit-humanAt));}
      }
      point=consumeRoute(point,route,remaining);
      if (autoNavigate && autoNavigate.guide) miniMap.setRoute?.(route.length ? [point, ...route] : []);
      else if (autoNavigate && route.length) drawMapRoute();
      if (!route.length && marker) marker.visible = false;
      const nextLeg = !route.length && autoNavigate ? stops.next(point) : null;
      if (nextLeg) beginMapLeg(nextLeg);
      else if (!route.length && autoNavigate) {
        const arrived = autoNavigate.goal, many = stops.total > 1; autoNavigate = null; stops.clear(); miniMap.setRoute?.([]); miniMap.setStops?.([]);
        arrivalName = roomAt(arrived.x, arrived.y) + (many ? '・全程完成' : ''); mapTarget = ''; hud.setTarget?.('');
        clearTimeout(arrivalTimer); arrivalTimer = setTimeout(() => { arrivalName = ''; hud.wake(); }, 3200);
      }
    }
    const dogs = getDogBrain?.()?.poses ?? (getFurniture?.() || []).filter(item => item.category === 'dog');
    if(journey.phase==='idle') events.update(point, yaw, dt);
    updateTVWalk();
    updateDogPicker(events.dogViewEnabled(),dogs);
    guide.update(point, dt);
    if (!rising && !life.rising && !length && !route.length && autoSeat) {
      // He turns his back to the seat on his feet first; sitting down then only lowers him.
      const seat = events.avatarEnabled() && avatar.root.visible && seatPose(autoSeat, 0, 0, point), drawn = -avatar.root.rotation.y;
      const gap = seat ? Math.atan2(Math.sin(seat.yaw - drawn), Math.cos(seat.yaw - drawn)) : 0;
      if (Math.abs(gap) > .12 && seatTurn < 2.5) { seatTurn += stepTime; manualYaw = routeYaw = yaw = seat.yaw; }
      else { const item = autoSeat; autoSeat = null; seatTurn = 0; events.sit(item); }
    } else seatTurn = 0;
    miniMap.update(point, yaw, dogs);
    updateWorldEntry(dt);
    walkDoors?.update(point, dt);
    if(externalOwner){
      const p=externalOwner;externalOwner=null;externalHeading=p.yaw;
      point.x=p.x;point.y=p.y;
      if(Number.isFinite(p.yaw)){
        yaw=p.yaw;
      }
    }
    walking = Math.hypot(point.x - startX, point.y - startY) > 0.001;
    travelled+=Math.hypot(point.x-startX,point.y-startY);
    aim();
    // First-person sway, footprints and audio share one distance clock.
    // A sideways joystick input changes the travel heading independently of the camera.
    // Releasing a sideways or backwards stick must not turn the body
    // back to the camera. A deliberate turn or interaction takes over.
    const upright = !events.isSeated() && !events.isCrouched();
    const travelYaw = walking && upright ? Math.atan2(point.x - startX, startY - point.y) : null;
    if (!events.avatarEnabled() || !upright || life.active || workout.phase !== 'off' ||
        journey.phase !== 'idle' || (!walking && (turn || playActor?.gesture))) stopHeading = null;
    else if (manualYaw!==null) stopHeading=manualYaw;
    else if (walking) stopHeading = travelYaw;
    toyReady=events.avatarEnabled()&&upright&&!walking&&!rising&&!life.active&&
      !life.pose&&!leashesEnabled&&!route.length&&!playActor?.gesture&&
      workout.phase==='off'&&journey.phase==='idle'&&!guide.isGuiding;
    if(toyReady&&(Number.isFinite(toyFacing)||toyGesture&&stopHeading!=null)){
      // Turn to the returning dog without dragging the viewer's camera.
      const desired=toyFacing??yaw, heading=stopHeading??yaw;
      const turnToDog=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading));
      stopHeading=heading+clamp(turnToDog*(1-Math.exp(-10*dt)),-TURN_SPEED*dt,TURN_SPEED*dt);
    }
    // Petting: only his body turns to her, the camera's heading is the viewer's.
    const petFace=playActor?.gesture?.face;
    if(Number.isFinite(petFace)&&!walking&&!events.isSeated()){
      const from=petYaw??lastAvatarPoint?.yaw??yaw, gap=Math.atan2(Math.sin(petFace-from),Math.cos(petFace-from));
      petYaw=from+clamp(gap*(1-Math.exp(-8*dt)),-TURN_SPEED*dt,TURN_SPEED*dt);
    }else{
      const from=petYaw??lastAvatarPoint?.yaw??yaw, gap=Math.atan2(Math.sin(yaw-from),Math.cos(yaw-from));
      if(playActor?.gesture&&!walking&&!events.isSeated()&&Math.abs(gap)>.05){
        // A new game while he still faces elsewhere: he steps round to it, never at once.
        petYaw=from+clamp(gap,-BACK_SPEED*dt,BACK_SPEED*dt);
      }else{
        // Done with her, he stays facing that way; swinging back at once threw his arms half a metre.
        if(petYaw!==null&&!playActor?.gesture)stopHeading=petYaw;
        petYaw=null;
      }
    }
    let bodyYaw=!events.isSeated()&&routeYaw!=null?routeYaw:manualYaw??travelYaw??petYaw ?? stopHeading ?? yaw;
    // A side step along the table: he keeps facing it and the lens stays.
    const side=life.pose?.id==='wipe'&&life.pose.leg===1;
    if(side)yaw=bodyYaw=life.pose.yaw;
    if(ownerTurn&&(length||turn||walking||route.length||life.active||events.isSeated()))ownerTurn=null;
    if(ownerTurn){
      const gap=Math.atan2(Math.sin(ownerTurn.to-ownerTurn.from),Math.cos(ownerTurn.to-ownerTurn.from));
      const step=1.92*stepTime;
      ownerTurn.from+=clamp(gap,-step,step);
      bodyYaw=ownerTurn.from;
      if(Math.abs(gap)<=step)ownerTurn=null;
    }
    if(Number.isFinite(externalHeading)){
      ownerTurn=null;
      const from=-avatar.root.rotation.y;
      const gap=Math.atan2(Math.sin(externalHeading-from),Math.cos(externalHeading-from));
      bodyYaw=from+clamp(gap,-1.92*stepTime,1.92*stepTime);
    }
    if(playActor?.gesture?.turningToPickup){
      const from=-avatar.root.rotation.y;
      const gap=Math.atan2(Math.sin(bodyYaw-from),Math.cos(bodyYaw-from));
      bodyYaw=from+clamp(gap,-1.92*stepTime,1.92*stepTime);
    }
    lastAvatarPoint = {...point, yaw:events.avatarEnabled() ? bodyYaw : yaw};
    const steps = walking && !events.isSeated() ?
      stride.advance({x:point.x, y:point.y, fromX:startX, fromY:startY, yaw:bodyYaw, dt:stepTime}) : null;
    if (!steps) stride.reset();
    const targetBob = steps && !reducedMotion.matches ? -Math.cos(stride.phase * 2 * Math.PI) * 1.25 : 0;
    walkBob += (targetBob - walkBob) * (1 - Math.exp(-stepTime * 22));
    const cameraY = events.height() + mode2EyeOffset + walkBob;
    const roomName = roomAt(point.x, point.y);
    targetRefresh += Math.max(0, dt);
    if (events.isSeated()) targetName = '';
    else if (targetRefresh >= .12) {
      targetRefresh %= .12;
      const furniture = getFurniture?.() || [];
      const furnitureById = new Map(furniture.map(item => [item.id, item]));
      refreshTargetMeshes(furniture);
      camera.updateMatrixWorld();
      for (const doorRoot of targetDoorRoots) doorRoot.updateWorldMatrix(true, true);
      targetRaycaster.setFromCamera(targetNdc.set(0, 0), camera);
      targetName = resolveReticleTarget({
        hits:targetRaycaster.intersectObjects(targetMeshes, false), furnitureById, isSeatFurniture,
        isIgnored:object => object === marker || isAvatarObject(object) || isGardenRayObject(object) || !!object.userData?.label || !!object.userData?.isLabel
      });
    }
    const leaving = rising && (length || turn || route.length);
    if(workout.phase==='on' && workout.requested){
      const id=workout.requested;
      workout.requested=null;
      hudActions().workoutGo(id);
    }
    if (workout.phase==='on' && workout.replay) {
      const replay=workout.replay;
      workout.replay=0;
      if (exercise.goTo('course-'+replay)) { trackSelect('course-'+replay); wantsBeat=true; beat?.arm?.(); }
    }
    const exerciseDt=document.hidden || resumeFrame ? 0 : dt;
    const snapshot=trackingOpen&&trackerModule&&tracker?trackerSnapshot?.(exercise.state,exercise.routine):null;
    const exState = exercise.update(exerciseDt, !!leaving);
    if(snapshot&&!trackingCut&&tracker){
      const after=trackerSnapshot(exState,exercise.routine);
      tracker.tick(snapshot,after,exerciseDt,Date.now());
    }
    trackingCut=false;
    if(trackingOpen&&exState.ending)trackFinish();
    if (previewBeat && exState.playback?.rate!==.5) {
      previewBeat=false; wantsBeat=false; beat?.release?.();
    }
    resumeFrame = false;
    beat?.setStretch?.(exState.active && exState.area==='stretch');
    if (wantsBeat && exState.program !== 'jog' && (!exState.course || exState.playback?.rate===.5)) {
      const move=exercise.routine.find(m=>m.id===exState.move);
      const pulse=ExerciseSets.workoutPulse?.(exState,move);
      const key=pulse ? [exState.move,exState.playback?.rate].join('|') : '';
      if (key!==workoutPulseKey) { beat?.suspend?.(); workoutPulseKey=key; }
      if (pulse) beat?.update?.(pulse);
    } else {
      workoutPulseKey='';
      beat?.update?.(exState);
    }
    if (workout.phase === 'on' && !exercise.running) {
      if(trackingOpen)trackFinish();
      if (exState.summary) {
        const {skipped,steps}=exState.summary;
        workoutNotice((skipped?'跟練結束・略過 '+skipped+' 段':'全程完成')+'・慢跑示範 '+steps+' 步',exState.summary);
        hud.wake?.();
      }
      wantsBeat=false;
      workout = {phase:'off', spot:null}; host.dataset.fpvWorkout = '';
      // Only a set that ran to its end; one he chose for himself has its own glass of water.
      if (ExerciseSets.AREAS?.[exState.done]) workoutNotice(ExerciseSets.AREAS[exState.done].name+'訓練完成');
      if (exState.done && !wander?.item?.kind) afterSet.begin();
    }
    if (length || turn) afterSet.cancel();
    afterSet.tick(Math.min(.1,dt));
    if (workoutNoticeTime>0 && (length || turn || route.length || (workoutNoticeTime-=dt)<=0)) clearWorkoutNotice();
    lastWorkoutMove = exercise.rising ? 'rest' : workout.phase === 'on' && exState.active ? exState.move : null;
    const workoutLabel = exercise.rising ? exState.tip : workout.phase === 'walking' ? '前往空地' : workout.phase === 'aligning' ? '調整站姿' : (exState.active && !exState.ending ? exState.label : '');
    exState.formMode=formView?.mode;
    hud.setWorkout(workout.phase === 'on' ? exState : null, exercise.routine);
    hud.update({workout:workoutLabel || (workoutNoticeTime>0 ? workoutNote : ''), recap:workoutRecap, height:cameraY, seated:events.isSeated()||!!life.sitting, watching:life.sitting?.id==='tv'||events.isSeated()&&!events.isFurnitureSeated(), crouched:events.isCrouched(), walking, roomName, dogAvailable:events.canDogView()&&(events.dogViewEnabled()||!!dogs.length), tvAvailable:events.canWatchTV()||life.sitting?.id==='tv', targetName:mapTarget || targetName, navigating:!!autoNavigate||guide.isGuiding, arrived:arrivalName});
    const leader=guide.isGuiding && dogs.find(d=>d.id===guide.guidedDogId);
    const guideTargets=leader?[new THREE.Vector3(leader.x-cx,30+(leader.elevation||0),leader.y-cy)]:[];
    lensDogId=null;
    let avatarState = null;
    quiet.tick(Math.min(.5,dt));
    const picked=!cameraBlock()&&cameraChoice.id!=='overview'?cameraChoice.id:'auto';
    const alone=picked==='auto'&&quiet.seconds>=FOLLOW_AFTER&&!cardboard?.isActive()&&journey.phase==='idle'&&!reducedMotion.matches;
    if(alone&&!events.dogViewEnabled()&&!guide.isGuiding&&!host.dataset.dogToys){
      if(!events.avatarEnabled())events.setAvatarEnabled(true);
      settle(orbit,dt);
    }
    // A chosen subject or place is kept, but a turned or zoomed view of it is let go after the same minute.
    else if(picked!=='auto'&&quiet.seconds>=FOLLOW_AFTER&&!reducedMotion.matches)settle(orbit,dt);
    if (orbitBar.hidden === orbitEnabled()) orbitBar.hidden = !orbitBar.hidden;
    if (events.avatarEnabled()) {
      const resting=life.sitting?.seat, stance=life.stance;
      const actor=resting||(stance?{x:point.x+stance.dx,y:point.y+stance.dy}:point);
      const footing=stance?.feet&&{...stance.feet,x:stance.feet.x-cx,z:stance.feet.y-cy};
      const seated = events.isSeated()||!!resting;
      const furnitureSeated = events.isFurnitureSeated();
      avatarPosition.set(actor.x - cx, 0, actor.y - cy);
      const furniture = getFurniture?.() || [];
      const leashDogs = leashesEnabled ? dogs.map(pose => {
        const item = furniture.find(candidate => candidate.id === pose.id) || {};
        return {...item, ...pose, harnessTip:getDogHarnessTip(pose.id,item)};
      }) : dogs;
      const weatherTemp=document.getElementById('homeWeather')?.dataset.temp;
      const outfitActivity=[life.scene||'',workout.phase!=='off'?'exercise':'',journey.phase!=='idle'?'outside':''].join('/');
      const wantedOutfit=outfitChoice.wanted({exercising:workout.phase!=='off'||!!exercise.rising,scene:life.scene,outdoors:journey.phase!=='idle',temp:weatherTemp===undefined?null:Number(weatherTemp)});
      const manual=outfitChoice.id!=='auto';
      const lifeMoving=!!life.pose&&life.pose.weight>.05&&!['tv','sleep'].includes(life.pose.id);
      const bodyMoving=!!playActor?.gesture||!!(toyReady&&toyGesture)||kneeling()||walking||!!route.length||
        workoutHolds(wantedOutfit,workout.phase,!!exercise.rising)||(!seated&&events.isCrouched())||!!life.holding;
      const moving=bodyMoving||lifeMoving;
      const outfitSafe=clothingGate({manual,wanted:wantedOutfit,worn:avatar.outfit,moving:manual?moving:bodyMoving,pose:life.pose,now:performance.now()});
      const clothing=clothingMotion?.(dt,{safe:outfitSafe,rest:!moving&&!seated&&!turn&&!life.scene,wanted:wantedOutfit,worn:avatar.outfit,point,furniture})??{turn:0,ready:true};
      avatar.setOutfit?.(wantedOutfit,outfitSafe&&clothing.ready,outfitActivity);
      // Capture the preceding drawn pose before the new action takes over.
      if(playActor?.gesture?.carrying&&!life.active){
        if(carryRoot!==avatar.root){carryRoot=avatar.root;carryLimit=createWristContinuity(carryRoot);}
      }else{carryRoot=null;carryLimit=null;}
      // A newly started route can replace the window pose before its first
      // walking frame. Blend that handoff from the last drawn wrists.
      const walkArms=walking&&playActor?.gesture?.smoothArms&&
        !playActor.gesture.reaches.length&&!playActor.gesture.lean&&
        !playActor.gesture.carrying&&!playActor.gesture.releasing ? playActor.gesture : null;
      if(walkArms!==walkArmsOwner){
        walkArmsOwner=walkArms;
        walkArmsLimit=walkArms?createWristContinuity(avatar.root):null;
      }
      if(!life.active&&!rising&&!seated){
        playActor?.gesture?.prepareArms?.();
        returningArms?.prepareArms?.();
      }
      const floorWalk=routeWasActive&&!guide.isGuiding&&!autoNavigate?.guide&&!leashesEnabled&&!footing;
      avatarState = avatar.update({floorWalk,freeWalk:!guide.isGuiding&&!autoNavigate,automatic:life.active||!!wander?.item,ahead:route.length?RouteMotion.headingAhead?.(point,route,45,floorWalk):null,footing,life:life.pose,approach:life.scene,walkDistance:travelled,watch:playActor?.fetchFrame?.watch,play:ownerTurn&&!playActor?.gesture?.bend&&!playActor?.gesture?.carrying&&!playActor?.gesture?.ballReturning?null:playActor?.gesture?.smoothArms&&(playActor.gesture.reaches.length||playActor.gesture.lean)?playActor.gesture:playActor?.gesture?.carrying||playActor?.gesture?.ballReturning||playActor?.gesture?.releasing&&!walking&&!seated?playActor.gesture:!life.active&&!walking&&!route.length&&!seated&&!events.isCrouched()?(playActor?.gesture??(toyReady?toyGesture:null)):null,lookAt:seatSearch?{x:seatSearch.item.x-cx,y:seatSearch.item.h||46,z:seatSearch.item.y-cy}:toyReady?toyLook:null,x:actor.x-cx,y:seated ? events.seatOffset() + 40 : events.height(),z:actor.y-cy,yaw:(playActor?.gesture?.turn?.(bodyYaw,dt)??bodyYaw)+clothing.turn,walking,crouched:!rising&&events.isCrouched(),seated,seatOffset:resting?.seatOffset??events.seatOffset(),seatArms:resting?.arms??events.seatArms?.(),exercise:exState.active ? exState : null,dogs,leashDogs,cx,cy,visible:true,dt,leashes:leashesEnabled,viewer:camera.position,still:reducedMotion.matches});
      if(!seated)playActor?.gesture?.groundTurn?.();
      carryLimit?.(dt,walking);
      if(!life.active&&!rising&&!seated)
        playActor?.gesture?.smoothArms?.(dt,walking&&!playActor.gesture.reaches.length&&!playActor.gesture.lean);
      if(walkArmsLimit&&!walkArmsLimit(dt,true))walkArmsLimit=null;
      if(returningArms){
        // A new action owns the arms immediately, including during its
        // preparation. Never retain a window reach across that handoff.
        if(life.active||playActor||walking||rising||seated||events.isCrouched())returningArms=null;
        else {
          const stillReturning=returningArms.smoothArms(dt,false);
          armReturn-=dt;
          if(armReturn<=0&&!stillReturning)returningArms=null;
        }
      }
      const safePoint = furnitureSeated && events.seatSafePoint();
      const key = seated ? (events.seatItemId() || 'tv') : 'standing';
      const poseChanged=key!==poseKey;
      if(poseChanged){
        poseKey=key;
        // A view the viewer has turned or slid is theirs until 恢復自動 or the quiet minute.
        const mine=orbit.state;
        if(picked==='auto'&&!(mine.yaw||mine.pitch||mine.panX||mine.panY||operator?.on&&mine.scale!==1)){
          orbit.reset();
          if(host.dataset.six!==undefined){
            try{orbit.keep(Number(localStorage.getItem('home3d.ui.zoom')));}catch{}
          }
        }
        avoidance.reset();
      }
      syncOccluders(poseChanged);
      const anchor=life.pose?{x:avatar.root.position.x+cx,y:avatar.root.position.z+cy}:point;
      // In life mode clip the boom from where he really is: on the sofa he sits past his
      // walking point, and a boom from there ended outside the wall. Look at him from the front.
      const lifeSeat=resting&&life.pose?{x:anchor.x+Math.sin(yaw)*60,y:anchor.y-Math.cos(yaw)*60}:null;
      const pose=offset=>followPose({point:anchor,yaw,seated:events.isSeated()||!!lifeSeat,safePoint:lifeSeat||safePoint,smartCamera,seatOffset:events.seatOffset(),
        orbit:{...orbit.state,yaw:orbit.state.yaw+offset},walls:smartCamera&&!events.isSeated()&&!lifeSeat?outerWalls:cameraWalls});
      markDogs(dogs);
      const {yaw:turned,pitch:raised,scale:zoomed,panX:slid=0,panY:lifted=0}=orbit.state;
      const hold=!!(turned||raised||slid||lifted)||zoomed!==1;
      // A directed life shot eases the correction out rather than dropping it.
      const normal=smartCamera&&!seated
        ?avoidance.choose(dt,pose,avatarPosition,occlusionMeshes,{boxes:lensGuard.boxes(),between,dogs:seenDogs,hold,off:!!life.pose&&!walking&&!route.length,still:!life.pose&&!walking&&!route.length}):pose(0);   // a shot fading as he walks off is no reason to stay behind a wall
      // Once the viewer orbits, pans or zooms, ease from the directed shots to a plain
      // follow camera; ⟲ hands the camera back to the director (owner 12/22).
      const {yaw:lookYaw,pitch:lookPitch,scale:lookScale,panX:lookX=0,panY:lookY=0}=orbit.state;
      const steering=!!(lookYaw||lookPitch||lookX||lookY)||lookScale!==1;
      lifeLook=life.pose?clamp(lifeLook+(steering?1:-1)*Math.max(0,dt)*2.5,0,1):0;
      const directed=life.pose&&lifeLook?{...life.pose,weight:life.pose.weight*(1-lifeLook)}:life.pose;
      const standard=direct(normal,anchor,cameraWalls,directed,reducedMotion.matches);
      let view=standard, targets=life.streamTargets?.(avatarPosition,formTargets)??guideTargets;
      if(life.pose&&dogs.length&&!lifeLook){
        view=Company.frame?.(standard,life.pose,anchor,formClip,reducedMotion.matches)??standard;
        if(view!==standard){
          targets=frameDogs(dogs);
        }
      }
      if (seated || life.pose) formView?.reset?.();
      else if (formView && OrbitGeometry.wallFraction) {
        view=formView.frame?.(standard,{state:exState,dt,point,yaw,orbit:orbit.state,
          clip:exerciseClip, dislike:hold?undefined:screenOnLeft,
          boxes:smartCamera?lensGuard.solids:undefined,origin:avatarPosition,dogs:seenDogs.map(d=>({x:d.x,y:d.y+28,z:d.z})),
          tan:Math.tan(camera.fov*Math.PI/360)/camera.zoom,aspect:camera.aspect,still:reducedMotion.matches}) ?? standard;
        if (view!==standard && exState.active) {
          const p=exState.pose, fwd=Math.sin(yaw), back=-Math.cos(yaw);
          const contact=(v,f,u)=>v.set(avatarPosition.x+f*fwd,u,avatarPosition.z+f*back);
          contact(formTargets[0],p.pf,p.pu);
          const reach=p.hands[0].floor ? 20 : 0;
          contact(formTargets[1],p.pf+59*Math.sin(p.trunk)+reach,p.pu+62*Math.cos(p.trunk));
          targets=formTargets;
        }
      }
      let showingToys=false;
      if(toyView){
        if(view!==standard||life.pose||exState.active||seated||guide.isGuiding){
          toyView.reset?.();
        }else{
          const enabled=toyReady&&!!host.dataset.dogToys;
          view=toyView.frame?.(standard,{enabled,point,yaw,orbit:orbit.state,dt,
            clip:formClip,blocked:toyBlocked,aspect:camera.aspect,still:reducedMotion.matches,
            ball:toyLook?{x:toyLook.x,y:toyLook.z}:null})??standard;
          showingToys=view!==standard;
          if(showingToys&&dogs.length){
            targets=frameDogs(dogs);
          }
          if(!showingToys&&!host.dataset.dogToys)toyView=null;
        }
      }
      const x=anchor.x-cx,z=anchor.y-cy;
      // Behind him the hand and her head are hidden: look from the side while he pets her.
      // A scene may ask to be cut to (the welcome at the door), even as he is still getting up.
      const lapView=seated&&playActor?.gesture?.carrying&&playActor.gesture.view?.cut;
      const pet=smartCamera&&(!life.pose||!!playActor?.gesture?.view?.cut)&&(!seated||lapView)&&!exState.active&&(playActor?.gesture?.phase==='pet'||!!playActor?.gesture?.view)&&playActor.gesture.look;
      if(!pet)petView=undefined;
      else if(petView===undefined){
        // A view the viewer has already chosen stays.
        petView=steering||hold?null:playActor.gesture.view??petHeadroom(
          petShot(anchor,pet,petClearance)??petShot(anchor,pet,petClip),anchor,pet);
      }else if(petView&&playActor.gesture.view)petView=playActor.gesture.view;   // a scene's next shot
      // Cut to it once; after that changes ease as always.
      const cutTo=!!petView?.cut&&petView!==cutShown;cutShown=petView;
      if(cutTo)family.reset();
      if(petView){
        const shot=OrbitGeometry.orbitShot?.(petView,orbit.state,petClip)??petView;
        view={...view,dx:shot.eye.x-anchor.x,y:shot.eye.y,dz:shot.eye.z-anchor.y,
          targetX:shot.aim.x-anchor.x,targetY:shot.aim.y,targetZ:shot.aim.z-anchor.y};
      }
      lensEye.set(x+view.dx,view.y,z+view.dz);
      lensAim.set(x+view.targetX,view.targetY,z+view.targetZ);
      // He goes about his day by himself: one operator films it, and the other automatic cameras stand by.
      loadLifeCam();
      const filming=!!operator&&!playActor?.fetchFrame&&picked==='auto'&&smartCamera&&!petView&&!showingToys&&!exState.active&&!exercise.rising&&workout.phase==='off'&&
        !guide.isGuiding&&!leashesEnabled&&!host.dataset.dogToys&&journey.phase==='idle'&&!cardboard?.isActive()&&!events.isCrouched()&&
        !(wander?.item?.opening&&wander.item.kind==='play')&&(life.active||life.holding||!!life.pose);
      if(filming!==hung){hung=filming;syncOccluders(true);}
      const free=!filming&&picked==='auto'&&smartCamera&&!petView&&!showingToys&&!exState.active&&!exercise.rising&&workout.phase==='off'&&
        !guide.isGuiding&&journey.phase==='idle'&&!cardboard?.isActive()&&!events.isCrouched()&&
        !OWN_SHOTS.includes(life.pose?.id)&&faceOwner();
      // The last few steps to his seat already belong to the picture of him sitting there with the dogs.
      const halt=AT_REST.includes(life.scene)?life.bound:null;
      if(halt!==halted){const item=furniture.find(i=>i.id==='客廳-2');halted=halt;putAt=halt&&item&&seatPose(item,0,0,halt);}
      const seatAt=halt&&(putAt||halt);
      const seatWay=seatAt?Math.hypot(seatAt.x-cx-avatarPosition.x,seatAt.y-cy-avatarPosition.z):Infinity;
      const nearSeat=seatWay<450&&roomAt(seatAt.x,seatAt.y).replace('餐廳','客廳')===roomAt(point.x,point.y).replace('餐廳','客廳');
      familyNow.seat=nearSeat&&seatWay>25?fSeat:null;
      familyNow.lap=nearSeat?fSeat:null;
      if(nearSeat){fSeat.x=seatAt.x-cx;fSeat.z=seatAt.y-cy;fSeat.fx=Math.sin(life.boundYaw);fSeat.fz=-Math.cos(life.boundYaw);}
      familyNow.low=!!stroking;
      // A hand laid on a running shared view turns round it; it does not call up the next camera below.
      // A scene that brings its own view (the bath, the welcome) keeps it.
      const sharedTake=picked==='auto'&&smartCamera&&(!steering&&!hold||family.on&&!!familyScene)&&(nearSeat||!walking&&!route.length)&&
        !showingToys&&!exState.active&&workout.phase==='off'&&!guide.isGuiding&&journey.phase==='idle'&&
        (!playActor?.fetchFrame&&!playActor?.gesture?.view&&(calling||playActor?.gesture?.phase==='come'||playActor?.gesture?.phase==='call'||playActor?.gesture?.phase==='pet')?'dog':
          (nearSeat||AT_REST.includes(life.activity?.id)&&life.pose?.weight>.99)&&!playActor?.fetchFrame?'rest':'');
      // Between the parts of one game with the dogs the spot is kept: a new one only when somebody is missing.
      if(sharedTake!==familyScene){if(!family.on)family.reset();familyScene=sharedTake;familySubjects?.fresh();}
      if(free){familyWith();familyNow.tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;familyNow.aspect=camera.aspect;
        familyNow.atMost=life.pose?200:Infinity;}
      if(viewSteered&&!(steering||hold)&&quiet.seconds<.5&&!sharedTake)family.reset();
      else if(!viewSteered&&(steering||hold))family.keep(camera.position,shownAim);
      viewSteered=steering||hold;
      familyNow.settled=sinceLeap>2.5&&quiet.seconds>4;
      const wasHeld=family.on&&(steering||hold);
      if(!sharedTake)family.tick(Math.min(.1,Math.max(0,dt)),familyNow,{allowed:free,held:steering||hold,
        moving:walking||!!route.length||!!length||!!turn||!!life.pose&&life.pose.weight<.99});
      if(wasHeld&&!family.on&&!reducedMotion.matches)softCut();
      if(!sharedTake&&family.on){
        const held=steering||hold?OrbitGeometry.orbitShot?.(family.shot,orbit.state,familyClip)??family.shot:family.shot;
        lensEye.copy(held.eye);lensAim.copy(held.aim);
        if(dogs.length)targets=frameDogs(dogs);
      }
      // A chosen subject or place: the same orbit turns and zooms round it.
      let chosen=null;
      if(picked!=='auto'){
        choiceScene.owner=faceOwner()?choiceOwner:null;
        choiceOwner.x=avatarPosition.x;choiceOwner.z=avatarPosition.z;
        choiceOwner.fx=familyNow.fx;choiceOwner.fz=familyNow.fz;
        choiceScene.dogs=dogs;choiceScene.tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;choiceScene.aspect=camera.aspect;
        chosen=choiceView.tick(Math.min(.1,Math.max(0,dt)),picked,choiceScene,steering||hold);
      }else choiceView.tick(0,'auto',choiceScene);
      if(chosen){
        const held=steering||hold?OrbitGeometry.orbitShot?.(chosen,orbit.state,familyClip)??chosen:chosen;
        lensEye.copy(held.eye);lensAim.copy(held.aim);
        targets=undefined;
      }
      if(filming){
        const at=life.activity&&life.pose&&(side||!walking&&!route.length)?life.pose:null;
        film={pose:life.pose,anchor};
        lifeCam.prepareFilm(filmAt,dt,avatarPosition,seated,walking&&!(side&&at),at,yaw,dogs,cx,cy,camera,shownAim,reducedMotion,thirdShown,steering,hold);
        filmAt.trashWalk=life.pose?.id==='trash'&&walking;
        filmAt.trashCarry=filmAt.trashWalk&&life.pose.leg===1;
        // Taking over a view that is already turned: start from it as it was before the turn.
        if(filmAt.steered&&!operator.on&&thirdShown)
          filmAt.eye=OrbitGeometry.orbitShot?.({eye:camera.position,aim:shownAim},{yaw:-turned,pitch:-raised,scale:1/zoomed}).eye??camera.position;
        if(operator.tick(filmAt)==='cut'&&!reducedMotion.matches)softCut();
        // The viewer turns and zooms round the shot that is running; ⟲ goes back to it.
        if(!filmAt.steered)filmReach=null;
        const held=filmAt.steered?OrbitGeometry.orbitShot?.(operator.shot,orbit.state,filmClip)??operator.shot:operator.shot;
        lensEye.copy(held.eye);lensAim.copy(held.aim);
        targets=undefined;if(!sharedTake)family.reset();
      }else operator?.reset();
      // A fetch has one establishing view through the release. A view the viewer
      // already holds is left alone; a hand laid on the running take turns round it.
      const fetchFrame=playActor?.fetchFrame;
      let fetchOver=false;
      if(fetchFrame&&picked==='auto'&&smartCamera&&(filmingFetch||!steering&&!hold)&&!petView&&!filming&&operator){
        // ⟲: the lens goes back to the take from where the hand left it.
        if(fetchHeld&&!steering&&!hold){fetchHeld=false;fetchCamera.resume();}
        filmingFetch=fetchCamera.film(dt,fetchFrame,operator,avatarPosition,bodyYaw,cx,cy,camera,shownAim,lensEye,lensAim,playActor?.gesture?.phase,playActor?.gesture?.target);
        if(filmingFetch&&(steering||hold)){
          fetchHeld=true;
          const turn=OrbitGeometry.orbitShot, held=turn&&fetchCamera.hold(operator,{eye:lensEye,aim:lensAim},orbit.state,turn,avatarPosition,Math.min(.1,Math.max(0,dt)));
          if(held){lensEye.copy(held.eye);lensAim.copy(held.aim);}
        }
        if(filmingFetch){family.reset();targets=undefined;if(fetchCamera.cut&&!reducedMotion.matches)softCut();}else resetFetchCamera();
      }else if(fetchCamera){fetchOver=fetchCamera.release(camera,dt);filmingFetch=fetchHeld=false;}
      if(sharedTake&&familySubjects?.shared(family,seenDogs,camera,dt,lensEye,lensAim,steering||hold,sinceLeap,sharedTake==='rest',thirdShown?shownAim:null)){
        targets=frameDogs(dogs);
        if(steering||hold){
          const held=OrbitGeometry.orbitShot?.(family.shot,orbit.state,familyClip);
          if(held){lensEye.copy(held.eye);lensAim.copy(held.aim);}
        }
      }
      // Two-finger pan slides the camera sideways / up without turning it.
      const {panX=0,panY=0}=orbit.state;
      if(panX||panY){
        const fx=lensAim.x-lensEye.x,fz=lensAim.z-lensEye.z,len=Math.hypot(fx,fz)||1;
        // During a throw the slide ends at the wall, not beyond it.
        const part=filmingFetch?fetchCamera.slide(operator,lensEye,-fz/len*panX,panY,fx/len*panX,avatarPosition):1;
        const sx=-fz/len*panX*part,sz=fx/len*panX*part,sy=panY*part;
        lensEye.x+=sx;lensEye.z+=sz;lensEye.y+=sy;lensAim.x+=sx;lensAim.z+=sz;lensAim.y+=sy;
      }
      // While the viewer's hand is on the view it follows at once; so do the workout and toy cameras.
      const orbitNow=turned+' '+raised+' '+zoomed+' '+slid+' '+lifted;
      // Keep following as he puts down the remote or coffee. Holding the
      // old shot until he was walking forced a reverse angle in one frame.
      const sceneId=life.pose?.id;
      const follow=sceneId==='pad'||sceneId==='desk'||sceneId==='wash'||life.scene==='tv'||(life.holding&&sceneId==='coffee');
      lensState.level=view.level&&!petView&&!family.on&&!chosen&&!(life.pose&&!walking&&!route.length)?OrbitGeometry.LEVEL:0;
      // Its spots are far apart: always a cut, never a flight through the furniture.
      const familyCut=family.on&&family.cut&&(!follow||!!sharedTake);
      if(familyCut&&!reducedMotion.matches)softCut();
      lensState.cut=orbitNow!==lensOrbit&&quiet.seconds<.5||view!==standard&&(exState.active||showingToys)||familyCut||reducedMotion.matches;
      lensOrbit=orbitNow;
      if(cutTo)lensState.cut=true;
      lensState.weight=family.on?0:petView?1:life.pose&&!steering&&!follow?life.pose.weight:0;
      if(filming&&!family.on)lensState.cut=true;   // the operator already smooths its own shot
      // The game is over: glide home through open air, or cut once. A glide
      // through a wall or past his collar fills the picture with it.
      const returnCut=fetchOver&&!filming&&picked==='auto'&&!!operator&&
        !fetchCamera.openWay(operator,camera.position,lensEye,avatarPosition);
      if(returnCut){lensState.cut=true;fetchCamera.reset(camera);if(!reducedMotion.matches)softCut();}
      // Start a new boom on standing up. The shot blend and final speed
      // guard still ease from the previous eye, without a second long orbit.
      if(leavingFixedPose&&!seated&&!exState.active&&smartCamera&&!steering&&!hold)glide.reset();
      leavingFixedPose=seated||exState.active;

      if(filmingFetch)glide.reset();
      else if(chosen)glide.reset();else glide.tick(Math.min(.1,Math.max(0,dt)),lensEye,lensAim,lensState);
      // A dog does something worth seeing: go close for a few seconds. Any touch brings the lens back at once.
      const playing=playActor?.gesture?.phase, opening=!!(wander?.item?.opening&&wander.item.kind==='play');
      closeLens.x=camera.position.x+cx;closeLens.y=camera.position.z+cy;closeLens.z=camera.position.y;
      const owner={x:avatarPosition.x+cx,y:avatarPosition.z+cy};
      // The opening's ball has come back once: the moment after is the one to show.
      if(opening&&!returned)returned=broughtBack(dogs,owner);
      const close=closeShots.tick(Math.max(0,dt),dogs,{owner,lens:closeLens,
        give:opening?returned:null,
        allowed:closeAllowed({auto:!fetchFrame&&!filming&&picked==='auto'&&smartCamera&&!petView&&!cardboard?.isActive()&&!reducedMotion.matches,night:(new Date(Date.now()+8*36e5).getUTCHours()+3)%24<9,steered:hold||steering,
          walking:walking||!!route.length,busyHands:!!playing&&!opening||showingToys||!!host.dataset.dogToys,exercising:exState.active||workout.phase!=='off',
          guiding:guide.isGuiding||leashesEnabled,outing:journey.phase!=='idle',stillOpening:opening&&!returned,scene:life.scene,opening,quiet:quiet.seconds})});
      // Nothing touched for a minute and a dog is up to something: look at her for a moment.
      // Keep the sink and sofa shots. The dog orbit can cross a partition here.
      if(close)dogShots.end();
      const shot=close??dogShots.tick(Math.max(0,dt),dogs,!fetchFrame&&!filming&&smartCamera&&alone&&life.scene!=='tv'&&life.scene!=='wash'&&!HANDS_AT_WORK.includes(life.scene)&&!hold&&!steering&&!walking&&!route.length&&!petView&&
        !exState.active&&!guide.isGuiding&&!leashesEnabled&&!showingToys&&!host.dataset.dogToys);
      if(shot){
        glide.reset();
        lensEye.set(shot.eye.x-cx,shot.eye.z,shot.eye.y-cy);lensAim.set(shot.aim.x-cx,shot.aim.z,shot.aim.y-cy);
      }
      // The page has just been opened: the front of him, the dogs and the tree, until the game ends or a hand is on the view.
      const opens=!fetchFrame&&wander?.item?.opening&&wander.item.kind==='play'&&picked==='auto'&&smartCamera&&!steering&&!hold&&!petView&&!showingToys&&!shot;
      if(opens){
        const first=openingShot(reducedMotion.matches?12:openSeconds+=Math.min(.1,Math.max(0,dt)),openLens);
        glide.reset();targets=undefined;
        lensEye.set(first.eye.x-cx,first.eye.z,first.eye.y-cy);lensAim.set(first.aim.x-cx,first.aim.z,first.aim.y-cy);
      }
      if(closeShown&&!close&&(quiet.seconds<.5||steering||hold||chosen))thirdShown=false;
      closeShown=!!close;
      // Every change of view is eased, the look at a dog and back included.
      const eased=thirdShown&&(!filming||sharedTake)?Math.min(.1,Math.max(0,dt)):9;
      // The guard follows the take too, so the step home is measured from its lens.
      if(filmingFetch){choiceView.reset();leaps.key('auto',lensEye,lensAim,eased,true);}
      else choiceView.glide(returnCut||familyCut?9:eased,leaps.key(chosen?chosen.key:close?'close':shot?'dog':opens?'open':'auto',lensEye,lensAim,eased,steering||hold||cutTo||reducedMotion.matches||returnCut||familyCut),
        lensEye,lensAim,camera.position,shownAim);
      const guardFollow=!fetchFrame&&!filming&&smartCamera&&!shot&&!opens&&!chosen&&!steering&&!hold&&!family.on&&!life.pose&&!exState.active&&
        !showingToys&&!seated&&!petView&&!lensState.cut;
      if(thirdShown&&guardFollow)
        OrbitGeometry.clearFollowEye?.(lensEye,lensAim,camera.position,shownAim,outerWalls,cx,cy,dt);
      const crossing=guardFollow&&OrbitGeometry.crossingDoor?.(lensEye,avatarPosition,followDoors,cx,cy);
      if(crossing){
        followFace.set(avatarPosition.x+10*Math.sin(yaw),165,avatarPosition.z-10*Math.cos(yaw));
        targets=[...(targets||[]),followFace];
      }
      thirdShown=true;
      const steered=orbit.state;
      hint.show(performance.now()<tapNote&&workout.phase!=='off'?'運動中，要停請按「結束」':workout.phase!=='off'||showingToys||!(picked==='auto'||picked==='family')?'':dogsApart(dogs,dt),
        !!(steered.yaw||steered.pitch||steered.panX||steered.panY));
      if(family.on&&!shot&&!opens&&!lensState.cut&&!steering&&!hold)familySubjects?.limit(lensEye,lensAim,camera,shownAim,dt);
      sinceLeap=camera.position.distanceToSquared(lensEye)>3600?0:sinceLeap+dt;
      camera.position.copy(lensEye);
      // He is on his feet and an automatic camera is on him: the top of his head stays in the picture.
      // Only what is drawn is tilted; the cameras go on from their own aim.
      tiltAim.copy(lensAim);
      // For any other view (his own hand on it too) the tilt eases away, without a jerk.
      const onHim=!steering&&!hold&&!chosen&&!shot&&smartCamera&&!opens&&!petView&&!fetchFrame&&!filmingFetch&&!showingToys&&
        !exState.active&&!seated&&(filming||walking||!!route.length||!life.pose);
      if(!onHim||!familySubjects?.crown(crown))crown.copy(lensEye);
      const hand=steering||hold;
      if(hand)keeper.reset();
      keeper.keep(Math.min(.1,Math.max(0,dt)),lensEye,tiltAim,crown,Math.tan(camera.fov*Math.PI/360)/camera.zoom,
        camera.aspect,sinceLeap===0);
      if(!hand&&sinceLeap===0||exState.active||journey.phase!=='idle'||cardboard?.isActive())hv.reset();
      hv.apply(dt,lensEye,lensAim,tiltAim,hand);
      camera.lookAt(tiltAim);
      shownAim.copy(lensAim);
      if(shot)dogAim.set(shot.dog.x-cx,26+(shot.dog.elevation||0),shot.dog.y-cy);
      const veiled=smartCamera&&!exState.active&&(filming||shot||family.on||chosen||!seated&&(!life.pose||lifeLook>.5));
      // A dog or a room is looked at, not him: clear the way to the aim.
      // Another camera takes this picture (window_lean.js): nothing is in the way of ours.
      const activity=life.activity;
      if(activity?.id!==workId||activity?.itemId!==workItem||activity?.fromBrew!==workFromBrew){
        if(activity||!['takein','laundry'].includes(workId)){
          workId=activity?.id;workItem=activity?.itemId;workFromBrew=activity?.fromBrew;
          workSet=activity?workSurfaces(activity):null;
        }
      }
      if(activity)lastWorkAim.copy(lensAim);
      fadePack?.();
      // The finished stack remains in the last shot after the activity ends.
      // Release its furniture only when the lens has moved to another subject.
      if(!activity&&workSet&&lensAim.distanceToSquared(lastWorkAim)>160**2){
        workId=workItem=workFromBrew=workSet=null;
      }
      if(playActor?.ownShot)restoreOcclusion();
      else if(chosen&&chosen.who!=='owner'&&chosen.who!=='family')sightline.update(occlusionMeshes,null,{dt,targets:[lensAim],
        lens:()=>[...lensGuard(),...lensGuard.veil(camera.position,lensAim,Math.tan(camera.fov*Math.PI/360)/camera.zoom,camera.aspect)]});
      else if(shot)sightline.update(occlusionMeshes,null,{dt,targets:[dogAim],lens:()=>[...lensGuard(),
        ...lensGuard.veil(camera.position,dogAim,Math.tan(camera.fov*Math.PI/360)/camera.zoom,camera.aspect)]});
      else sightline.update(occlusionMeshes, avatarPosition, {
        demonstrating:showingToys || exState.active && view!==standard,
        lens:!smartCamera?undefined:exState.active&&view!==standard
          ?()=>[...lensGuard(),...lensGuard.crowding(chest.copy(avatarPosition).setY(90))]
          :veiled?()=>[...lensGuard(),...lensGuard.veil(camera.position,chest.copy(avatarPosition).setY(100),
            Math.tan(camera.fov*Math.PI/360)/camera.zoom,camera.aspect,filming,workSet)]:lensGuard,
        film:filming?{still:!walking&&!route.length&&!steering&&!hold, yaw:filmAt.yaw, head:filmAt.head, broad:lensGuard.veil.broad}:undefined,
        working:!!life.pose,
        linger:filming?.6:!life.pose&&!seated?.4:0, using:workSet,
        body:smartCamera&&!seated&&!exState.active&&(walking||!life.pose),
        dogs:smartCamera&&!exState.active?seenDogs:undefined, whole:lensGuard.whole,
        seated, targets, refresh:crossing,dt:smartCamera?dt:undefined, seatOffset:events.seatOffset(), seatId:resting?life.sitting.itemId:events.seatItemId()
      });
    } else {
      resetFetchCamera(); // First person owns the lens. A later fetch starts a new take.
      glide.reset();operator?.reset();family.reset();
      if(hung){hung=false;syncOccluders(true);}
      choiceView.reset();hint.hide();leaps.reset();keeper.reset();hv.reset();thirdShown=false;
      const selectedDog=events.dogViewEnabled() && dogs.find(d=>d.id===povDogId);
      const pose=selectedDog || (events.dogViewEnabled() && dogs[0]);
      const view=dogCamera(pose,cx,cy);
      if(view){lensDogId=pose.id;camera.position.set(view.x,view.y+(pose.elevation||0),view.z);camera.rotation.set(0,-view.yaw,0,'YXZ');}
      else {
        const eye=leader?passage.eye(point):point;
        camera.position.set(eye.x-cx,cameraY,eye.y-cy);
        const focus=lookAtGuide({...eye,height:cameraY},leader,yaw,pitch,dt);
        if (focus) camera.rotation.set(focus.pitch,-focus.yaw,0,'YXZ');
      }
      if (leader && !view) {
        syncOccluders();
        sightline.update(occlusionMeshes,null,{dt,targets:guideTargets});
      } else restoreOcclusion();
    }
    if (events.avatarEnabled() && avatarState?.tracked === true) {
      const contact = walking && !events.isSeated() ? avatarState.contact : null;
      if (contact && (contact.side === 'left' || contact.side === 'right') && Number.isFinite(contact.x) && Number.isFinite(contact.z)) land({x:contact.x + cx, y:contact.z + cy, yaw:-avatar.root.rotation.y, side:contact.side});
    } else if (steps) {
      for (const step of steps) land(step);
    }
    footprints.update(Math.max(0, dt));
    if (marker?.visible && !reducedMotion.matches) { const pulse = 1 + Math.sin(performance.now() / 180) * .08; marker.scale.setScalar(pulse); }
  }

  function setDisplayAvatar(enabled) { displayAvatar = !!enabled; if (!displayAvatar) { avatar.hide(); return; } loadAvatar(); }
  function updateDisplayAvatar(dt) {
    footprints.update(Math.max(0, dt));
    if (!displayAvatar || active) return;
    const position = playActor?.position || lastAvatarPoint || nav.spawn(); if (!position) return;
    lastAvatarPoint = position;
    const dogs = getDogBrain?.()?.poses ?? (getFurniture?.() || []).filter(item => item.category === 'dog');
    avatar.update({x:position.x-cx,y:160,z:position.y-cy,yaw:position.yaw||0,walking:!!playActor?.walking,play:playActor?.gesture,holdLeash:false,crouched:false,seated:false,seatOffset:0,dogs,cx,cy,visible:true,dt,posed:true});
  }
  return {
    // 「泡咖啡」「洗碗」… start the matching household scene.
    startScene(id,label){
      return command('scene-'+id,'主人 → '+label,t=>{
        if(!active)return t.fail('請先進入室內走動');
        if(events.isSeated()&&!events.isFurnitureSeated())events.toggleTV();
        if(workout.phase!=='off')stopWorkout();
        if(refused(id))return t.fail(whyNot());
        if(journey.phase!=='idle')return t.fail('主人正在外面，回家後再做');
        if(cardboard?.isActive())return t.fail('VR 觀看中，結束後再做家事');
        if(!life.ask(id))return t.fail('主人走不到那裡，請先移開通道上的東西');
        // The dogs' meal stays open until they have eaten; a newer command does not end it by itself.
        if(id!=='feed'||!life.meal)return t.done();
        t.supersede=()=>{};
        t.stop=()=>{meal=null;if(life.meal)life.cancel();};
        meal=t;
        mealWatch();
      });
    },
    // Resume the timetable after an interrupted autonomous approach without creating an owner request.
    resumeAutonomous(){if(active&&!life.active&&!life.requested)life.open();},
    // 「停止」: he puts down what he is doing and stays where he is.
    stopOwner(){toldToStop=true;afterSet.cancel();if(workout.phase!=='off')stopWorkout();life.cancel();cancelMapNavigation();route=[];autoSeat=null;},
    // A job that needs him kneeling (dog_care.js): put down what he holds and get up, then say when he is free.
    getUp(){this.releaseOwner();life.rouse();},
    releaseOwner(){if(workout.phase!=='off')stopWorkout();life.cancel(true);events.manual();cancelMapNavigation();route=[];autoSeat=null;},
    get ownerSettling(){return !active?null:exercise.rising?'運動收操':life.holding?'收好手上的東西':life.pose||life.leaving?'起身':kneeling()?'起身':null;},
    get menuZoom(){return orbit.total;},
    set menuZoom(value){orbit.state.scale=1;orbit.keep(value);},
    resetBeatVolume(){beat?.setVolume?.(45);},
    roomOf(p){return roomAt(p.x,p.y);},
    get currentRoom(){return point&&active?roomAt(point.x,point.y):'全屋';},
    sitAt(item){
      if(!active||!point||!isSeatFurniture(item))return false;
      life.cancel();events.manual();stopWorkout();cancelMapNavigation();route=[];autoSeat=null;
      const seat=seatPose(item,0,0,point);
      if(seat&&Math.hypot(point.x-seat.x,point.y-seat.y)<=72&&(!events.avatarEnabled()||!avatar.root.visible)){
        events.sit(item);
        return true;
      }
      if(approachSeat(item))return true;
      return false;
    },
    chooseExercise(id,{replay=false}={}){
      if(replay&&workout.phase!=='off')stopWorkout();
      if(!active)setActive(true,{avatar:true});
      const ticket=this.runOwnerCommand('workout');
      // Keep the request on this approach. Cancelling replaces the workout object.
      if(workout.phase!=='off')workout.requested=id;
      return ticket;
    },
    runOwnerCommand(kind){
      if(kind==='tv')return watchTV();
      if(kind==='workout'&&workout.phase==='off')return toggleWorkout();
      if(kind==='rest'&&workout.phase!=='off')return toggleWorkout();
      return command('already-'+kind,kind==='tv'?'主人看電視':kind==='rest'?'主人休息':'主人健身',t=>t.done());
    },
    gesture(dx,dy,scale){
      if(!active||cardboard?.isActive())return;
      if(orbitEnabled()){
        // One finger orbits around the owner; two fingers pan and pinch (owner 12/21).
        orbit.pan(dx,dy);
        orbit.zoom(scale);
      }else{
        yaw+=dx*.004;pitch=clamp(pitch-dy*.004,-Math.PI*.42,Math.PI*.42);
        if(scale!==1){
          camera.fov=clamp(camera.fov/scale,38,90);
          camera.updateProjectionMatrix();
        }
      }
    },
    setCalling(on,stroke=null){calling=on;stroking=on?stroke:null;},   // `stroke`: the id of the dog he pets
    setPlayActor(actor){
      if(!actor&&playActor?.gesture?.smoothArms){returningArms=playActor.gesture;armReturn=.5;}
      if(actor){returningArms=null;armReturn=0;}
      playActor=actor;
    },
    // At the window, among the chairs he moved aside: nobody can come to him there.
    get cornered(){const out=nav.exitTrail;return !!(active&&point&&out&&out.slice(0,-1).some(p=>Math.hypot(p.x-point.x,p.y-point.y)<25));},
    get playGesture(){return playActor?.gesture??null;},
    /** A game he began by himself is over at once: the user wants him for something else. */
    dropOwnPlay(){wanderPlay?.drop();},
    get playHand(){return avatar.playHand;},
    get seated(){return !!(active&&(events?.isSeated()||life.sitting));},
    get drawnHeading(){return -avatar.root.rotation.y;},
    /** The game the page opens with: a welcome at the door may break it off. */
    get openingGame(){return !!wander?.item?.opening&&wander.item.kind==='play';},
    get toyReady(){return active&&toyReady&&!!avatar.playHand;},
    setToyPose(gesture,look,face,director){
      if(smartCamera&&director)toyView=director;
      toyFacing=toyReady&&Number.isFinite(face)?face:null;
      toyGesture=toyReady?gesture:null;
      toyLook=toyReady?look:null;
    },
    // Launch view: third person with the household routine already running.
    openLife(){
      if (active || !setActive(true,{cinema:true})) return false;
      events.setAvatarEnabled(true);
      if (!life.active&&!held) life.open();
      const spot=life.settle();
      if(spot){point=spot;yaw=spot.yaw;route=[];}
      else if(wander?.item?.kind==='play'){
        // On the living-room rug, turned to the dogs.
        openSeconds=0;
        point=nav.nearestFree({x:840,y:340});yaw=Math.atan2(790-point.x,point.y-270);route=[];
      }
      return life.active||!!wander?.item;
    },
    cameraBlock,
    /** Keep the picture now on the screen as the fixed view 客廳, 廚房 or 窗邊 (this device only). */
    storeView(id){return active&&thirdShown&&choiceView.store(id,camera.position,shownAim);},
    restoreViews(){choiceView.restorePlaces();},
    followOwner(){
      if (!active || cardboard?.isActive() || journey.phase!=='idle') return false;
      life.cancel();
      if (!events.avatarEnabled()) events.setAvatarEnabled(true);
      orbit.reset();
      avoidance.reset();
      return true;
    },
    /** Both dogs are on the indoor leash (their harness is on). */
    get leashed(){return active&&leashesEnabled;},
    get lensDogId(){return active && events.dogViewEnabled() ? lensDogId : null;},
    /** The dog games, from the command module: {start,busy,stop}. */
    setWanderPlay(play){wanderPlay=play;},
    /** While a plan runs he starts nothing of his own. */
    holdLife(on){held=on;},
    /** `pet()` calls a dog over to be petted and returns its command ticket (null when it cannot). */
    setAfterPet(pet){afterPet=pet;},
    setAfterPlanned(planned){afterPlanned=planned;},
    /** 慢動作, 正常速度, 再看一次 on the set now running: 'slow' | 'normal' | 'repeat'. */
    get workoutProgram(){return workout.phase==='on'?exercise.state.program:null;},
    coachWorkout(value){
      if(workout.phase!=='on'||!exercise.coach?.(value))return false;
      if(['next','prev','skip','repeat'].includes(value))trackingCut=true;
      if(value==='repeat'&&exercise.state.program==='jog')beat?.suspend?.();
      return true;
    },
    get wandering(){return wander?.item?.id??null;},
    replayLife(ms){life.replay(ms);},
    get avatarRoot(){return avatar.root;},
    get seatItemId(){return active?(life.sitting?life.sitting.itemId:events?.seatItemId?.()):null;},
    get displayMoving(){return !!(playActor?.walking||playActor?.gesture);},
    get displayPoint(){return lastAvatarPoint||nav.spawn();},
    // Something appeared where he stands: he steps off it (a seat is meant to hold him).
    unstick(){nav.refresh();if(!point||events.isSeated())return;const p=nav.nearestFree(point);if(p!==point){point={x:p.x,y:p.y};route=[];autoSeat=null;}},
    planPlayWalk(start,goal){nav.refresh();return findMapPath(nav,start,goal,M);},
    // Home from a walk he is at the front door, wherever he stood before it (dog_care.js).
    // Window travel is applied inside update so the normal walking clock sees each step.
    syncOwner(p,exit=null){if(active&&point){externalOwner={...p};nav.exitTrail=exit;}},
    endOwnerSync(){
      externalHeading=null;externalOwner=null;
      ownerTurn={from:-avatar.root.rotation.y,to:yaw};
    },
    placeOwner(p){
      if(!active||!point)return false;
      // A stationary pickup can finish its walk facing away from the dog.
      // Turn from the drawn heading before handing over to the crouch.
      ownerTurn=events.avatarEnabled()&&avatar.root.visible&&Math.hypot(p.x-point.x,p.y-point.y)<1&&Number.isFinite(p.yaw)?
        {from:-avatar.root.rotation.y,to:p.yaw}:null;
      life.cancel();events.manual();route=[];autoSeat=null;point={x:p.x,y:p.y};yaw=p.yaw;return true;
    },
    // A spoken command walks him somewhere first (丟球 needs the living room).
    walkOwner(goal){
      if(!active||!point)return false;
      life.cancel();events.manual();cancelMapNavigation();autoSeat=null;route=[];nav.refresh();
      const path=findMapPath(nav,point,goal,M);
      if(!path?.length)return false;
      route=path;
      // Cancelling the command stops this walk, not one he has started since.
      return ()=>{if(route===path)route=[];};
    },
    // What the dogs need to keep clear of the body and play around it: null when idle, otherwise the move, where he is
    // (plan cm, the same frame as playOwner) and the floor patch the exercise needs along his facing.
    get lightsOut(){
      return dim(life.pose);
    },
    get ownerScene(){return active&&life.active?life.scene:null;},
    get tvIntent(){return active?life.tvIntent:null;},
    get ownerHeading(){return active&&life.active?life.heading:null;},
    get ownerAte(){return life.ate;},
    get stowingRemote(){return active&&life.pose?.remoteReturn!=null;},
    get ownerActivity(){
      // Manual TV uses the same seat and power/companion lifecycle as LIFE.
      // An ordinary furniture seat (even the same sofa) is not a TV request.
      if(active&&point&&!life.active&&events?.isSeated?.()&&!events.isFurnitureSeated?.()){
        const itemId=events.seatItemId?.();
        if(itemId)return {id:'tv',x:point.x,y:point.y,yaw,itemId};
      }
      const g=life.serving;
      // Still walking there with the dishes: the dogs already know where the meal will be.
      if(active&&g)return {id:'feed',serve:true,carry:{x:point.x,y:point.y},t:g.from,weight:1,x:g.end.x,y:g.end.y,yaw:g.yaw,itemId:g.itemId};
      const a=life.activity,p=a?.seat||point;
      // Where the dishes will go, from the moment he takes them up: the dogs go ahead.
      if(a?.id==='bowls'&&life.pose?.t>=35.2)a.to??=station('feed',getFurniture(),nav,a.end,{fromKitchen:true});
      return active&&a?{to:a.to&&{...a.to.end,yaw:a.to.yaw},serve:!!a.fromKitchen,id:a.id,t:life.pose?.t||0,weight:life.pose?.weight??0,x:p.x,y:p.y,yaw,itemId:a.itemId,alone:a.alone,afoot:!a.seat&&!['bowls','feed'].includes(a.id)}:null;
    },
    get workoutState(){return active&&point&&lastWorkoutMove?{active:true,move:lastWorkoutMove,x:point.x,y:point.y,yaw,space:reachSpace(exercise.routine)}:null;},
    // `turning`: still stepping round to the way he throws.
    get playOwner(){return active&&point?{x:point.x,y:point.y,yaw,turning:petYaw!==null&&!Number.isFinite(playActor?.gesture?.face)}:null;},
    // Where he is walking to, for the dogs to keep out of; the live queue, never a copy.
    get walkPath(){return active&&route.length&&!autoNavigate?.guide?route:null;},
    get playBlocked(){return active&&(life.active||guide.isGuiding||!!autoNavigate||!!route.length||cardboard?.isActive());},
    resumeWorldEntry() { enteringWorld = false; worldEntry.disabled = false; }, get active() { return active; }, setActive, update, refresh:() => nav.refresh(), restoreOcclusion, setDisplayAvatar, setCardboard(module) { cardboard = module; cardboard?.refresh(); }, get displayAvatar() { return displayAvatar; }};
}
