// 洗手 on the live avatar with the drawn sculpted hands, at 60 Hz. No remote assets.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {load} from './motion_fixture.mjs';
import {PUMP} from '../docs/life_handwash.js';
import {counterShot} from '../docs/life_camera.js';
import {station,createLife,storyAt} from '../docs/owner_life.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {createNav} from '../docs/fpv_nav.js';

export async function probe({stops=[.3,1.2,2.2,3.9,6,8.4,9.8,12.5,14.2,15.6,16.8,18.6],quick=false}={}){
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture);
  const bed=model.furniture.find(i=>i.id==='和室-4');
  const routes=['tv','desk','bed','cook'].map(id=>{
    const from=id==='bed'?nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}):station(id,model.furniture,nav,nav.spawn()).end;
    const pose=station('handwash',model.furniture,nav,from);
    assert.ok(pose,'no way to the basin from '+id);
    return {start:id,from,end:pose.end};
  });
  const place=station('handwash',model.furniture,nav,nav.spawn());
  const {THREE:T,avatar,bone}=await load();
  const realFetch=globalThis.fetch;
  globalThis.fetch=async r=>new Response(readFileSync(fileURLToPath(typeof r==='string'?r:r.url)));
  let mounted;
  try{
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    const {mountHands}=await import('../docs/owner_hands.js');
    const loader=new GLTFLoader().register(()=>({name:'no-textures',loadTexture:()=>Promise.resolve(new T.Texture())}));
    const b=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url));
    mounted=mountHands(T,avatar.root,await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));
  }finally{globalThis.fetch=realFetch;}
  assert.ok(mounted,'Sculpted hands unavailable');
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const hand=avatar.root.getObjectByName('owner-hands'),scene=avatar.root.parent;
  const body=avatar.root.getObjectByName('outfit-baked');
  const pose={...place,id:'handwash',choreography:true,weight:1,t:0};
  function update(life){
    avatar.update({visible:true,dt:1/60,x:place.end.x,z:place.end.y,yaw:place.yaw,automatic:true,life});
    mounted.update(life,1/60,false);
    scene.updateMatrixWorld(true);
  }
  for(let i=0;i<60;i++)update({...pose,weight:0});
  await Promise.all([import('../docs/life_facewash.js'),import('../docs/life_handwash.js')]);
  await new Promise(r=>setImmediate(r));
  update(pose);update({...pose,weight:0});
  const named=n=>scene.getObjectByName(n),base=named('facewash-towel').parent;
  const count=hand.geometry.attributes.position.count,half=count/2;
  const p=V();
  const verts=(side,step=1)=>{
    const m=base.matrixWorld.clone().invert().multiply(hand.matrixWorld),out=[];
    for(let j=side?0:half;j<(side?half:count);j+=step)out.push(hand.getVertexPosition(j,V()).applyMatrix4(m));
    return out;
  };
  // Signed gap between the two hands along `n`, finer than the act's own measure.
  function gap(a,b,n){
    const u=V(0,0,1).addScaledVector(n,-n.z).normalize(),w=n.clone().cross(u),CELL=.5;
    const key=q=>Math.floor(q.dot(u)/CELL)+','+Math.floor(q.dot(w)/CELL);
    const top=new Map();for(const q of a){const k=key(q),h=q.dot(n);if(!(top.get(k)>h))top.set(k,h);}
    let best=Infinity;
    for(const q of b){const h=top.get(key(q));if(h!==undefined)best=Math.min(best,q.dot(n)-h);}
    return best;
  }
  const m={},g={},c={},worst={};let now=0;
  const max=(k,n)=>{if(Number.isFinite(n)&&!(m[k]>=n)){m[k]=n;worst[k]=+now.toFixed(2);}};
  const range=(k,n)=>{const r=g[k]??=[Infinity,-Infinity];r[0]=Math.min(r[0],n);r[1]=Math.max(r[1],n);};
  const bump=k=>c[k]=(c[k]??0)+1;
  const palm=s=>bone('palm'+s),at=o=>o.getWorldPosition(V());
  const centre=s=>at(palm(s)).add(V(0,5,-2.2).applyQuaternion(palm(s).getWorldQuaternion(Q())));
  const wrist=s=>{
    const d=at(palm(s)).sub(at(bone('lowerarm'+s))).normalize().applyQuaternion(palm(s).getWorldQuaternion(Q()).invert());
    return [Math.atan2(d.z,d.y)*180/Math.PI,Math.atan2(d.x,d.y)*180/Math.PI];
  };
  const feet=['footl','footr'].map(n=>({o:bone(n),p:at(bone(n))}));
  const shirt=body.userData.parts.find(q=>q.name==='outfit-smooth-shirt-torso');
  // Depth inside the drawn shirt, by rays along the basin's z.
  function shirtDepth(){
    const index=body.geometry.index,cache=new Map(),cell=4,map=new Map();
    const inv=base.matrixWorld.clone().invert().multiply(body.matrixWorld);
    const point=i=>{if(!cache.has(i))cache.set(i,body.getVertexPosition(i,V()).applyMatrix4(inv));return cache.get(i);};
    for(let j=shirt.indexStart;j<shirt.indexStart+shirt.indexCount;j+=3){
      const a=point(index.getX(j)),b=point(index.getX(j+1)),d=point(index.getX(j+2));
      const det=(b.y-d.y)*(a.x-d.x)+(d.x-b.x)*(a.y-d.y);
      if(Math.abs(det)<1e-8)continue;
      for(let x=Math.floor(Math.min(a.x,b.x,d.x)/cell);x<=Math.floor(Math.max(a.x,b.x,d.x)/cell);x++)
        for(let y=Math.floor(Math.min(a.y,b.y,d.y)/cell);y<=Math.floor(Math.max(a.y,b.y,d.y)/cell);y++){
          const k=x+','+y;if(!map.has(k))map.set(k,[]);map.get(k).push({a,b,d,det});
        }
    }
    return q=>{
      const zs=[];
      for(const {a,b,d,det} of map.get(Math.floor(q.x/cell)+','+Math.floor(q.y/cell))||[]){
        const u=((b.y-d.y)*(q.x-d.x)+(d.x-b.x)*(q.y-d.y))/det,v=((d.y-a.y)*(q.x-d.x)+(a.x-d.x)*(q.y-d.y))/det;
        if(u>=0&&v>=0&&u+v<=1)zs.push(u*a.z+v*b.z+(1-u-v)*d.z);
      }
      zs.sort((x,y)=>x-y);
      const s=zs.filter((z,i)=>!i||z-zs[i-1]>1e-4);
      for(let i=0;i+1<s.length;i+=2)if(q.z>s[i]&&q.z<s[i+1])return Math.min(q.z-s[i],s[i+1]-q.z);
      return 0;
    };
  }
  // The drawn basin, tap, mirror and the pump bottle, in basin coordinates.
  function solid({x,y,z}){
    if(Math.abs(x)<52*.33&&Math.abs(z)<42*.29&&y>83&&y<84.7)return 'slab';   // 0.3 cm: a fingertip resting on it
    if(Math.abs(x)<1.4&&Math.abs(z-13.44)<1.4&&y>84&&y<98)return 'tap';
    if(Math.abs(x)<1.1&&Math.abs(z-9.24)<6&&y>96&&y<98)return 'tap';
    if(Math.abs(x)<1.3&&Math.abs(z-3.36)<4&&y>94.7&&y<97.3)return 'tap';
    if(Math.abs(x)<31&&Math.abs(z-20)<1.1&&y>100&&y<163)return 'mirror';
    if(Math.hypot(x-PUMP.x,z-PUMP.z)<2.9&&y>85&&y<96)return 'bottle';
    return null;
  }
  let prev=null;
  function sample(mode){
    const now2=['l','r'].map(centre);
    if(prev)for(let i=0;i<2;i++)max(mode+'HandStepCm',now2[i].distanceTo(prev[i]));
    prev=now2;
    for(const s of ['l','r']){const w=wrist(s);max(mode+'FlexDeg',Math.abs(w[0]));max(mode+'SideDeg',Math.abs(w[1]));}
    for(const f of feet)max('footDriftCm',at(f.o).distanceTo(f.p));
  }
  function detail(t){
    const hands=[verts(0,2),verts(1,2)];
    for(const [side,set] of hands.entries())for(const q of set){
      const s=solid(q);if(s){bump('through_'+s);worst['through_'+s]??=[t,side,...q.toArray().map(n=>+n.toFixed(1))];((worst.when??={})[s]??=new Set()).add(t);}
    }
    const drawn=new Set(body.geometry.index.array),toBase=base.matrixWorld.clone().invert().multiply(body.matrixWorld);
    let n=0;
    for(const i of drawn)if(!(n++%20)&&solid(body.getVertexPosition(i,V()).applyMatrix4(toBase)))bump('body_solid');
    const depth=shirtDepth();
    for(const [si,set] of hands.entries())for(let i=0;i<set.length;i+=3){const d=depth(set[i]);max('handShirtCm',d);}
    for(const s of ['l','r']){
      const a=base.worldToLocal(at(bone('lowerarm'+s))),b=base.worldToLocal(at(palm(s)));
      for(let k=0;k<=1;k+=.1){const d=depth(a.clone().lerp(b,k));if(d>1)(worst.arm??=[]).push([now,s,+k.toFixed(1),+d.toFixed(1)]);max('forearmShirtCm',d);}
    }
  }
  // From the film camera: does the bottle, or the towel on its rail, come between it and a hand?
  const shot=counterShot({...place,id:'handwash'}),eye=V(shot.eye.x,shot.eye.y,shot.eye.z),ray=new T.Raycaster();
  // The pump's small spout and cap, which he holds a hand under, are counted apart from the bottle.
  function sight(t){
    const stand=named('handwash-bottle-stand'),targets=[named('handwash-bottle'),named('handwash-neck')];
    if(t<15.1||t>18.9)targets.push(named('facewash-towel'));
    let hidden=0,spout=0;
    for(const s of ['l','r'])for(const [y,z] of [[0,0],[5,-1],[10,-1],[15,-2]]){
      const goal=palm(s).localToWorld(V()).add(V(0,y,z).applyQuaternion(palm(s).getWorldQuaternion(Q())));
      ray.set(eye,goal.clone().sub(eye).normalize());ray.far=eye.distanceTo(goal);
      const hit=ray.intersectObjects(targets,true).find(h=>h.object.isMesh);
      if(hit){hidden++;(worst.blocker??={})[hit.object.name+' '+s]??=t;}
      else if(ray.intersectObject(stand,true).length){spout++;(worst.spoutAt??=new Set()).add(t);}
    }
    bump('sightFrames');if(hidden){bump('hiddenFrames');worst.hidden??=t;}
    if(spout)bump('spoutFrames');
  }
  const strokes={};
  const N={palm:V(.4,.92,0).normalize(),back:V(0,1,0)};
  const feetStart=()=>feet.forEach(f=>f.p=at(f.o));
  prev=null;
  for(let f=0;f<=20*60;f++){
    const t=now=f/60,u=Math.min(1,t*1.6,(20-t)*1.6);
    update({...pose,t,weight:u*u*(3-2*u)});
    if(f===60)feetStart();
    if(f>=60&&f<=19*60)sample('main');else{
      const now2=['l','r'].map(centre);
      if(prev)for(let i=0;i<2;i++)max('mainHandStepCm',now2[i].distanceTo(prev[i]));
      prev=now2;
    }
    const rubbing=t>=5.6&&t<=7.2?'palm':t>=7.95&&t<=9.2?'backR':t>=10.05&&t<=11.3?'backL':null;
    const wet=(t>=2.1&&t<=2.95)||(t>=12.15&&t<=13.3);
    if((rubbing||wet)&&f%(quick?30:3)===0){
      const skin=side=>{const s=side?'r':'l',o=at(palm(s)),q=palm(s).getWorldQuaternion(Q()).invert();
        return verts(side).filter(v=>base.localToWorld(v.clone()).sub(o).applyQuaternion(q).y>2.5);};
      const L=skin(0),R=skin(1);
      if(rubbing==='backL')range('backGapCm',gap(L,R,N.back));
      else if(rubbing==='backR')range('backGapCm',gap(R,L,N.back));
      else range(wet?'wetGapCm':'palmGapCm',gap(R,L,N.palm));
      if(wet){
        let near=Infinity,high=0;
        for(const q of [...L,...R])if(q.y<95.3){const d=Math.hypot(q.x,q.z+1.3);near=Math.min(near,d);}
        range('streamNearCm',near);
      }
    }
    if(f%12===0)detail(+t.toFixed(2));
    if(t>=2.1&&t<=13.3&&(rubbing||wet)){
      // How the forearms meet, how the hands lie along each other, and how upright he stands.
      const along=s=>V(0,1,0).applyQuaternion(palm(s).getWorldQuaternion(Q()));
      const arm=s=>at(palm(s)).sub(at(bone('lowerarm'+s)));
      range('forearmsDeg',arm('l').angleTo(arm('r'))*180/Math.PI);
      range('crossingDeg',along('l').angleTo(along('r'))*180/Math.PI);
      const trunk=at(bone('neck')).sub(at(bone('hips')));
      range('trunkDeg',Math.acos(trunk.y/trunk.length())*180/Math.PI);
      if(rubbing){
        const mean=along('l').add(along('r')).normalize();
        (strokes[rubbing]??=[]).push(centre('r').sub(centre('l')).dot(mean));
      }
    }
    if(f>=72&&f<=19*60&&f%6===0)sight(t);
    // The soap leaves the spout into his right palm, not into the air beside it.
    if(t>=4.4&&t<=4.6&&f%3===0){
      const cup=base.worldToLocal(at(palm('r')).add(V(0,6,-2.4).applyQuaternion(palm('r').getWorldQuaternion(Q()))));
      max('soapOffSpoutCm',Math.hypot(cup.x-(PUMP.x-3.6),cup.z-(PUMP.z-2.9)));
    }
    if(f%12===0){
      const skin=[...verts(0),...verts(1)];
      const foam=named('handwash-foam'),M4=new T.Matrix4(),o=V(),size=V();
      let shown=0;
      if(foam.visible&&named('handwash-things').visible)for(let j=0;j<foam.count;j+=3){
        foam.getMatrixAt(j,M4);M4.decompose(o,Q(),size);if(!size.x)continue;shown++;
        let off=Math.sqrt(Math.min(...skin.map(q=>q.distanceToSquared(o))))-size.x;
        // The drawn triangles are up to 2 cm across: near none of their corners, measure to the face.
        if(off>.3){
          const index=hand.geometry.index.array,tri=new T.Triangle(),near=V();
          const vertex=j=>hand.getVertexPosition(j,V()).applyMatrix4(base.matrixWorld.clone().invert().multiply(hand.matrixWorld));
          const cache=new Map(),at2=j=>cache.get(j)??cache.set(j,vertex(j)).get(j);
          let d=Infinity;
          for(let k=0;k<index.length;k+=3){
            tri.set(at2(index[k]),at2(index[k+1]),at2(index[k+2]));
            d=Math.min(d,tri.closestPointToPoint(o,near).distanceToSquared(o));
          }
          off=Math.sqrt(d)-size.x;
        }
        max('foamOffSkinCm',off);
        max('bubbleCm',size.z<.09?0:size.x*2);
      }
      if(t>=6&&t<=11)range('foamShown',shown);
      if(t>=13.4)max('foamLeft',shown);
    }
    if(t>=15.9&&t<=17.9&&f%6===0){
      const cloth=named('facewash-fabric'),a=cloth.geometry.attributes.position;
      const m2=base.matrixWorld.clone().invert().multiply(cloth.matrixWorld);
      const points=[];for(let j=0;j<a.count;j++)points.push(V().fromBufferAttribute(a,j).applyMatrix4(m2));
      for(const side of [0,1]){
        const h=verts(side,6);let near=Infinity;
        for(const q of h)for(let j=0;j<points.length;j+=2)near=Math.min(near,q.distanceToSquared(points[j]));
        range('towelHandCm',Math.sqrt(near));
      }
    }
  }
  const rail=named('facewash-towel').position.clone();
  const clean=label=>{
    assert.equal(named('facewash-stream').visible,false,label+' stream');
    assert.ok(!named('facewash-lever').rotation.z,label+' lever');
    assert.ok(named('facewash-towel').position.distanceTo(V(-17,97,-12))<.01,label+' towel');
    scene.traverse(o=>{if(/^(handwash-(foam|soap)|facewash-drop)$/.test(o.name)&&o.visible){
      for(let q=o;q;q=q.parent)if(!q.visible)return;
      assert.fail(label+' left '+o.name);
    }});
  };
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const stop of stops){
      const life=createLife({select:storyAt,host:{append(){},dataset:{}},begin:()=>structuredClone(place),stop(){}});
      assert.ok(life.ask('handwash'));life.settle();
      prev=null;
      const frames=Math.round(stop*60);
      for(let f=1;f<=frames;f++){
        life.tick(1/60,true,false);
        if(f>frames-60){update(life.pose);if(f>frames-30){now=stop;sample('stop');}}
      }
      life.cancel();
      assert.equal(life.pose.stow,0);
      let n=0,s=0;
      for(let f=1;f<=400&&life.pose;f++){
        life.tick(1/60,false,false);
        update(life.pose);if(!life.pose)break;
        now=stop+life.pose.stow/100;sample('stop');s=life.pose.stow;
        if(f%12===0&&life.pose.weight>.99)detail(+now.toFixed(2));
      }
      assert.equal(life.pose,null);
      clean('stop '+stop);bump('stops');
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
  clean('end');
  // A stroke: one hand's travel along the other, end to end, and how often.
  for(const [name,v] of Object.entries(strokes)){
    const lo=Math.min(...v),hi=Math.max(...v),mid=(lo+hi)/2;
    range('strokeCm',hi-lo);
    let turns=0;for(let i=1;i<v.length;i++)if((v[i]-mid)*(v[i-1]-mid)<0)turns++;
    range('strokeHz',turns/2/(v.length/60));
  }
  for(const r of Object.values(g))for(let i=0;i<2;i++)r[i]=+r[i].toFixed(2);
  for(const k of Object.keys(m))m[k]=+m[k].toFixed(2);
  if(worst.spoutAt)worst.spoutAt=[...worst.spoutAt];
  for(const k of Object.keys(worst.when??{}))worst.when[k]=[...worst.when[k]];
  return {routes,ranges:g,maxima:m,counts:c,worst};
}

export function verifyHandwash({routes,ranges:g,maxima:m,counts:c}){
  assert.equal(routes.length,4);
  for(const k of ['palmGapCm','backGapCm','wetGapCm'])assert.ok(g[k][0]>=-.5&&g[k][1]<=1,k+' '+g[k]);
  assert.ok(g.streamNearCm[1]<=1.6,'hands under the stream '+g.streamNearCm);
  for(const mode of ['main','stop']){
    assert.ok(m[mode+'HandStepCm']<=8,mode+' step');
    assert.ok(m[mode+'FlexDeg']<=75,mode+' flexion');
    assert.ok(m[mode+'SideDeg']<=30.01,mode+' sideways');
  }
  assert.ok((m.forearmShirtCm??0)<=1,'forearm through the shirt');
  assert.ok((m.handShirtCm??0)<=1,'hand through the shirt');
  assert.ok(m.footDriftCm<.5);
  assert.ok(m.soapOffSpoutCm<=6,'soap into the palm '+m.soapOffSpoutCm);
  assert.ok(m.foamOffSkinCm<=.5,'foam off the skin '+m.foamOffSkinCm);
  assert.ok(g.foamShown[1]>60,'lather');
  assert.equal(m.foamLeft??0,0,'foam left after rinsing');
  assert.ok(g.trunkDeg[0]>=10&&g.trunkDeg[1]<=18,'trunk '+g.trunkDeg);
  assert.ok(g.forearmsDeg[0]>=45&&g.forearmsDeg[1]<=75,'forearms '+g.forearmsDeg);
  assert.ok(g.crossingDeg[1]<=35,'crossing '+g.crossingDeg);
  assert.ok(g.strokeCm[0]>=4&&g.strokeCm[1]<=6,'stroke '+g.strokeCm);
  assert.ok(c.sightFrames>100);
  assert.equal(c.hiddenFrames??0,0,'hands hidden from the camera');
  // Only while the soap drops into his hand.
  assert.ok((c.spoutFrames??0)/c.sightFrames<=.1,'spout over the hands '+c.spoutFrames);
  assert.equal(c.body_solid??0,0,'body in the basin');
  for(const k of Object.keys(c).filter(k=>k.startsWith('through_')))assert.equal(c[k],0,k);
}
if(process.argv[1]?.endsWith('/life_handwash_probe.mjs')){
  const result=await probe();
  console.log(JSON.stringify(result));
  verifyHandwash(result);
}
