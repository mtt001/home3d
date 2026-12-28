import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
// 打果汁 stopped with something in his right hand: once it is back in its place the empty arm comes
// down with the rest of him. It used to stay out over the hob and then drop in a tenth of a second.
const imp=p=>import(pathToFileURL(process.cwd()+'/'+p).href);
test('the right arm comes down smoothly after 打果汁 is stopped',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {station,fadeOut}=await imp('docs/owner_life.js'),{createNav}=await imp('docs/fpv_nav.js'),{applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
 const {STOW}=await imp('docs/life_brew_schedule.js');
 const {load}=await imp('tools/motion_fixture.mjs'),{sculptedHands}=await imp('tools/hands_fixture.mjs');
 const {THREE:T,avatar,bone}=await load(),hands=await sculptedHands(T,avatar.root);
 const model=JSON.parse(readFileSync('docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60},life={...spot,id:'juice',choreography:true};
 avatar.update({...opts,life:{...life,t:0,weight:1}});await new Promise(r=>setTimeout(r,10));
 const seen={};
 for(const stop of [20.5,24.5,26.5,28,33,37,42.5,48.5]){
  for(let i=0;i<30;i++)avatar.update({...opts,life:null});
  delete life.stow;let prev=null,most=0,at=0;
  const step=()=>{
   avatar.update({...opts,life});hands.update(life,1/60,false,avatar.root.userData.juiceThumb);
   avatar.root.userData.juicePost?.(life);avatar.root.updateMatrixWorld(true);
   const p=bone('palmr').getWorldPosition(new T.Vector3()),d=prev?p.distanceTo(prev):0;prev=p;return d;
  };
  life.weight=1;for(let f=Math.max(0,Math.round(stop*60)-90);f<=stop*60;f++){life.t=f/60;step();}
  for(let f=1;f<=STOW*60;f++){life.stow=f/60;step();}
  const FADE=Math.round(60/fadeOut(life));   // as long as the page takes
  for(let f=1;f<=FADE;f++){const k=1-f/FADE;life.weight=k*k*(3-2*k);const d=step();if(d>most){most=d;at=f;}}
  seen[stop]=[+most.toFixed(1),at];
 }
 console.log('right hand while the arm comes down, cm per frame',JSON.stringify(seen));
 for(const [stop,[cm]] of Object.entries(seen))assert.ok(cm<=6,`stopped at ${stop} s: ${cm} cm in one frame`);
});
