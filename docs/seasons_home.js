// 四季生活: the season follows the date in Taipei, or what was chosen under 更多. Outdoors it drives the
// foliage tints the site already has (weather.js); indoors a few small things appear on free surfaces.
// Nothing seasonal on: no mesh visible, no work per frame.
import {observeSeason} from './weather.js';
import {seasonOf} from './season_clock.js';
import {paintedGeometry} from './world/layers/vegetation.js';

export const KEY='home3d.season';
export const CHOICES=[['auto','自動'],['spring','春'],['summer','夏'],['autumn','秋'],['winter','冬'],
  ['christmas','聖誕'],['newyear','過年'],['original','原始']];
// Lunar new year's day. Decorations go up two weeks before and stay ten days.
export const NEW_YEAR=['2026-02-17','2027-02-06','2028-01-26','2029-02-13','2030-02-03','2031-01-23','2032-02-11',
  '2033-01-31','2034-02-19','2035-02-08','2036-01-28'];
export const taipeiDay=now=>new Date(+now+28800000).toISOString().slice(0,10);
const DAY=86400000;
export function festivalOf(day){
  if(day.slice(5,7)==='12')return 'christmas';
  return NEW_YEAR.some(d=>{const gap=(Date.parse(day)-Date.parse(d))/DAY;return gap>=-14&&gap<=10;})?'newyear':null;
}
/** What a choice means on a date: the season the foliage takes and the festival, if any. */
export function plan(choice,now=new Date()){
  const day=taipeiDay(now);
  if(choice==='original')return {season:'original',festival:null};
  if(choice==='christmas'||choice==='newyear')return {season:'winter',festival:choice};
  if(choice==='auto')return {season:seasonOf(day),festival:festivalOf(day)};
  return {season:choice,festival:null};
}
export const decorOf=(season,festival)=>[season==='summer'&&'fan',season==='winter'&&'blanket',festival].filter(Boolean);

// Where each thing sits: on one piece of furniture, in that piece's own centimetres.
export const SPOTS={
  christmas:{on:'玄關-4',x:-13,y:105,z:0,r:11},   // the shoe cabinet's top, between the green bag and the white box
  newyear:{on:'玄關-4',x:-13,y:105,z:0,r:11},
  blanket:{on:'客廳-2',x:8,y:42,z:-83,r:26},      // the far end of the sofa bed, clear of where the dogs sit
  fan:{on:'客廳-7',x:0,y:0,z:0,r:20},
};
/** Plan position of a spot, or null when its furniture is gone or something else now stands there. */
export function place(name,items){
  const s=SPOTS[name],f=items.find(i=>i.id===s.on);
  if(!f||f.visible===false)return null;
  const a=f.angle||0,c=Math.cos(a),q=Math.sin(a),x=f.x+s.x*c-s.z*q,y=f.y+s.x*q+s.z*c,h=(f.elev||0)+s.y;
  if(name==='fan')return {x,y,h,angle:a};
  const taken=items.some(o=>{
    if(o===f||o.visible===false||o.category==='dog'||(o.elev||0)+o.h<=h+1||(o.elev||0)>h+30)return false;
    const b=o.angle||0,dx=x-o.x,dy=y-o.y,u=dx*Math.cos(b)+dy*Math.sin(b),v=-dx*Math.sin(b)+dy*Math.cos(b);
    return Math.abs(u)<o.w/2+s.r*.6&&Math.abs(v)<o.d/2+s.r*.6;
  });
  return taken?null:{x,y,h,angle:a};
}

// Each arrangement is one mesh with painted corners: one draw call.
function build(T,name){
  const parts=[],add=(g,c,x=0,y=0,z=0)=>parts.push([g.translate(x,y,z),c]);
  const ball=(r,c,x,y,z)=>add(new T.IcosahedronGeometry(r,0),c,x,y,z);
  if(name==='christmas'){
    add(new T.CylinderGeometry(4,3,5,10),0x9c4a32,0,2.5,0);
    for(const [r,h,y] of [[11,13,11],[8.5,11,19],[6,10,26]])add(new T.ConeGeometry(r,h,10),0x2f6b41,0,y,0);
    for(let i=0;i<14;i++){const y=7+i*1.55,r=10.4-i*.6,a=i*2.4;ball(1.1,[0xd0433c,0xe8b84a,0xf2f0ea][i%3],r*Math.cos(a),y,r*Math.sin(a));}
    ball(2,0xf0c24b,0,32,0);
    add(new T.BoxGeometry(6,6,6),0xb23a3a,7,3,11);add(new T.BoxGeometry(6.4,1.2,1.6),0xf0c24b,7,6,11);
  }else if(name==='newyear'){
    add(new T.CylinderGeometry(7,5,10,14),0xb52d25,0,5,0);add(new T.CylinderGeometry(7.4,7.4,1.4,14),0xd9a93f,0,9.6,0);
    for(const [r,x,y,z] of [[8,0,17,0],[6,-4,22,2],[6,4,21,-2],[4.5,0,27,0]])ball(r,0x3f7a35,x,y,z);
    for(let i=0;i<16;i++){const a=i*2.4,y=13+i,r=i<10?8.2:5.4;ball(1.7,0xf29423,r*Math.cos(a),y,r*Math.sin(a));}
    // Two plain red hangings with gold ends: no words to get wrong.
    for(const x of [-10,10]){
      add(new T.BoxGeometry(5,26,1),0xc22f28,x,16,4);
      for(const y of [2.5,29.5])add(new T.BoxGeometry(6,1.6,1.6),0xd9a93f,x,y,4);
    }
  }else if(name==='blanket'){
    for(const [w,h,d,c,y] of [[54,4,26,0xb4593c,2],[52,4,24,0xc9744a,6],[50,2.4,22,0xb4593c,9.2]])add(new T.BoxGeometry(w,h,d),c,0,y,0);
    for(const x of [-14,14])add(new T.BoxGeometry(4,10.8,26.4),0xead9b8,x,5.4,0);
  }else for(let j=0;j<3;j++){
    // The window fan's blades, about their hub, to be turned.
    const a=j*Math.PI*2/3;
    add(new T.SphereGeometry(1,10,6).scale(8.3,4.2,.8).translate(9.6,0,0).rotateZ(a),0xc1bdb4);
  }
  const mesh=new T.Mesh(paintedGeometry(T,parts),new T.MeshLambertMaterial({vertexColors:true}));
  mesh.geometry.computeVertexNormals();mesh.name='season-'+name;mesh.raycast=()=>{};
  return mesh;
}

/** The standing fan is one merged mesh: fold its still blades away into the hub, or put them back. */
export function stillBlades(T,group,hub,hide){
  const c=new T.Color(0xc1bdb4);
  for(const mesh of group?.children??[]){
    const p=mesh.geometry?.attributes.position,col=mesh.geometry?.attributes.color;
    if(!p||!col)continue;
    const keep=mesh.userData.blades??=p.array.slice();
    p.array.set(keep);
    if(hide)for(let i=0;i<p.count;i++)if(Math.abs(col.getX(i)-c.r)<.004&&Math.abs(col.getY(i)-c.g)<.004&&Math.abs(col.getZ(i)-c.b)<.004)
      p.setXYZ(i,0,hub,4);
    p.needsUpdate=true;
  }
}

let current=null;
export const homeSeasons=()=>current;

export function installSeasons({T,scene,groups,getItems,cx,cy,now=()=>new Date(),
    storage=globalThis.localStorage,select=globalThis.document?.getElementById('weatherSeason')}){
  const root=new T.Group();root.name='season-decor';root.userData.excludeFromAR=true;scene.add(root);
  const made={},fanHub=()=>{const f=getItems().find(i=>i.id===SPOTS.fan.on);return f?f.h-f.w*.48-1:0;};
  let choice='auto',season='original',wanted=[],age=0,day='',spinning=null,hot=false;
  try{const v=storage?.getItem(KEY);if(CHOICES.some(([id])=>id===v))choice=v;}catch{}
  function fan(on){
    const group=groups.get(SPOTS.fan.on);
    if(spinning===group&&on)return;
    if(spinning)stillBlades(T,spinning,fanHub(),false);
    spinning=on&&group||null;
    if(spinning)stillBlades(T,spinning,fanHub(),true);
  }
  function arrange(){
    const items=getItems();
    for(const name of wanted)if(!made[name])root.add(made[name]=build(T,name));
    for(const [name,mesh] of Object.entries(made)){
      const at=wanted.includes(name)&&place(name,items),group=at&&groups.get(SPOTS[name].on);
      mesh.visible=!!group&&group.visible!==false;
      if(!mesh.visible)continue;
      // Squeezed furniture (a low wall-height setting) carries what stands on it down too.
      const k=group.scale.y;
      if(name==='fan'){
        const hub=fanHub();
        mesh.position.set(at.x-cx+Math.sin(-at.angle)*4,hub*k,at.y-cy+Math.cos(at.angle)*4);
      }else mesh.position.set(at.x-cx,at.h*k,at.y-cy);
      mesh.rotation.y=-at.angle;
    }
    fan(!!made.fan?.visible);
  }
  function show(next){
    season=next;
    const meant=plan(choice,now());
    // The festival belongs to the date or the choice, not to a season picked elsewhere.
    wanted=decorOf(season,meant.season===season?meant.festival:null);
    if(hot&&choice==='auto'&&meant.season===season&&!wanted.includes('fan'))wanted.push('fan');
    arrange();
  }
  function apply(){
    day=taipeiDay(now());
    const next=plan(choice,now()).season;
    // The page's own 季節 list stays the one switch for the foliage.
    if(select){select.value=next;select.dispatchEvent(new Event('change'));}
    if(season===next||!select)show(next);
  }
  // The trees outside the window: thinner in winter, never bare; some blossom in spring; in autumn only
  // part of the leaves turn. (weather.js has just painted them when this runs.)
  const summer=new Map();
  const leaves=each=>scene.traverse(o=>{if(o.name.startsWith('courtyard-tree-foliage'))each(o,Number(o.name.slice(-1)));});
  leaves(o=>summer.set(o,o.material.color.getHex()));
  function courtyard(value){
    leaves((o,i)=>{
      if(value==='winter')o.userData.setLeafSeason?.('spring');
      else if(value==='spring'&&i===3)o.material.color.setHex(0xe7a7b4);
      else if(value==='autumn'&&i<2&&summer.has(o))o.material.color.setHex(summer.get(o));
    });
  }
  const stop=observeSeason(value=>{courtyard(value);if(value!==season)show(value);});
  current={
    root,
    get choice(){return choice;},
    get season(){return season;},
    get wanted(){return [...wanted];},
    get festive(){return wanted.includes('christmas');},
    set(id){
      if(!CHOICES.some(([c])=>c===id))return false;
      choice=id;
      try{if(id==='auto')storage?.removeItem(KEY);else storage?.setItem(KEY,id);}catch{}
      apply();return true;
    },
    tick(dt){
      if(made.fan?.visible)made.fan.rotation.z+=dt*19;
      if((age+=dt)<1)return;
      age=0;
      if(hot!==!!globalThis.__season?.hot()){hot=!hot;show(season);}
      if(taipeiDay(now())!==day)apply();
      else if(wanted.length)arrange();
    },
    dispose(){stop();fan(false);scene.remove(root);current=null;},
  };
  apply();
  return current;
}
