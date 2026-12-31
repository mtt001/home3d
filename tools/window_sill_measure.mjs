// The window lean as the page draws it (sequence → playActor → avatar rig), on the real figure.
// Shared by docs/window_sill.test.mjs and the report; plan == world (cx = cy = 0).
import {readFileSync} from 'node:fs';
import {loadFigure} from './figure_fixture.mjs';

export async function windowWorld({dogs=false,load}={}){
  const rig=await loadFigure('real'),T=rig.THREE,avatar=rig.avatar,root=avatar.root;
  const W=await import('../docs/window_lean.js');
  const {makeDogBrain}=await import('../docs/dog_brain.js');
  class Surface{constructor(){this.l=new Map();this.classList={contains:()=>false};}
    addEventListener(t,f){(this.l.get(t)||this.l.set(t,[]).get(t)).push(f);}
    dispatchEvent(e){e.target??=this;for(const f of this.l.get(e.type)||[])f(e);return true;}
    append(){} querySelector(){return this.button??=new Surface();} setAttribute(){}}
  const win=new Surface(),canvas=new Surface();
  globalThis.window=win;
  globalThis.document={body:new Surface(),createElement:()=>new Surface(),getElementById:()=>null};
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const spec=W.WINDOW_SPECS['客廳臨街窗'];
  const g=W.windowGeometry(model.openings.find(o=>o.name==='客廳臨街窗'),spec);
  const items=model.furniture.map(f=>({visible:true,...f}));
  const groups=new Map(items.map(f=>[f.id,new T.Group()]));
  const brain=dogs?makeDogBrain(model,items):null;brain?.setLivingRoom({hour:10});
  let pt={x:760,y:400,yaw:0},play=null;
  const fpv={active:true,get playOwner(){return{...pt}},displayPoint:pt,avatarRoot:root,
    placeOwner(p){pt={...p};return true},syncOwner(p){pt={...p};},setDisplayAvatar(){},setPlayActor(a){play=a}};
  const camera=new T.PerspectiveCamera(50,1376/1032,1,5000),controls={target:new T.Vector3(),update(){}};
  camera.position.set(760,240,520);
  const lean=W.installWindowLean({T,host:new Surface(),canvas,camera,controls,fpv,groups,cx:0,cy:0,M:model,
    getItems:()=>items,load,built:{geometry:g,setSash(){},meshes:[],sashes:[]},spec,getBrain:()=>brain,toast(){}});
  await import('../docs/window_sill.js').catch(()=>{});await new Promise(r=>setTimeout(r,0));   // loaded late by the page
  // One drawn frame, in the page's order: window tick, the walk (avatar) update, window render.
  function step(dt){
    brain?.update(dt);lean.tick(dt);
    const p=play?.position||pt,gesture=play?.gesture;
    const drawn=gesture&&(gesture.reaches.length||gesture.lean)?gesture:null;
    gesture?.prepareArms?.();
    avatar.update({x:p.x,y:0,z:p.y,yaw:p.yaw,walking:!!play?.walking,play:drawn,visible:true,dt,dogs:brain?.poses||[],cx:0,cy:0});
    gesture?.smoothArms?.(dt,!!play?.walking&&!gesture.reaches.length&&!gesture.lean);
    api.follow?.(camera,p,dt);
    lean.render(dt);
    root.updateMatrixWorld(true);
  }
  const head=rig.bone('head'),face=root.getObjectByName('owner-v7-r5');
  const q=new T.Quaternion(),v=new T.Vector3();
  const skinned=name=>{const m=root.getObjectByName(name),out=[];
    return()=>{const n=m.geometry.attributes.position.count;m.skeleton.update();
      for(let i=0;i<n;i++){out[i]??=new T.Vector3();m.getVertexPosition(i,out[i]).applyMatrix4(m.matrixWorld);}return out;};};
  const forearms=skinned('real-forearms'),hands=skinned('owner-hands'),body=skinned('outfit-baked'),legs=skinned('real-trousers');
  // The chin: the face vertex furthest forward-and-down in the head's own frame, found once.
  let chin=-1;
  function chinPoint(out){
    const a=face.geometry.attributes.position;
    if(chin<0){
      const inv=head.matrixWorld.clone().invert(),local=[];
      for(let i=0;i<a.count;i+=1)local.push(v.fromBufferAttribute(a,i).applyMatrix4(face.matrixWorld).applyMatrix4(inv).clone());
      const s=head.getWorldScale(new T.Vector3()).x;
      const mid=local.map((p,i)=>[p,i]).filter(([p])=>Math.abs(p.x*s)<1.5&&p.z*s>6);
      const front=Math.max(...mid.map(([p])=>p.z));
      chin=mid.filter(([p])=>(front-p.z)*s<4).sort((a,b)=>a[0].y-b[0].y)[0][1];
    }
    return out.fromBufferAttribute(a,chin).applyMatrix4(face.matrixWorld);
  }
  const headAngles=()=>{
    head.getWorldQuaternion(q);
    const f=new T.Vector3(0,0,1).applyQuaternion(q),r=new T.Vector3(1,0,0).applyQuaternion(q);
    const d=Math.PI/180;
    return{forward:f,roll:Math.asin(r.y)/d,pitch:Math.asin(f.y)/d,yaw:Math.atan2(f.x,f.z)/d};
  };
  const SILL=g.sillTop,DEPTH=(15+2)/2;
  function measure(){
    const a=headAngles(),c=chinPoint(new T.Vector3()),arm=forearms(),h=hands();
    const skull=head.getWorldPosition(new T.Vector3()).addScaledVector(new T.Vector3(0,1,0).applyQuaternion(q),9);
    let dist=Infinity,armTop=-Infinity,armGap=Infinity,handGap=Infinity;
    for(const p of arm){dist=Math.min(dist,p.distanceTo(c));}
    for(const [list,isArm] of [[arm,true],[h,false]])for(const p of list){
      const l=g.local({x:p.x,y:p.z});
      if(Math.abs(l.inset)<DEPTH){if(isArm)armGap=Math.min(armGap,p.y-SILL);else handGap=Math.min(handGap,p.y-SILL);}
      if(isArm)armTop=Math.max(armTop,p.y);
    }
    const toCam=camera.position.clone().sub(skull).normalize();
    return{...a,chin:dist,chinUp:c.y-armTop,armGap,handGap,face:a.forward.angleTo(toCam)*180/Math.PI,
      skull:{...g.local({x:skull.x,y:skull.z}),h:skull.y}};
  }
  // Parts of the drawn figure inside something solid: the sill bar, the wall under it, a shut sash,
  // the transom rail, or out past the railing.
  function clipping(){
    const bad={sill:0,wall:0,sash:0,transom:0,rail:0};
    const all=[...forearms(),...hands(),...body(),...legs()];
    const a=face.geometry.attributes.position;
    for(let i=0;i<a.count;i+=97)all.push(new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(face.matrixWorld));
    for(const p of all){
      const l=g.local({x:p.x,y:p.z});
      if(Math.abs(l.inset)<DEPTH-.5&&p.y<SILL-1.5&&p.y>SILL-4)bad.sill++;
      if(Math.abs(l.inset)<7&&p.y<SILL-4)bad.wall++;
      if(l.inset<3&&p.y>SILL&&(l.along<g.gapFrom||l.along>g.gapTo))bad.sash++;
      if(Math.abs(l.inset)<DEPTH&&p.y>g.lowerTop)bad.transom++;
      if(l.inset<-spec.railOut)bad.rail++;
    }
    return bad;
  }
  const api={T,rig,g,spec,lean,camera,controls,fpv,brain,step,measure,headAngles,chinPoint,clipping,head,root,canvas,window:win,
    get play(){return play}};
  return api;
}
/** Walk to the window at `fps` until he is looking. */
export function toLook(w,fps){
  w.lean.eyeView=false;w.lean.start(false);
  for(let i=0;i<fps*40&&w.lean.phase!=='look';i++)w.step(1/fps);
  if(w.lean.phase!=='look')throw new Error('never got there: '+w.lean.phase);
}
