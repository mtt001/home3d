import assert from 'node:assert/strict';
import {createDaylight} from '../docs/daylight.js';
import {contactCases} from "./rhsite_contacts.mjs";
// S2 inputs for the live controller. Includes station targets and the same
// time windows as the exercise library. No page, renderer or network.
import {readFileSync} from 'node:fs';
import {activities} from '../docs/activity_panel.js';
import {day,storyDay,station} from '../docs/owner_life.js';
import {DAILY} from '../docs/life_daily.js';
import {createNav} from '../docs/fpv_nav.js';
import {FITNESS,WARMUP,STRETCH,MOBILITY,TAICHI,YOGA,DYNAMIC,BADUANJIN,movePose} from '../docs/avatar_exercise.js';
import {LOOKS} from '../docs/outfit_variants.js';
import {createToonMode} from '../docs/toon.js';
import {autoOutfit} from '../docs/outfit_choice.js';
import {createRainTrip} from '../docs/world/journey_rain_trip.js';

function toon(T,a,period){
  // No image output: only exercise material replacement and restoration.
  const old=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({
    createLinearGradient:()=>({addColorStop(){}}),fillRect(){}
  })})};
  try{
    const mode=createToonMode(T,a.root.parent,{addEventListener(){},setAttribute(){},classList:{toggle(){}}});
    const scene=a.root.parent,sky=scene.background,sun=new T.DirectionalLight();
    const events=new EventTarget(),add=globalThis.addEventListener,remove=globalThis.removeEventListener;
    globalThis.addEventListener=events.addEventListener.bind(events);
    globalThis.removeEventListener=events.removeEventListener.bind(events);
    scene.background=new T.Color();
    const lamp=new T.PointLight(),coat=a.root.getObjectByName('outfit-baked');
    const original=coat.material;
    const lights=createDaylight({THREE:T,scene,hemisphere:new T.HemisphereLight(),sun,
      fill:new T.DirectionalLight(),interiorLights:[lamp],toon:mode});
    lights.setPeriod(period);
    assert.equal(lamp.intensity>0,period==='night');
    assert.equal(sun.intensity>1,period==='day');
    mode.setEnabled(true);
    assert.ok(coat.material.isMeshToonMaterial);
    const leg=a.root.getObjectByName('real-trousers');
    if(leg)assert.ok(leg.material.isMeshToonMaterial&&leg.material.vertexColors);
    return ()=>{
      mode.setEnabled(false);
      assert.equal(coat.material,original);
      if(leg)assert.equal(leg.material.normalMap,coat.material.normalMap);
      lights.dispose();scene.background=sky;
      globalThis.addEventListener=add;globalThis.removeEventListener=remove;
    };
  }finally{globalThis.document=old}
}

export function* extra({T,pet,sit,pose}){
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  if(process.env.CONTACTS){yield* contactCases(T,model);return}
  const nav=createNav(model,()=>model.furniture);
  const auto=!process.env.DAY;
  const outfit=(scene,exercising=false)=>a=>{
    const kind=autoOutfit({scene,exercising,ms:Date.UTC(2026,11,30,4)});
    a.hide();a.setOutfit(kind);
    if(a.outfit!==kind)throw Error('wrong garment '+scene);
  };
  const ids=new Set([...activities.flatMap(o=>o.scenes??[]),...[...day,...storyDay].map(row=>row[1]),
    ...Object.keys(DAILY),'wash','bowls','eat','wake','brush']);
  const duration={brew:48,juice:56,feed:48,coffee:40,read:20,pad:20,phone:15,fridge:14,brush:16,
    cook:42,tv:15,desk:12,sleep:7,wake:7,wash:22,bowls:58,drink:18};
  for(const id of ids){
    const spot=station(id,model.furniture,nav,nav.spawn());
    const at={x:spot?.seat?.x??spot?.end?.x??0,z:spot?.seat?.y??spot?.end?.y??0,
      yaw:spot?.yaw??0,seated:!!spot?.seat,seatOffset:spot?.seat?.seatOffset??0};
    const seconds=duration[id]??Math.min(DAILY[id]?.lasts??10,18);

    yield [(auto?'auto/':'')+id,seconds,t=>({...at,life:{...spot,id,t,weight:1,choreography:true}}),at,auto?outfit(id):undefined];
  }
  const moves=new Map([...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...TAICHI,...YOGA,...DYNAMIC,...BADUANJIN].map(m=>[m.id,m]));
  moves.set('jog',{id:'jog',seconds:6});
  for(const move of moves.values()){
    const seconds=move.seconds??move.repTime*(move.perSide?2:1);
    const step=t=>({exercise:{pose:movePose(pose,move,t)}});
    yield [(auto?'sport/':'exercise/')+move.id,seconds,step,step(0),auto?outfit(move.id,true):undefined];
  }
  const walk=t=>({walking:true,freeWalk:true,z:-72*t,walkDistance:72*t});

  const feed=station('feed',model.furniture,nav,nav.spawn());
  yield ['serve',27,t=>({life:{...feed,id:'feed',fromKitchen:true,choreography:true,weight:1,t}}),{},outfit('feed')];
  yield ['rain',4,t=>walk(t),{},a=>{
    const trip=createRainTrip();trip.update(true,1);
    if(!trip.wet)throw Error('rain disabled');
    outfit('walk')(a);a.setGear({cap:true,pack:true});
  }];
  yield ['pet',3,pet];
  yield ['both leads',4,t=>{
    const dogs=[-1,1].map((sign,i)=>({id:'狗-'+(i+1),x:sign*32,y:-72*t-32,d:20,h:42,heading:0,
      harnessTip:new T.Vector3(sign*32,38,-72*t-32)}));
    return {...walk(t),dogs,leashDogs:dogs,holdLeash:true,leashes:true};
  },{},a=>{a.hide();a.setOutfit('jacket');a.setGear({cap:true,pack:true})}];
  yield ['hike',4,walk,{},a=>{a.hide();a.setGear({cap:true,pack:true});a.setOutfit('jacket')}];
  yield ['stairs',4,t=>{
    const y=Math.floor(54*t/29)*16;
    return {...walk(t),walkDistance:54*t*Math.hypot(29,16)/29,z:-54*t,
      stairAt:Object.assign((x,z)=>Math.floor(-z/29)*16-y,{y})};
  }];
  yield ['sofa',4,t=>({seated:t<3})];
  yield ['crouch',3,t=>({crouched:t<2})];
  for(const kind of ['day',...Object.keys(LOOKS)]){
    yield ['look/'+kind,4,t=>t<2?walk(t):{seated:true,z:-144},{},a=>{a.hide();a.setOutfit(kind)}];
    if(kind!=='day')yield ['change/'+kind,4,(t,a)=>{
      if(t===2)a.setOutfit(kind,true);
      return walk(t);
    }];
  }
  for(const period of ['day','night'])yield ['toon/'+period,3,walk,{},a=>toon(T,a,period)];
}
