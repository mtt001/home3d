// What is on his feet. The shoes are part of the baked outfit, so indoors the same vertices are reshaped and
// repainted: street sneakers outside, soft house slippers at home, plain socks in bed. No triangles are added,
// and the slipper keeps the sneaker's outsole, so he stands on the floor exactly as before.
const SOCK=[.71,.67,.56],BAND=[.36,.28,.19],PAD=[.19,.14,.095];
const EDGE=[.29,.21,.145],TRIM=[.23,.16,.105];
const BACK=.20; // foot-bone y where the slipper's front band begins (heel -.10, toe .60)

// p is in the foot bone's frame: +y to the toe, -z down. Returns the colour.
function shape(kind,part,p){
  if(kind==='slipper'){
    if(part==='sole')return p.z>-.089 ? EDGE : PAD;
    if(part==='laces'){p.set(-.015,.3,-.03);return BAND;}
    if(p.y>BACK){p.x=-.015+(p.x+.015)*1.02;p.z=Math.min(p.z,.091-.13*(p.y-BACK)-1.55*(p.x+.015)**2);return p.y<.247?TRIM:BAND;}
    p.x=-.015+(p.x+.015)*.80;p.z=-.072+(p.z+.072)*.80;return SOCK;
  }
  if(part==='laces'){p.set(-.015,.2,-.02);return SOCK;}
  p.x=-.015+(p.x+.015)*(part==='sole'?.74:.84);
  p.y=.2+(p.y-.2)*.93;
  p.z=part==='sole'?-.062+(p.z+.092)*.3:-.062+(p.z+.062)*.84;
  return SOCK;
}

export function makeFootwear(root){
  let kind='sneaker',mesh=null,saved=null;
  function pick(){
    const found=root.getObjectByName('outfit-baked');
    if(!found||found===mesh)return found;
    mesh=found;saved=[];kind='sneaker';
    const {position,color,aRough}=mesh.geometry.attributes;
    for(const side of ['l','r']){
      const bone=mesh.skeleton.bones.findIndex(b=>b.name.toLowerCase()==='foot'+side);
      if(bone<0)continue;
      const toFoot=mesh.skeleton.boneInverses[bone].clone().multiply(mesh.bindMatrix);
      for(const p of mesh.userData.parts||[]){
        const part=p.name.endsWith('-'+side)&&(p.name.includes('round-sneaker')?'upper':
          p.name.includes('sneaker-laces')?'laces':p.name.includes('sneaker-sole')?'sole':null);
        if(!part)continue;
        const from=p.vertexStart,to=from+p.vertexCount*(p.doubleSided?2:1);
        saved.push({part,from,to,toFoot,fromFoot:toFoot.clone().invert(),
          position:position.array.slice(3*from,3*to),color:color.array.slice(3*from,3*to),rough:aRough.array.slice(from,to)});
      }
    }
    return mesh;
  }
  return want=>{
    if(!pick()||want===kind)return;
    kind=want;
    const {position,color,aRough}=mesh.geometry.attributes;
    const p=mesh.position.clone(); // a vector from the page's own three
    for(const s of saved)for(let i=0;i<s.to-s.from;i++){
      const at=s.from+i;
      if(want==='sneaker'){
        for(let k=0;k<3;k++){position.array[3*at+k]=s.position[3*i+k];color.array[3*at+k]=s.color[3*i+k];}
        aRough.array[at]=s.rough[i];
        continue;
      }
      p.fromArray(s.position,3*i).applyMatrix4(s.toFoot);
      const paint=shape(want,s.part,p);
      p.applyMatrix4(s.fromFoot);
      position.setXYZ(at,p.x,p.y,p.z);color.setXYZ(at,...paint);aRough.array[at]=.97;
    }
    // motion_dynamics.js uploads only the ranges it names: name the shoes too, or they keep their old shape.
    for(const s of saved)for(const a of [position,color,aRough])a.addUpdateRange?.(s.from*a.itemSize,(s.to-s.from)*a.itemSize);
    position.needsUpdate=color.needsUpdate=aRough.needsUpdate=true;
  };
}

// The pair he steps out of, standing on the floor while he is in bed (a few hundred triangles).
export function slipperPair(T,parent){
  const group=new T.Group();group.name='life-slippers';parent.add(group);
  const material=c=>new T.MeshStandardMaterial({color:new T.Color(...c),roughness:.97,side:T.DoubleSide});
  const outline=new T.Shape();
  outline.absellipse(0,0,5.2,13.2,0,Math.PI*2);
  const sole=new T.ExtrudeGeometry(outline,{depth:1.8,bevelEnabled:false,curveSegments:14});
  sole.rotateX(-Math.PI/2);
  const band=new T.CylinderGeometry(5.3,5.3,10,14,1,true,-Math.PI/2,Math.PI);
  band.rotateX(-Math.PI/2);band.scale(1,.72,1);
  const felt=material(BAND),pad=material(PAD);
  for(const [x,z] of [[-10,-14],[11.5,-15]]){
    const slipper=new T.Group();slipper.position.set(x,0,z);
    const base=new T.Mesh(sole,pad),top=new T.Mesh(band,felt);
    top.position.set(0,1.8,-6); // over the toes, which point away from the bed
    for(const m of [base,top]){m.castShadow=m.receiveShadow=true;slipper.add(m);}
    group.add(slipper);
  }
  group.visible=false;
  return group;
}
