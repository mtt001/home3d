// His hands, sculpted in Blender after his own right hand (tools/blender) and mirrored for the left.
// They ride on the live finger bones. The former hand stays as an undrawn guide: props are fitted to
// it, and its thumb says where the new two-joint thumb has to go. Work in palm space of the right hand:
// +Y to the fingertips, -Z the palm face, -X the thumb; the left hand is the mirror image.
import {retrying} from './asset_stream.js';
const JOINTS=[[-.1293,.1446,-.0189],[-.1660,.2150,-.0240],[-.1870,.2620,-.0270]], SADDLE=[-.060,.070,-.020];
const RELAXED=[-.1560,.2560,-.0560], FIST=[-.0600,.2110,-.1140], ELBOW=[-.90,0,.44];
// Where the thumb lies when the former one is no guide: along the toothbrush, beside the mug's handle,
// and round the outside of a handle, across the fingers that hold it.
const ROUND=[-.1000,.1200,-.1100];
const HOLDS={tea:{L:[-.085,.138,-.063],R:[-.085,.138,-.063]},brush:{L:[-.07,.116,-.055],R:[-.1080,.2190,-.0980]},coffee:{R:[-.1620,.2640,-.0360]},
  balcony:{R:ROUND},water:{R:ROUND},bowls:{R:[-.0700,.1300,-.1500]},wipe:{R:[0,.05,-.02]},vacuum:{R:ROUND}};
const OLD=/^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/;
const smooth=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};

export async function loadHands(){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  return retrying(()=>new GLTFLoader().loadAsync(new URL('./assets/owner-hand.glb',import.meta.url).href));
}

export function mountHands(T,root,gltf){
  const outfit=root.getObjectByName('outfit-baked'), sk=outfit?.skeleton;
  let source;gltf.scene.traverse(o=>{if(o.isSkinnedMesh)source=o});
  if(!source||!sk)return null;
  const slot=name=>sk.bones.findIndex(b=>b.name===name), rest=name=>sk.boneInverses[slot(name)].clone().invert();
  const names=source.skeleton.bones.map(b=>b.name), bones=[], inverses=[], rigs=[];
  for(const side of ['R','L']){
    const palm=sk.bones[slot('Palm'+side)], old=sk.bones[slot('Thumb1'+side)];
    if(!palm||!old?.userData.handTip)return null;
    const palmRest=rest('Palm'+side), thumb=[];
    for(const name of names){
      const k=['Thumb1R','Thumb2R'].indexOf(name);
      if(k<0){
        const own=side==='R'?name:name.replace(/R$/,'L').replace('fseg-r-','fseg-l-'), i=slot(own);
        if(i<0)return null;
        bones.push(sk.bones[i]);inverses.push(sk.boneInverses[i]);
        continue;
      }
      const bone=new T.Bone(), at=new T.Vector3(...JOINTS[k]);
      if(side==='L')at.x*=-1;
      bone.name='hand-thumb-'+side.toLowerCase()+'-'+'ab'[k];
      bone.position.copy(at);thumb[k]=bone;
      bones.push(bone);inverses.push(palmRest.clone().multiply(new T.Matrix4().makeTranslation(at.x,at.y,at.z)).invert());
    }
    palm.add(...thumb);
    const tip=new T.Vector3(...old.userData.handTip);
    const home=tip.clone().applyMatrix4(sk.boneInverses[slot('Palm'+side)].clone().multiply(rest('Thumb1'+side)));
    if(side==='L')home.x*=-1;
    const finger=f=>['a','b'].map(j=>sk.bones[slot('fseg-'+side.toLowerCase()+'-'+f+'-'+j)]);
    rigs.push({palm,old,tip,home,thumb,left:side==='L',fingers:[finger(0),finger(1)]});
  }
  const mesh=new T.SkinnedMesh(both(T,source.geometry,outfit,sk,slot,rigs),skinMaterial(T,source.material));
  mesh.name='owner-hands';
  mesh.castShadow=mesh.receiveShadow=true;
  outfit.parent.add(mesh);
  mesh.position.copy(outfit.position);mesh.quaternion.copy(outfit.quaternion);mesh.scale.copy(outfit.scale);
  mesh.bind(new T.Skeleton(bones,inverses),outfit.bindMatrix);
  // The outfit's sphere already allows for every reach of the arms.
  mesh.boundingSphere=outfit.boundingSphere?.clone()??null;
  mesh.onBeforeRender=()=>mesh.skeleton.update();
  withdraw(T,outfit);
  const pose=thumbs(T,rigs);
  pose();
  return {mesh,update:pose,holds:pose.holds};
}

// Both hands in one geometry, in the outfit's bind space, each wrist fitted to the end of its sleeve.
function both(T,hand,outfit,sk,slot,rigs){
  const n=hand.attributes.position.count, tris=hand.index.array, out={};
  const sizes={position:3,normal:3,tangent:4,uv:2,skinWeight:4};
  for(const [k,size] of Object.entries(sizes)){
    const from=hand.attributes[k], a=out[k]=new Float32Array(2*n*size);
    for(let i=0;i<n;i++)for(let c=0;c<size;c++)a[i*size+c]=a[(n+i)*size+c]=from.getComponent(i,c);
  }
  const joints=new Uint16Array(2*n*4), used=hand.attributes.skinIndex;
  let last=0;for(let i=0;i<n*4;i++)last=Math.max(last,used.array[i]);
  for(let i=0;i<n*4;i++){joints[i]=used.array[i];joints[n*4+i]=used.array[i]+last+1}
  const index=new Uint16Array(2*tris.length);
  for(let t=0;t<tris.length;t+=3){
    index[t]=tris[t];index[t+1]=tris[t+1];index[t+2]=tris[t+2];
    index[tris.length+t]=n+tris[t];index[tris.length+t+1]=n+tris[t+2];index[tris.length+t+2]=n+tris[t+1];
  }
  for(let i=n;i<2*n;i++){
    out.position[3*i]*=-1;out.normal[3*i]*=-1;out.tangent[4*i]*=-1;out.tangent[4*i+3]*=-1;
  }
  const p=new T.Vector3(), v=new T.Vector3(), nm=new T.Matrix3();
  for(let s=0;s<rigs.length;s++){
    const side=rigs[s].left?'L':'R', toPalm=sk.boneInverses[slot('Palm'+side)].clone().multiply(outfit.bindMatrix);
    const ring=sleeveEnd(T,outfit,side.toLowerCase(),toPalm), back=toPalm.clone().invert();
    nm.getNormalMatrix(back);
    for(let i=s*n;i<(s+1)*n;i++){
      p.fromArray(out.position,3*i);v.fromArray(out.normal,3*i);
      if(ring)cuff(p,v,ring);
      p.applyMatrix4(back).toArray(out.position,3*i);
      v.applyMatrix3(nm).normalize().toArray(out.normal,3*i);
      p.fromArray(out.tangent,4*i).transformDirection(back).toArray(out.tangent,4*i);
    }
  }
  const g=new T.BufferGeometry();
  for(const [k,size] of Object.entries(sizes))g.setAttribute(k,new T.BufferAttribute(out[k],size));
  g.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
  g.setIndex(new T.BufferAttribute(index,1));
  return g;
}

// The first ring of the former palm is welded to the arm: its outline and normals, by angle.
function sleeveEnd(T,outfit,side,toPalm){
  const part=outfit.userData.parts.find(p=>p.name==='outfit-smooth-hand-'+side);
  if(!part)return null;
  const {position,normal}=outfit.geometry.attributes, nm=new T.Matrix3().getNormalMatrix(toPalm), all=[];
  for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
    const at=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(toPalm);
    all.push({at,n:new T.Vector3().fromBufferAttribute(normal,i).applyMatrix3(nm).normalize()});
  }
  const low=Math.min(...all.map(q=>q.at.y)), ring=all.filter(q=>q.at.y<low+.004&&Math.hypot(q.at.x,q.at.z)>.01);
  if(ring.length<8)return null;
  for(const q of ring)q.a=Math.atan2(q.at.z,q.at.x);
  return {y:low,points:ring.sort((a,b)=>a.a-b.a)};
}
function cuff(p,v,ring){
  const w=1-smooth(ring.y+.004,ring.y+.050,p.y);
  if(!w)return;
  const a=Math.atan2(p.z,p.x), q=ring.points;
  let k=q.findIndex(e=>e.a>a);if(k<0)k=0;
  const b=q[k], c=q[(k+q.length-1)%q.length], turn=2*Math.PI, span=((b.a-c.a)%turn+turn)%turn||1;
  const f=Math.min(1,(((a-c.a)%turn+turn)%turn)/span);
  p.x+=(c.at.x+(b.at.x-c.at.x)*f-p.x)*w;p.z+=(c.at.z+(b.at.z-c.at.z)*f-p.z)*w;
  if(p.y<ring.y-.001){p.x*=.965;p.z*=.965}   // the last ring hides just inside the sleeve
  v.lerp(c.n.clone().lerp(b.n,f),w).normalize();
}

// The skin answers light like the rest of him: a warm fill in the shadows and on thin edges (avatar_outfit.js).
function skinMaterial(T,made){
  const m=new T.MeshStandardMaterial({map:made.map,normalMap:made.normalMap,roughness:.86,metalness:0});
  if(made.normalScale)m.normalScale.copy(made.normalScale);
  m.name='owner-hands';
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight+=.34*max(diffuseColor.rgb*vec3(.42,.33,.28)-outgoingLight,vec3(0.))+vec3(.075,.026,.013)*rim*rim;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'owner-hands-v1';
  return m;
}

// Take the former hands (and any triangle already blanked, such as the former head) out of the draw list.
// The part records are updated in place: clothes and socks keep reading them.
function withdraw(T,outfit){
  const old=outfit.geometry.index.array, parts=outfit.userData.parts, gone=new Uint8Array(old.length/3);
  for(const p of parts)if(OLD.test(p.name))gone.fill(1,p.indexStart/3,(p.indexStart+p.indexCount)/3);
  for(let t=0;t<gone.length;t++)if(old[3*t]===old[3*t+1]&&old[3*t]===old[3*t+2])gone[t]=1;
  const before=new Uint32Array(gone.length+1);
  for(let t=0;t<gone.length;t++)before[t+1]=before[t]+(gone[t]?0:3);
  const next=new old.constructor(before[gone.length]);
  for(let t=0;t<gone.length;t++)if(!gone[t])next.set(old.subarray(3*t,3*t+3),before[t]);
  for(const p of parts){
    const from=before[p.indexStart/3], to=before[(p.indexStart+p.indexCount)/3];
    p.indexStart=from;p.indexCount=to-from;
  }
  outfit.geometry.setIndex(new T.BufferAttribute(next,1));
}

// Two joints and a little play in the saddle joint take the thumb tip where the former one points.
function thumbs(T,rigs){
  const V=a=>new T.Vector3(...a), [J1,J2,TIP]=JOINTS.map(V), saddle=V(SADDLE), relaxed=V(RELAXED), fist=V(FIST), elbow=V(ELBOW);
  const carry=V([-.07,.23,-.154]),pinch=V([-.086,.22,-.15]);
  const D1=J2.clone().sub(J1).normalize(), D2=TIP.clone().sub(J2).normalize(), A=J1.distanceTo(J2), B=J2.distanceTo(TIP);
  const near=Math.sqrt(A*A+B*B-2*A*B*Math.cos(Math.PI-1.25)), far=(A+B)*.998;
  const m=new T.Matrix4(), at=new T.Vector3(), goal=new T.Vector3(), base=new T.Vector3(), aim=new T.Vector3(), out=new T.Vector3(), knee=new T.Vector3();
  const u=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), none=new T.Quaternion();
  const bend=b=>b?Math.max(0,-2*Math.atan2(b.quaternion.x,b.quaternion.w)):0;
  const put=(bone,p,d,to,left)=>{
    q.setFromUnitVectors(d,to);
    bone.position.set(left?-p.x:p.x,p.y,p.z);
    if(left)q.set(q.x,-q.y,-q.z,q.w);
    bone.quaternion.copy(q);
  };
  const teaPinch=V([-.066,.168,-.102]);
  const holds=Object.fromEntries(Object.entries(HOLDS).map(([id,h])=>[id,Object.fromEntries(Object.entries(h).map(([s,a])=>[s,V(a)]))]));
  // Without a time step (first frame, a cut) the thumb goes straight to its place.
  return Object.assign((life,dt=0,cut=false,juice=null)=>{
    const ease=dt>0&&!cut?1-Math.exp(-13*Math.min(dt,.1)):1;
    for(const r of rigs){
      m.identity();
      for(let b=r.old;b&&b!==r.palm;b=b.parent){b.updateMatrix();m.premultiply(b.matrix)}
      at.copy(r.tip).applyMatrix4(m);
      if(r.left)at.x*=-1;
      // How far the fingers are closed decides how the free thumb lies.
      const curl=(bend(r.fingers[0][1])+bend(r.fingers[1][1]))/2, knuckle=(bend(r.fingers[0][0])+bend(r.fingers[1][0]))/2;
      goal.copy(TIP).lerp(relaxed,smooth(.12,.45,curl+knuckle*.5));
      const moved=at.distanceTo(r.home), sane=(1-smooth(.02,.06,at.z))*smooth(.04,.10,at.y);
      // An open hand that holds nothing keeps its thumb easy; the rice bowl is held with open fingers.
      const follow=life?.id==='eat'?1:.25+.75*smooth(.42,.58,curl);
      goal.lerp(at,smooth(.018,.055,moved)*sane*follow);
      goal.lerp(fist,smooth(1.02,1.40,curl)*smooth(.5,.9,knuckle));
      const hold=life?.id==='tea'&&!r.left&&(life.t<5.95||life.t>=15)?teaPinch:holds[life?.id]?.[r.left?'L':'R'];
      if(hold)goal.lerp(hold,Math.max(0,Math.min(1,life.weight||0)));
      if(life?.id==='trash'){
        const t=life.t, k=smooth(2.8,3.55,t)*(1-smooth(5.65,6.3,t));
        if(!r.left)goal.lerp(carry,smooth(5.3,6.5,t)*(1-smooth(10.35,11,t))*life.weight);
        goal.lerp(pinch,k*life.weight);
      }
      const fitted=life?.id==='juice'&&juice?.[r.left?0:1];
      if(fitted)goal.lerp(fitted.at,fitted.k);
      if(r.goal)goal.copy(r.goal.lerp(goal,ease));else r.goal=goal.clone();
      // The saddle joint leads by half the way, at most 30 degrees.
      u.copy(TIP).sub(saddle).normalize();w.copy(goal).sub(saddle).normalize();
      const angle=u.angleTo(w);
      q.setFromUnitVectors(u,w);
      if(angle>1e-5)q.slerp(none.identity(),1-Math.min(.5,.52/angle));
      base.copy(J1).sub(saddle).applyQuaternion(q).add(saddle);
      aim.copy(goal).sub(base);
      const d=Math.max(near,Math.min(far,aim.length()));
      aim.normalize();
      out.copy(elbow).addScaledVector(aim,-elbow.dot(aim)).normalize();
      const c=Math.max(-1,Math.min(1,(A*A+d*d-B*B)/(2*A*d)));
      u.copy(aim).multiplyScalar(c).addScaledVector(out,Math.sqrt(1-c*c));
      knee.copy(base).addScaledVector(u,A);
      w.copy(base).addScaledVector(aim,d).sub(knee).normalize();
      put(r.thumb[0],base,D1,u,r.left);
      put(r.thumb[1],knee,D2,w,r.left);
    }
  },{holds});
}
