// The wrist IK owns reach. Correct only rigid hand surfaces, in the contact
// frame, then return to bind space so that animation never accumulates edits.
export function handContacts(T,root,mesh) {
  if(!mesh || new URLSearchParams(globalThis.location?.search).has('flatBody')) return;
  const {position,skinIndex}=mesh.geometry.attributes, sk=mesh.skeleton;
  const hands=[[],[]], point=new T.Vector3(), center=new T.Vector3();
  const frame=new T.Matrix4(), forward=new T.Matrix4(), back=new T.Matrix4();
  for(const p of mesh.userData.parts){
    const match=/^outfit-(?:smooth-hand|hand-fingers|thumb|finger|nail)-([lr])/.exec(p.name);
    if(!match)continue;
    const start=p.vertexStart*3, end=start+p.vertexCount*3;
    hands[match[1]==='r'?1:0].push({start,rest:position.array.slice(start,end),
      slot:skinIndex.getX(p.vertexStart),dirty:false});
  }
  const axis=new T.Vector3(), rotation=new T.Quaternion();
  const pending=new Set();
  return (arms,life,play,hold)=>{
    if(!arms)return;
    // The renderer clears uploaded ranges. Also support offscreen pose sampling.
    for(let i=position.updateRanges.length-1;i>=0;i--)
      if(pending.has(position.updateRanges[i]))position.updateRanges.splice(i,1);
    pending.clear();
    for(let side=0;side<2;side++){
      const palm=arms.sides[side?'R':'L'].palm;
      const pet=side && play?.phase==='pet' && play.target;
      const ball=side && ['ready','give','throw'].includes(play?.phase);
      const cup=side && life?.id==='coffee' && life.weight>.001;
      const leash=!play && !life && (Array.isArray(hold)?hold[side]:hold);
      let weight=cup?life.weight:pet||ball?play.weight:Number(leash)||0;
      if(ball && play.phase==='throw')weight*=Math.max(0,1-play.age/.12);
      if(ball && play.phase==='give')weight*=Math.min(1,Math.max(0,(play.age-.3)/.3));
      if(weight>0 && palm){
        palm.updateWorldMatrix(true,true);
        // Open the proximal joints first. The pads curl around the outside
        // of the ball, and the pat lands on the broad palm rather than the tips.
        if(pet||ball){
          palm.getWorldQuaternion(rotation);
          axis.set(1,0,0).applyQuaternion(rotation);
          rotation.setFromAxisAngle(axis,(pet ? .38 : .82)*weight);
          for(const chain of arms.sides.R.fingers) arms.turn(chain[0],rotation);
        }
        frame.identity();
        if(cup){
          const mug=root.children.find(g=>g.visible && g.children[1]?.name==='life-R')?.children[1];
          if(!mug)weight=0;
          else {
            // Life IK owns the handle transform. Only move the hand pads.
            mug.updateWorldMatrix(true,false);
            frame.copy(mug.matrixWorld).invert();
            center.set(-7,0,0);
          }
        } else if(pet)center.copy(play.target).y-=9;
        else if(ball)center.set(0,.24,0).applyMatrix4(palm.matrixWorld).y+=5.5;
        else center.set(0,.18,0).applyMatrix4(palm.matrixWorld);
      } else weight=0;
      for(const part of hands[side]){
        const {start,rest,slot}=part;
        if(!weight && !part.dirty)continue;
        const restore=part.dirty;
        if(restore)position.array.set(rest,start);
        part.dirty=false;
        if(weight){
          forward.multiplyMatrices(frame,sk.bones[slot].matrixWorld)
            .multiply(sk.boneInverses[slot]).multiply(mesh.bindMatrix);
          back.copy(forward).invert();
          for(let i=0;i<rest.length;i+=3){
            point.fromArray(rest,i).applyMatrix4(forward);
            let x=point.x-center.x, y=point.y-center.y, z=point.z-center.z;
            let radius=pet?9.12:ball?4.42:.86;
            let touched=false;
            if(cup){
              if(Math.abs(y)<5.04){
                radius=4.45+.08*y;
                const d=Math.max(1e-6,Math.sqrt(x*x+z*z));
                if(d<radius){touched=true;point.x+=x*(radius/d-1);point.z+=z*(radius/d-1);}
              }
              // Torus handle, major radius 3 cm, tube radius .85 cm.
              const k=1-3/Math.max(.001,Math.hypot(point.x,point.y));
              x=point.x*k;y=point.y*k;z=point.z;radius=.91;
            }
            const d2=x*x+y*y+z*z;
            if(d2<radius*radius && d2>1e-10){
              const delta=radius/Math.sqrt(d2)-1;
              // At the handle joint, a radial push can put a pad back
              // inside the cup. Clear the tube along Z instead at that seam.
              if(cup && Math.abs(point.y+delta*y)<5.04 &&
                  (point.x+delta*x+7)**2+(point.z+delta*z)**2<(4.45+.08*(point.y+delta*y))**2){
                point.z=(z<0?-1:1)*Math.sqrt(radius*radius-x*x-y*y);
              }else{
                point.x+=delta*x;point.y+=delta*y;point.z+=delta*z;
              }
            }else if(!touched)continue;
            point.applyMatrix4(back);
            for(let j=0;j<3;j++)position.array[start+i+j]=rest[i+j]+weight*(point.getComponent(j)-rest[i+j]);
            part.dirty=true;
          }
        }
        if(restore||part.dirty){
          position.addUpdateRange(start,rest.length);
          pending.add(position.updateRanges.at(-1));
        }
      }
    }
    if(pending.size)position.needsUpdate=true;
  };
}
