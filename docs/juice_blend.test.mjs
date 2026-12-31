import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
test('the entire blending interval keeps the bell inside the upright beaker',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const imp=p=>import(pathToFileURL(process.cwd()+'/'+p).href);
 const {load}=await imp('tools/motion_fixture.mjs'),{sculptedHands}=await imp('tools/hands_fixture.mjs');
 const {station}=await imp('docs/owner_life.js'),{createNav}=await imp('docs/fpv_nav.js'),{applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
 const {THREE:T,avatar,bone}=await load(),hands=await sculptedHands(T,avatar.root);
 const model=JSON.parse(readFileSync('docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 const life={...spot,id:'juice',choreography:true,weight:1},opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life};
 life.t=0;avatar.update(opts);await new Promise(r=>setTimeout(r,10));
 const v=new T.Vector3(),p=new T.Vector3(),axis=new T.Vector3(0,1,0),q=new T.Quaternion();
 let bottom=Infinity,top=-Infinity,clearance=Infinity,tilt=0,radial=0,count=0,lipGap=0,sipFrames=0,pieceFrames=0,pieceMargin=Infinity;
 for(let f=0;f<=3120;f++){
  life.t=f/60;avatar.update(opts);hands.update(life,1/60,false,avatar.root.userData.juiceThumb);
  avatar.root.userData.juicePost?.(life);avatar.root.updateMatrixWorld(true);
  if(life.t>=12.5&&life.t<=23.2){
   const cup=avatar.root.getObjectByName('life-juice-beaker'),inv=cup.matrixWorld.clone().invert();
   for(let j=0;j<12;j++){
    const piece=avatar.root.getObjectByName('life-juice-piece-'+j),pos=piece.geometry.attributes.position;
    assert.ok(piece.visible,'missing fruit '+j);
    for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i).applyMatrix4(piece.matrixWorld).applyMatrix4(inv);
     const wall=3.15+Math.max(0,v.y-.3)/16*.45;
     pieceMargin=Math.min(pieceMargin,wall-Math.hypot(v.x,v.z),v.y-.3,16.3-v.y);
    }
   }
   pieceFrames++;
  }
  if(life.t>=47.65&&life.t<=48||life.t>=49.7&&life.t<=50){
   const glass=avatar.root.getObjectByName('life-juice-glass'),head=bone('head');
   const rim=glass.localToWorld(new T.Vector3(0,10,3.1)),lip=head.localToWorld(new T.Vector3(0,-.0257,.254));
   lipGap=Math.max(lipGap,rim.distanceTo(lip));sipFrames++;
  }
  if(life.t<23.2||life.t>29.9)continue;
  const cup=avatar.root.getObjectByName('life-juice-beaker'),tool=avatar.root.getObjectByName('life-juice-blender');
  const inv=cup.matrixWorld.clone().invert(),ti=tool.matrixWorld.clone().invert();
  tilt=Math.max(tilt,Math.acos(Math.min(1,Math.abs(axis.clone().applyQuaternion(cup.getWorldQuaternion(q)).y)))*180/Math.PI);
  tilt=Math.max(tilt,Math.acos(Math.min(1,Math.abs(axis.clone().applyQuaternion(tool.getWorldQuaternion(q)).y)))*180/Math.PI);
  tool.traverse(m=>{
   if(!m.isMesh)return;
   const pos=m.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
    p.copy(v).applyMatrix4(ti);
    if(p.y< -25.1||p.y> -19.6)continue;
    p.copy(v).applyMatrix4(inv);count++;
    const r=Math.hypot(p.x,p.z),wall=3.15+Math.max(0,p.y-.3)/16*.45;
    bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);radial=Math.max(radial,r);clearance=Math.min(clearance,wall-r);
   }
  });
 }
 console.log('bell cm',JSON.stringify({bottom,top,radial,clearance,tilt,count,lipGap,sipFrames,pieceFrames,pieceMargin}));
 assert.ok(count>1000);assert.ok(bottom>.6&&top<16.3);assert.ok(clearance>0,'wall clearance '+clearance);
 assert.ok(tilt<3,'tilt '+tilt);
 assert.ok(sipFrames>20&&lipGap<1,'lip gap '+lipGap);
 assert.ok(pieceFrames>600&&pieceMargin>0,'fruit margin '+pieceMargin);
});
