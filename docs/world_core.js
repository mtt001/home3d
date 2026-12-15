import * as T from 'three';
import {createCoreNav,createLift} from './world_core_nav.js';
import {createAvatar} from './avatar_rig.js';
import {makeDogRig} from './dog_rig.js';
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
  const model=await response.json(), c=model.buildingCore;
  const nav=createCoreNav(c), lift=createLift(c), l=c.lift, b=c.lobby, s=c.stairs;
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
  for(const w of nav.plan.walls) box(w.x0,w.x1,w.y0,w.y1,w.z0,w.z1,w.kind==='rail'?trim:wall);
  // Floor plates follow the same plan used for walking.
  for(let i=0;i<4;i++){
    const y=c.floorHeights[i];
    box(945,1324,y-14,y,400,700,floor);
    box(960,1110,y-14,y,200,400,floor);
    if(i===0) box(960,1105,y-18,y-14,-30,200,trim);
    if(i===3)continue;
    const top=c.floorHeights[i+1], mid=(y+top)/2;
    box(s.x0,s.x3,mid-14,mid,-35,100,floor);
    const n=Math.round((top-y)/2/17);
    for(let k=0;k<n;k++){
      const a=100+300*k/n, d=100+300*(k+1)/n;
      const low=y+(mid-y)*(n-k)/n, high=mid+(top-mid)*(k+1)/n;
      box(s.x0,s.x1,low-18,low,a,d,tread);
      box(s.x2,s.x3,high-18,high,a,d,tread);
    }
    // Rail cap follows the central divider.
    box(s.x1-2,s.x2+2,y+96,top+96,100,400,metal);
  }
  box(b.west,960,c.floorHeights[0]-15,c.floorHeights[0],b.north,685,floor);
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
    box(0,820,y-15,top,0,south,facade);
    box(1339,east,y-15,top,i>=2?420:0,south,facade);
    box(820,1339,y-15,top,700,south,facade);
    if(i>0){
      box(820,945,y-15,top,0,562,facade);
      box(820,945,y-15,top,641,700,facade);
    }
    box(0,east,y-18,y, south,south+12,trim);
  }
  // Lobby enclosure and interior ceiling.
  box(945,1170,-1020,-720,-200,-185,wall);
  box(945,960,-1020,-720,-185,-50,wall);
  box(945,1339,300,315,-50,700,trim);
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
    sign((i+1)+'F  電梯',1032,y+240,201,0,95,30);
    sign((i+1)+'F  樓梯 →',1322,y+180,480,Math.PI/2,90,30);
  }
  sign('4C',961,150,650,Math.PI/2,38,24);
  const office=meshBox(220,260,190,wall);office.position.set(110,b.grade+130,-855);
  sign('管理室',222,b.grade+165,-855,Math.PI/2,100,36);
  const gatePost=meshBox(10,220,10,metal);gatePost.position.set(-95,b.grade+110,-1325);
  sign('西側出口 · 358巷',-88,b.grade+205,-1325,Math.PI/2,140,38);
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
  const cabin=new T.Group();scene.add(cabin);
  const cabFloor=meshBox(145,12,230,floor,cabin);cabFloor.position.set(1032.5,-6,85);
  const back=meshBox(145,250,8,metal,cabin);back.position.set(1032.5,125,-26);
  for(const x of [964,1101]){const m=meshBox(8,250,230,metal,cabin);m.position.set(x,125,85);}
  const doors=[];
  for(let i=0;i<4;i++){
    const group=new T.Group();group.position.y=c.floorHeights[i];scene.add(group);
    const left=meshBox(50,220,6,metal,group),right=meshBox(50,220,6,metal,group);
    doors.push({left,right});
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
    const rig=makeDogRig(T,f);scene.add(rig.root);return {rig,point:null,heading:Math.PI/2};
  });
  const street=new URLSearchParams(location.search).get('entry')==='street';
  let p=street?{x:c.outdoor.streetX,z:b.streetZ,y:b.grade}:{x:985,z:602,y:0};
  let yaw=street?Math.PI/2:Math.atan2(1032-985,602-200),pitch=0,third=false,entryOpen=street?0:1,lobbyOpen=0;
  let walking=false,elapsed=0,trail=[],lastTrail=0,worldOutside=null,loadingOutside=false;
  for(let i=0;i<dogs.length;i++) dogs[i].point=street?{x:c.outdoor.streetX-65-i*50,z:b.streetZ+(i?35:-35),y:b.grade}:{x:1000+i*35,z:625+i*25,y:0};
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
  addEventListener('blur',()=>{keys.clear();joystick={x:0,y:0};joyId=lookId=null;stick.style.transform='';});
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
  canvas.addEventListener('pointermove',e=>{if(e.pointerId!==lookId)return;yaw+=(e.clientX-lookX)*.004;pitch=clamp(pitch-(e.clientY-lookY)*.004,-1.25,1.25);lookX=e.clientX;lookY=e.clientY;});
  const lookEnd=e=>{if(e.pointerId===lookId)lookId=null;};
  canvas.addEventListener('pointerup',lookEnd);canvas.addEventListener('pointercancel',lookEnd);
  function toggleView(){third=!third;$('view').textContent=third?'切換第一人稱':'切換第三人稱';}
  $('view').onclick=toggleView;
  const actions=$('actions');
  let actionKey='';
  function setActions(items){
    const key=items.map(a=>a[0]+':'+!!a[2]).join('|');
    if(key===actionKey)return;
    actionKey=key;actions.replaceChildren();actions.hidden=!items.length;
    for(const [label,fn,disabled] of items){const btn=document.createElement('button');btn.textContent=label;if(label==='帶狗散步')btn.id='worldHike';btn.disabled=!!disabled;btn.onclick=fn;actions.append(btn);}
  }
  const inCab=q=>q.x>l.doorX0+13&&q.x<l.doorX1-13&&q.z>l.z0+13&&q.z<l.z1-35;
  const near=(x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
  function routeTo(path){
    const url=new URL(path,location.href),device=new URLSearchParams(location.search).get('device');
    if(device)url.searchParams.set('device',device);
    location.href=url.href;
  }
  function returnHome(){routeTo('./index.html?worldReturn=1');}
  function frame(now){
    const dt=Math.min(.05,Math.max(0,(now-(frame.last||now))/1000));frame.last=now;elapsed+=dt;
    const old={...p},ls=lift.state;
    const threshold=q=>q.x>l.doorX0-18&&q.x<l.doorX1+18&&Math.abs(q.z-l.z1)<25&&Math.abs(q.y-c.floorHeights[ls.floor])<35;
    const occupied=threshold(p)||dogs.some(d=>threshold(d.point));
    lift.update(dt,occupied);
    if(ls.moving&&inCab(p))p.y=lift.state.height;
    for(const d of dogs)if(ls.moving&&inCab(d.point))d.point.y=lift.state.height;
    entryOpen+=((Math.abs(p.y)<40&&near(c.entry4C.x,602,150)?1:0)-entryOpen)*(1-Math.exp(-dt*8));
    lobbyOpen+=((Math.abs(p.y-c.floorHeights[0])<70&&near(1100,b.north,125)?1:0)-lobbyOpen)*(1-Math.exp(-dt*8));
    const state={...lift.state,entryOpen:entryOpen>.92,lobbyOpen:lobbyOpen>.92};
    const f=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-joystick.y;
    const r=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+joystick.x;
    const norm=Math.max(1,Math.hypot(f,r)),speed=155*dt/norm;
    if(!state.moving) p=nav.move(p,(Math.sin(yaw)*f+Math.cos(yaw)*r)*speed,(-Math.cos(yaw)*f+Math.sin(yaw)*r)*speed,state);
    walking=Math.hypot(p.x-old.x,p.z-old.z)>.01;
    entryPivot.rotation.y=Math.PI/2*entryOpen;
    lobbyPivot.rotation.y=Math.PI/2*lobbyOpen;
    cabin.position.y=state.height;
    doors.forEach(({left,right},i)=>{
      const o=state.floor===i&&!state.moving?state.open:0;
      left.position.set(l.doorX0+25-50*o,c.floorHeights[i]+110,200);
      right.position.set(l.doorX1-25+50*o,c.floorHeights[i]+110,200);
    });
    // Follow the player's recorded path so dogs negotiate turns and stairs.
    if(state.moving){trail=[{...p}];dogs.forEach(d=>{d.cursor=0;});}

    if(elapsed-lastTrail>.08){
      if(!trail.length||Math.hypot(p.x-trail.at(-1).x,p.z-trail.at(-1).z)>6||Math.abs(p.y-trail.at(-1).y)>6){
        trail.push({...p});if(trail.length>1000){trail.shift();dogs.forEach(d=>d.cursor=Math.max(0,(d.cursor||0)-1));}
      }
      lastTrail=elapsed;
    }
    dogs.forEach((d,i)=>{
      d.cursor??=0;
      while(d.cursor<trail.length-1 && Math.hypot(trail[d.cursor].x-d.point.x,trail[d.cursor].z-d.point.z)<30 &&
        Math.abs(trail[d.cursor].y-d.point.y)<15)d.cursor++;
      const base=trail[d.cursor]||p;
      const prevMark=trail[Math.max(0,d.cursor-1)]||base;
      const vx=base.x-prevMark.x,vz=base.z-prevMark.z,len=Math.hypot(vx,vz)||1;
      let target={x:base.x+(i?1:-1)*(-vz/len||1)*20,z:base.z+(i?1:-1)*vx/len*20};
      if(inCab(p)&&(inCab(d.point)||(d.point.x>995&&d.point.x<1069&&d.point.z<245)))target={x:1032+(i?22:-22),z:100};
      const dx=target.x-d.point.x,dz=target.z-d.point.z,dist=Math.hypot(dx,dz);
      const step=Math.min(dist,180*dt),prev=d.point;
      if(!state.moving&&dist>1)d.point=nav.move(d.point,dx*step/dist,dz*step/dist,state);
      const moved=Math.hypot(d.point.x-prev.x,d.point.z-prev.z);
      if(moved>.01)d.heading=Math.atan2(d.point.z-prev.z,d.point.x-prev.x);
      d.rig.update(dt,{x:d.point.x,y:d.point.z,heading:d.heading,state:moved>.01?'walk':'stand',speed:moved/dt||0});
      d.rig.root.position.y=d.point.y;
    });
    const floorIndex=c.floorHeights.findIndex(h=>Math.abs(h-p.y)<35);
    const atStreet=p.x< -180&&Math.abs(p.z-c.outdoor.gateZ)<160&&p.y<b.grade+30;
    const inLobby=p.x<945||p.z<-50;
    $('floor').textContent=atStreet?'街道 · 大樓外':floorIndex>=0?(floorIndex+1)+'F · '+(floorIndex===3?'4C 門廳':floorIndex===0?'入口大廳':'梯間'):'樓梯 / 電梯';
    $('status').textContent=state.moving?'電梯行進中':atStreet?'街道步行區':inLobby?'往街道入口': '沿走廊前往電梯或樓梯';
    const items=[];
    if(Math.abs(p.y)<35&&near(c.entry4C.x,602,95))items.push(['返回 4C 室內',returnHome]);
    if(!state.moving&&inCab(p)&&state.open>.9){
      const ready=dogs.every(d=>inCab(d.point));
      for(let i=0;i<4;i++)items.push([(i+1)+'F',()=>lift.request(i),!ready]);
      if(!ready)$('status').textContent='等狗狗進入電梯';
    }else if(floorIndex>=0&&near(1032,220,155)){
      if(state.floor===floorIndex&&state.open>.9&&p.z<200)$('status').textContent='請走進電梯內側，讓出門檻';
      items.push(['呼叫電梯',()=>lift.request(floorIndex)]);
    }
    if(atStreet){
      items.push(['帶狗散步',()=>{routeTo('./walk3d/walk3d.html?from=core');}]);
      items.push(['散步路線地圖',()=>{routeTo('./hike.html');}]);
    }
    setActions(items);
    if(p.z<0||p.y<-850)loadOutside();
    avatar.update({x:p.x,z:p.z,yaw,walking,crouched:false,visible:third,dt});
    avatar.root.position.y=p.y;
    camera.rotation.order='YXZ';camera.rotation.y=-yaw;camera.rotation.x=pitch;
    if(third){
      const back=nav.move(p,-Math.sin(yaw)*240,Math.cos(yaw)*240,state);
      camera.position.set(back.x,back.y+205,back.z);
      camera.lookAt(p.x+Math.sin(yaw)*45,p.y+135,p.z-Math.cos(yaw)*45);
    }else camera.position.set(p.x,p.y+160,p.z);
    renderer.render(scene,camera);requestAnimationFrame(frame);
  }
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  requestAnimationFrame(frame);
}
