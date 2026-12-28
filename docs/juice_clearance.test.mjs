import {pathToFileURL} from 'node:url';import {readFileSync} from 'node:fs';
import test from 'node:test';import assert from 'node:assert/strict';
test('juice arms clear the neighboring coffee equipment and dog bowls',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
const imp=p=>import(pathToFileURL(process.cwd()+'/'+p).href);
const {load}=await imp('tools/motion_fixture.mjs'),{station}=await imp('docs/owner_life.js'),{createNav}=await imp('docs/fpv_nav.js'),{applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
const {THREE:T,avatar,bone}=await load(),model=JSON.parse(readFileSync('docs/model.json'));applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn()),c=spot.coffeeAnchor;
const life={...spot,id:'juice',choreography:true,weight:1,t:0},opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life};
avatar.update(opts);await new Promise(r=>setTimeout(r,20));
const worst={},v=new T.Vector3(),w=new T.Vector3();
for(let f=0;f<=3120;f++){
 life.t=f/60;avatar.update(opts);
 for(const side of ['l','r'])for(const [from,to] of [['upperarm','lowerarm'],['lowerarm','palm']]){
  bone(from+side).getWorldPosition(v);bone(to+side).getWorldPosition(w);
  for(let j=0;j<=10;j++){
   const u=j/10,x=v.x+(w.x-v.x)*u-c.x,z=v.z+(w.z-v.z)*u-c.y,y=v.y+(w.y-v.y)*u-c.h,r=4.8-2.3*u;
   const a=c.angle||0,xx=x*Math.cos(a)+z*Math.sin(a),zz=-x*Math.sin(a)+z*Math.cos(a);
   for(const [name,cx,cz,rad,h] of [['filter',-12,-3,4.5,26],['grinder',13,2,5,32],['jars',1,21,9,22],['bowlA',14,-17,7,5],['bowlB',4,-17,7,5]]){
    const d=Math.max(Math.hypot(xx-cx,zz-cz)-rad,-y,y-h)-r;
    if(!worst[name]||d<worst[name].cm)worst[name]={cm:+d.toFixed(2),t:+life.t.toFixed(2),side,segment:from+'-'+to};
   }
  }
 }
}
console.log('arm clearance cm',JSON.stringify(worst));
assert.ok(worst.filter.cm>=-.05,JSON.stringify(worst.filter));
for(const key of ['grinder','jars','bowlA','bowlB'])assert.ok(worst[key].cm>5,key);

});
