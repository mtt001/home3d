import test from 'node:test';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS,STRETCH,MOBILITY,AREAS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)||!process.env.EXFINE_SURFACE_OUT;

test('measure forearm axes against head and torso triangles',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const V=()=>new T.Vector3(), clamp=x=>Math.max(0,Math.min(1,x));
  const v=Array.from({length:12},V);
  const ray=new T.Ray(),hit=V(),tri=new T.Triangle();
  const segment=(a,b,c,d)=>{
    const u=v[0].copy(b).sub(a),w=v[1].copy(d).sub(c),r=v[2].copy(a).sub(c);
    const aa=u.dot(u),bb=u.dot(w),cc=w.dot(w),dd=u.dot(r),ee=w.dot(r),den=aa*cc-bb*bb;
    let s=den>1e-9?clamp((bb*ee-cc*dd)/den):0;
    const t=cc>1e-9?clamp((bb*s+ee)/cc):0;
    s=aa>1e-9?clamp((bb*t-dd)/aa):0;
    return r.addScaledVector(u,s).addScaledVector(w,-t).lengthSq();
  };
  const distance=(a,b,c,d,e)=>{
    ray.origin.copy(a);ray.direction.copy(b).sub(a);
    const length=ray.direction.length();ray.direction.normalize();
    if(ray.intersectTriangle(c,d,e,false,hit)&&hit.distanceToSquared(a)<=length*length)return 0;
    tri.set(c,d,e);
    let best=tri.closestPointToPoint(a,v[3]).distanceToSquared(a);
    best=Math.min(best,tri.closestPointToPoint(b,v[3]).distanceToSquared(b));
    return Math.min(best,segment(a,b,c,d),segment(a,b,d,e),segment(a,b,e,c));
  };
  const meshes=[];
  avatar.root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.geometry.attributes.skinIndex||/pack|apron/i.test(mesh.name))return;
    const g=mesh.geometry,{skinIndex,skinWeight,position}=g.attributes;
    const kind=new Uint8Array(position.count);
    for(let i=0;i<kind.length;i++){
      let best=-1,j=0;
      for(let k=0;k<4;k++)if(skinWeight.getComponent(i,k)>best){best=skinWeight.getComponent(i,k);j=skinIndex.getComponent(i,k);}
      const name=mesh.skeleton.bones[j]?.name||'';
      kind[i]=/^head$/i.test(name)?1:/^(hips|spine-base|spine-mid|spine|spine1|spine2)$/i.test(name)?2:0;
    }
    const index=g.index, count=index?index.count:position.count,faces=[[],[],[]];
    for(let i=0;i<count;i+=3){
      const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
      for(const k of [1,2])if(Number(kind[a]===k)+Number(kind[b]===k)+Number(kind[c]===k)>=2)faces[k].push(a,b,c);
    }
    if(faces[1].length||faces[2].length)meshes.push({mesh,faces,points:Array.from({length:position.count},V),stamp:new Int32Array(position.count)});
  });
  const names=['lowerarml','palml','lowerarmr','palmr','head','hips','neck'];
  const nodes=Object.fromEntries(names.map(n=>[n,bone(n)])),p=Object.fromEntries(names.map(n=>[n,V()]));
  const offsets=process.env.EXFINE_SURFACE_SET?.split(',');
  let serial=0;
  for(const fps of [30,60])for(const [set,moves,program] of [
    ['stretch',STRETCH,'stretch-set'],['mobility',MOBILITY,'mobility-set'],['area-stretch',AREAS.stretch.moves,'stretch-area-set']]){
    if(offsets&&!offsets.includes(set))continue;
    const starts=new Map();let total=0;
    for(const m of moves){starts.set(m.id,total);total+=m.seconds;}
    const best={head:{distance:Infinity},trunk:{distance:Infinity}};
    const show=s=>{
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/fps,exercise:s?.active?s:null});
      avatar.root.updateMatrixWorld(true);
    };
    for(let part=1;part<20;part++){
      const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo(program);
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
      for(let i=0;i<fps;i++)show(null);
      let stopped=false,frame=0;
      for(;frame<(total+60)*fps;frame++){
        const s=ex.update(1/fps);show(s);
        if(stopped){
          serial++;
          for(const n of names)nodes[n].getWorldPosition(p[n]);
          for(const side of ['l','r']){
            const a=p['lowerarm'+side],b=p['palm'+side];
            for(const [k,label,c,d] of [[1,'head',p.head,p.head],[2,'trunk',p.hips,p.neck]]){
              // Conservative bounds around the skeleton avoid unnecessary skinning.
              if(segment(a,b,c,d)>(best[label].distance+(k===1?35:65))**2)continue;
              for(const m of meshes){
                const faces=m.faces[k];
                const point=i=>{
                  if(m.stamp[i]!==serial){
                    m.mesh.getVertexPosition(i,m.points[i]).applyMatrix4(m.mesh.matrixWorld);
                    m.stamp[i]=serial;
                  }
                  return m.points[i];
                };
                for(let j=0;j<faces.length;j+=3){
                  const d2=distance(a,b,point(faces[j]),point(faces[j+1]),point(faces[j+2]));
                  if(d2<best[label].distance**2)best[label]={distance:Math.sqrt(d2),fraction:part/20,
                    time:frame/fps,move:s.move,moveTime:s.seconds,side,mesh:m.mesh.name};
                }
              }
            }
          }
        }
        if(!stopped&&!s.preparing&&starts.has(s.move)&&starts.get(s.move)+s.seconds>=total*part/20-1e-8){
          ex.stop();stopped=true;
        }
        if(stopped&&!s.active)break;
      }
      if(!stopped)throw Error('Missing stop '+set+' '+part);
    }
    appendFileSync(process.env.EXFINE_SURFACE_OUT,JSON.stringify({set,fps,best})+'\n');
  }
});
