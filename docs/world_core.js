import * as T from 'three';
import {CORE,resolveCore,buildBuildingCore} from './building_core.js';
import {createCoreNav,createLift,visibleCoreWalls} from './world_core_nav.js';
import {createStreetLink,walkLinkHref} from './world_street_link.js';
import {createCoreFollowers,carryPassenger,liftDogPassenger,coreCamera,dogEye,dogMotion} from './world_core_follow.js';
import {createAvatar} from './avatar_rig.js';
import {makeDogRig} from './dog_rig.js';
import {createWorldLeashes,worldDogTip} from './avatar_leashes.js';
import {installTouchParity} from './touch_parity.js';
installTouchParity();

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
try { await start(); } catch(error) {
  console.error(error); $('status').textContent='無法載入大樓，請重新整理。';
}
async function start(){
  const response=await fetch('./model.json');
  if(!response.ok) throw Error('模型資料載入失敗');
  const model=await response.json(), c=resolveCore(model.buildingCore);
  const nav=createCoreNav(c), lift=createLift(c), streetLink=createStreetLink(c), l=c.lift, b=c.lobby, s=c.stairs;
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.setSize(innerWidth,innerHeight);
  document.body.prepend(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color(0xcbe4ef);
  scene.fog=new T.Fog(0xcbe4ef,4500,14000);
  const camera=new T.PerspectiveCamera(70,innerWidth/innerHeight,3,18000);
  scene.add(new T.HemisphereLight(0xfff7e9,0x9caca7,2.0));
  const sun=new T.DirectionalLight(0xffefd9,2.1);sun.position.set(-1500,2600,-1900);scene.add(sun);
  const mats=new Map(), batches=new Map(), unit=new T.BoxGeometry(1,1,1);
  const mat=color=>{if(!mats.has(color))mats.set(color,new T.MeshLambertMaterial({color}));return mats.get(color);};
  function box(x0,x1,y0,y1,z0,z1,color){
    if(x1<=x0||y1<=y0||z1<=z0)return;
    if(!batches.has(color))batches.set(color,[]);
    batches.get(color).push([ (x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0 ]);
  }
  function meshBox(w,h,d,color,parent=scene){
    const m=new T.Mesh(unit,mat(color));m.scale.set(w,h,d);parent.add(m);return m;
  }
  const wall=0xd1bfc0, trim=0x746b72, floor=0xa9a49a, tread=0x918e87, metal=0x68747a;
  for(const w of visibleCoreWalls(nav.plan.walls,{stairwell:true})) if(w.kind!=='planting'&&w.kind!=='shaft') box(w.x0,w.x1,w.y0,w.y1,w.z0,w.z1,w.kind==='rail'?trim:wall);
  // The same instanced stairs and lobby slabs serve both views.
  const coreMesh=buildBuildingCore(T,scene,0,0,{entrance:false,transparentShaft:false,stairwell:true});
  box(b.west,930,c.floorHeights[0]-15,c.floorHeights[0],b.north,CORE.plan1F.office.z0-CORE.plan1F.wall,floor);
  box(960,b.doorX1,c.floorHeights[0]-15,c.floorHeights[0],b.north,-200,floor);
  for(let k=0;k<3;k++){
    const y=b.grade+(k+1)*15;
    box(b.doorX0,b.doorX1,y-15,y,b.north-150+k*50,b.north-100+k*50,tread);
  }
  // Surrounding building mass follows the existing 4C footprint.
  const facade=0xbca6aa;
  for(let i=0;i<4;i++){
    const y=c.floorHeights[i],top=c.floorHeights[i+1]??300;
    const east=i===0||i===1?2536:2042, south=i===0||i===1?1714:1510;
    if(i===0){
      // 1F: the 管理室 and the east toilet are carved out of the surrounding mass (P1-30 p07).
      const P=CORE.plan1F,o=P.office,e=P.toiletE,t=P.wall;
      box(0,o.x0-t,y-15,top,0,south,facade);
      box(o.x0-t,820,y-15,top,0,o.z0-t,facade);box(o.x0-t,820,y-15,top,o.z1+t,south,facade);
      box(1339,e.x0,y-15,top,0,south,facade);box(e.x0,e.x1+t,y-15,top,0,e.z0-t,facade);
      box(e.x0,e.x1+t,y-15,top,e.z1+t,south,facade);box(e.x1+t,east,y-15,top,0,south,facade);
    }else{
      box(0,820,y-15,top,0,south,facade);
      box(1339,east,y-15,top,i>=2?420:0,south,facade);
    }
    // 2F-4F: the lobby's own south wall is the nav-plan wall at z 724..739; the mass behind it must not poke 24 cm into the lobby.
    if(i>0){box(820,945,y-15,top,700,south,facade);box(945,1339,y-15,top,739,south,facade);}
    else box(820,1339,y-15,top,700,south,facade);
    if(i>0){
      box(820,945,y-15,top,0,562,facade);
      box(820,945,y-15,top,641,700,facade);
    }
    box(0,east,y-18,y, south,south+12,trim);
  }
  // Lobby enclosure and interior ceiling.

  box(945,960,-1020,-720,-185,-50,wall);
  box(945,1339,300,315,217,700,trim); // the stairwell roof cap covers z < 217
  function sign(text,x,y,z,angle=0,w=100,h=32){
    const el=document.createElement('canvas');el.width=512;el.height=160;
    const ctx=el.getContext('2d');ctx.fillStyle='#244a45';ctx.fillRect(0,0,512,160);
    ctx.fillStyle='#fff8e9';ctx.font='bold 54px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,80,488);
    const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
    m.position.set(x,y,z);m.rotation.y=angle;scene.add(m);
  }
  for(let i=0;i<4;i++){
    const y=c.floorHeights[i];
    sign((i+1)+'F  樓梯 ←',1322,y+180,480,-Math.PI/2,90,30); // faces -x (into the lobby) so the text reads normally; the stair is to the left
  }
  sign('4C',961,150,650,Math.PI/2,38,24);
  const office=meshBox(220,260,190,wall);office.position.set(110,b.grade+130,-855);
  // Masonry courses, barred windows and a shallow pitched roof face the lane.
  const brick=0x986458, sill=0xc5a28a, glass=0x36545a, grille=0x554b43, roof=0x78615a;
  for(const y of [22,42,230,250]){
    box(-3,223,b.grade+y,b.grade+y+4,-958,-752,brick);
    box(-5,225,b.grade+y,b.grade+y+4,-958,-950,brick);
  }
  function officeWindowWest(x,z0,z1){
    box(x-3,x,b.grade+78,b.grade+195,z0,z1,glass);
    for(const z of [z0,z1])box(x-7,x+1,b.grade+72,b.grade+201,z-4,z+4,sill);
    for(const y of [75,198])box(x-8,x+1,b.grade+y,b.grade+y+6,z0-5,z1+5,sill);
    for(let z=z0+12;z<z1;z+=14)box(x-9,x-5,b.grade+80,b.grade+196,z,z+3,grille);
    box(x-10,x-6,b.grade+130,b.grade+133,z0,z1,grille);
  }
  officeWindowWest(-1,-930,-780);
  box(28,192,b.grade+80,b.grade+195,-955,-951,glass);
  for(const x of [28,192])box(x-4,x+4,b.grade+74,b.grade+202,-960,-950,sill);
  for(const y of [75,198])box(24,196,b.grade+y,b.grade+y+6,-961,-950,sill);
  for(let x=40;x<190;x+=14)box(x,x+3,b.grade+80,b.grade+196,-962,-958,grille);
  box(25,195,b.grade+130,b.grade+133,-963,-958,grille);
  for(const side of [-1,1]){
    const panel=meshBox(119,8,218,roof);
    panel.position.set(110+side*57,b.grade+273,-855);
    panel.rotation.z=-side*Math.atan2(25,114);
  }
  box(-12,232,b.grade+256,b.grade+264,-965,-745,sill);
  box(-12,0,b.grade+205,b.grade+240,-912,-798,brick);
  sign('管理室',-13,b.grade+222,-855,-Math.PI/2,110,30);
  // Low planter and fence stay outside the marked walking path.
  box(15,205,b.grade,b.grade+30,-742,-710,brick);
  for(let x=20;x<=200;x+=30){
    const shrub=meshBox(25,30,25,0x577748);
    shrub.position.set(x,b.grade+39,-726);
  }
  for(let x=0;x<=220;x+=22)box(x,x+3,b.grade+30,b.grade+76,-706,-703,grille);
  box(0,223,b.grade+67,b.grade+70,-706,-703,grille);
  sign('電梯・樓梯 →',1107,c.floorHeights[0]+235,-201,Math.PI,125,38);
  sign('大廳出口 ←',962,c.floorHeights[0]+175,440,Math.PI/2,105,32);
  sign('大樓出口 →',835,c.floorHeights[0]+170,-260,Math.PI/2,100,32);
  sign('1F 大廳 ↑',1100,c.floorHeights[0]+245,-336,0,120,35);

  const bollard=new T.Mesh(new T.CylinderGeometry(7,9,72,10),mat(grille));
  bollard.position.set(-95,b.grade+36,-910);scene.add(bollard);
  const cap=new T.Mesh(new T.CylinderGeometry(8,8,8,10),mat(sill));
  cap.position.set(-95,b.grade+66,-910);scene.add(cap);
  sign('西側出口・358巷',-88,b.grade+205,-1325,Math.PI/2,140,38);
  sign('4C 大樓入口',-102,b.grade+205,-1325,-Math.PI/2,140,38);
  const guard=meshBox(440,90,8,metal);guard.position.set(1125,b.grade+45,-1330);
  sign('大樓出入口',1100,-760,-337,Math.PI,130,40);
  // Flush all static boxes in a few draw calls.
  const dummy=new T.Object3D();
  for(const [color,list] of batches){
    const inst=new T.InstancedMesh(unit,mat(color),list.length);
    list.forEach(([x,y,z,w,h,d],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});
    scene.add(inst);
  }
  const cabin=coreMesh.userData.car;
  const brass=0xb29465, bronze=0x806648, inset=0x99866b;
  for(const z of [308,342,376]){
    const panel=meshBox(3,200,31,inset,cabin);panel.position.set(1308,110,z);
  }
  for(const z of [294,390]){
    const rail=meshBox(120,5,5,brass,cabin);rail.position.set(1247,95,z);
  }
  for(const z of [295,389]){
    const panel=meshBox(124,185,3,inset,cabin);panel.position.set(1248,112,z);
    for(const x of [1190,1302]){
      const seam=meshBox(3,190,4,brass,cabin);seam.position.set(x,110,z);
    }
  }
  const ceiling=meshBox(140,6,108,bronze,cabin);ceiling.position.set(1247,223,342);
  const lamp=new T.Mesh(new T.BoxGeometry(85,2,62),new T.MeshBasicMaterial({color:0xffe9b9}));
  lamp.position.set(1247,219,342);cabin.add(lamp);
  const displayCanvas=document.createElement('canvas');displayCanvas.width=512;displayCanvas.height=384;
  const displayCtx=displayCanvas.getContext('2d'),displayTex=new T.CanvasTexture(displayCanvas);
  displayTex.colorSpace=T.SRGBColorSpace;
  const display=new T.Mesh(new T.PlaneGeometry(75,56),new T.MeshBasicMaterial({map:displayTex}));
  display.position.set(1305,170,342);display.rotation.y=-Math.PI/2;cabin.add(display);
  let displayKey='';
  function updateDisplay(state){
    const nearest=c.floorHeights.reduce((best,h,i)=>Math.abs(h-state.height)<Math.abs(c.floorHeights[best]-state.height)?i:best,0);
    const arrow=state.moving?(state.target>state.floor?'↑':'↓'):'';
    const key=nearest+arrow;if(key===displayKey)return;displayKey=key;
    const ctx=displayCtx;ctx.fillStyle='#30271d';ctx.fillRect(0,0,512,384);
    ctx.strokeStyle='#d3b27a';ctx.lineWidth=8;ctx.strokeRect(5,5,502,374);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffe2a1';
    ctx.font='bold 120px sans-serif';ctx.fillText((nearest+1)+'F '+arrow,256,92);
    ctx.font='bold 43px sans-serif';ctx.fillStyle='#fff4db';
    ctx.fillText('到站請轉身',256,215);ctx.fillText('由身後開門處離開',256,284);
    displayTex.needsUpdate=true;
  }
  const entryPivot=new T.Group();entryPivot.position.set(c.entry4C.x,0,c.entry4C.z1);scene.add(entryPivot);
  const entryLeaf=meshBox(4,205,c.entry4C.z1-c.entry4C.z0,0x493128,entryPivot);
  entryLeaf.position.set(0,102.5,-(c.entry4C.z1-c.entry4C.z0)/2);
  const lobbyPivot=new T.Group();lobbyPivot.position.set(b.doorX0, c.floorHeights[0],b.north);scene.add(lobbyPivot);
  const lobbyLeaf=meshBox(b.doorX1-b.doorX0,230,4,0x668783,lobbyPivot);
  lobbyLeaf.position.set((b.doorX1-b.doorX0)/2,115,0);
  const avatar=createAvatar({THREE:T,scene,onError:console.error});
  avatar.load().catch(console.error);
  const dogs=(model.furniture||[]).filter(f=>f.category==='dog').slice(0,2).map(f=>{
    const rig=makeDogRig(T,f);scene.add(rig.root);return {rig,item:f,point:null,heading:Math.PI/2};
  });
  const leashes=createWorldLeashes({THREE:T,scene});
  let viewMode=0,dogLook=0;
  const viewNames=['第一人稱','第三人稱','瑪吉視角','莎拉視角'];
  const street=new URLSearchParams(location.search).get('entry')==='street';
  const entry=new URLSearchParams(location.search).get('entry');
  let p=street?{x:c.outdoor.streetX,z:b.streetZ,y:b.grade}:entry==='lift'?{x:1080,z:342,y:0}:entry==='stair'?{x:995,z:212,y:0}:{x:985,z:602,y:0};
  let yaw=street?Math.PI/2:entry==='lift'?Math.PI/2:entry==='stair'?0:Math.atan2(1080-985,602-342),pitch=0,third=false,entryOpen=street?0:1,lobbyOpen=0;
  // Review aid: ?cam=x,z,y,yawDeg,pitchDeg places the first-person camera (plan cm, yaw 0 = north, 90 = east).
  {const cam=new URLSearchParams(location.search).get('cam');if(cam){const [x,z,y,d,pd]=cam.split(',').map(Number);if([x,z,y,d].every(Number.isFinite)){p={x,z,y};yaw=d*Math.PI/180;pitch=(pd||0)*Math.PI/180;}}}
  let walking=false,elapsed=0,worldOutside=null,loadingOutside=false,palmBones=null,gateOpen=0,gateTarget=false;
  const followers=createCoreFollowers(nav,dogs.map((_,i)=>street?{x:c.outdoor.streetX-65-i*50,z:b.streetZ+(i?35:-35),y:b.grade}:{x:1000+i*35,z:625+i*25,y:0}),c);
  followers.reset(p);
  async function loadOutside(){
    if(loadingOutside||worldOutside)return;
    loadingOutside=true;
    try{
      const [{buildSite},{buildGarden},{buildStorefronts}]=await Promise.all([import('./site.js'),import('./garden.js'),import('./storefronts.js')]);
      worldOutside=new T.Group();worldOutside.position.y=b.grade;scene.add(worldOutside);
      buildSite(T,worldOutside);buildGarden(T,worldOutside);
      buildStorefronts(T,scene,0,0);
    }catch(error){console.error(error);loadingOutside=false;}
  }
  const keys=new Set(), joy=$('joy'),stick=$('stick');
  let joystick={x:0,y:0},joyId=null,lookId=null,lookX=0,lookY=0;
  addEventListener('keydown',e=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
    if(!e.repeat&&e.key.toLowerCase()==='v')toggleView();
    if(!e.repeat&&e.key.toLowerCase()==='e')$('actions').querySelector('button')?.click();
    keys.add(e.key.toLowerCase());
  });
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  function clearInput(){keys.clear();joystick={x:0,y:0};joyId=lookId=null;stick.style.transform='';}
  addEventListener('blur',clearInput);
  addEventListener('pageshow',e=>{if(e.persisted){clearInput();streetLink.suspend();frame.last=0;}});
  function joyMove(e){
    const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    const d=Math.max(36,Math.hypot(x,y));joystick={x:x/d,y:y/d};
    stick.style.transform='translate('+joystick.x*36+'px,'+joystick.y*36+'px)';
  }
  joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId);joyMove(e);});
  joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)joyMove(e);});
  const joyEnd=e=>{if(e.pointerId===joyId){joyId=null;joystick={x:0,y:0};stick.style.transform='';}};
  joy.addEventListener('pointerup',joyEnd);joy.addEventListener('pointercancel',joyEnd);
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',e=>{if(lookId!==null)return;lookId=e.pointerId;lookX=e.clientX;lookY=e.clientY;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(e.pointerId!==lookId)return;if(viewMode>=2)dogLook+=(e.clientX-lookX)*.004;else yaw+=(e.clientX-lookX)*.004;pitch=clamp(pitch-(e.clientY-lookY)*.004,-1.25,1.25);lookX=e.clientX;lookY=e.clientY;});
  const lookEnd=e=>{if(e.pointerId===lookId)lookId=null;};
  canvas.addEventListener('pointerup',lookEnd);canvas.addEventListener('pointercancel',lookEnd);
  function toggleView(){viewMode=(viewMode+1)%4;dogLook=0;third=viewMode===1;$('view').textContent='視角：'+viewNames[viewMode];}
  $('view').onclick=toggleView;
  const actions=$('actions');
  let actionKey='';
  function setActions(items){
    const key=items.map(a=>a[0]+':'+!!a[2]).join('|');
    if(key===actionKey)return;
    actionKey=key;actions.replaceChildren();actions.hidden=!items.length;
    for(const [label,fn,disabled] of items){const btn=document.createElement('button');btn.textContent=label;if(label==='散步')btn.id='worldHike';btn.disabled=!!disabled;btn.onclick=fn;actions.append(btn);}
  }
  const inCab=q=>q.x>l.x0+13&&q.x<l.x1-13&&q.z>l.doorZ0+13&&q.z<l.doorZ1-13;
  const near=(x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
  function routeTo(path){
    const url=new URL(path,location.href),device=new URLSearchParams(location.search).get('device');
    if(device)url.searchParams.set('device',device);
    location.href=url.href;
  }
  function walkStreet(){location.href=walkLinkHref(location.href,location.search);}
  function returnHome(){routeTo('./index.html?worldReturn=1');}
  function frame(now){
    const dt=Math.min(.05,Math.max(0,(now-(frame.last||now))/1000));frame.last=now;elapsed+=dt;
    const old={...p},ls=lift.state;
    const threshold=q=>q.z>l.doorZ0-18&&q.z<l.doorZ1+18&&Math.abs(q.x-l.doorX)<25&&Math.abs(q.y-c.floorHeights[ls.floor])<35;
    const occupied=threshold(p)||followers.dogs.some(d=>threshold(d.point));
    lift.update(dt,occupied);
    const nextLift=lift.state;
    if(nextLift.height!==ls.height){
      p=carryPassenger(p,c,ls,nextLift);
      for(const d of followers.dogs)d.point=carryPassenger(d.point,c,ls,nextLift);
      followers.reset(p);
    }
    entryOpen+=((Math.abs(p.y)<40&&near(c.entry4C.x,602,150)?1:0)-entryOpen)*(1-Math.exp(-dt*8));
    lobbyOpen+=((Math.abs(p.y-c.floorHeights[0])<70&&(near(1100,b.north,125)||followers.dogs.some(d=>Math.abs(d.point.y-c.floorHeights[0])<70&&Math.hypot(d.point.x-1100,d.point.z-b.north)<180))?1:0)-lobbyOpen)*(1-Math.exp(-dt*8));
    const state={...lift.state,entryOpen:entryOpen>.92,lobbyOpen:lobbyOpen>.92,gateOpen:gateOpen>.92};
    const f=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-joystick.y;
    const r=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+joystick.x;
    const norm=Math.max(1,Math.hypot(f,r)),speed=155*dt/norm;
    const dx=(Math.sin(yaw)*f+Math.cos(yaw)*r)*speed, dz=(-Math.cos(yaw)*f+Math.sin(yaw)*r)*speed;
    if(!state.moving) {
      p=nav.move(p,dx,dz,state);
      if(streetLink.crossed(old,p,dx))walkStreet();
    }
    walking=Math.hypot(p.x-old.x,p.z-old.z)>.01;
    entryPivot.rotation.y=Math.PI/2*entryOpen;
    lobbyPivot.rotation.y=Math.PI/2*lobbyOpen;
    coreMesh.userData.setLiftState(state);updateDisplay(state);
    gateOpen+=((gateTarget?1:0)-gateOpen)*(1-Math.exp(-dt*6));
    coreMesh.userData.setGateOpen(gateOpen);
    const dogPrevious=followers.dogs.map(d=>({...d.point}));
    if(!state.moving)followers.update(p,dt,state,yaw);
    dogs.forEach((dog,i)=>{
      const d=followers.dogs[i];
      const speed=Math.hypot(d.point.x-dogPrevious[i].x,d.point.z-dogPrevious[i].z)/(dt||1);
      dog.rig.update(dt,{x:d.point.x,y:d.point.z,heading:d.heading,state:dogMotion(speed,elapsed,i),speed});
      dog.rig.root.position.y=d.point.y;
    });
    const floorIndex=c.floorHeights.findIndex(h=>Math.abs(h-p.y)<35);
    const atStreet=p.x< -180&&Math.abs(p.z-c.outdoor.gateZ)<160&&p.y<b.grade+30;
    const inLobby=p.x<945||p.z<-50;
    $('floor').textContent=atStreet?'街道・大樓外':floorIndex>=0?(floorIndex+1)+'F・'+(floorIndex===3?'4C 門廳':floorIndex===0?'入口大廳':'梯廳'):'電梯・樓梯';
    $('status').textContent=state.moving?'電梯行進中':streetLink.nearGate(p)?'繼續向西走可進入散步路線':atStreet?'街道步行區':inLobby?'往街道入口': '沿走廊前往電梯或樓梯';
    const items=[];
    if(Math.abs(p.y)<35&&near(c.entry4C.x,602,95))items.push(['返回 4C 室內',returnHome]);
    if(!state.moving&&inCab(p)&&state.open>.9){
      const ready=followers.dogs.every(d=>liftDogPassenger(d.point,c,state.height));
      for(let i=0;i<4;i++)items.push([(i+1)+'F',()=>lift.request(i),!ready]);
      if(!ready)$('status').textContent='等狗狗進入電梯';
    }else if(floorIndex>=0&&near(1125,342,145)){
      if(state.floor===floorIndex&&state.open>.9&&p.x>l.doorX)$('status').textContent='請走進電梯內側，讓出門檻';
      items.push(['呼叫電梯',()=>lift.request(floorIndex)]);
    }
    if(Math.abs(p.y-b.grade)<40&&near(-94,b.streetZ,190)){
      items.push([gateTarget?'關大門':'開大門',()=>{gateTarget=!gateTarget;}]);
    }
    if(atStreet){
      items.push(['散步',walkStreet]);
      items.push(['散步路線地圖',()=>{routeTo('./hike.html');}]);
    }
    setActions(items);
    if(p.z<0||p.y<-850)loadOutside();
    avatar.update({x:p.x,z:p.z,yaw,walking,crouched:false,visible:third,dt});
    avatar.root.position.y=p.y;
    avatar.root.updateMatrixWorld(true);
    // Resolve the loaded skeleton's palms once, after the avatar has loaded.
    if(!palmBones && third){
      const found={};avatar.root.traverse(n=>{if(n.isBone)found[n.name.toLowerCase()]=n;});
      if(found.palml&&found.palmr)palmBones=[found.palml,found.palmr];
    }
    const forward=new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
    const right=new T.Vector3(Math.cos(yaw),0,Math.sin(yaw));
    const hands=third&&palmBones&&avatar.root.visible
      ?palmBones.map(bone=>bone.localToWorld(new T.Vector3(0,.18,0)))
      :[-1,1].map(side=>new T.Vector3(p.x,p.y+92,p.z).addScaledVector(forward,24).addScaledVector(right,side*22));
    leashes.update({hands,tips:dogs.map(d=>worldDogTip(T,d.rig.root,d.item))});
    dogs.forEach((d,i)=>{d.rig.root.visible=viewMode!==i+2;});
    const cabinView=inCab(p);
    const fov=cabinView?95:70;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.rotation.order='YXZ';camera.rotation.y=-yaw;camera.rotation.x=pitch;
    if(viewMode>=2 && dogs[viewMode-2]){
      const d=followers.dogs[viewMode-2],eye=dogEye(d.point,d.heading);
      camera.position.set(eye.x,eye.y,eye.z);camera.rotation.y=eye.rotationY-dogLook;
    }else if(third){
      const view=coreCamera(nav,p,yaw,state),back=view.point;
      if(inCab(p)){
        // Elevated cabin corner view keeps the family together in the frame.
        const x=clamp(p.x+(p.x> (l.x0+l.x1)/2?-1:1)*105,l.x0+8,l.x1-8),z=clamp(p.z+85,l.z0+8,l.z1-8);
        camera.position.set(x,p.y+185,z);
        const center=new T.Vector3(p.x,p.y+75,p.z);
        for(const d of followers.dogs)center.add(new T.Vector3(d.point.x,d.point.y+30,d.point.z));
        center.multiplyScalar(1/3);camera.lookAt(center);
      }else if(view.eye){avatar.root.visible=false;camera.position.set(p.x,p.y+160,p.z);}
      else{
        camera.position.set(back.x,back.y+205,back.z);
        camera.lookAt(p.x+Math.sin(yaw)*45,p.y+135,p.z-Math.cos(yaw)*45);
      }
    }else camera.position.set(p.x,p.y+160,p.z);
    renderer.render(scene,camera);requestAnimationFrame(frame);
  }
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  requestAnimationFrame(frame);
}
