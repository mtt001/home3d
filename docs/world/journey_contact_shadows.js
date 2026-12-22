// Cheap soft contact shadows for the walking party, used only while the real shadow pass is not running
// (iPad, or a device that turned it off): one ellipse per owner foot and per dog, one InstancedMesh, one
// draw call. Everything is placed from poses the player has already computed (no ray casts, no allocation
// per frame).
const DOGS=2,COUNT=2+DOGS,LIFT=6;     // cm above the walked surface: any lower and the zebra paint (laid over the road) hides it
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const CONTACT_STRENGTH={morning:.34,dusk:.27,night:.2,rain:.65};   // rain multiplies the time of day

export function createContactShadows({THREE:T,scene}){
  const size=32,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot(x+.5-size/2,y+.5-size/2)/(size/2),a=clamp((1-r)/.75,0,1);
    data.set([255,255,255,Math.round(255*a*a*(3-2*a))],(y*size+x)*4);
  }
  const map=new T.DataTexture(data,size,size);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const material=new T.MeshBasicMaterial({color:0x000000,map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  // The instance colour carries each ellipse's opacity (black times anything stays black).
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','diffuseColor.a*=vColor.r;');
  };
  const mesh=new T.InstancedMesh(geometry,material,COUNT);
  mesh.name='journey-contact-shadows';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=1;
  const fade=new T.Color(0,0,0);
  for(let i=0;i<COUNT;i++)mesh.setColorAt(i,fade);
  scene.add(mesh);

  const matrix=new T.Matrix4(),position=new T.Vector3(),scale=new T.Vector3(),turn=new T.Quaternion();
  const forward=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3(),basis=new T.Matrix4();
  let avatarRoot=null,feet=[],grade=0,last=false,lastX=0,lastY=0,lastZ=0;
  function findFeet(root){
    if(root===avatarRoot&&feet.length===2)return;
    avatarRoot=root;feet=[];
    root.traverse(o=>{if(o.isBone&&/^foot[._]?[lr]$/i.test(o.name))feet.push(o);});
  }
  // sun: unit ground direction away from the sun (x,z) and how strongly it stretches (0..1).
  function place(i,quaternion,x,y,z,length,width,alpha,sun){
    const k=sun.amount;
    position.set(x+sun.x*9*k,y+LIFT,z+sun.z*9*k);
    matrix.compose(position,quaternion,scale.set(length,1,width));
    if(k>0){
      const e=matrix.elements;
      for(let c=0;c<12;c+=4){
        const d=(sun.x*e[c]+sun.z*e[c+2])*.35*k;
        e[c]+=d*sun.x;e[c+2]+=d*sun.z;
      }
    }
    mesh.setMatrixAt(i,matrix);
    fade.r=fade.g=fade.b=clamp(alpha,0,1);mesh.setColorAt(i,fade);
  }
  function hide(){mesh.visible=false;last=false;}
  // The player fills this once per frame and calls update(); it is reused so nothing is allocated.
  const input={show:false,avatar:null,ownerVisible:true,ownerStairs:false,ownerFloor:0,heading:0,
    rigs:null,dogStairs:[false,false],time:'morning',rain:false,sun:{x:0,z:0,amount:0}};
  function update(){
    const {show,avatar,rigs,heading,ownerFloor,sun}=input;
    if(!show){hide();return;}
    mesh.visible=true;
    const strength=(CONTACT_STRENGTH[input.time]??CONTACT_STRENGTH.morning)*(input.rain?CONTACT_STRENGTH.rain:1);
    findFeet(avatar);
    const fx=Math.cos(heading),fz=Math.sin(heading);
    // The owner's slope comes from the floor height already computed under him, over the distance walked.
    const x=avatar.position.x,z=avatar.position.z;
    if(last){
      const ds=(x-lastX)*fx+(z-lastZ)*fz;
      if(Math.abs(ds)>.5&&Math.abs(ds)<200)grade+=(clamp((ownerFloor-lastY)/ds,-.5,.5)-grade)*Math.min(1,Math.abs(ds)/40);
      else if(Math.abs(ds)>=200)grade=0;
    }else grade=0;
    if(!last||Math.hypot(x-lastX,z-lastZ)>.5){lastX=x;lastY=ownerFloor;lastZ=z;last=true;}
    forward.set(fx,grade,fz).normalize();side.set(-fz,0,fx);up.crossVectors(side,forward);
    turn.setFromRotationMatrix(basis.makeBasis(forward,up,side));
    const low=feet.length===2?Math.min(feet[0].matrixWorld.elements[13],feet[1].matrixWorld.elements[13]):0;
    for(let i=0;i<2;i++){
      const e=feet[i]?.matrixWorld.elements;
      if(!e||!input.ownerVisible||input.ownerStairs){place(i,turn,0,0,0,0,0,0,sun);continue;}
      const lifted=clamp((e[13]-low)/14,0,1);
      const px=e[12]+fx*7,pz=e[14]+fz*7,along=(px-x)*fx+(pz-z)*fz;
      place(i,turn,px,ownerFloor+grade*along,pz,46*(1-.2*lifted),32*(1-.2*lifted),strength*(1-.75*lifted),sun);
    }
    for(let i=0;i<DOGS;i++){
      const root=rigs[i]?.root;
      if(!root||!root.visible||input.dogStairs[i]){place(2+i,turn,0,0,0,0,0,0,sun);continue;}
      // A moving dog's shadow lightens while its paws are off the ground.
      const paws=root.userData.gait&&root.userData.gait!=='idle'?root.userData.pawContacts:null;
      const planted=paws?clamp((paws[0]+paws[1]+paws[2]+paws[3])/2,0,1):1;
      // The rig's own heading and ground tilt (pitch, roll) carry the ellipse along the slope.
      const p=root.position;
      place(2+i,root.quaternion,p.x,p.y,p.z,76,40,strength*(.7+.3*planted),sun);
    }
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  }
  function dispose(){
    scene.remove(mesh);mesh.dispose();geometry.dispose();material.dispose();map.dispose();
    avatarRoot=null;feet=[];
  }
  return {input,update,hide,dispose,mesh};
}
