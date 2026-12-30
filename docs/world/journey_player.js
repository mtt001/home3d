import {followFocus,sectionFocus,fadeObstruction,keepWhole} from './walk_fade.js';
import * as walkSurface from './walk_surface.js';
import * as steps from './journey_stairs.js';
import {fetchJson} from './fetch_retry.js';
import {dogAttention,nearbyDogWalker} from './journey_behavior.js';
import {installJourneyTouch} from './journey_touch.js';
import {createJourneyZoom,keepZoomInFlat,ZOOM_DEFAULTS} from './journey_zoom.js';
import {createJourney} from './journey.js';
import {CORE,CORE_WAYPOINTS} from '../building_core.js';
import {prepareJourneyRoutes,createJourneyGround,journeyCoordinates,withSidewalkPath} from './journey_route.js';
import * as journeyView from './journey_view.js';
import {journeyCamera,createCrossingBlend,inJourneyCabin,frameEntryParty,setLiftDoors,pullFromSolids} from './journey_view.js';
import {CORE_HIDDEN_LAYERS,inUpperCore} from './journey_cull.js';
import {createJourneyOcclusion} from './journey_occlusion.js';
import {captureJourneyFog} from './journey_environment.js';
import {createJourneyHistory,formatJourneyDuration} from './journey_history.js';
import {createJourneyTransition,createOverheadHold,createClipAim,createAimTurn} from './journey_transition.js';
import {onGroundFloor,outdoorAmount,createSeamFade,createSeamSmoother,preloadPhase,preloadOutdoor} from './journey_seam.js';
import {entryDoorAmount,entryDoorIntervals,entryParty} from './journey_entry.js';
import {journeyLiftState,liftSectionView,liftSectionDrag,liftOwnerPose,SECTION_CUT_Z} from './journey_lift.js';
import {createJourneyStreetView} from './journey_streetview.js';
import {createJourneyMap} from './journey_map.js';
import {createJourneyShadows} from './journey_shadows.js';
import {createContactShadows} from './journey_contact_shadows.js';
import {routeCrossings} from './journey_crossings.js';
import {createJourneySignals} from './journey_signals.js';
import {createUmbrella} from './journey_umbrella.js';
import {createRainTrip} from './journey_rain_trip.js';
import {createJourneyTransport} from './journey_transport.js';
import {leaveParty,leaveDoor,departureEnd,shoesOn} from './journey_leave.js';
import {createLeaveActs,createLeaveLens,leaveView} from './journey_leave_act.js';
import {createJourneyLighting} from './journey_lighting.js';
import {createJourneyAudio} from './journey_audio.js';
import {DUSK} from './layers/dusk.js';
import {readJourneyPreferences,writeJourneyPreferences,routeFromQuery,journeyHelpSeen,markJourneyHelpSeen} from './journey_preferences.js';
import {HUD_HTML,HUD_CSS,formatReadout,setText,walkedMetres,renderTicks,createJourneyHelp} from './journey_hud.js';
import {createQualityGuard} from './journey_quality.js';
import {load} from '../adaptive_load.js';
import {planLandmarks,createLandmarkHints} from './journey_landmarks.js';
import {walkControl,createWalkControl} from './journey_control.js';
import {createPalms} from './journey_hands.js';
import {createPickup,pullAhead,dogsSit,HEAD_HEIGHT} from './journey_moments.js';
import {createLeadView,leadClearance} from './journey_lead_view.js';
import {createOutdoorCameraGuard} from './journey_outdoor_camera.js';
import {createBuildingSight} from './journey_building_sight.js';
import {createKerb} from './journey_kerb.js';
import {isLeashBlocker,createJourneyAvoid,obstaclesNearPath,createAvoidDebug,dogGroundPose,dogSqueeze,singleFileSpot,createWalkPlanner,whenIdleAndReady,stairsIndex} from './journey_avoid.js';
import {createIndoorDogs,clampTowerCamera,liftLobbyCamera,roundOwner} from './journey_indoor.js';
import {fitPartyToAspect,settleView,createFoyerGlide,glideFoyerCamera,inFoyer} from './journey_aspect.js';
import {stairSectionView,STAIR_TRAIL,stairCutNear,stairCameraPoint,lobbyReturnPoint,frameStairParty,createHeadingSmoother} from './journey_stairs.js';
import {createStairSteps} from './journey_stair_steps.js';
import {createGaitFeed} from './journey_gait.js';
import {createDisplayAvatarGuard} from './journey_owner_guard.js';
import * as continuity from './journey_continuity.js';
import * as solids from './journey_colliders.js';
import {activeColliders,officeGateAmount,lobbyDoorTarget,leafTooClose,leafOpacity} from './journey_colliders.js';
import {createDogRing,DOG_RING_HEIGHT,ringNormal,markerScale,beamOpacity,pixelCm,createOwnerBeam,createViewHeight} from './journey_rings.js';
import {createCoreNav} from '../world_core_nav.js';
import {resolveCore} from '../building_core.js';
import {createAvatar} from '../avatar_rig.js';
import {journeyOutfit} from '../outfit_choice.js';
import {makeDogRig} from '../dog_rig.js';
import {leashTurn,leashClipWeight} from './journey_leash_turn.js';
import {createWorldLeashes,worldDogTip,createLimbCapsules,facingOf} from '../avatar_leashes.js';
const OWNER_TURN=5,DOG_TURN=6;   // rad/s: the fastest either turns round on the spot
const DOG_TROT=220;              // cm/s: the fastest a dog goes on the street
const DOG_HALF_CM=24,SOLE_CM=8;  // a dog's eased floor reaches less far than his; half a sole
const smoothRamp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function installJourney({THREE:T,scene,camera,controls,world,model,cx,cy,core,entry,homePerformance,interiorView=()=>null,officeGate=()=>{},labels=[],getHomeDogs=()=>[],renderer,sun,daylight,setShadowsEnabled,leaveIndoors=()=>null}){
  const shadows=createJourneyShadows({THREE:T,scene,renderer,sun,setShadowsEnabled,
    isIPad:new URLSearchParams(location.search).get('device')==='ipad13'||
      /iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)});
  const bar=document.createElement('div');
  bar.className='journey-bar';
  bar.innerHTML='<label>路線<select aria-label="散步路線"></select></label><label>下樓<select aria-label="下樓方式"><option value="lift">電梯</option><option value="stairs">樓梯</option></select></label><button>出發</button>';
  document.querySelector('.hikeBar').after(bar);
  const [routes,access]=bar.querySelectorAll('select'),start=bar.querySelector('button');
  const history=createJourneyHistory();
  const historyPanel=document.createElement('details');
  historyPanel.className='journey-history';
  historyPanel.innerHTML='<summary style="cursor:pointer;min-height:44px;display:list-item;align-content:center">散步紀錄</summary><ol></ol><p></p><button style="min-height:44px">清除紀錄</button>';
  bar.after(historyPanel);
  function renderHistory(){
    const list=historyPanel.querySelector('ol'),records=history.list();
    list.replaceChildren();
    for(const record of records){
      const item=document.createElement('li');
      item.textContent=new Date(record.date).toLocaleString('zh-TW')+'・'+record.route+'・'+
        (record.access==='lift'?'電梯':'樓梯')+'・'+(record.metres/1000).toFixed(2)+' 公里・'+formatJourneyDuration(record.seconds);
      list.append(item);
    }
    historyPanel.querySelector('p').textContent=records.length?'':'尚無散步紀錄';
    historyPanel.querySelector('button').disabled=!records.length;
  }
  historyPanel.querySelector('button').onclick=()=>{history.clear();renderHistory();};
  renderHistory();
  let recorded=false;
  const loadNotice=document.createElement('p');loadNotice.setAttribute('role','alert');
  loadNotice.hidden=true;bar.after(loadNotice);
  const loading=document.createElement('div');
  loading.hidden=true;loading.setAttribute('role','dialog');loading.setAttribute('aria-label','載入大環境');
  loading.className='journey-loading';
  loading.innerHTML='<p aria-live="polite">大環境載入中 0%</p><progress max="100" value="0"></progress><button>取消</button>';
  document.body.append(loading);
  let loadController=null,tileLease=null;
  loading.querySelector('button').onclick=()=>loadController?.abort();
  function waitForLoad(promise,signal){
    return new Promise((resolve,reject)=>{
      const abort=()=>reject(new DOMException('Aborted','AbortError'));
      if(signal.aborted){abort();return;}
      signal.addEventListener('abort',abort,{once:true});
      promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
    });
  }
  const hud=document.createElement('div');
  hud.className='journey-hud';
  hud.hidden=true;
  hud.innerHTML=HUD_HTML;
  document.body.append(hud);
  const returnButton=document.createElement('button');
  returnButton.hidden=true;
  const curtain=document.createElement('div');
  curtain.setAttribute('aria-hidden','true');
  curtain.style.cssText='position:fixed;inset:0;background:#101b22;z-index:44;pointer-events:none;opacity:0';
  curtain.hidden=true;document.body.append(curtain);
  const displayAvatar=createDisplayAvatarGuard(()=>document.getElementById('showAvatar'));
  let transition=null,seekView=false;
  const qualityBadge=hud.querySelector('[data-quality]'),qualityNote=hud.querySelector('.journey-note');
  qualityBadge.onclick=()=>{qualityNote.hidden=!qualityNote.hidden;qualityBadge.setAttribute('aria-expanded',String(!qualityNote.hidden));};
  const style=document.createElement('style');
  style.textContent=`
    .journey-active .quick-start{display:none!important}
    ${HUD_CSS}
    body.journey-active{overflow:hidden}
    .journey-active #stage{position:fixed!important;inset:0;grid-column:auto;grid-row:auto;
      width:100%!important;height:100%!important;min-height:0!important;border:0!important;
      border-radius:0!important;z-index:40;background:#c8d7e4}
    .journey-active #view3d{width:100%!important;height:100%!important}
    .journey-active #stage .tools,.journey-active #stage .pad,
    .journey-active #stage .seltools,.journey-active #bfpv,
    .journey-active #showAvatarControl,.journey-active #stage #layoutGuard,
    .journey-active #stage .home-dock,.journey-active #stage .restore-ui{display:none!important}
    @media(max-width:600px){
      .journey-map{width:120px!important;right:max(8px,env(safe-area-inset-right))!important;
        top:max(8px,env(safe-area-inset-top))!important;padding:4px!important}
    }
  `;
  document.head.append(style);
  const pause=hud.querySelector('[data-play]'),stop=hud.querySelector('[data-stop]'),sound=hud.querySelector('[data-sound]');
  const transport=createJourneyTransport(document,{back:returnButton,pause,end:stop});
  // 略過 the departure; having skipped once (or asking for a walk twice) the next ones are short (journey_leave.js).
  const SKIPPED='home3d.journey.leaveSkipped';
  let leaveActs=null,journeyGear=null,gearApi=null,poseGuard=null,settle=null,hurry=false,headFit=null;
  const leaveLens=createLeaveLens();
  const skipLeave=document.createElement('button');
  skipLeave.type='button';skipLeave.textContent='略過 ▸▸';skipLeave.className='journey-skip';skipLeave.hidden=true;
  skipLeave.style.cssText='position:fixed;right:max(14px,env(safe-area-inset-right));bottom:190px;z-index:46;min-height:52px;min-width:44px;padding:0 22px;border-radius:26px;border:1px solid #fff9;background:#fffdf5f7;color:#193f38;box-shadow:0 4px 22px #16271635;font:600 18px system-ui,"PingFang TC",sans-serif;touch-action:manipulation';
  document.body.append(skipLeave);
  function skipDeparture(){
    if(!active||!journey||journey.sample().returning||journey.sample().time>=departureEnd(journey.segments))return;
    try{localStorage.setItem(SKIPPED,'1');}catch{}
    journey.seek(departureEnd(journey.segments));seekView=true;skipLeave.hidden=true;
  }
  skipLeave.onclick=skipDeparture;
  const leaveBrief=()=>{try{return hurry||localStorage.getItem(SKIPPED)==='1';}catch{return hurry;}};
  const [speed,mode]=hud.querySelectorAll('select'),slider=hud.querySelector('input'),label=hud.querySelector('.journey-stage'),readout=hud.querySelector('.journey-readout'),ticks=hud.querySelector('.journey-ticks');
  const audio=createJourneyAudio();
  let preferences=readJourneyPreferences();
  const remember=patch=>{preferences=writeJourneyPreferences({...preferences,...patch});};
  const hint=document.createElement('div');
  hint.setAttribute('role','status');hint.setAttribute('aria-live','polite');hint.hidden=true;
  hint.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:46;background:#173c32e8;color:white;padding:9px 16px;border-radius:12px;pointer-events:none;text-align:center';
  document.body.append(hint);
  let landmarks=null;
  function soundState(on,persist=true){
    sound.setAttribute('aria-pressed',String(on));sound.setAttribute('aria-label',on?'關閉聲音':'開啟聲音');
    sound.textContent=on?'🔊':'🔈';
    if(persist)remember({sound:on});
  }
  sound.onclick=async()=>soundState(await audio.toggle());
  const complete=document.createElement('div');
  complete.setAttribute('role','dialog');complete.setAttribute('aria-label','散步完成');
  complete.className='journey-complete';
  complete.hidden=true;
  complete.innerHTML='<h2 style="margin:0 0 8px">散步完成</h2><p></p><button>再走一次</button> <button>返回主畫面</button>';
  document.body.append(complete);
  const [again,home]=complete.querySelectorAll('button');
  const markers=new T.Group();scene.add(markers);
  // The owner's ring (wide view only) and the dogs' rings in the Sidekick colours (journey_rings.js; follow and wide views).
  const ownerRing=new T.Mesh(new T.RingGeometry(27,35,32),
    new T.MeshBasicMaterial({color:0xffdf68,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.9}));
  ownerRing.rotation.x=-Math.PI/2;ownerRing.renderOrder=100;markers.add(ownerRing);
  const ringUp=new T.Vector3(),ringAxis=new T.Vector3(),clipContact=new T.Vector3(0,.18,0);
  const dogRings=[0,1].map(i=>{const r=createDogRing(T,i);markers.add(r.group);return r.group;});
  const ownerBeam=createOwnerBeam(T);markers.add(ownerBeam.group);
  const viewHeight=createViewHeight(renderer.domElement);
  markers.visible=false;
  const map=createJourneyMap({model,cx,cy,onSeek:point=>{
    const time=journey?.outdoorTime(point);
    if(time===null||time===undefined)return;
    journey.seek(time);seekView=true;
    slider.value=String(1000*time/journey.total);
  }});
  const stage=document.getElementById('stage');
  let stageHome=null;
  const timeOfDay=hud.querySelector('select[aria-label="時段"]');
  const weather=document.getElementById('weatherRain');
  let umbrella;
  const rainTrip=createRainTrip();
  access.value=preferences.access;speed.value=preferences.speed;mode.value=preferences.camera;timeOfDay.value=preferences.time;
  routes.onchange=()=>remember({route:routes.value});
  access.onchange=()=>remember({access:access.value});
  const foyerGlide=createFoyerGlide();let foyerSegment=-1,foyerTime=0;
  let contact=null,onStairsAt=null,heel=0,outdoorGuard=null,guardSegment=-1,squeeze=[0,0],groundAt=null,kerbOf=null,kerbCoords=null,stayIn=null,indoor=null,avoid=null,avoidDebug=null,avoidList=null,avoidStats={frames:0,total:0,max:0,props:0},data,sourceWorld,signals,lighting,journey,party,avatar,rigs,leashes,limbs=null,readPalms=null,pickup=null,active=false,starting=false,previous=null,transform,route,labelVisibility,originalFov,baseNear=10,baseFar=30000,stairSoft=false,dogVisibility,homeDogs=[],shaftVisible=true;
  const worldEnabled=()=>document.getElementById('benv').getAttribute('aria-pressed')==='true';
  let savedShadows=null,interior=null,floor4=null,parkedFloor=0,departureFloor=0;
  const occlusion=createJourneyOcclusion(T);
  const rope={amounts:[],taut:[]},ropeBody={x:0,z:0};
  // Inside the upper-floor lift core (4F lobby, cabin) no window shows the ground: skip the 1F site and
  // ground-level street detail there. Skyline layers (terrain, buildings, trees, roads, sky) stay.
  let coreCull=false,site=null,siteVisible=true;
  function setCoreCull(on){
    if(coreCull===on)return;
    coreCull=on;world.world?.setHiddenLayers(on?CORE_HIDDEN_LAYERS:[]);
    site??=scene.getObjectByName('Site · shared plan coordinates')??null;
    if(site){if(on){siteVisible=site.visible;site.visible=false;}else site.visible=siteVisible;}
  }
  function setFloor4(on){
    if(floor4===on)return;
    floor4=on;interior?.setFloor4(on);
    if(world.world)world.world.context.journeyInterior=on;
  }
  const quality=createQualityGuard(()=>{
    shadows.stop();savedShadows=renderer.shadowMap.enabled;setShadowsEnabled(false);
    world.world?.setReduced(true);qualityBadge.hidden=false;qualityNote.hidden=true;
  });
  function resetQuality(){
    quality.reset();qualityBadge.hidden=true;qualityNote.hidden=true;qualityBadge.setAttribute('aria-expanded','false');world.world?.setReduced(false);
    if(savedShadows!==null){setShadowsEnabled(savedShadows);savedShadows=null;}
  }
  let routesLoading=null,whenEnded=null;
  start.disabled=true;
  function loadRoutes(){
    if(routesLoading)return routesLoading;
    routesLoading=fetchJson('./walk3d/world.json').then(w=>{
    sourceWorld=w;
    world.setMobilitySignals(w.details?.points??[]);
    // The names are not waited for: they are not needed until the party is outdoors.
    void planLandmarks(w,new URL('./walk3d/world.json',location.href).href)
      .then(sites=>{landmarks=createLandmarkHints(sites);}).catch(console.error);
    // Only names are needed until departure. The world already repairs the routes.
    data=w.routes;
    data.forEach((r,i)=>routes.add(new Option(r.name.replace(/^路徑/,'路線'),String(i))));
    routes.value=routeFromQuery(new URLSearchParams(location.search))??preferences.route;
    start.disabled=false;
  }).catch(()=>{start.disabled=true;routesLoading=null;});
    return routesLoading;
  }
  document.getElementById('hikeToggle').addEventListener('click',loadRoutes);
  // This file arrives after the first picture: the panel may already have been opened.
  if(document.getElementById('hikePanel')?.hidden===false)loadRoutes();
  const zoom=createJourneyZoom();
  const reducedView=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let leadView=null;
  const touch=installJourneyTouch(document.getElementById('view3d'),()=>active,()=>togglePlayback(),f=>zoom.by(f),()=>mode.value==='follow'&&journey?.sample().type==='outdoor-route'?leadView?.take():0);
  zoom.installWheel(document.getElementById('view3d'),()=>active);
  hud.querySelector('[data-orbit-reset]').onclick=()=>{touch.resetOrbit();zoom.reset();leadView?.release();};
  // 操作說明: pauses the walk while open and resumes it on close.
  let helpPaused=false,firstHelp=false;
  const streetView=createJourneyStreetView({playing:()=>!!journey?.playing,toggle:togglePlayback});
  const help=createJourneyHelp(document,{onOpen:()=>{helpPaused=!!journey?.playing&&!firstHelp;if(helpPaused)togglePlayback();},
    onClose:()=>{if(helpPaused&&active&&!journey?.playing)togglePlayback();helpPaused=false;firstHelp=false;}});
  hud.querySelector('[data-help]').onclick=()=>help.toggle();
  for(const b of hud.querySelectorAll('[data-zoom]'))b.onclick=()=>zoom.by(b.dataset.zoom==='in'?1/1.25:1.25,mode.value);
  function stopJourney(){
    // Finished walks only: coming home starts the care scene (dog_care.js).
    const cameHome=active&&!!journey?.sample?.().finished&&journey.departed,wet=rainTrip.wet;
    touch.disable();leadView=null;
    active=false;help.close();hurry=false;skipLeave.hidden=true;leaveActs?.hide();leaveLens.reset();streetView.stop();displayAvatar.restore();if(world.world)world.world.context.journeyActive=false;hud.hidden=true;transport.show(false);returnButton.hidden=true;complete.hidden=true;curtain.hidden=true;transition=null;markers.visible=false;map.show(false);shadows.reset();
    resetQuality();
    followFocus(null);occlusion.reset();setFloor4(false);setCoreCull(false);homePerformance.setJourney('indoor');
    interior?.restore();interior=null;floor4=null;
    homePerformance.setJourney(null);
    tileLease?.release();tileLease=null;
    audio.dispose();soundState(false,false);
    landmarks?.reset();hint.hidden=true;hint.textContent='';
    if(world.world?.context.mobility){world.world.context.mobility.people=[];world.world.context.mobility.crossing=null;world.world.context.mobility.owner=null;}
    signals?.dispose();signals=null;
    lighting?.dispose();lighting=null;
    contact?.dispose();contact=null;
    avoidDebug?.dispose();avoidDebug=null;avoid=null;indoor=null;
    document.body.classList.remove('journey-active');
    // Restore the indoor rail before the first frame after a stop or return.
    globalThis.dispatchEvent?.(new Event('home3d:walk-stopped'));
    if(stageHome){stageHome.replaceWith(stage);stageHome=null;}
    dispatchEvent(new Event('resize'));
    labels.forEach((s,i)=>{s.visible=labelVisibility?.[i]??s.visible;});
    homeDogs.forEach((s,i)=>{s.visible=dogVisibility?.[i]??s.visible;});
    if(party)party.visible=false;
    journeyGear?.home();
    umbrella?.update(null,false);rainTrip.reset();
    leashes?.hide();entry?.(0);core?.userData.setLobbyOpen(1);core?.userData.setLiftState({height:CORE.floorHeights[parkedFloor],floor:parkedFloor,open:0,moving:false});core?.userData.setDusk?.(0);
    officeGate(0);
    core?.userData.setShaftVisible(true);shaftVisible=true;
    if(previous){
      if(worldEnabled()!==previous.worldEnabled)world.setEnabled(previous.worldEnabled);
      previous.restoreFog();
      camera.position.copy(previous.p);controls.target.copy(previous.t);
      camera.fov=previous.fov;camera.zoom=previous.zoom;camera.near=baseNear;camera.far=baseFar;clearDoor(false);camera.updateProjectionMatrix();
      controls.enabled=previous.controlsEnabled;controls.update();previous=null;
    }
    // Last, on top of the restored view: whoever started this walk may take the page somewhere else.
    const ended=whenEnded;whenEnded=null;ended?.();
    if(cameHome)globalThis.dispatchEvent?.(new CustomEvent('home3d:walk-end',{detail:{finished:true,wet}}));
  }
  // The departure's synchronous steps each get their own task, so none of them adds up to a visible stall.
  const nextTask=()=>new Promise(resolve=>setTimeout(resolve));
  // Plan the obstacles and pavement routes before anyone asks to walk (the worker does the work). The route file is read
  // here on its own: loadRoutes also indexes landmarks, a long task (75 ms in node) that stays where it was.
  const walkPlanner=createWalkPlanner();
  if(globalThis.Worker)whenIdleAndReady(()=>!!world.world?.context.laneRouteSegments,
    ()=>fetchJson('./walk3d/world.json').then(source=>walkPlanner.ahead(source,world.world.context)).catch(()=>{}));
  // The walker, the dogs and their leads, one per task: built while the page is idle so the walk command does not.
  let partyBuild=null;
  function buildParty(){
    return partyBuild??=(async()=>{
      party=new T.Group();party.visible=false;scene.add(party);umbrella=createUmbrella?.(T,party);
      pickup=createPickup(T,party);
      avatar=createAvatar({THREE:T,scene:party,M:model});
      avatar.setGear?.({cap:true});   // his white cap goes out with him (owner 12/22)
      rigs=[];
      for(const id of ['狗-1','狗-2']){
        await nextTask();
        const item=model.furniture?.find(x=>x.id===id)??{id};
        const rig=makeDogRig(T,item);party.add(rig.root);rigs.push(rig);
      }
      await nextTask();
      leashes=createWorldLeashes({THREE:T,scene:party});
      leaveActs=createLeaveActs({T,scene,party,cx,cy});leaveActs.prepare?.();
      void avatar.load().then(async()=>{
        keepWhole(party);
        const gear=await import('./journey_gear.js');
        gearApi=gear;
        journeyGear??=gear.createJourneyGear({T,party:scene,avatar,cx,cy});
        if(!active&&!starting)journeyGear.home();
      }).catch(console.error);
    })().catch(error=>{partyBuild=null;throw error;});
  }
  // Routes and walker ahead of the first ask: together they held the tap for hundreds of milliseconds.
  whenIdleAndReady(()=>globalThis.document?.readyState==='complete',()=>void loadRoutes().then(buildParty).catch(console.error));
  start.onclick=async()=>{
    if(!data||starting||active)return;
    starting=true;
    // From the tap until the walk is up (journey-active) or has failed: nothing indoors may start.
    const mark=globalThis.document?.body?.classList;mark?.add?.('journey-starting');
    // The indoor view covers the whole screen, the walk's own buttons too: leave it first, and go back
    // when this walk ends or cannot start. (A spoken or tapped 開始散步 has already left it.)
    const back=leaveIndoors();
    try{await depart();}
    finally{
      starting=false;mark?.remove?.('journey-starting');
      if(back){if(active)whenEnded=back;else back();}
    }
  };
  async function depart(){
    remember({route:routes.value,access:access.value});
    // Request audio during the 出發 gesture, before asynchronous loading.
    const soundStart=preferences.sound?audio.toggle():Promise.resolve(false);
    const snapshot={p:camera.position.clone(),t:controls.target.clone(),fov:camera.fov,
      zoom:camera.zoom,controlsEnabled:controls.enabled,worldEnabled:worldEnabled(),restoreFog:captureJourneyFog(scene)};
    loadController=new AbortController();const {signal}=loadController;
    loading.hidden=false;loadNotice.hidden=true;start.disabled=true;
    const progress=(done,total)=>{
      const pct=total?Math.round(done/total*100):100;
      loading.querySelector('p').textContent='大環境載入中 '+pct+'%';
      loading.querySelector('progress').value=pct;
    };
    progress(0,1);
    try{
      // Load the walker alongside the route. Don't start the clip with empty hands.
      await buildParty();
      const [{createJourneyPoseGuard,settleScrub},gear]=await Promise.all([
        import('./journey_pose_guard.js'),import('./journey_gear.js')]);
      gearApi=gear;settle=settleScrub;
      journeyGear??=gear.createJourneyGear({T,party:scene,avatar,cx,cy});
      const ready=avatar.load().then(()=>{
        poseGuard??=createJourneyPoseGuard(T,avatar.root);poseGuard.reset();
      }).catch(console.error);
      await waitForLoad(world.setEnabled(true),signal);
      if(!world.world)throw Error('World unavailable');
      tileLease=await world.preloadJourney({signal,onProgress:progress});
      // Obstacles and pavement routes, planned beside the avatar download, off the main thread (every stream tile is loaded by now).
      let walkPlanned=null;
      if(!avoidList){
        const {context}=world.world;
        context.laneRouteSegments??=(await import('./layers/lanes.js')).routeSegments(context);
        walkPlanned=walkPlanner.now(sourceWorld,context);
        walkPlanned.catch(()=>{});
      }
      // Bound the wait on a slow or unavailable asset host.
      let timer;
      try{await waitForLoad(Promise.race([ready,new Promise(resolve=>{timer=setTimeout(resolve,3000);})]),signal);}
      finally{clearTimeout(timer);if(signal.aborted){tileLease.release();tileLease=null;}}
      if(signal.aborted){throw new DOMException('Aborted','AbortError');}
      try{
        if(walkPlanned){
          const plan=await waitForLoad(walkPlanned,signal);
          avoidList=plan.props;world.world.context.journeyRoutes=plan.routes;
        }
      }catch(error){
        if(signal.aborted){tileLease.release();tileLease=null;throw error;}
        console.error('Obstacle index unavailable',error);
      }
    }catch(error){
      await soundStart;audio.dispose();soundState(false,false);
      if(!snapshot.worldEnabled)await world.setEnabled(false);
      if(!signal.aborted){
        loadNotice.textContent='大環境載入失敗，請再試一次。';loadNotice.hidden=false;
      }else document.getElementById('hikeClose')?.click(); // called off: the route map must not stay over the room
      return;
    }finally{
      loading.hidden=true;start.disabled=false;loadController=null;
    }
    soundState(await soundStart,false);
    await nextTask();
    const w=world.world;if(!w)return;
    const tr=w.context.transform;transform=tr;
    const routeIndex=Number(routes.value);
    route=withSidewalkPath(data[routeIndex],routeIndex,w.context);
    if(!route.path3d)route=prepareJourneyRoutes(sourceWorld)[routeIndex];
    await nextTask();
    const coords=journeyCoordinates(tr,cx,cy),ground=createJourneyGround(w.context.data,w.context.ground);groundAt=ground;onStairsAt=stairsIndex(w.context.data.roads);
    {const [a,,b]=tr.sceneToWorld(0-cx,0,0-cy,cx,cy);footing.x=a;footing.z=b;footing.up=tr.worldToScene(0,0,0,cx,cy)[1];}
    const attractions=[...(sourceWorld.details?.points??[]).filter(p=>p.class==='natural=tree'),
      ...(sourceWorld.details?.derived??[]).filter(p=>p.class==='street_lamp')]
      .map(p=>coords.toScene(p.p[0],ground(...p.p),p.p[1]));
    journey=createJourney({route,access:access.value,crossings:routeCrossings(route,sourceWorld),
      ...coords,ground,attractions,steps:onStairsAt,leave:{gear:true,brief:leaveBrief()}});
    hurry=false;
    // The party never leaves the pavement (crossings excepted): one guard per walked path.
    {const kerb=createKerb(sourceWorld),guards=new WeakMap();
      kerbCoords=coords;
      kerbOf=segment=>{let guard=guards.get(segment);
        if(!guard)guards.set(segment,guard=kerb.along(segment.points.map(p=>{const q=coords.toWorld(...p);return [q[0],q[2]];}),
          segment.lengths.map(d=>d/100)));
        return guard;};
      // A walker's scene place [x, y, z] moved in from the road; true when it had to move.
      stayIn=(point,s,dog)=>{
        const at=s.legDistance/100,[wx,,wz]=coords.toWorld(point[0],point[1],point[2]);
        const to=kerbOf(journey.segments[s.segment]).keep(wx,wz,at,!!s.crossing?.waiting&&!s.crossing.green,dog);
        if(to[0]===wx&&to[1]===wz)return false;
        const q=coords.toScene(to[0],0,to[1]);point[0]=q[0];point[2]=q[2];return true;
      };}
    await nextTask();
    // Static street, tree and park props near this route feed the obstacle index.
    try{
      if(!avoidList)throw Error('No obstacle list');
      const near=obstaclesNearPath(avoidList,route.p,10);
      avoid=createJourneyAvoid(near);avoidStats={frames:0,total:0,max:0,props:near.length};
      globalThis.__journeyAvoid=avoidStats;
      if(new URLSearchParams(location.search).get('journeyDebug')==='1'){
        avoidDebug?.dispose();
        avoidDebug=createAvoidDebug(T,scene,near.map(o=>({...o,y:ground(o.x,o.z)})),coords.toScene,cx,cy);
      }
    }catch(error){console.error('Obstacle index unavailable',error);avoid=null;}
    const sight=createBuildingSight(sourceWorld.buildings,ground);
    const metres=([x,y,z])=>tr.sceneToWorld(x-cx,y,z-cy,cx,cy);
    leadView=createLeadView(leadClearance(avoid?.index,metres,sight,ground,w.context));
    outdoorGuard=createOutdoorCameraGuard({
      blocked:(head,cam)=>sight(metres(head),metres(cam)),
      nearFacade:(sx,sz)=>{
        const [x,,z]=tr.sceneToWorld(sx-cx,0,sz-cy,cx,cy);
        return w.context.buildingDistance?.(x,z)?.d<1.65;
      },
      clearance:(sx,sz)=>{
        const [x,,z]=tr.sceneToWorld(sx-cx,0,sz-cy,cx,cy);
        let lift=0,side=0;
        avoid?.index.each(x,z,3.5,o=>{
          if(o.kind==='lane_mirror'||o.kind==='derived:street_lamp'){
            lift=Math.max(lift,250*Math.min(1,(3.5-Math.hypot(x-o.x,z-o.z))/1.8));
          }
        });
        for(const o of w.context.mirrorPosts??[]){
          const distance=Math.hypot(x-o.x,z-o.z);
          const weight=Math.max(0,Math.min(1,(4-distance)/2));
          lift=Math.max(lift,210*weight);
          side=Math.max(side,185*weight);
        }
        for(const c of w.context.parkedBays??[]){
          const dx=x-c.x,dz=z-c.z;
          const along=Math.max(0,Math.abs(dx*c.tx+dz*c.tz)-2.2);
          const across=Math.max(0,Math.abs(dx*c.tz-dz*c.tx)-.86);
          const weight=Math.max(0,Math.min(1,(3.8-Math.hypot(along,across))/2.5));
          lift=Math.max(lift,165*weight);
          side=Math.max(side,155*weight);
        }
        // Both the parked row and the uphill mirrors are on the north kerb.
        return {lift,side};
      },
      groundY:(sx,sz)=>{const [wx,,wz]=tr.sceneToWorld(sx-cx,0,sz-cy,cx,cy);return tr.worldToScene(wx,ground(wx,wz),wz,cx,cy)[1];},
      poles:{each:(sx,sz,reach,visit)=>{
        if(!avoid)return;
        const [wx,,wz]=tr.sceneToWorld(sx-cx,0,sz-cy,cx,cy);
        avoid.index.each(wx,wz,reach/100,o=>{
          if(!isLeashBlocker(o))return;
          const [a,,c]=tr.worldToScene(o.x,0,o.z,cx,cy);visit({x:a+cx,z:c+cy,r:o.r*100});
        });
      }}});guardSegment=-1;
    try{indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan,blockers:dogBlockers});}
    catch(error){console.error('Indoor navigation unavailable',error);indoor=createIndoorDogs({blockers:dogBlockers});}
    await nextTask();
    signals=createJourneySignals({THREE:T,scene,context:w.context,source:sourceWorld,cx,cy});
    contact?.dispose();contact=createContactShadows({THREE:T,scene});
    lighting=createJourneyLighting({THREE:T,scene,camera,sun,daylight,context:w.context,source:sourceWorld,cx,cy,path:route.p,
      resetShadows:()=>shadows.stop()});
    lighting.setTime(timeOfDay.value);
    previous=snapshot;recorded=false;departureFloor=parkedFloor;interior=interiorView();setFloor4(true);shadows.reset();resetQuality();
    homePerformance.setJourney('indoor');
    originalFov=camera.fov;baseNear=camera.near;baseFar=camera.far;document.body.classList.add('journey-active');
    // The home stage is a grid item. Move it out of the grid while the
    // journey fills the viewport, then restore it to its original position.
    stageHome=document.createComment('home stage');stage.before(stageHome);document.body.append(stage);
    dispatchEvent(new Event('resize'));
    labelVisibility=labels.map(s=>s.visible);labels.forEach(s=>{s.visible=false;});
    homeDogs=getHomeDogs();dogVisibility=homeDogs.map(s=>s.visible);homeDogs.forEach(s=>{s.visible=false;});
    controls.enabled=false;displayAvatar.hide();if(world.world)world.world.context.journeyActive=true;touch.enable();hud.hidden=false;transport.show(true);renderTicks(ticks,journey.segments,journey.total);returnButton.hidden=false;transition=createJourneyTransition();inSection=false;seekView=false;fovFade.reset();lightFade.reset();seamSmoother.reset();
    document.getElementById('hikeClose').click();map.show(true);journey.setSpeed(speed.value);journey.play();transport.held(false);
    // The party is posed in a task of its own and the walk goes live with it, so no drawn frame also sets everything up.
    await nextTask();
    if(!previous)return; // the walk was ended meanwhile
    // His, the dogs' and the leads' shaders before their first drawn frame, one of them at a time so none holds a frame.
    keepWhole(party);
    for(const child of renderer.compileAsync?[...party.children]:[]){
      await Promise.race([renderer.compileAsync(child,camera,scene)?.catch(()=>{}),new Promise(r=>setTimeout(r,300))]);
      await nextTask();
    }
    rainTrip.reset();
    await nextTask();
    if(!previous)return; // the walk was ended meanwhile
    active=true;party.visible=true;api.update(0);
    // The headless review harness explicitly opts in before starting a walk.
    // It drives this same player and scene, including the normal pose guard.
    if(globalThis.__HOME3D_GEAR_AUDIT__===true){
      globalThis.__gearAudit={
        get journey(){return journey;},get avatar(){return avatar;},get rigs(){return rigs;},
        scene,camera,renderer,T,cx,cy,
        seek(t){journey.pause();journey.seek(t);seekView=true;api.update(0);},
        play(){speed.value='1';journey.setSpeed(1);journey.play();},
        pause(){journey.pause();},
        step(){api.update(1/60);},
        cameraMode(value){mode.value=value;mode.onchange();api.update(0);},
        returnHome(){return returnButton.onclick();},
        replay(){return again.onclick();},
        stop(){return stopJourney();},
        update(){api.update(0);}
      };
    }
    // The first walk's help does not hold him back: he sets out behind it, and it pauses him at the landing.
    firstHelp=!journeyHelpSeen();
    if(!journeyHelpSeen()){markJourneyHelpSeen();help.open();}
  }
  function togglePlayback(){
    if(!journey||!active)return;
    if(journey.playing){journey.pause();}else{journey.setSpeed(speed.value);journey.play();}
    transport.held(!journey.playing);
  }
  pause.onclick=togglePlayback;
  returnButton.onclick=()=>{
    if(journey?.returnHome()){
      journey.setSpeed(20);speed.value='20';transport.held(false);returnButton.hidden=true;
    }
  };
  stop.onclick=stopJourney;
  home.onclick=stopJourney;
  again.onclick=()=>{rainTrip.reset();recorded=false;complete.hidden=true;landmarks?.reset();journey.reset();speed.value=preferences.speed;
    journey.setSpeed(speed.value);journey.play();returnButton.hidden=false;transport.held(false);};
  slider.oninput=()=>{journey?.seek(Number(slider.value)/1000*journey.total);seekView=true;};
  speed.onchange=()=>{remember({speed:speed.value});journey?.setSpeed(speed.value);};
  mode.onchange=()=>{
    // The eye view starts at the eye, never along the follow camera's
    // interpolated path behind the visible body.
    if(active)transition=createJourneyTransition();
    remember({camera:mode.value});
  };
  timeOfDay.onchange=()=>{remember({time:timeOfDay.value});shadows.stop();lighting?.setTime(timeOfDay.value);};
  // The owner turns through a landing corner over a few frames instead of snapping 90 degrees.
  // Planters, posts, the gate leaves, shut lift doors and the 1F rooms: the dogs slide along them.
  const dogBlockers=s=>{const g=CORE_WAYPOINTS.frontGate;
    return activeColliders(journeyLiftState(journey.segments,s,departureFloor),officeGateAmount(Math.hypot(s.position[0]-g[0],s.position[2]-g[2])),lobbyOpen);};
  // The 1F lobby door: opens early and stays open while the party or the lens is near (never half-swung across the lens).
  let previousTime=-1, previousDogs=[];
  const openLeaf=solids.lobbyDoorLeaf?.(true);
  // The 1F door pane is solid on a walk. In the lobby view he goes out behind it, so there it is glass again.
  let doorPane=null,paneWas=null;
  function clearDoor(on){
    if(on===!!paneWas)return;
    doorPane??=scene.children.find(o=>o.name==='4C lower floors')?.children.find(o=>o.material?.color?.getHex()===0x415356)?.material;
    if(!doorPane)return;
    const set=([opacity,transparent,depthWrite])=>{Object.assign(doorPane,{opacity,transparent,depthWrite});doorPane.needsUpdate=true;};
    if(on){paneWas=[doorPane.opacity,doorPane.transparent,doorPane.depthWrite];set([.22,true,false]);}else{set(paneWas);paneWas=null;}
  }
  let lobbyOpen=false,lobbyAmount=0,lastDogs=[],lastCamera=null,lobbyLeaf=null;
  let inSection=false;
  const gaitFeeds=[createGaitFeed(),createGaitFeed()],dogTurns=[createHeadingSmoother({rate:9}),createHeadingSmoother({rate:9})];
  // Walk only while the dog really moves over the ground, stand when it does not (the owner may walk on while a dog waits).
  const gaitState=(state,gait)=>state==='walk'||state==='stand'?(gait.moving?'walk':'stand'):state;
  // Outdoor floor under the owner: built once, so a frame allocates nothing new of its own.
  // The building's flights, in scene coordinates: where each shoe is along this stair.
  const stairWays=new WeakMap();
  function stairFooting(seg,pathT,y,cx,cy){
    if(!stairWays.has(seg))stairWays.set(seg,createStairSteps(seg.points,seg.lengths,(x,z,h)=>steps.shoeSurface(x,z,h)??steps.landingFootY(x,z,h)));
    const way=stairWays.get(seg),top=(sx,sz)=>{const h=steps.shoeSurface(sx+cx,sz+cy,y);return h==null?null:h-y;};
    if(!way)return Object.assign(top,{y});
    const now=way.sample(pathT*seg.length);
    for(const f of now.feet){f.x-=cx;f.z-=cy;}
    return Object.assign(top,{y,solve:true,most:0,feet:now});
  }
  const dogFace=[1,0],footing={x:0,z:0,up:0,offset:0,dx:1,dz:0,at:null};
  // Scene cm under (sx,sz): the path's ground (with the footbridge ramps), or the real floor over it.
  footing.at=(sx,sz,offset,detail)=>{
    const wx=footing.x+sx/100,wz=footing.z+sz/100,base=groundAt(wx,wz)+journey.deckLift(wx,wz);
    if(!detail)return base*100+footing.up;
    // Inside the gate he walks on the yard's own floor: the 12.5 cm walking allowance is for the pavement outside.
    if(footing.yard&&sx>CORE_WAYPOINTS.frontGate[0])return base*100+footing.up+offset;
    const top=walkSurface.surface?.(world.world.context,wx,wz,base)??base;
    return Math.max(top*100+footing.up,base*100+footing.up+offset);
  };
  footing.ground=(sx,sz)=>footing.at(sx,sz,0,false);
  // A sole (or a paw) bridges the narrow joint between two stepping stones: the higher of its two ends and its middle.
  footing.sole=(sx,sz,offset,dx,dz,half=SOLE_CM)=>Math.max(footing.at(sx,sz,offset,true),
    footing.at(sx+dx*half,sz+dz*half,offset,true),footing.at(sx-dx*half,sz-dz*half,offset,true));
  footing.floor=(sx,sz)=>footing.sole(sx,sz,footing.offset,footing.dx,footing.dz);
  footing.tread=Object.assign((sx,sz)=>footing.floor(sx+cx,sz+cy)-footing.tread.y,{y:0,solve:true,most:0});
  const pawFloor=(x,z)=>footing.dogSole(x+cx,z+cy);
  // A paw spans about six centimetres. Sampling the full shoe length
  // leaves the forelegs reaching for a step the dog has already passed.
  footing.dogSole=(sx,sz)=>footing.sole(sx,sz,0,dogFace[0],dogFace[1],3);
  const bodyTurn=createHeadingSmoother({rate:14}),viewTurn=createHeadingSmoother({rate:2.5}),ownerTurn=createHeadingSmoother({rate:14});let turnTime=null;
  // Indoor <-> outdoor seams (journey_seam.js): lens angle and dusk lights cross-fade, the 1F lens never jumps.
  const overheadHold=createOverheadHold(),clipAim=createClipAim(),crossingBlend=createCrossingBlend();
  const aimTurn=createAimTurn(),aim=[0,0,0],dogAim=[0,0,0,0],dogAt=[0,0];
  const fovFade=createSeamFade(),lightFade=createSeamFade(),seamSmoother=createSeamSmoother();
  // onEnd runs once, when the walk that did set out is ended or stopped.
  const api={async walkTogether(ticket,{onEnd}={}){
    // Asked again while it is still setting out: he is in a hurry.
    if(starting){hurry=true;return true;}
    if(active&&journey.sample().time<departureEnd(journey.segments)){skipDeparture();return true;}
    await loadRoutes();
    if(ticket.state!=='running'||!data||active||starting)return false;
    ticket.stop=()=>loadController?.abort();
    await start.onclick();
    if(active)whenEnded=onEnd??null;
    return active;
  },update(dt){
    if(!active)return;
    const wasPlaying=journey.playing;
    // Paused frames, seeks and scrubbing are not a slow device: only a playing, undisturbed walk is measured.
    if(wasPlaying&&!seekView&&!load.slow)quality.sample(performance.now());else quality.interrupt(performance.now());
    const s=journey.update(dt),[x,y,z]=s.position;
    returnButton.hidden=!journey.canReturn;
    const viewMode=s.type==='outdoor-route'?'outdoor':'indoor';
    if(homePerformance.outside!==(viewMode==='outdoor')){
      occlusion.reset();shadows.stop();homePerformance.setJourney(viewMode);
    }
    setFloor4(viewMode==='indoor'&&y>=-100);
    map.update(s,route,transform);
    lobbyOpen=lobbyDoorTarget([s.position,...lastDogs],lastCamera,lobbyOpen);
    setLiftDoors(journeyLiftState(journey.segments,s,departureFloor),lobbyOpen);
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const cameFrom=turnTime??0;
    const turnJump=seekView||turnTime===null||Math.abs(s.time-turnTime)>.4;turnTime=s.time;
    const bodyHeading=bodyTurn.step(heading,wasPlaying?Math.min(dt,.1)*Number(speed.value):0,turnJump);
    // Outdoors the camera swings round a corner at a limited rate instead of following the path's heading frame by
    // frame (a sharp bend moved the follow camera 80 cm and the bird camera several metres in one frame).
    const viewHeading=s.type==='outdoor-route'?viewTurn.step(heading,wasPlaying?Math.min(dt,.1)*Number(speed.value):0,turnJump,
      2.5):(viewTurn.reset(),heading);
    let px=x-cx,pz=z-cy;
    const [wx,,wz]=transform.sceneToWorld(px,y,pz,cx,cy);
    const name=landmarks?.update([wx,wz],dt,s.type==='outdoor-route')??'';
    if(hint.textContent!==name)hint.textContent=name;
    hint.hidden=!name;
    signals?.update([px,y,pz],s.crossing);
    const exterior=outdoorAmount(s.position,s.type);
    if(seekView&&weather?.value==='rain'){   // the slider went past the whole way outdoors
      const out=journey.segments.find(v=>v.type==='outdoor-route')?.start??Infinity;
      if(cameFrom<out&&s.time>=out)rainTrip.update(true,1);
    }
    const rainy=rainTrip.update(weather?.value==='rain',exterior);
    const outdoorLight=lightFade.step(exterior,dt,seekView);
    if(world.world)world.world.context.journeyOutdoor=outdoorLight;   // the page's tone curve follows it (indoor_light.js)
    lighting?.update?.([px,y,pz],outdoorLight,rainy,dt,s.type,Number(weather?.dataset?.cloud)||0);
    if(!quality.reduced)shadows.update({outdoors:s.type==='outdoor-route',position:[px,y,pz],party,
      actors:[avatar.root,...rigs.map(r=>r.root)],world:world.world,dt});
    const firstPerson=mode.value==='first';
    const insideCabin=inJourneyCabin(s.position,s.type);
    // Round the lift ride one still side view takes over (not in first person). A drag only nudges it (liftSectionDrag).
    const liftSide=mode.value==='follow'?liftSectionView(journey.segments,s,camera.aspect||1):null;
    const section=liftSide??(mode.value==='follow'?stairSectionView(journey,s,camera.aspect||1):null);
    clearDoor(!!section?.clearDoor);
    const sectionCut=!!section!==inSection;inSection=!!section;
    // Into and out of it is a clean cut: nothing eases from the other lens.
    if(sectionCut){transition=createJourneyTransition();lastCamera=null;seamSmoother.reset();overheadHold.reset();clipAim.reset();}
    const cabinView=mode.value==='follow'&&insideCabin&&!section;
    if(shaftVisible===cabinView){
      shaftVisible=!cabinView;core?.userData.setShaftVisible(shaftVisible);
    }

    // Terrain/sidewalk height under a scene-space point (scene centimetres), for the dogs' paws.
    const sceneHeight=(sx,sz,detail=true)=>{
      const [wx,,wz]=transform.sceneToWorld(sx-cx,0,sz-cy,cx,cy);
      const base=groundAt(wx,wz);
      const top=detail ? (walkSurface.surface?.(world.world.context,wx,wz,base)??base) : base;
      return transform.worldToScene(wx,top,wz,cx,cy)[1];
    };
    // The dogs ride the eased floor too (a riser lifted a dog 8 cm a frame), along the way each one faces.
    const dogFloor=(sx,sz)=>walkSurface.bodyFloor(footing.dogSole,sx,sz,dogFace[0],dogFace[1],DOG_HALF_CM,null,2);
    const homes=['狗-1','狗-2'].map((id,i)=>{
      const item=model.furniture?.find(x=>x.id===id);
      return [item?.x??770+i*65,0,item?.y??255+i*45];
    });
    const entryDogs=leaveParty(journey.segments,s,homes)??entryParty(journey.segments,s,homes);
    const tips=[],dogPositions=[];
    // Indoors the dogs are placed by journey_indoor.js: single file on stairs and in doorways,
    // side by side in open rooms, left and right at the owner's feet in the lift.
    const indoorOut=indoor&&s.type!=='outdoor-route'?indoor.step({segments:journey.segments,sample:s,trail:journey.trail,
      dt:wasPlaying?Math.min(dt,.1)*Number(speed.value):10,held:entryDogs}):null;
    rigs.forEach((rig,i)=>{
      if(i===0)heel+=((s.crossing?1:0)-heel)*(seekView?1:1-Math.exp(-dt*3));
      const sniffing=s.sniff?.dog===i;
      let [dx,dy,dz]=journey.trail(sniffing?100:85);
      const prev=journey.trail(105);
      const angle=Math.atan2(dz-prev[2],dx-prev[0]);
      const a=Number.isFinite(angle)?angle:heading;
      // Narrow the formation at doors and stairs.
      const narrow=['door','gate','lift','lift-open','stairs'].includes(s.type)||
        (Math.abs(x-953)<140&&Math.abs(z-602)<140)||
        (Math.abs(x-1157)<150&&Math.abs(z-342)<100)||
        (Math.abs(x+94)<150&&Math.abs(z+1115)<220)||
        // The first 40 m outside the gate run beside a railing along the curb: the dogs walk in single file there.
        (s.type==='outdoor-route'&&Math.hypot(x+94,z+1115)<4000);
      const side=(i?1:-1)*(sniffing?110:s.type==='stairs'?10:narrow?20:75-heel*31);
      const pathSpot=[dx,dz];
      dx-=Math.sin(a)*side;dz+=Math.cos(a)*side;
      // On a steep bank beside the path the dogs fall into single file on the path, blended in
      // and out smoothly (immediately when scrubbing); on level ground they walk side by side.
      {
        const dl=Math.hypot(s.direction[0],s.direction[2])||1,dir=[s.direction[0]/dl,s.direction[2]/dl];
        const narrowWalk=(wx>-9&&wx<-6&&wz<-6&&wz>-24)||
          (wx<-14&&wx>-38&&wz<-28&&wz>-31);
        let target=0;
        const onFlight=s.type==='outdoor-route'&&!indoorOut&&!!onStairsAt?.(wx,wz);
        if(onFlight)target=1;   // single file on the flights, sniffing or not
        else if(groundAt&&s.type==='outdoor-route'&&!indoorOut&&!sniffing){
          // Beside him would be in the road there: single file too.
          target=narrowWalk||stayIn([dx,dy,dz],s,true)?1:dogSqueeze((a,b)=>sceneHeight(a,b,false),pathSpot,[dx,dz],side);
        }
        squeeze[i]+=(target-squeeze[i])*(wasPlaying?1-Math.exp(-Math.min(dt,.1)*Number(speed.value)*4):1);
        if(squeeze[i]>.001){
          // Stagger behind the owner. A dog ahead disappears behind the torso
          // and the leash crosses the owner on steep downhill bends.
          const back=journey.trail(i?126:65);
          const f=singleFileSpot(i,[back[0],back[2]],dir,[back[0],back[2]],{ahead:0,lateral:24});
          dx+=(f[0]-dx)*squeeze[i];dz+=(f[1]-dz)*squeeze[i];
        }
      }
      if(insideCabin||(Math.abs(dy-y)>100&&x>1050&&Math.abs(z-342)<130)){
        dx=1255;dz=265+i*64;dy=y;
      }
      const approach=s.sniffApproach;
      if(approach?.dog===i){
        const [tx,,tz]=approach.point, vx=tx-x,vz=tz-z,len=Math.hypot(vx,vz)||1;
        const reach=Math.min(150,Math.max(50,len-25));
        dx+=(x+vx/len*reach-dx)*approach.weight;
        dz+=(z+vz/len*reach-dz)*approach.weight;
        const lead=pullAhead(approach,s.legDistance);   // 瑪吉 gets there first
        dx+=Math.cos(a)*lead;dz+=Math.sin(a)*lead;
      }
      if(indoorOut)[dx,dy,dz]=indoorOut[i].position;
      const place=entryDogs[i].place;
      if(place){const w=entryDogs[i].w;dx+=(place[0]-dx)*w;dz+=(place[2]-dz)*w;}
      if(entryDogs[i].free){
        [dx,dy,dz]=entryDogs[i].position;
        // Loose in the flat a dog goes round his legs, not through them (at the clips his hands are on the harness).
        if(!['leash-attach','leash-release'].includes(s.type))[dx,dz]=roundOwner(dx,dz,s.position);
      }
      const point=[dx,dy,dz];
      dogPositions.push(s.homeward && lobbyOpen && openLeaf ? continuity.clearLeaf?.(point,s.position,openLeaf)??point : point);
    });
    const mobility=world.world.context.mobility??={time:0};
    const greet=s.type==='outdoor-route'?nearbyDogWalker([wx,wz],mobility.walkers):null;
    const lookTime=s.time;
    if(s.type==='outdoor-route'&&!s.sniff&&!greet&&dogPositions.length===2){
      const [a,b]=dogPositions,dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1;
      const approach=Math.max(0,Math.sin(lookTime*.42)-.75)*80;
      if(d>100){a[0]+=dx/d*approach;a[2]+=dz/d*approach;b[0]-=dx/d*approach;b[2]-=dz/d*approach;}
    }
    let dogPlan=null;
    if(avoid&&s.type==='outdoor-route'&&dogPositions.length===2&&!entryDogs.some(d=>d.free)){
      // Slide around static props: the owner sideways, each dog ahead/behind or tucked in.
      const t0=performance.now();
      const toWorld=(a,b,c)=>transform.sceneToWorld(a-cx,b,c-cy,cx,cy);
      const toScene=(a,b,c)=>{const [u,v,w2]=transform.worldToScene(a,b,c,cx,cy);return [u+cx,v,w2+cy];};
      const o0=toWorld(x,y,z),o1=toWorld(x+s.direction[0]*50,y,z+s.direction[2]*50);
      const out=avoid.step({dt:wasPlaying?Math.min(dt,.1)*Number(speed.value):0,owner:[o0[0],o0[2]],ground:groundAt,
        dir:[o1[0]-o0[0],o1[2]-o0[2]],dogs:dogPositions.map(p=>{const q=toWorld(...p);return [q[0],q[2]];})});
      const back=toScene(out.owner[0],o0[1],out.owner[1]);
      s.position[0]=back[0];s.position[2]=back[2];
      if(!indoorOut)stayIn(s.position,s,false);
      px=s.position[0]-cx;pz=s.position[2]-cy;
      dogPositions.forEach((p,i)=>{const q=toScene(out.dogs[i][0],o0[1],out.dogs[i][1]);p[0]=dogAim[i*2]=q[0];p[2]=dogAim[i*2+1]=q[2];});
      dogPlan=out.dogs;
      const ms=performance.now()-t0;
      avoidStats.frames++;avoidStats.total+=ms;avoidStats.max=Math.max(avoidStats.max,ms);
      avoidStats.avg=avoidStats.total/avoidStats.frames;avoidStats.owner=out.owner;avoidStats.lateral=out.lateral;
    }else avoid?.reset();
    const elapsed=seekView||previousTime<0 ? 0 : s.time-previousTime;
    previousTime=s.time;
    dogPositions.forEach((p,i)=>{
      const homeAct=s.time<=departureEnd(journey.segments)+2||
        s.time>=journey.segments.find(v=>v.leaveBack).start-2;
      const blend=(s.homeward&&['courtyard','gate','management'].includes(s.type))||s.type==='outdoor-route'||s.type==='leash-release';
      // Outdoors a dog trots at most: going to sniff it does not dash (it lags a little and catches up).
      const trot=s.type==='outdoor-route'||journey.segments.some(v=>v.type==='stairs');
      const clear=dogPlan&&(next=>{
        // Plan and scene differ by a shift and by 100 (cm per m).
        dogAt[0]=dogPlan[i][0]+(next[0]-dogAim[i*2])/100;dogAt[1]=dogPlan[i][1]+(next[2]-dogAim[i*2+1])/100;
        avoid.keepClear(dogAt);
        next[0]=dogAim[i*2]+(dogAt[0]-dogPlan[i][0])*100;next[2]=dogAim[i*2+1]+(dogAt[1]-dogPlan[i][1])*100;
      });
      let next;
      // On the street the road is kept out of where the dog heads and of where it gets to, always at a dog's pace.
      if(homeAct&&elapsed!==0)next=continuity.followStep(previousDogs[i],p,Math.abs(elapsed),300);
      else if(s.type==='outdoor-route'&&!indoorOut&&!entryDogs[i].free)
        next=kerbOf(journey.segments[s.segment]).step({prev:previousDogs[i],target:p,at:s.legDistance/100,
          hold:!!s.crossing?.waiting&&!s.crossing.green,seconds:elapsed,rate:DOG_TROT,
          toWorld:kerbCoords.toWorld,toScene:kerbCoords.toScene,adjust:clear,
          mate:i?dogPositions[0]:previousDogs[1]});
      else{
        next=blend ? continuity.followStep?.(previousDogs[i],p,elapsed,trot?DOG_TROT:420)??p : p;
        clear?.(next);
      }
      previousDogs[i]=dogPositions[i]=next;
    });
    // Lateral avoidance can step onto a different tread from the centre line.
    // The front gate counts too: the pavement is 12.5 cm above the slab, his hips sink to reach the lower foot, and
    // handing that foot to the slab only when the gate segment began threw them back up in one frame.
    const outdoor=s.type==='outdoor-route'&&!!groundAt;
    const onTreads=outdoor||!!groundAt&&s.position[1]<-900&&['gate','management','courtyard','indoor-walk'].includes(s.type);
    // Over steps and edges his hips and the camera follow an eased floor (walk_surface.bodyFloor); the shoes are put on
    // the real treads below. `y` already carries the path's own height above the ground.
    let ownerFloor=y;
    footing.yard=onTreads&&!outdoor;
    if(onTreads){
      footing.offset=(y-footing.ground(px+cx,pz+cy))||0;
      footing.dx=Math.cos(bodyHeading);footing.dz=Math.sin(bodyHeading);
      ownerFloor=walkSurface.bodyFloor(footing.floor,px+cx,pz+cy,footing.dx,footing.dz,
        walkSurface.BODY_HALF_CM);
      footing.tread.y=ownerFloor;
      s.position[1]=ownerFloor;
    }
    avoidDebug?.show(s.type==='outdoor-route');
    if(avoidDebug&&s.type==='outdoor-route')avoidDebug.place([s.position,...dogPositions]);
    rigs.forEach((rig,i)=>{
      const [dx,dy,dz]=dogPositions[i],prev=journey.trail(105),free=entryDogs[i];
      const gait=gaitFeeds[i].step([dx,dy,dz],s.time,seekView,Number(speed.value));
      const sniffing=s.sniff?.dog===i,approach=s.sniffApproach?.dog===i?s.sniffApproach:null;
      // A moving dog faces where it goes (its own smoothed ground velocity); standing dogs keep the path direction. (It used to
      // face from the owner's trail point to its own side-offset spot, i.e. sideways.)
      const rawA=indoorOut?indoorOut[i].heading:s.type==='outdoor-route'?(gait.moving&&gait.heading!==null?gait.heading:heading):Math.atan2(dz-prev[2],dx-prev[0])||heading;
      let focus=dogAttention(i,dogPositions,lookTime);
      if(greet){
        const [gx,,gz]=transform.worldToScene(greet.x,0,greet.z,cx,cy);
        focus=[gx+cx,y,gz+cy];
      }
      if(approach?.weight>.5)focus=approach.point;
      const sit=dogsSit(s);                             // at a red light they sit and look up at him
      if(sit&&!greet)focus=[s.position[0],s.position[1]+HEAD_HEIGHT,s.position[2]];
      // Every change of facing goes through the turn limit, the sniff and the lift included.
      const faceYaw=dogTurns[i].step(sniffing&&approach?Math.atan2(approach.point[2]-dz,approach.point[0]-dx):
        insideCabin?Math.PI:Number.isFinite(rawA)?rawA:heading,wasPlaying?Math.min(dt,.1)*Number(speed.value):0,seekView,9,DOG_TURN);
      // Outdoors each dog stands on the terrain under its own paws (not on the owner's trail
      // height) and tilts with the slope; indoors and in lifts the level stays flat.
      const onGround=groundAt&&s.type==='outdoor-route'&&!indoorOut&&!free.free;
      if(onGround){dogFace[0]=Math.cos(faceYaw);dogFace[1]=Math.sin(faceYaw);}
      const stance=onGround?dogGroundPose(dogFloor,dx,dz,faceYaw):null;
      rig.root.rotation.order='YZX';
      // (the footbridge ramps of journey_deck.js are part of that floor)
      const height=stance?stance.y:dy;
      const rise=height-rig.root.position.y;
      const footY=stance && elapsed>0 && elapsed<=.5 ?
        rig.root.position.y+Math.max(-240*elapsed,Math.min(240*elapsed,rise)) : height;
      rig.root.position.set(dx-cx,footY,dz-cy);
      if(onGround)dogPositions[i]=[dx,footY,dz];
      const viewTarget=focus?new T.Vector3(focus[0]-cx,focus[1]+30,focus[2]-cy):undefined;
      // Solve pad contacts in the same tilted frame that is drawn.
      rig.root.rotation.z=stance?stance.pitch:0;rig.root.rotation.x=stance?stance.roll:0;
      const onSteps=onGround&&onStairsAt?.(footing.x+dx/100,footing.z+dz/100);
      // The building's own flights: the dogs take them from the real treads and half landings too.
      const inStairs=s.type==='stairs'&&!free.free,stairFloor=inStairs?(x,z)=>
        steps.shoeSurface(x+cx,z+cy,footY)??steps.landingFootY(x+cx,z+cy,footY)??footY:null;
      rig.update(dt,{heading:faceYaw,viewTarget,pawFloor:onSteps?pawFloor:stairFloor,hillside:!onSteps&&!stairFloor,
        state:gaitState(free.sit?'sit':free.place&&free.moving?'walk':free.free?(free.excited?'chase':free.moving?'walk':'stand'):sniffing?'eat':insideCabin||sit?'sit':!s.moving?'stand':'walk',gait),
        speed:gait.speed,phase:gait.phase,stride:gait.stride});
      // The harness goes on under the owner's hands, just before the rope, and comes off with it.
      rig.root.userData.setHarness?.(free.leash>0||s.type==='leash-attach'&&s.t>=.18);
      tips.push(worldDogTip(T,rig.root));
    });
    // 玄關 leash clip / unclip: crouch and put each hand on its dog's harness buckle (瑪吉 left, 莎拉 right).
    // The avatar is posed at floor 0 and lifted to y afterwards, so the buckles are given relative to y.
    const clipT=['leash-attach','leash-release'].includes(s.type)?s.t:-1;
    const clipW=clipT<0?0:leashClipWeight(s.type,clipT);
    let play=clipW>0?{bend:clipW,reaches:tips.map((tip,i)=>tip&&{side:i?'R':'L',weight:clipW,style:'clip',
      target:new T.Vector3(tip.x,tip.y-y,tip.z)}).filter(Boolean)}:undefined;
    // Face the two dogs while clipping (their buckles are in front of the owner, not behind).
    const pose=liftOwnerPose(insideCabin,s.moving);
    let ownerYaw=(pose.faceDoor?Math.PI:bodyHeading)+Math.PI/2;
    const facing=journey.segments[s.segment].face;
    if(facing&&!play?.reaches.length)ownerYaw=Math.atan2(facing[0]-cx-px,-(facing[1]-cy-pz));
    const leadTurn=leashTurn({segments:journey.segments,s,x:px,z:pz,cx,cy,yaw:ownerYaw});
    ownerYaw=leadTurn.yaw;
    play??=pickup?.play(s,{x:px,z:pz,heading:bodyHeading});
    avatar.setGear?.({shoes:shoesOn(journey.segments,s),...gearApi.gearState(journey.segments,s)});
    avatar.setOutfit?.(journeyOutfit(journey.segments,s),true);
    // The rig takes the yaw as it is while the hands are on the leash clips, so the turn is limited here.
    const gearOwner={x:px,z:pz,yaw:0};
    let gearPlay=null;
    const preparePose=()=>{
      gearOwner.yaw=ownerYaw;
      gearPlay=journeyGear?.pose(journey.segments,s,gearOwner,seekView);
      if(firstPerson)avatar.root.visible=true;
      return {x:px,z:pz,yaw:ownerYaw,play:gearPlay??leaveActs?.pose(journey.segments,s,gearOwner)??play,holdLeash:entryDogs.map(d=>d.leash),
      stairBackwards:!!s.reversed,
      stairAt:s.type==='stairs'?stairFooting(journey.segments[s.segment],s.pathT,y,cx,cy):onTreads?footing.tread:null,
      stepFacing:!!leadTurn.turning,turnIn:!!journey.segments[s.segment].act,snapFacing:!!leadTurn.turning&&(turnJump||!wasPlaying),
      walking:pose.walking,walkDistance:s.walkDistance,playback:Number(speed.value),visible:true,dt:seekView?0:dt,
      dogs:!s.moving?dogPositions.map(([a,,c])=>({x:a,y:c})):[],cx,cy,greet:!!greet,
      time:seekView?s.time:lookTime,snap:seekView&&poseGuard?.snap};
    };
    let avatarPose;
    ownerYaw=ownerTurn.step(ownerYaw,wasPlaying?Math.min(dt,.1)*Number(speed.value):0,turnJump||leadTurn.turning,14,OWNER_TURN);
    const ownerGait=avatar.update(avatarPose=preparePose());
    if(seekView&&(gearPlay||journey.segments[s.segment-1]?.gear)){
      // The cap follows the posed head, and the hand follows the cap. On a
      // scrub settle both from this frame instead of the previously drawn head.
      for(let i=0;i<3;i++){
        avatar.root.position.y=ownerFloor;avatar.root.updateMatrixWorld(true);
        if(gearPlay){
          gearPlay=journeyGear.pose(journey.segments,s,gearOwner,true);
          avatarPose.play=gearPlay;
        }
        avatar.update(avatarPose);
      }
    }
    audio.update(s,ownerGait);
    if(firstHelp&&help.isOpen&&journey.playing&&s.time>=departureEnd(journey.segments)){firstHelp=false;helpPaused=true;togglePlayback();}
    skipLeave.hidden=s.returning||s.finished||s.time>=departureEnd(journey.segments);
    avatar.root.position.y=ownerFloor;
    // The reach and the rendered pack must use this frame's rig, including
    // after a scrub. The earlier pose call supplies the arm's initial style.
    if(gearPlay||journey.segments[s.segment]?.gear){
      avatar.root.updateMatrixWorld(true);
      gearPlay=journeyGear?.pose(journey.segments,s,gearOwner,seekView);
    }
    // A deliberate scrub changes the displayed frame. Playback, turns and
    // paused updates at home still pass through the guard.
    const wayIn=journey.segments.findIndex(v=>v.leaveBack),atHome=y===0&&(s.time<departureEnd(journey.segments)||wayIn>=0&&s.segment>=wayIn);
    if(seekView&&atHome&&settle)gearPlay=settle({avatar,body:avatarPose,play,floor:ownerFloor,dt:0,
      gearPose:fitted=>journeyGear?.pose(journey.segments,s,gearOwner,fitted),
      actPose:()=>leaveActs?.pose(journey.segments,s,gearOwner)});
    if(seekView)poseGuard?.reset();
    poseGuard?.step(s.time,true,gearPlay?()=>avatar.pinHands(gearPlay.reaches):null,atHome,wasPlaying?Math.min(dt,.1)*Number(speed.value):0);
    // The guard limits the body, so the hands may trail the buckles: draw them the
    // rest of the way as the grip closes, and let go of them as it opens.
    const hold=clipW*clipW*clipW;
    if(hold>0&&play?.reaches){
      for(const r of play.reaches){r.contact=clipContact;r.weight=hold;}
      avatar.pinHands(play.reaches);
    }
    // Last, so that whatever posed them, his hands at home move at a person's pace.
    if(atHome)poseGuard?.calm(wasPlaying?Math.min(dt,.1)*Number(speed.value):0);
    // Keep the guarded hips and planted gait unchanged during gear handling.
    // Settling the whole root here lowers the hips when the soles are raised.
    avatar.root.updateMatrixWorld(true);
    journeyGear?.render(journey.segments,s,gearOwner);
    // In eye view the lens is inside the head. Cull the fitted head for this
    // view only; the body, hands and the independently moving gear remain real.
    if(firstPerson)headFit??=avatar.root.getObjectByName('head-fit');
    if(headFit)headFit.visible=!firstPerson;
    // During gear handling the real arms must remain visible in the first-person view.
    if(firstPerson&&!journey.segments[s.segment]?.gear)avatar.root.visible=false;
    readPalms??=createPalms(T,avatar.root);
    const {hands,held}=readPalms(px,pz,ownerFloor,heading);
    // Indoors at home both hands are busy (and no umbrella is opened in a house): it comes out on the landing.
    const inHouse=atHome;
    umbrella?.update?.(hands[1],rainy&&!firstPerson&&!inHouse);
    pickup?.bag(s,held[1],!firstPerson);
    if(y===0&&leaveActs)leaveActs.props(journey.segments,s,held);
    else leaveActs?.hide();
    // The ropes' frame is filled in place. His yaw says which side each dog is on; at the clips the hands are fixed.
    rope.hands=held;rope.tips=tips;rope.dt=dt;rope.yaw=-facingOf(avatar.root.quaternion);rope.clipping=clipW>0;
    rope.body=outdoor?ropeBody:null;ropeBody.x=px;ropeBody.z=pz;
    rope.limbs=firstPerson?null:(limbs??=createLimbCapsules(T,avatar.root))();
    for(let i=0;i<rigs.length;i++){rope.amounts[i]=entryDogs[i].leash;rope.taut[i]=s.sniff?.dog===i||i===0&&pullAhead(s.sniffApproach,s.legDistance)>30;}
    leashes.update(rope);
    mobility.crossing=s.crossing;
    mobility.owner=s.position.slice(0,3); // plan cm (journey space), read by the lobby guard
    mobility.people=s.type==='outdoor-route'?[s.position,...dogPositions].map(p=>{
      const [a,,b]=transform.sceneToWorld(p[0]-cx,p[1],p[2]-cy,cx,cy);return [a,b];
    }):[];
    // Soft contact shadows stand in while the real shadow pass is not running (journey_contact_shadows.js).
    if(contact){
      const c=contact.input,onSteps=p=>!!p&&!!onStairsAt?.(p[0],p[1]);
      c.show=s.type==='outdoor-route'&&!indoorOut&&!shadows.running;
      if(c.show){
        c.avatar=avatar.root;c.rigs=rigs;c.heading=bodyHeading;c.ownerFloor=ownerFloor;c.ownerVisible=!firstPerson;
        c.ownerStairs=onSteps(mobility.people[0]);c.dogStairs[0]=onSteps(mobility.people[1]);c.dogStairs[1]=onSteps(mobility.people[2]);
        c.time=timeOfDay.value;c.rain=rainy;
        // Clear mornings only: the low warm sun draws them out a little, away from itself.
        const away=sun.position,to=sun.target.position,x=to.x-away.x,z=to.z-away.z,len=Math.hypot(x,z);
        c.sun.amount=len?lighting?.clearSun??0:0;c.sun.x=len?x/len:0;c.sun.z=len?z/len:0;
      }
      contact.update();
    }
    const smooth=(d,r)=>{const t=Math.max(0,Math.min(1,1-d/r));return t*t*(3-2*t);};
    const partyPositions=[s.position,...dogPositions];
    const proximity=(tx,ty,tz,r)=>Math.max(...partyPositions.map(([a,b,c])=>smooth(Math.hypot(a-tx,b-ty,c-tz),r)));
    entry?.(leaveDoor(journey.segments,s)??entryDoorAmount({...s,entryDoors:entryDoorIntervals(journey.segments)}));
    const e=CORE.entrance;
    lobbyAmount=seekView?(lobbyOpen?1:0):lobbyAmount+((lobbyOpen?1:0)-lobbyAmount)*Math.min(1,Math.max(0,dt)*4);
    core?.userData.setLobbyOpen(lobbyAmount);
    lastDogs=dogPositions.map(p=>p.slice());
    const gateDistance=Math.min(...partyPositions.map(([a,b,c])=>Math.hypot(a-CORE_WAYPOINTS.frontGate[0],
      b-CORE_WAYPOINTS.frontGate[1],c-CORE_WAYPOINTS.frontGate[2])));
    officeGate(officeGateAmount(gateDistance));
    const lift=journeyLiftState(journey.segments,s,departureFloor);
    if(s.type==='lift-open'&&lift.open>.98)parkedFloor=lift.floor;
    core?.userData.setLiftState(lift);
    core?.userData.setDusk?.(DUSK.value);
    const fov=section?section.fov:cabinView?100:mode.value==='follow'&&s.crossing?.waiting?68:
      mode.value==='first'||s.type==='outdoor-route'?originalFov:68;
    {const lensFov=fovFade.step(fov,dt,seekView||sectionCut);if(camera.fov!==lensFov){camera.fov=lensFov;camera.updateProjectionMatrix();}}
    const trail=s.type==='stairs'?stairCameraPoint(journey,s):
      (s.type==='courtyard'||s.type==='management')?journey.trail(170):lobbyReturnPoint(journey,s);
    const cameraHeading=firstPerson&&journey.segments[s.segment]?.gear?
      Math.atan2(-Math.cos(ownerYaw),Math.sin(ownerYaw)):viewHeading;
    let view=journeyCamera(s.position,cameraHeading,mode.value,s.type,trail,
      null,s.homeward);
    if(firstPerson&&gearPlay?.reaches.length){
      const grip=gearPlay.reaches[0],c=view.camera,t=view.target;
      const aim=new T.Vector3(grip.target.x+cx-c[0],grip.target.y-c[1],grip.target.z+cy-c[2]);
      if(aim.lengthSq()>1){
        aim.normalize().multiplyScalar(100);
        const k=.85*grip.weight;
        view.target=t.map((v,i)=>v*(1-k)+(c[i]+aim.getComponent(i))*k);
      }
    }
    if(section)view={camera:section.camera,target:section.target};
    if(outdoor && mode.value==='follow'){
      // A little more headroom on descents and enough room for the trailing dog.
      const c=view.camera;
      const fx=Math.cos(viewHeading),fz=Math.sin(viewHeading);
      const lag=Math.max(...dogPositions.map(([a,,b])=>(s.position[0]-a)*fx+(s.position[2]-b)*fz));
      const retreat=65+Math.max(0,Math.min(155,lag-115));
      c[0]-=fx*retreat;
      c[2]-=fz*retreat;
      c[1]=Math.max(ownerFloor+221,walkSurface.bodyFloor(sceneHeight,c[0],c[2],fx,fz)+155);
      view=frameStairParty(view,partyPositions,{aspect:camera.aspect||1,fov:camera.fov,share:.90,bottomInset:.11});
      if(leadView)leadView.apply(view,journey.segments[s.segment],s,viewHeading,
        !reducedView?.matches&&!touch.touching&&!touch.orbited&&!s.crossing&&!s.sniff&&Math.abs(zoom.target('follow')-ZOOM_DEFAULTS.follow)<.01);
    }
    // At a signal the view eases over to the signal and back (never a one-frame swing).
    if(s.type==='outdoor-route'&&mode.value!=='first'){
      const focus=s.crossing?.waiting?signals?.focus(s.crossing.signal):null;
      view=crossingBlend.step(view,focus?journeyCamera(s.position,viewHeading,mode.value,s.type,null,focus):null,s.position,
        {dt:wasPlaying?Math.min(dt,.1)*Math.min(3,Number(speed.value)):0,snap:seekView||guardSegment!==s.segment});
    }else crossingBlend.reset();
    if(mode.value==='follow'&&['leash-attach','leash-release'].includes(s.type))
      view=frameEntryParty(view,partyPositions,{aspect:camera.aspect||1,fov:camera.fov});
    if(mode.value==='follow'&&s.type==='management'){
      const [a,b,c]=view.camera;
      view={...view,camera:[a,b+150,c-105]};
    }
    if(mode.value==='follow'&&s.type==='stairs'&&!section)view=frameStairParty(view,partyPositions,{aspect:camera.aspect||1,fov:camera.fov});
    if(mode.value!=='first')view=section?liftSectionDrag(view,touch.offset):touch.apply(view,performance.now());
    // A saved zoom-out scales the indoor stage camera up to 2x: it stops at the flat's walls (the first walk's help sheet
    // showed the façade from outside).
    zoom.setMode(mode.value);{const unzoomed=view;view=zoom.apply(view,mode.value,dt,s.type==='outdoor-route');if(viewMode==='indoor'&&y===0&&!section)view=keepZoomInFlat(view,unzoomed);}
    // Outdoors keep the camera above the terrain, the terrain off the owner and the lens off poles and trunks.
    if(s.type==='outdoor-route'&&mode.value!=='first'&&outdoorGuard){
      // The gate-side sign stands at the inside of the bend. Track on
      // the street side as we pass, also keeping the two trailing dogs in view.
      const [ax,,az]=transform.sceneToWorld(view.camera[0]-cx,0,view.camera[2]-cy,cx,cy);
      const corner=Math.max(0,1-Math.hypot(ax+6.9,az+20)/5);
      if(corner>0&&view.target[2]<view.camera[2]){
        const [a,b,c]=view.camera;
        view={...view,camera:[a-285*corner,b+90*corner,c]};
      }
      view=outdoorGuard.apply(view,{dt:Math.min(dt,.1),snap:seekView||guardSegment!==s.segment});guardSegment=s.segment;
    }else if(s.type!=='outdoor-route'){outdoorGuard?.reset();guardSegment=-1;}
    // Keep the follow camera inside the lobby/lift walls (no flat wall-coloured frames).
    if(mode.value==='follow'&&viewMode==='indoor'&&s.type!=='stairs'&&!section)view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    // Real lens and window aspect: stand back far enough for the head and a dog, stay clear of the walls.
    const lens={aspect:camera.aspect||1,fov:camera.fov};
    // A user-orbited camera keeps the user's angle: it is only pulled in front of walls, posts and doors (never through them).
    const orbited=mode.value!=='first'&&touch.orbited&&!section;
    if(orbited)view=pullFromSolids(view,14,90,false);
    if(mode.value==='follow'&&viewMode==='indoor'&&!orbited&&!section)view=fitPartyToAspect(view,partyPositions,{...lens,type:s.type,owner:s.position,cabin:cabinView,homeward:!!s.homeward});
    const ground1F=onGroundFloor(s.position,s.type);
    const eased=section||firstPerson?{camera:view.camera.slice(),target:view.target.slice(),opacity:0}:transition.update(view,{segment:s.segment,region:viewMode,dt,seek:seekView,lobby:lens.aspect>=.7,restage:ground1F,pace:Number(speed.value)});
    if(mode.value==='follow'&&viewMode==='indoor'&&!orbited&&!section){
      const v=settleView(eased,partyPositions,{...lens,cabin:cabinView,desired:view,type:s.type,homeward:!!s.homeward});eased.camera=v.camera;eased.target=v.target;
      // In the 玄關 the clear-sight camera may move a long way between two frames: glide in story time (any speed), snap on seek.
      const jdt=s.time-foyerTime,snap=seekView||foyerSegment!==s.segment||jdt<0;
      eased.camera=glideFoyerCamera(foyerGlide,eased.camera,jdt,{snap,engaged:inFoyer(s.position),owner:s.position,target:eased.target,fov:lens.fov,aspect:lens.aspect});
      foyerSegment=s.segment;foyerTime=s.time;
    }else{foyerGlide.reset();foyerSegment=-1;}
    eased.camera=seamSmoother.step(eased.camera,s.position,dt,{active:ground1F&&mode.value!=='first'&&!section,snap:seekView,pace:Number(speed.value)});
    if(orbited){const o=pullFromSolids({target:eased.target,camera:eased.camera},14,90,false);eased.camera=o.camera;}
    if(!orbited&&mode.value==='follow'&&s.homeward&&s.type==='management')
      eased.camera=journeyView.guardStopCamera?.(eased.camera,s.position)??eased.camera;
    if(mode.value==='follow'&&!orbited&&!section)
      eased.camera=continuity.followStep?.(lastCamera,eased.camera,elapsed,outdoor&&s.pathT>.001&&s.pathT<.999?645:950)??eased.camera;
    // Interpolation across a turn can cut through a pole between safe endpoints.
    if(outdoor&&mode.value==='follow'&&!orbited&&outdoorGuard)
      eased.camera=outdoorGuard.pushOffPoles(eased.camera);
    lastCamera=section?null:eased.camera.slice();
    if(mode.value==='follow'&&viewMode==='indoor'&&!orbited&&!section){
      const storyDt=wasPlaying?Math.min(dt,.1)*Number(speed.value):0;
      eased.target=clipAim.step(eased.target,{segment:s.segment,active:s.type==='leash-attach',floor:y,dt:storyDt,reset:seekView});
      eased.target=overheadHold.step(eased.camera,eased.target,storyDt,seekView);
    }else{overheadHold.reset();clipAim.reset();}
    // The departure and the way in are one steady shot of the 玄關 (journey_leave_act.js).
    if(firstPerson)leaveLens.reset();
    else Object.assign(eased,leaveLens.step(eased,mode.value==='follow'&&!orbited?leaveView(journey.segments,s):null,
      {dt:wasPlaying?Math.min(dt,.1)*Math.min(2,Number(speed.value)):0,snap:seekView}));
    // Waiting at a signal the aim stays on the party. Checked last: a wall can pull the lens to half the planned distance,
    // where an aim worked out for the far spot leaves him outside the picture.
    if(outdoor&&mode.value==='follow'&&!orbited&&crossingBlend.weight>0)
      eased.target=journeyView.keepInFrame(eased.camera,eased.target,s.position);
    // The grey lobby-door slab is drawn only while the lens is not right beside it (a leaf a hand's width from the lens fills the screen).
    if(core){
      lobbyLeaf??=(()=>{let f=null;core.traverse(o=>{if(!f&&o.isMesh&&o.geometry?.type==='BoxGeometry'&&Math.abs(o.geometry.parameters.width-140)<1&&Math.abs(o.geometry.parameters.height-230)<1)f=o;});return f;})();
      if(lobbyLeaf){
        // The leaf has its own material (the door material is shared) so it can fade to transparent near the lens.
        if(!lobbyLeaf.userData.fadeMaterial){lobbyLeaf.material=lobbyLeaf.material.clone();lobbyLeaf.material.transparent=true;lobbyLeaf.userData.fadeMaterial=true;}
        const fade=leafOpacity(eased.camera,lobbyOpen);
        lobbyLeaf.material.opacity=fade;lobbyLeaf.material.depthWrite=fade>.95;
        lobbyLeaf.visible=fade>.02&&!leafTooClose(eased.camera,lobbyOpen);
      }
    }
    const aimReset=seekView||sectionCut||eased.opacity>.05||mode.value==='first'||orbited;
    seekView=false;curtain.hidden=eased.opacity===0;curtain.style.opacity=String(eased.opacity);
    camera.position.set(eased.camera[0]-cx,eased.camera[1],eased.camera[2]-cy);
    // Everything sized or centred by the lens comes after the lens is placed: the home page's life scenes write the
    // camera before every walk frame, and reading it earlier made giant rings and a beam at signal stops.
    lighting?.followCamera?.();
    markers.visible=mode.value!=='first'&&!section;
    if(markers.visible){
      const positions=[s.position,...dogPositions];
      ownerRing.visible=true;
      ownerRing.position.set(positions[0][0]-cx,positions[0][1]+205,positions[0][2]-cy);
      // Far zoom: the markers grow with the lens distance (about 22 px on screen) and the owner gets a soft beam, so the party
      // stays findable at 50-150 m. Below 8 m they keep their small size and the beam is off.
      const vh=viewHeight(),cam=camera.position;
      const ownerDistance=Math.hypot(ownerRing.position.x-cam.x,ownerRing.position.y-cam.y,ownerRing.position.z-cam.z);
      const ownerScale=markerScale(ownerDistance,camera.fov,vh,70);
      ownerRing.scale.set(ownerScale,ownerScale,ownerScale);
      const beam=beamOpacity(ownerDistance),px=pixelCm(ownerDistance,camera.fov,vh);
      ownerBeam.group.visible=beam>.01;
      if(ownerBeam.group.visible){
        ownerBeam.group.position.copy(ownerRing.position);
        ownerBeam.shaft.scale.set(px*5,px*110,px*5);ownerBeam.pin.scale.set(px*7,px*7,px*7);ownerBeam.pin.position.y=px*114;
        ownerBeam.shaft.material.opacity=.35*beam;ownerBeam.pin.material.opacity=.95*beam;
      }
      dogRings.forEach((g,i)=>{
        const [a,b,c]=positions[i+1];g.position.set(a-cx,b+DOG_RING_HEIGHT,c-cy);
        const dogScale=markerScale(Math.hypot(g.position.x-cam.x,g.position.y-cam.y,g.position.z-cam.z),camera.fov,vh);
        g.scale.set(dogScale,dogScale,dogScale);
        const n=ringNormal([g.position.x,g.position.y,g.position.z],[camera.position.x,camera.position.y,camera.position.z]);
        g.quaternion.setFromUnitVectors(ringUp.set(0,0,1),ringAxis.set(n[0],n[1],n[2]));
      });
    }
    // A locator seen edge-on above the head can fill the whole lift on close approaches.
    // Keep the distant locators; up close the bright rings cover faces and leashes.
    if(markers.visible && mode.value==='follow' && camera.position.distanceTo(avatar.root.position)<620)
      markers.visible=false;
    const [cameraX,,cameraZ]=transform.sceneToWorld(camera.position.x,camera.position.y,camera.position.z,cx,cy);
    setCoreCull(inUpperCore(s.position,s.type,eased.camera,mode.value));
    // Outbound: the outdoor layers are built before the party steps into the courtyard (never pop in outside).
    if(!preloadOutdoor(world.world,preloadPhase(journey.segments,s),cameraX,cameraZ,world.preloadArea))world.refreshArea(cameraX,cameraZ);
    controls.target.set(eased.target[0]-cx,eased.target[1],eased.target[2]-cy);
    // The picture itself turns at a limited, eased rate (journey_transition.js createAimTurn).
    aimTurn.step(aim,eased.camera,eased.target,dt,{reset:aimReset,pace:Number(speed.value)});
    if(outdoor&&mode.value==='follow'&&!orbited)
      continuity.frameCrown(aim,eased.camera,s.position,camera.fov,camera.aspect);
    camera.lookAt(aim[0]-cx,aim[1],aim[2]-cy);
    // Stairs: the near plane cuts away what stands between the lens and the party; rails and treads right beside them
    // soften. On the way out only the building is cut (shader), so the courtyard ground in the foreground stays.
    const onStairs=mode.value==='follow'&&s.type==='stairs'&&!section;
    // Leaving (lift or stairs), the lens is still inside the building while the party is already through the 1F door.
    const leaving=mode.value==='follow'&&!section&&!s.homeward&&y<-900&&(s.type==='courtyard'||s.type==='indoor-walk')&&eased.camera[2]>CORE.entrance.north;
    // Coming home, the door wall stands between the lens on the landing side and the owner in the doorway.
    const atDoor=mode.value==='follow'&&!section&&!!s.homeward&&y===0&&(s.type==='entry-open'||s.type==='indoor-walk'&&x>945);
    // The side view's near plane is the cut through the car's south side.
    const near=onStairs||atDoor?stairCutNear(eased.camera,eased.target,partyPositions,baseNear):
      section?section.nearCm??(liftSide||section.cutZ?Math.max(baseNear,eased.camera[2]-(section.cutZ??SECTION_CUT_Z)):baseNear):baseNear;
    const far=section?.farZ!=null?eased.camera[2]-section.farZ:baseFar;
    if(Math.abs(camera.near-near)>.5||Math.abs(camera.far-far)>.5){camera.near=near;camera.far=far;camera.updateProjectionMatrix();}
    // Prepare the see-through shaders on the first frame of a walk, in the background: compiled on the first stair they
    // stalled a frame.
    if(!stairSoft&&core){
      stairSoft=true;
      // Rails, treads and the lower-floor walls and doors right beside the party go see-through near the sight line.
      const shell=core.parent??core;
      const soft=o=>o.parent===shell||/^Core detail|樓梯 (tread|slab)/.test(o.name+' '+(o.parent?.name??''));
      const wrap=(o,smooth)=>{if(o.isMesh&&!Array.isArray(o.material)&&!o.material.userData.walkFade){
          const floor=/樓梯 (tread|nosing|slab)|slab/.test(o.name);o.material.userData.walkFade=true;o.material.userData.walkFloor=floor;
          fadeObstruction(o.material,{smooth,clear:!floor});o.material.needsUpdate=true;}
        // A step wholly in front of the cut would be dropped before its shader runs.
        if(o.isMesh&&o.material.userData?.walkFloor)o.frustumCulled=false;};
      shell.traverse(o=>{if(soft(o))wrap(o,true);});
      // The rest of the building stays solid until a section view needs it out of the party's way.
      shell.traverse(o=>wrap(o,false));
      renderer.compileAsync?.(shell,camera,scene)?.catch(()=>{});
    }
    // Back in from the courtyard the rails at the foot of the stairs cross the owner's chest: soften them too.
    const byStairs=onStairs||mode.value==='follow'&&!section&&!!s.homeward&&y<-900&&s.type==='indoor-walk';
    followFocus(byStairs||leaving?{x:px,y:ownerFloor+95,z:pz}:outdoor&&mode.value==='follow'&&!quality.reduced?
      {x:px,y:ownerFloor+85,z:pz}:null,byStairs?80:leaving?130:100,
      leaving?stairCutNear(eased.camera,eased.target,partyPositions,0):0);
    sectionFocus(section?partyPositions.map(([a,b,c])=>[a-cx,b,c-cy]):null);
    const east=controls.target.x-camera.position.x,south=controls.target.z-camera.position.z;
    const overhead=Math.hypot(east,south)<1;
    streetView.update(viewMode==='outdoor'?sourceWorld:null,wx,wz,
      overhead?s.direction[0]:east,overhead?s.direction[2]:south);
    if(viewMode==='indoor'&&y>=-1100&&mode.value==='follow'){
      const targets=partyPositions.map(([a,b,c],i)=>new T.Vector3(a-cx,b+(i?30:105),c-cy));
      // The owner's head and hips as well as his chest: a tall piece of furniture (鞋櫃, 收納箱, 鐵力士架) between the lens and any
      // of them fades, not only one that crosses the line to his chest.
      {const [a,b,c]=partyPositions[0];targets.push(new T.Vector3(a-cx,b+170,c-cy),new T.Vector3(a-cx,b+80,c-cy));}
      occlusion.update(camera,targets,homePerformance.furnitureMeshes,performance.now(),{root:core?.parent??core,cx,cy});core?.userData.setStairFade?.(camera,targets);
    }else occlusion.reset();
    slider.value=String(1000*s.time/s.total);setText(label,s.label);
    setText(readout,formatReadout(walkedMetres(s,journey.metres),journey.metres,journey.elapsed));
    complete.hidden=!s.finished;
    if(!complete.hidden){
      const metres=journey.metres;
      if(wasPlaying&&!recorded&&journey.departed){
        recorded=true;
        history.add({date:new Date().toISOString(),route:route.name,access:access.value,metres,seconds:journey.elapsed});
        renderHistory();
      }
      complete.querySelector('p').textContent='總距離 '+(metres/1000).toFixed(2)+' 公里・散步時間 '+formatJourneyDuration(journey.elapsed);
    }
    if(!s.playing)transport.held(true);
  }};
  Object.assign(api,walkControl.current=createWalkControl({
    state:()=>({active,journey,speed:speed.value,camera:mode.value,landmark:hint.textContent}),
    toggle:togglePlayback,goHome:()=>returnButton.onclick(),
    setSpeed:value=>{speed.value=value;speed.onchange();},
    setCamera:value=>{mode.value=value;mode.onchange();}}));
  return api;
}
