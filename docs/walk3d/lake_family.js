import {modelBuilder} from '../world/mobility_geometry.js';

// A small loop in the mapped cove east of the end of the park footway.
// Following the same track at a delay keeps the brood together at turns.
export function swim(t,i=0){
  const a=(t-i*1.34)*.115,side=i ? .16*Math.sin(i*3.7):0;
  const x=-49-(4+side)*Math.cos(a),z=-766+(6+side)*Math.sin(a);
  return {x,z,yaw:Math.atan2(4*Math.sin(a),6*Math.cos(a)),bob:.012*Math.sin(3*t+i)};
}

const clamp01=x=>Math.max(0,Math.min(1,x));
function ease(x){
  const u=clamp01(x);
  return u*u*(3-2*u);
}
// Integral of the speed ramp. Advance the entire formation on one clock
// so the ducklings keep their distance while the adult feeds.
function ramp(x){
  const u=clamp01(x);
  return u*u*u*(1-u/2)+Math.max(0,x-1);
}
export function feeding(time){
  const cycle=Math.floor(time/13),t=time-cycle*13;
  const slow=ease(t-3.3)-ease(t-5.6);
  const travel=time-.88*(cycle*2.3+ramp(t-3.3)-ramp(t-5.6));
  const dip=ease((t-4)/.64)-ease((t-5.45)/.62);
  const probe=dip*(.92+.038*Math.sin((t-4)*13));
  return {travel,slow,dip,probe,t};
}

function bird(T,chick,neck=false){
  const parts=[];
  function oval(x,y,z,w,h,d,color,pitch=0,segments=10){
    const shape=new T.SphereGeometry(1,segments,segments===10?6:4).scale(w,h,d).rotateX(pitch).translate(x,y,z);
    const flat=shape.toNonIndexed(),c=new T.Color(color);
    const rgb=new Float32Array(flat.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    flat.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(flat);shape.dispose();
  }
  const coat=chick?0xf6bf4e:0x97613e,head=chick?0xffda69:0x116354;
  if(!neck){
    oval(0,.069,0,.17,.132,.308,coat);
    oval(0,.068,.122,.15,.13,.19,chick?0xffda76:0xc48a5d);
    for(const s of [-1,1]){
      oval(s*.129,.111,-.05,.056,.088,.208,chick?0xd99136:0x5f4938);
      // Lay the folded flight feathers along the convex flank. Their tips
      // sweep up towards the tail, with the coverts overlapping the roots.
      const feather=(x,y,z,h,d,c,pitch=.18)=>oval(s*x,y,z,.016,h,d,c,pitch,8);
      feather(.158,.097,-.144,.033,.132,chick?0xbb7031:0x362e31);
      feather(.172,.12,-.11,.042,.113,chick?0xffdf81:0xffedc4);
      feather(.178,.12,-.11,.028,.108,chick?0xf6b64b:0x3055ae);
      for(let j=0;j<3;j++){
        const y=.088+j*.029,z=.019-j*.012;
        const x=j===2?.171:.18;
        feather(x,y,z,.026,.083,chick?0xffdf81:0xc58d59,.28);
        feather(x+.003,y+.004,z+.009,.021,.074,chick?0xef9f3c:0x805338,.28);
      }
      oval(s*.049,.148,-.252,.044,.024,.11,chick?0xe3a244:0x433535,.41,8);
    }
    oval(0,.158,-.254,.048,.029,.111,chick?0xffd572:0x60483c,.45,8);
  }
  if(neck){
    oval(0,.212,.172,.101,.056,.099,chick?0xffdd98:0xfff1cd);
    oval(0,.309,.194,.122,.122,.127,head);
    oval(0,.269,.339,.078,.016,.092,0xd97423);
    oval(0,.276,.34,.081,.009,.094,0x753a23);
    oval(0,.287,.339,.081,.021,.097,0xffac2e);
    oval(0,.284,.427,.022,.008,.009,0x643d2e,0,8);
    for(const s of [-1,1]){
      oval(s*.041,.301,.36,.007,.004,.013,0x683a21,0,8);
      if(chick)oval(s*.102,.332,.173,.021,.018,.082,0x97522c,-.04,8);
      oval(s*.107,.333,.246,.021,.022,.017,0x161e23);
      oval(s*.123,.34,.249,.006,.006,.006,0xffffff);
    }
  }
  const geometry=new T.BufferGeometry();
  for(const key of ['position','normal','color']){
    const length=parts.reduce((n,g)=>n+g.attributes[key].array.length,0);
    const data=new Float32Array(length);
    let offset=0;
    for(const g of parts){const a=g.attributes[key].array;data.set(a,offset);offset+=a.length;}
    geometry.setAttribute(key,new T.BufferAttribute(data,3));
  }
  parts.forEach(g=>g.dispose());
  return geometry;
}

export function lakeFamily(T,scene,water,inside){
  if(!water)return null;
  const group=new T.Group(),material=new T.MeshLambertMaterial({vertexColors:true});
  const adult=new T.Mesh(bird(T,false),material),young=new T.InstancedMesh(bird(T,true),material,3);
  const head=new T.Mesh(bird(T,false,true).translate(0,-.16,-.144),material);
  const heads=new T.InstancedMesh(bird(T,true,true).translate(0,-.16,-.144),material,3);
  heads.name='Duckling glances';
  const turn=new T.Object3D();
  turn.position.set(0,.16,.144);
  const angles=[0,2.14,-1.96,.62];
  const chicks=Array.from({length:3},()=>({head:new T.Vector3(),bill:new T.Vector3()}));
  young.name='Dahu ducklings';
  head.name='Dabbling head';head.position.set(0,.16,.144);adult.add(head);
  const rings=new T.InstancedMesh(new T.RingGeometry(.964,1,44).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xe3fff5,transparent:true,opacity:.6,depthWrite:false}),3);
  rings.name='Bill ripples';rings.frustumCulled=false;group.add(rings);
  const trail=new T.InstancedMesh(new T.RingGeometry(.93,1,36).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xd9fff6,transparent:true,opacity:.58,depthWrite:false}),12);
  const flashes=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xcaeee5,transparent:true,opacity:.42,depthWrite:false}),220);
  const tmp=new T.Object3D(),bank=modelBuilder(T),sparkles=[];
  let seed=42;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<220;i++){
    const x=-56+29*rnd(),z=-783+32*rnd();
    if(inside(x,z,water.p))sparkles.push([x,z,rnd()*6.28]);
  }
  flashes.count=sparkles.length;
  for(const center of [-772,-769,-763,-760]){
    for(let i=0;i<28;i++){
      const z=center+rnd()*1.6,x=-55.2+(z+765.6)*.066+rnd()*.59;
      if(!inside(x,z,water.p))continue;
      const h=.25+.48*rnd();
      bank.round(x,h/2,z,.003,.017,h,i%2?0x779448:0x546e3a,0,0,.24-rnd()*.5,4);
      if(i%5===0)bank.round(x,.32,z,.008,.012,.65,0x577435);
      if(i%5===0)bank.round(x,.68,z,.025,.029,.16,0x965530);
    }
  }
  const reeds=new T.Mesh(bank.finish(),material);
  for(const o of [young,heads,trail,flashes])o.frustumCulled=false;
  group.name='Dahu cove';group.visible=false;group.position.y=15.6;
  group.add(adult,young,heads,trail,flashes,reeds);scene.add(group);
  const eye=new T.Vector3(),aim=new T.Vector3(),lens=new T.PerspectiveCamera();
  const saved=new T.Vector3(),rotation=new T.Quaternion();
  const poses=[];
  // Offsets from the waterline, in the adult's yaw frame. Reuse the rig's
  // actual rotations, including the short head turn between feeding dips.
  const reflection={chicks,head:new T.Vector3(),bill:new T.Vector3(),body:new T.Vector3()};
  const tilt=new T.Quaternion(),yawAxis=new T.Vector3(0,1,0);
  const flowerLens=new T.PerspectiveCamera(),view=new T.Vector3(),orientation=new T.Quaternion();
  flowerLens.position.set(-54.36,16.17,-762.18);
  flowerLens.lookAt(-53.87,15.69,-762.62);
  let time=0,blend=0,macro=0,surface=null;
  let lilies=null,shower=null,rainRequested=false;
  if(globalThis.document)import('./lake_lilies.js').then(({lakeLilies})=>{
    lilies=lakeLilies(T,water,inside);
    if(lilies)group.add(lilies.mesh);
  }).catch(error=>console.warn('Using the reed bank only',error));
  const plane=water.id&&scene.getObjectByName(water.id);
  if(plane)import('./lake_surface.js').then(({lakeSurface})=>{
    surface=lakeSurface(T,plane);
  }).catch(error=>console.warn('Using the original lake surface',error));
  return {group,get hasLilies(){return !!lilies?.hasCloseup;},update(active,dt,night,rain){
    group.visible=active;
    if(!active){surface?.(false,dt,night,rain);return;}
    lilies?.update(dt,night,rain);
    time+=Math.min(.1,dt);
    const {travel,slow,dip,probe,t}=feeding(time);
    const lead=swim(travel);
    head.rotation.x=probe;
    head.rotation.y=.12*Math.sin(time*1.6)*(1-dip);
    for(let i=0;i<4;i++){
      const q=i?swim(travel,i):lead,scale=i ? .56:1;
      poses[i]=q;
      const o=i?tmp:adult;
      o.position.set(q.x,q.bob,q.z);o.rotation.set(i?0:.255*dip,q.yaw,.036*Math.sin(time*2+i),'YXZ');
      o.scale.setScalar(scale);
      if(i){
        o.updateMatrix();young.setMatrixAt(i-1,o.matrix);
        // While the adult slows, the first two look back in turn. The
        // last chick looks up the line. Alternate shoulders on the next lap.
        const age=t-2.58-(i-1)*1.17;
        const glance=ease(age/1.12)-ease((age-1.73)/1.04);
        const side=Math.floor(time/13)%2?1:-1;
        const angle=side*angles[i];
        turn.rotation.set(-.14*glance,angle*glance,.12*glance,'YXZ');
        turn.updateMatrix();
        turn.matrix.premultiply(o.matrix);
        heads.setMatrixAt(i-1,turn.matrix);
        if(surface){
          // Same pivot and body roll as the visible instance, before yaw.
          tilt.setFromAxisAngle(yawAxis,-q.yaw).multiply(o.quaternion);
          const chick=chicks[i-1];
          chick.head.set(0,.149,.05).applyQuaternion(turn.quaternion).add(turn.position).applyQuaternion(tilt);
          chick.bill.set(0,.12,.195).applyQuaternion(turn.quaternion).add(turn.position).applyQuaternion(tilt);
        }
      }
      for(let j=0;j<3;j++){
        const s=swim(travel-(.22+j*.36)*scale*(1-.65*slow),i);
        tmp.position.set(s.x,.009+j*.002,s.z);tmp.rotation.set(0,s.yaw,0);
        tmp.scale.set((.21+j*.083)*scale,1,(.31+j*.068)*scale);
        tmp.updateMatrix();trail.setMatrixAt(3*i+j,tmp.matrix);
      }
    }
    if(rain&&!rainRequested&&globalThis.document){
      rainRequested=true;
      import('./lake_rain.js').then(({coveRain})=>{
        shower=coveRain(T,water,inside);
        group.add(shower.mesh);
      }).catch(error=>console.warn('Using wind ripples only',error));
    }
    shower?.update(dt,rain,night,poses);
    // Each disturbance expands about its own point of impact on the lake.
    rings.count=0;
    for(let i=0;i<3;i++){
      const age=t-4.49-i*.32;
      if(age<=0||age>1.9)continue;
      const impact=swim(feeding(time-age).travel);
      tmp.position.set(impact.x+.406*Math.sin(impact.yaw),.014,impact.z+.406*Math.cos(impact.yaw));
      tmp.rotation.set(0,0,0);tmp.scale.setScalar(.025+.38*age);
      tmp.updateMatrix();rings.setMatrixAt(rings.count++,tmp.matrix);
    }
    rings.visible=rings.count>0&&t<6.38;
    rings.material.opacity=trail.material.opacity*ease((t-4.49)/.16)*(1-ease((t-5.5)/.88));
    rings.instanceMatrix.needsUpdate=true;
    if(surface){
      tilt.setFromAxisAngle(yawAxis,-lead.yaw).multiply(adult.quaternion);
      reflection.body.set(0,.069,0).applyQuaternion(tilt);
      reflection.head.set(0,.309-.16,.194-.144).applyQuaternion(head.quaternion).add(head.position).applyQuaternion(tilt);
      reflection.bill.set(0,.28-.16,.339-.144).applyQuaternion(head.quaternion).add(head.position).applyQuaternion(tilt);
      surface(true,dt,night,rain,poses,reflection);
    }
    heads.instanceMatrix.needsUpdate=young.instanceMatrix.needsUpdate=trail.instanceMatrix.needsUpdate=true;
    flashes.material.opacity+=( (night ? .09:rain ? .22:.42)-flashes.material.opacity)*-Math.expm1(-dt*3);
    trail.material.opacity+=((night ? .23:.58)*(1-.52*slow)-trail.material.opacity)*-Math.expm1(-dt*3);
    tmp.rotation.set(0,0,0);
    sparkles.forEach(([x,z,phase],i)=>{
      const wave=.55+.45*Math.sin(time*1.7+phase);
      tmp.position.set(x,.006,z+.08*Math.sin(time+phase));tmp.scale.set(.036*wave,1,.62*wave);
      tmp.updateMatrix();flashes.setMatrixAt(i,tmp.matrix);
    });
    flashes.instanceMatrix.needsUpdate=true;
    const mid=swim(travel-1.65);
    eye.set(mid.x-3.05,16.98,mid.z+1.12);aim.set(mid.x,15.76,mid.z);
    lens.position.copy(eye);lens.lookAt(aim);
  },frame(camera,on,dt,draw){
    // Hold the selected lens on the way out. A direct entry should never
    // detour via the swimming loop, which can be across the cove.
    const step=-Math.expm1(-dt*3);
    if(on){
      const target=Number(on==='lilies'&&this.hasLilies);
      macro=blend===0?target:macro+(target-macro)*step;
    }
    blend+=((on?1:0)-blend)*step;
    if(blend<.001&&!on){
      blend=0;
      if(group.visible)lilies?.frame(camera,group.position.y);
      return draw();
    }
    saved.copy(camera.position);rotation.copy(camera.quaternion);
    view.copy(eye).lerp(flowerLens.position,macro);
    view.y+=3*macro*(1-macro);
    orientation.copy(lens.quaternion).slerp(flowerLens.quaternion,macro);
    camera.position.lerp(view,blend);camera.position.y+=6*blend*(1-blend);
    camera.quaternion.slerp(orientation,blend);
    try{
      if(group.visible)lilies?.frame(camera,group.position.y);
      return draw();
    }finally{camera.position.copy(saved);camera.quaternion.copy(rotation);camera.updateMatrixWorld();}
  }};
}
