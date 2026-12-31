// 換水 as the page draws it (dog_water.js → playActor → avatar rig), on the real figure.
// Shared by docs/dog_water.test.mjs and the report; plan == world (cx = cy = 0).
import {readFileSync} from 'node:fs';
import {loadFigure} from './figure_fixture.mjs';

export async function waterWorld({hour=10,dogs=true,elsewhere}={}){
  const rig=await loadFigure('real'),T=rig.THREE,avatar=rig.avatar,root=avatar.root;
  const W=await import('../docs/dog_water.js');
  const {makeDogBrain}=await import('../docs/dog_brain.js');
  const {createNav}=await import('../docs/fpv_nav.js');
  const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  // The kitchen as the page places it (photo-checked positions).
  const {applyKitchenPhoto}=await import('../docs/kitchen_photo.js');
  const items=applyKitchenPhoto(M.furniture.map(f=>({visible:true,...f})));
  const brain=dogs?makeDogBrain(M,items):null;brain?.setLivingRoom({hour});
  const home=createNav(M,()=>items);
  let pt={x:760,y:400,yaw:0},play=null,synced=null;
  // As fpv.js: its own wrist limit while he carries; the gesture's rests while he rises, then runs on for half a second.
  const back={g:null,t:0};let carryLimit=null;
  const {createWristContinuity}=await import('../docs/wrist_continuity.js');
  const fpv={active:true,get playOwner(){return{...pt};},avatarRoot:root,walkPath:null,ownerActivity:null,
    get playGesture(){return play?.gesture??null;},
    setPlayActor(a){if(!a&&play?.gesture)Object.assign(back,{g:play.gesture,t:.5});if(a)back.g=null;play=a;},syncOwner(p){synced={...p};},endOwnerSync(){synced=null;},releaseOwner(){}};
  const scene=new T.Group();
  const water=W.createWater({T,scene,fpv,brain:()=>brain,cx:0,cy:0,M,items:()=>items,hour:()=>hour,stopPlay(){}});
  // One drawn frame, in the page's order: the owner is moved, the act ticks, the walk draws him.
  function step(dt){
    brain?.update(dt);
    if(synced)pt={...synced};
    water.tick(dt);
    const p=play?.position||pt,g=play?.gesture,walking=!!play?.walking;
    carryLimit=g?.carrying?carryLimit??createWristContinuity(root):null;
    avatar.update({x:p.x,y:0,z:p.y,yaw:p.yaw,walking,play:g?.carrying?g:!walking?g:null,visible:true,dt,dogs:brain?.poses||[],cx:0,cy:0});
    carryLimit?.(dt,walking);
    if(!g?.releasing)g?.smoothArms?.(dt,walking&&!g.reaches.length);
    if(back.g&&!back.g.smoothArms(dt,false)&&(back.t-=dt)<=0)back.g=null;
    root.updateMatrixWorld(true);
  }
  // Each drawn hand (real figure) against the bowl's walls, which are boxes: gap and depth in cm.
  const skin=root.getObjectByName('owner-hands');
  let sides=null;
  const v=new T.Vector3(),q=new T.Vector3(),inv=new T.Matrix4();
  function contact(){
    water.bowl.updateMatrixWorld(true);skin.skeleton.update();
    const n=skin.geometry.attributes.position.count;
    if(!sides){
      const palms=['palml','palmr'].map(x=>rig.bone(x).getWorldPosition(new T.Vector3()));
      sides=[[],[]];
      for(let i=0;i<n;i++){skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld);sides[v.distanceTo(palms[0])<v.distanceTo(palms[1])?0:1].push(i);}
    }
    // The bowl counts as one solid block, its hollow too: a finger inside it is as deep as its way out.
    const {w,d,h}=W.BOWL;
    return sides.map(list=>{
      let gap=Infinity,depth=0;
      inv.copy(water.bowl.matrixWorld).invert();
      for(const i of list){
        skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld).applyMatrix4(inv);
        const dx=Math.abs(v.x)-w/2,dy=Math.abs(v.y+h/2)-h/2,dz=Math.abs(v.z)-d/2;
        if(dx<0&&dy<0&&dz<0){depth=Math.max(depth,-Math.max(dx,dy,dz));gap=0;}
        else gap=Math.min(gap,Math.hypot(Math.max(dx,0),Math.max(dy,0),Math.max(dz,0)));
      }
      return {gap,depth};
    });
  }
  const bone=name=>rig.bone(name).getWorldPosition(new T.Vector3());
  return {T,rig,W,M,items,water,brain,home,fpv,scene,step,contact,bone,root,
    get pos(){return pt;},set pos(p){pt={...p};},get play(){return play;}};
}

/** The walls, and every furniture part near `items` as index.html builds it (furniture_audit's way),
 * after the page's own moves: [{id, box}] in plan cm. */
export async function drawnBoxes(T,M,items){
  const {placeDining}=await import('../docs/dining_placement.js'),photo=await import('../docs/rooms_photo.js');
  const list=items.map(f=>({...f}));placeDining(list);
  const html=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  const body=html.slice(html.indexOf('function makeFurniture(f)'),html.indexOf('const furnRoot ='));
  const box=(w,h,d,c,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d));m.position.set(x,y,z);return m;};
  const {coffeeCorner,CORNER_ID}=await import('../docs/kitchen_coffee.js'),{kitchenSink}=await import('../docs/kitchen_static.js');
  const names={THREE:T,M,FCOL:{},box,makeR1Shelf:()=>null,makeWindowFurniture:()=>false,
    roomsPhoto:{...photo,refineRoomItem:(three,g,f)=>photo.refineRoomItem(three,g,f,{merge:false})},
    surface:(key,color)=>color,gateView:mesh=>mesh,DINING_APPROACH_RAIL:23,CORNER_ID,coffeeCorner,kitchenSink};
  const build=new Function(...Object.keys(names),body+';return makeFurniture;')(...Object.values(names));
  const out=[],skipped=[];
  for(const f of list){
    if(f.visible===false||f.category==='dog'||f.x<100||f.x>720||f.y<360)continue;
    let g;try{g=build(f);}catch(error){skipped.push(f.id+" "+error.message);continue;}
    g.position.set(f.x,f.elev||0,f.y);g.rotation.y=-(f.angle||0);g.updateMatrixWorld(true);
    // The gate is one U of wire with the dishes inside: its whole box.
    const parts=[];
    if(f.category==='doggate')parts.push(new T.Box3().setFromObject(g));
    // Flat things on the floor (mats) are stepped on.
    else g.traverse(o=>{if(o.isMesh)parts.push(new T.Box3().setFromObject(o));});
    for(const b of parts)if(b.max.y>3)out.push({id:f.id,box:b});
  }
  M.walls.forEach((w,i)=>{
    const t=(w.t||0)/2,x=[w.x0,w.x1],z=[w.y0,w.y1];
    out.push({id:'wall'+i,box:new T.Box3(new T.Vector3(Math.min(...x)-(w.x0===w.x1?t:0),0,Math.min(...z)-(w.y0===w.y1?t:0)),
      new T.Vector3(Math.max(...x)+(w.x0===w.x1?t:0),w.h||280,Math.max(...z)+(w.y0===w.y1?t:0)))});
  });
  out.skipped=skipped;
  return out;
}

/** About `per` drawn vertices of each part of the figure (head, body, arms, hands, legs, shoes), posed. */
export function bodyPoints(w,per=500){
  const {T}=w,out=[],v=new T.Vector3();
  w.root.traverse(o=>{
    if(!o.isMesh||o.material.visible===false)return;
    // The head's meshes wait for their textures here, which the page has: they count.
    for(let up=o;up&&up!==w.root;up=up.parent)if(!up.visible&&up.name!=='head-fit')return;
    o.skeleton?.update();
    const n=o.geometry.attributes.position.count,step=Math.max(1,Math.ceil(n/per));
    for(let i=0;i<n;i+=step){
      o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);
      out.push({x:v.x,y:v.y,z:v.z,part:o.name||o.parent?.name||''});
    }
  });
  return out;
}

/** How far outside `box` the point is; negative inside it. */
export function outside(p,{min,max}){
  const x=Math.max(min.x-p.x,p.x-max.x),y=Math.max(min.y-p.y,p.y-max.y),z=Math.max(min.z-p.z,p.z-max.z);
  return x<0&&y<0&&z<0?Math.max(x,y,z):Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0));
}

/** The whole act once, at `fps`. every(w, frame) sees each frame. */
export function run(w,fps,every,{from={x:600,y:420,yaw:0},limit=90}={}){
  w.pos=from;
  const ticket={state:'running',steps:[],progress(s){this.steps.push(s);},done(){this.state='done';},fail(r){this.state='fail';this.detail=r;},cancel(){this.state='cancel';}};
  const why=w.water.start(ticket);
  if(why)throw new Error(why);
  let i=0;
  for(;i<fps*limit&&(w.water.active||w.water.busy);i++){w.step(1/fps);every?.(w,i);}
  return {ticket,seconds:i/fps};
}
