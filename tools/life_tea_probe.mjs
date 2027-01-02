import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {load} from './motion_fixture.mjs';
import {station} from '../docs/owner_life.js';
import {createNav} from '../docs/fpv_nav.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {counterShot} from '../docs/life_camera.js';
import {createPartitions} from '../docs/camera_occlusion.js';
import {coffeeCorner} from '../docs/kitchen_coffee.js';
import {kitchenSink} from '../docs/kitchen_static.js';
import {sipLip} from '../docs/life_sip.js';
import {teaBeat} from '../docs/life_tea.js';

export async function probe({quick=false}={}){
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),bed=model.furniture.find(i=>i.id==='和室-4');
  const routes=['tv','desk','bed','cook'].map(id=>{
    const start=id==='bed'?nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}):station(id,model.furniture,nav,nav.spawn())?.end;
    const dest=start&&station('tea',model.furniture,nav,start);
    if(!dest)throw Error('No tea route from '+id);
    return {start:id,waypoints:dest.path.length,end:dest.end};
  });
  const place=station('tea',model.furniture,nav,nav.spawn());
  const {THREE:T,avatar,bone}=await load();
  const fetch=globalThis.fetch;
  globalThis.fetch=async req=>{
    const url=typeof req==='string'?req:req.url;
    if(!url.startsWith('file:'))throw Error('Network disabled');
    return new Response(readFileSync(fileURLToPath(url)));
  };
  let mounted;
  try{
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    const {mountHands}=await import('../docs/owner_hands.js');
    const loader=new GLTFLoader().register(()=>({name:'no-textures',loadTexture:()=>Promise.resolve(new T.Texture())}));
    const bytes=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url));
    mounted=mountHands(T,avatar.root,await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
    if(!mounted)throw Error('No sculpted hands');
  }finally{globalThis.fetch=fetch;}
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const hand=avatar.root.getObjectByName('owner-hands'),attrs=hand.geometry.attributes;
  const vertices=[[],[]];
  for(let i=0;i<attrs.position.count;i++){
    let k=0;for(let j=1;j<4;j++)if(attrs.skinWeight.getComponent(i,j)>attrs.skinWeight.getComponent(i,k))k=j;
    const name=hand.skeleton.bones[attrs.skinIndex.getComponent(i,k)].name.toLowerCase();
    const side=/(?:-l-|palml|middlehandl|thumb-l-)/.test(name)?0:1;
    vertices[side].push(i);
  }
  const pose={...place,id:'tea',choreography:true,weight:1,t:0};
  function update(t,stow=null,weight=1){
    const p=t==null?null:{...pose,t,weight,...(stow==null?{}:{stow})};
    avatar.update({visible:true,dt:1/60,x:place.end.x,z:place.end.y,yaw:place.yaw,automatic:true,life:p});
    mounted.update(p,1/60,false);avatar.root.parent.updateMatrixWorld(true);
  }
  for(let i=0;i<60;i++)update(0,null,0);
  await import('../docs/life_tea.js');
  update(0);await new Promise(r=>setImmediate(r));update(0);
  const scene=avatar.root.parent;
  const objects={cup:scene.getObjectByName('tea-cup'),kettle:scene.getObjectByName('tea-kettle'),tag:scene.getObjectByName('tea-tag')};
  if(Object.values(objects).some(o=>!o))throw Error('Tea rig failed to load');
  // Index actual drawn prop triangles in the moving group's coordinates.
  function surface(group,kind){
    const tris=[];
    group.updateWorldMatrix(true,true);
    const inv=group.matrixWorld.clone().invert();
    group.traverse(o=>{
      if(!o.isMesh)return;
      const m=inv.clone().multiply(o.matrixWorld),p=o.geometry.attributes.position,idx=o.geometry.index;
      const n=idx?idx.count:p.count;
      for(let j=0;j<n;j+=3){
        const pts=[0,1,2].map(k=>V().fromBufferAttribute(p,idx?idx.getX(j+k):j+k).applyMatrix4(m));
        const tri=new T.Triangle(...pts),center=tri.getMidpoint(V());
        if(kind==='cup'&&!(o.geometry.type==='TorusGeometry'&&o.scale.y>1))continue;
        if(kind==='kettle'&&!(center.x< -5&&center.y>1&&center.y<9))continue;
        tris.push(tri);
      }
    });
    return tris;
  }
  const triangles=Object.fromEntries(Object.entries(objects).map(([k,g])=>[k,surface(g,k)]));
  // Both handle loops lie in XY. The two Z crossings bound the drawn
  // tube at this vertex. Only test triangles in the local centimetre cell.
  const cells={};
  for(const kind of ['cup','kettle']){
    const grid=cells[kind]=new Map();
    for(const tri of triangles[kind]){
      const box=new T.Box3().setFromPoints([tri.a,tri.b,tri.c]);
      for(let x=Math.floor(box.min.x);x<=box.max.x;++x)
        for(let y=Math.floor(box.min.y);y<=box.max.y;++y){
          const key=x*100+y;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(tri);
        }
    }
  }
  const rayZ=new T.Ray(V(),V(0,0,1)),hit=V();
  function penetration(kind,p){
    const bucket=cells[kind]?.get(Math.floor(p.x)*100+Math.floor(p.y));
    if(!bucket||Math.abs(p.z)>1)return 0;
    rayZ.origin.set(p.x,p.y,-2);
    let lo=Infinity,hi=-Infinity;
    for(const {a,b,c} of bucket)if(rayZ.intersectTriangle(a,b,c,false,hit)){
      lo=Math.min(lo,hit.z);hi=Math.max(hi,hit.z);
    }
    if(p.z<=lo||p.z>=hi)return 0;
    let d=Infinity;
    for(const tri of triangles[kind])d=Math.min(d,tri.closestPointToPoint(p,near).distanceToSquared(p));
    return Math.sqrt(d);
  }
  const boxes={};
  for(const [kind,tris] of Object.entries(triangles)){
    boxes[kind]=new T.Box3();
    for(const tri of tris){
      tri.box=new T.Box3().setFromPoints([tri.a,tri.b,tri.c]);
      boxes[kind].union(tri.box);
    }
  }
  const near=V(),point=V(),cupPoint=V(),potPoint=V();
  function gap(side,kind){
    const inv=objects[kind].matrixWorld.clone().invert();
    const toCup=objects.cup.matrixWorld.clone().invert().multiply(objects[kind].matrixWorld);
    const toPot=objects.kettle.matrixWorld.clone().invert().multiply(objects[kind].matrixWorld);
    let best=Infinity;
    // Prune only when the bounding box proves this vertex cannot improve the result.
    for(let j=0;j<vertices[side].length;j++){
      const i=vertices[side][j];
      hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld).applyMatrix4(inv);
      const c=cupPoint.copy(point).applyMatrix4(toCup),k=potPoint.copy(point).applyMatrix4(toPot);
      max(kind+'InCupCm',Math.min(c.y,9.25-c.y,4+c.y*.8/9-Math.hypot(c.x,c.z)));
      max(kind+'InPotCm',Math.min(k.y,10.2-k.y,4.2+k.y*.04-Math.hypot(k.x,k.z)));
      const bound=boxes[kind].distanceToPoint(point);
      if(!bound&&kind!=='tag')max(kind+'InsideCm',penetration(kind,point));
      if(bound*bound>=best)continue;
      for(const tri of triangles[kind]){
        if(tri.box.distanceToPoint(point)**2>=best)continue;
        tri.closestPointToPoint(point,near);
        best=Math.min(best,near.distanceToSquared(point));
      }
    }
    max(kind+"InsideCm",0);
    return Math.sqrt(best);
  }
  // Classify drawn distal vertices by their dominant skin joint.
  const pads=[{},{}],distal=new Map();
  for(let side=0;side<2;side++)for(const i of vertices[side]){
    let k=0;for(let j=1;j<4;j++)if(attrs.skinWeight.getComponent(i,j)>attrs.skinWeight.getComponent(i,k))k=j;
    const name=hand.skeleton.bones[attrs.skinIndex.getComponent(i,k)].name.toLowerCase();
    const finger=/hand-thumb-[lr]-b/.test(name)?'thumb':name.match(/fseg-[lr]-(\d+)-c/)?.[1];
    if(finger!=null){
      distal.set(i,hand.skeleton.bones[attrs.skinIndex.getComponent(i,k)]);
      (pads[side][finger]??=[]).push(i);
    }
  }
  function gripMetrics(side,obj,tris){
    const inv=obj.matrixWorld.clone().invert(),p=V(),nearest=V();
    const palm=bone('palm'+(side?'r':'l')),origin=palm.localToWorld(V(0,.14,0));
    const normal=V(0,0,-1).applyQuaternion(palm.getWorldQuaternion(Q()));
    const result={},points={},tips={},centres={};
    for(const [name,ids] of Object.entries(pads[side])){
      let best=Infinity,far=-1;
      const centre=centres[name]=V();
      const joint=distal.get(ids[0]).getWorldPosition(V());
      for(const i of ids){
        hand.getVertexPosition(i,p).applyMatrix4(hand.matrixWorld);
        const radius=p.distanceToSquared(joint);
        if(radius>far){far=radius;tips[name]=p.clone();}
        centre.add(p);
        p.applyMatrix4(inv);
        for(const tri of tris){
          if(tri.box&&tri.box.distanceToPoint(p)**2>=best)continue;
          tri.closestPointToPoint(p,nearest);
          const d=p.distanceToSquared(nearest);
          if(d<best){best=d;points[name]={pad:p.clone().applyMatrix4(obj.matrixWorld),surface:nearest.clone().applyMatrix4(obj.matrixWorld)};}
        }
      }
      centre.divideScalar(ids.length);
      result[name+'GapCm']=Math.sqrt(best);
    }
    if(points.thumb){
      const t=points.thumb;
      result.tipToThumbCm=[0,1,2,3].map(k=>tips[k].distanceTo(tips.thumb));
      let pair=null;
      for(const k of ['0','1']){
        const f=points[k],c=t.surface.clone().lerp(f.surface,.5);
        const a=centres.thumb.clone().sub(c).normalize(),b=centres[k].clone().sub(c).normalize();
        // The pads must face each other across the bar, not just graze one surface.
        const opposite=a.dot(b);
        const angle=normal.angleTo(c.clone().sub(origin))*180/Math.PI;
        const score=Math.max(result[k+'GapCm'],result.thumbGapCm)+Math.max(0,opposite)*5+Math.max(0,angle-50)/10;
        if(!pair||score<pair.score)pair={finger:k,opposite,score,thumbDistanceCm:t.pad.distanceTo(f.pad),palmAngleDeg:angle};
      }
      result.opposition=pair;
    }
    const letter=side?'r':'l';
    result.bendDeg=Array.from({length:4},(_,i)=>['a','b'].reduce((sum,j)=>{
      const q=hand.skeleton.bones.find(b=>b.name.toLowerCase()==='fseg-'+letter+'-'+i+'-'+j)?.quaternion;
      return sum+(q?Math.abs(2*Math.atan2(q.x,q.w))*180/Math.PI:0);
    },0));
    return result;
  }
  const gripReadings={};
  function recordGrip(label,side,obj,tris,t=null,stow=null){
    if(!obj||!tris.length)return;
    const r=gripMetrics(side,obj,tris);
    (gripReadings[label]??=[]).push({t,stow,...r});
  }
  const fixtures=new T.Group(),between=createPartitions(model);
  for(const [id,build] of [['廚房-9',i=>coffeeCorner(T,i.d,false)],['廚房-8',i=>kitchenSink(T,i.w,i.d,i.h,false)]]){
    const item=model.furniture.find(i=>i.id===id),g=build(item);
    g.position.set(item.x,id==='廚房-9'?item.h:0,item.y);g.rotation.y=-(item.angle||0);fixtures.add(g);
  }
  for(const name of ['parked-brew-mug','kitchen-parked-kettle']){
    const o=fixtures.getObjectByName(name);if(o)o.visible=false;
  }
  fixtures.updateMatrixWorld(true);
  const ray=new T.Raycaster(),shot=counterShot({...place,id:'tea'}),eye=V(shot.eye.x,shot.eye.y,shot.eye.z);
  const lenses=[.75,4/3].map(aspect=>{
    const camera=new T.PerspectiveCamera(70,aspect,3,18000);
    camera.position.copy(eye);camera.lookAt(shot.aim.x,shot.aim.y,shot.aim.z);
    camera.updateMatrixWorld();return camera;
  });
  // Project the skinned shirt triangles in the avatar frame. Paired ray
  // crossings give the actual shirt volume at each sampled hand vertex.
  const outfit=avatar.root.getObjectByName('outfit-baked');
  const shirt=outfit.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  if(!shirt)throw Error('No drawn shirt');
  function shirtDepth(){
    const inv=avatar.root.matrixWorld.clone().invert(),idx=outfit.geometry.index;
    const verts=new Map(),grid=new Map(),cell=5;
    const v=i=>{
      if(!verts.has(i))verts.set(i,outfit.getVertexPosition(i,V()).applyMatrix4(outfit.matrixWorld).applyMatrix4(inv));
      return verts.get(i);
    };
    for(let j=shirt.indexStart;j<shirt.indexStart+shirt.indexCount;j+=3){
      const a=v(idx.getX(j)),b=v(idx.getX(j+1)),c=v(idx.getX(j+2));
      const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
      if(Math.abs(det)<1e-8)continue;
      const tri={a,b,c,det};
      for(let x=Math.floor(Math.min(a.x,b.x,c.x)/cell);x<=Math.floor(Math.max(a.x,b.x,c.x)/cell);x++)
        for(let y=Math.floor(Math.min(a.y,b.y,c.y)/cell);y<=Math.floor(Math.max(a.y,b.y,c.y)/cell);y++){
          const key=x+','+y;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(tri);
        }
    }
    return p=>{
      const hits=[];
      for(const {a,b,c,det} of grid.get(Math.floor(p.x/cell)+','+Math.floor(p.y/cell))||[]){
        const u=((b.y-c.y)*(p.x-c.x)+(c.x-b.x)*(p.y-c.y))/det;
        const w=((c.y-a.y)*(p.x-c.x)+(a.x-c.x)*(p.y-c.y))/det;
        if(u>=0&&w>=0&&u+w<=1)hits.push(u*a.z+w*b.z+(1-u-w)*c.z);
      }
      hits.sort((a,b)=>a-b);
      const unique=hits.filter((z,i)=>!i||z-hits[i-1]>1e-4);
      let depth=0;
      for(let i=0;i+1<unique.length;i+=2)
        if(p.z>unique[i]&&p.z<unique[i+1])depth=Math.max(depth,Math.min(p.z-unique[i],unique[i+1]-p.z));
      return depth;
    };
  }
  // Station-local coordinates of the visible steel and ceramic shells.
  const shells=['cup','kettle'].map(kind=>{
    const obj=objects[kind],points=[],inv=obj.matrixWorld.clone().invert();
    obj.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      const attr=o.geometry.attributes.position,mat=inv.clone().multiply(o.matrixWorld);
      for(let i=0;i<attr.count;i++)points.push(V().fromBufferAttribute(attr,i).applyMatrix4(mat));
    });
    return {kind,obj,points};
  });
  const maxima={},contacts={},counts={},worst={},minima={};let prev=null,previousProps=null,feet=null;
  const max=(k,v)=>{if(Number.isFinite(v))maxima[k]=Math.max(maxima[k]??0,v);};
  function sample(t,mode,stow=null){
    const b=teaBeat(t,stow),p=[0,1].map(i=>{
      const palm=bone('palm'+(i?'r':'l')),fore=bone('lowerarm'+(i?'r':'l'));
      const q=palm.getWorldQuaternion(Q()),w=palm.getWorldPosition(V());
      const d=w.clone().sub(fore.getWorldPosition(V())).normalize().applyQuaternion(q.clone().invert());
      max(mode+'FlexDeg',Math.abs(Math.atan2(d.z,d.y)*180/Math.PI));
      max(mode+'SideDeg',Math.abs(Math.atan2(d.x,d.y)*180/Math.PI));
      const elbow=fore.getWorldPosition(V()),shoulder=bone('upperarm'+(i?'r':'l')).getWorldPosition(V());
      max(mode+'ElbowAboveShoulderCm',elbow.y-shoulder.y);
      return w.add(V(0,5,-2.2).applyQuaternion(q));
    });
    if(prev)for(let i=0;i<2;i++){const d=p[i].distanceTo(prev[i]),key=mode+'HandStepCm';if(d>(maxima[key]??0))worst[key]={t,stow,side:i};max(key,d);}
    prev=p;
    if(mode==='main'||mode==='stop'){
      for(const {kind,obj,points} of shells){
        const v=V();
        for(const p of points){
          v.copy(p).applyMatrix4(obj.matrix);
          max(kind+'BelowCounterCm',-v.y);
          // A cylinder enclosing the coffee filter, its base and beaker.
          if(v.y<25&&v.y>0)max(kind+'DripperOverlapCm',6.3-Math.hypot(v.x+12,v.z+3));
        }
      }
    }
    const propPos=Object.values(objects).map(o=>o.getWorldPosition(V()));
    if(previousProps)propPos.forEach((p,i)=>max(mode+'PropStepCm',p.distanceTo(previousProps[i])));
    previousProps=propPos;
    if(mode==='main'){
      const foot=['l','r'].map(side=>{
        const f=bone('foot'+side);return {p:f.getWorldPosition(V()),q:f.getWorldQuaternion(Q())};
      });
      if(!feet)feet=foot;
      foot.forEach((f,i)=>{
        max('plantedFootDriftCm',f.p.distanceTo(feet[i].p));
        max('plantedFootRotationDeg',f.q.angleTo(feet[i].q)*180/Math.PI);
      });
      if(Math.round(t*60)%30===0){
        const targets={face:bone('head').getWorldPosition(V()),left:p[0],right:p[1],
          cup:objects.cup.getWorldPosition(V()),kettle:objects.kettle.getWorldPosition(V())};
        for(const [name,target] of Object.entries(targets)){
          if(name==='kettle'&&!teaBeat(t).kettleReach)continue;
          for(const camera of lenses){
            const projected=target.clone().project(camera);
            const extent=Math.max(Math.abs(projected.x),Math.abs(projected.y));
            max((camera.aspect<1?'portrait':'landscape')+'Extent',extent);
          }
          const dir=target.clone().sub(eye),len=dir.length();
          ray.set(eye,dir.normalize());ray.far=Math.max(0,len-.5);
          const hits=ray.intersectObject(fixtures,true).filter(h=>{
            let o=h.object;while(o){if(!o.visible)return false;o=o.parent;}return true;
          });
          counts['fixtureOccluded_'+name]=(counts['fixtureOccluded_'+name]??0)+Number(hits.length>0);
          counts['partitionOccluded_'+name]=(counts['partitionOccluded_'+name]??0)+Number(between(eye.x,eye.y,eye.z,target.x,target.z)>0);
        }
      }
    }
    const returning=mode==='stop'&&stow<2.25&&(b.kettle>0&&stow<1.45||t>22&&t<35.1||t>1&&t<2.5||t>3.2&&t<5.3||t>15.8&&t<20.5);
    if(mode==='main'&&(!quick||Math.round(t*60)%6===0)||returning&&(!quick||Math.round(stow*60)%6===0)){
      if(Math.round((stow??t)*60)%(quick?30:6)===0){
        const depth=shirtDepth(),inv=avatar.root.matrixWorld.clone().invert();
        for(const side of vertices)for(let j=0;j<side.length;j+=6){
          hand.getVertexPosition(side[j],point).applyMatrix4(hand.matrixWorld).applyMatrix4(inv);
          const d=depth(point);
          if(d>(maxima.handShirtDepthCm??0))worst.shirt={t,stow,side:vertices.indexOf(side),point:point.toArray(),depth:d};
          max('handShirtDepthCm',d);
        }
      }
      if(mode==='main'&&b.sip>.98){
        const head=avatar.root.getObjectByName('Head');
        const face=V(0,0,1).applyQuaternion(head.getWorldQuaternion(Q()));
        const center=V(0,9,0).applyMatrix4(objects.cup.matrixWorld);
        const forward=center.sub(sipLip(head,V())).dot(face);
        minima.rimAheadCm=Math.min(minima.rimAheadCm??Infinity,forward);
        const rim=V(0,9,-4.7).applyMatrix4(objects.cup.matrixWorld);
        max('sipRimLipCm',rim.distanceTo(sipLip(avatar.root.getObjectByName('Head'),V())));
        counts.sip=(counts.sip??0)+1;
      }
      const stream=scene.getObjectByName('tea-stream');
      if(stream.visible){
        const a=V(0,-.5,0).applyMatrix4(stream.matrixWorld),z=V(0,.5,0).applyMatrix4(stream.matrixWorld);
        max('streamOffsetCm',Math.hypot(a.x-z.x,a.z-z.z));
        max('streamEndCm',z.distanceTo(scene.getObjectByName('tea-water').getWorldPosition(V())));
        const axis=z.clone().sub(a),len=axis.lengthSq();
        for(let side=0;side<2;side++)for(let j=0;j<vertices[side].length;j++){
          hand.getVertexPosition(vertices[side][j],point).applyMatrix4(hand.matrixWorld);
          const u=Math.max(0,Math.min(1,point.clone().sub(a).dot(axis)/len));
          const d=point.distanceTo(a.clone().addScaledVector(axis,u));
          minima.streamHandCm=Math.min(minima.streamHandCm??Infinity,d);
        }
      }
      const checks=[];
      if(b.cupReach>.99||b.handle>.99)checks.push([0,'cup']);
      if(b.kettleReach>.99)checks.push([1,'kettle']);
      if(b.bagReach>.99)checks.push([1,'tag']);
      for(const [side,kind] of checks){
        const before=maxima[kind+'InsideCm']??0,wall=maxima[kind+'InCupCm']??0;
        if(!quick||Math.round(t*60)%30===0)recordGrip(kind,side,objects[kind],triangles[kind],t,stow);
        const d=gap(side,kind),r=contacts[kind]??=[Infinity,0];
        if(maxima[kind+'InCupCm']>wall)worst[kind+'Wall']={t,stow};
        r[0]=Math.min(r[0],d);r[1]=Math.max(r[1],d);
        if(maxima[kind+'InsideCm']>before)worst[kind+'Depth']={t,stow};
        counts[kind]=(counts[kind]??0)+1;
        if(kind==='tag'){
          const box=objects.tag.children[0],inv=box.matrixWorld.clone().invert(),dim=box.geometry.parameters;
          for(const i of vertices[side]){
            hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld).applyMatrix4(inv);
            const depth=Math.min(dim.width/2-Math.abs(point.x),dim.height/2-Math.abs(point.y),dim.depth/2-Math.abs(point.z));
            max('tagInsideCm',depth);
          }
        }
        if(d>1.5)(worst[kind]??=[]).push([t,stow,+d.toFixed(2)]);
      }
    }
  }
  const fade=f=>{const k=Math.min(1,f*1.6/60);return k*k*(3-2*k);};
  const stops=quick?[1,8,17,28]:[.5,1.5,3,4.5,6.5,8.5,10.5,13,15.5,17.5,19.5,22.5,24.5,28,31,34];
  function release(t,stow){
    for(let f=1;f<=38;f++){update(t,stow,1-fade(f));sample(t,'release',stow);}
    max('cupParkErrorCm',objects.cup.position.distanceTo(V(-12,0,-20)));
    max('potParkErrorCm',objects.kettle.getWorldPosition(V()).distanceTo(V(place.kettleAnchor.x+28,place.kettleAnchor.h,place.kettleAnchor.y-12)));
    update(null);sample(t,'release',stow);
    assert.equal(scene.getObjectByName('life-tea').visible,false);
  }
  for(let f=0;f<=36*60;f++){
    const t=f/60;update(t,null,fade(f));sample(t,'main');
    if(stops.includes(t))for(let i=0;i<12;i++){update(t,null,fade(f));sample(t,'pause');}
  }
  const cupEnd=objects.cup.getWorldPosition(V());
  const saucer=scene.getObjectByName('tea-saucer').getWorldPosition(V());
  const bagEnd=scene.getObjectByName('tea-bag').getWorldPosition(V());
  const support={cupHeightCm:cupEnd.y-place.height,bagToSaucerCm:bagEnd.distanceTo(saucer)};
  release(36,null);
  for(const t of stops){
    prev=previousProps=null;
    for(let f=0;f<=Math.ceil(t*60);f++)update(f/60,null,fade(f));
    sample(t,'stop');
    for(let f=1;f<=204;f++){update(t,f/60,fade(t*60));sample(t,'stop',f/60);}
    release(t,3.4);
  }
  update(null);
  // Run the live coffee poses with the same mounted hand and triangle metric.
  for(const [label,id,options,seconds,at,kind,side,name] of [
    ['coffeePour','brew',{},44,23,'kettle',1,'life-kettle'],
    ['coffeeSip','coffee',{fromBrew:true},10,3.5,'cup',1,'life-brew-mug-center']
  ]){
    const stationPose=station(id,model.furniture,nav,nav.spawn(),options);
    if(!stationPose)throw Error('No comparison station '+id);
    const life={...stationPose,...options,id,choreography:true,weight:1};
    for(let f=0;f<=seconds*60;f++){
      const p={...life,t:f/60};
      avatar.update({visible:true,dt:1/60,x:stationPose.end.x,z:stationPose.end.y,
        yaw:stationPose.yaw,automatic:true,life:p});
      mounted.update(p,1/60,false);avatar.root.parent.updateMatrixWorld(true);
      if(f===Math.round(at*60)){
        const marker=scene.getObjectByName(name),obj=kind==='cup'?marker?.parent:marker;
        if(!obj)throw Error('Missing comparison prop '+name);
        recordGrip(label,side,obj,surface(obj,kind),at);
      }
    }
  }
  update(null);
  const hidden=!scene.getObjectByName('life-tea').visible;
  return {routes,maxima,minima,support,contacts,counts,worst,gripReadings,stopCases:stops.length,hidden,
    limits:{gapCm:[0,1.5],insideCm:.5,handStepCm:8,flexDeg:75,sideDeg:30},
    unverified:['body and dog clearance','all furniture and camera visibility','feet during walking']};
}
export function verifyTea(r){
  assert.equal(r.routes.length,4);assert.ok(r.hidden);
  const m=r.maxima;
  for(const mode of ['main','stop','pause','release']){
    assert.ok(m[mode+'HandStepCm']<=8,mode+' hand step');
    assert.ok(m[mode+'FlexDeg']<=75,mode+' flexion');
    assert.ok(m[mode+'SideDeg']<=30,mode+' side bend');
    assert.ok((m[mode+'ElbowAboveShoulderCm']??0)<=.01,mode+' elbow');
  }
  for(const name of ['cup','kettle','tag']){
    assert.ok(r.counts[name]>0,name+' samples');
    assert.ok(r.contacts[name][1]<=1.5,name+' gap '+r.contacts[name][1]);
  }
  for(const kind of ['cup','kettle','tag'])
    assert.ok(m[kind+'InsideCm']<=.5,kind+' penetration '+m[kind+'InsideCm']);
  for(const label of ['coffeePour','coffeeSip'])assert.ok(r.gripReadings[label]?.length,label);
  for(const kind of ['cup','tag','kettle']){
    assert.ok(m[kind+'InCupCm']<=.5&&m[kind+'InPotCm']<=.5,kind+' vessel penetration');
    const rows=r.gripReadings[kind];
    assert.ok(rows?.length,kind+' grip samples');
    for(const row of rows){
      const o=row.opposition,at=kind+' at '+row.t+' stow '+row.stow;
      assert.ok(row.thumbGapCm<=1&&row[o.finger+'GapCm']<=1&&o.opposite<0,at+' opposing pads');
      assert.ok(o.palmAngleDeg<=50,at+' palm direction');
      if(kind!=='tag')assert.ok(row.bendDeg.every(x=>x>=110),at+' finger bend');
    }
  }
  assert.ok(Math.abs(r.support.cupHeightCm)<.1&&r.support.bagToSaucerCm<3);
  assert.ok(m.cupParkErrorCm<.01&&m.potParkErrorCm<.01);
  for(const kind of ['cup','kettle']){
    assert.ok(m[kind+'BelowCounterCm']<.01,kind+' below counter');
    assert.ok(m[kind+'DripperOverlapCm']<.01,kind+' near dripper');
  }
  assert.ok(m.plantedFootDriftCm<.5);
  assert.ok(m.plantedFootRotationDeg<.1);
  assert.ok((m.handShirtDepthCm??0)<=.5);
  assert.ok(r.counts.sip>0&&m.sipRimLipCm<1.5);
  assert.ok(m.streamOffsetCm<.5&&m.streamEndCm<.01);
  assert.ok(m.portraitExtent<1&&m.landscapeExtent<1);
  assert.ok(r.minima.streamHandCm>1);
  assert.ok(r.minima.rimAheadCm>3,'cup must be in front of the lips');
  for(const [key,value] of Object.entries(r.counts))
    if(/^(fixture|partition)Occluded_/.test(key))assert.equal(value,0,key);
}
if(process.argv[1]?.endsWith('/life_tea_probe.mjs')){
  const r=await probe();
  await new Promise((resolve,reject)=>process.stdout.write(JSON.stringify(r)+'\n',err=>err?reject(err):resolve()));
  verifyTea(r);
}
