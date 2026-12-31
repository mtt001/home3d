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
  const fpv={active:true,get playOwner(){return{...pt};},avatarRoot:root,walkPath:null,ownerActivity:null,
    get playGesture(){return play?.gesture??null;},
    setPlayActor(a){play=a;},syncOwner(p){synced={...p};},endOwnerSync(){synced=null;},releaseOwner(){}};
  const scene=new T.Group();
  const water=W.createWater({T,scene,fpv,brain:()=>brain,cx:0,cy:0,M,items:()=>items,hour:()=>hour,stopPlay(){}});
  // One drawn frame, in the page's order: the owner is moved, the act ticks, the walk draws him.
  function step(dt){
    brain?.update(dt);
    if(synced)pt={...synced};
    water.tick(dt);
    const p=play?.position||pt,g=play?.gesture,walking=!!play?.walking;
    avatar.update({x:p.x,y:0,z:p.y,yaw:p.yaw,walking,play:g?.carrying?g:!walking?g:null,visible:true,dt,dogs:brain?.poses||[],cx:0,cy:0});
    g?.smoothArms?.(dt,walking&&!g.reaches.length);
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
