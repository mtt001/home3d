import {sidewalkWalks,pathPoint,projectPath} from '../mobility_paths.js';
import {modelBuilder} from '../mobility_geometry.js';
import {avoidParty} from '../journey_behavior.js';

function person(T){
  const b=modelBuilder(T),skin=0xc79571;
  b.box(0,1.16,0,.39,.57,.24,0x688ba1);
  b.round(0,1.57,0,.135,.14,.24,skin);
  b.round(0,1.7,-.015,.135,.15,.1,0x3c3430);
  for(const side of [-1,1]){
    b.box(side*.25,1.15,0,.12,.5,.15,0x688ba1);
    b.round(side*.25,.88,.01,.065,.065,.13,skin);
  }
  return b.finish();
}
function leg(T){
  const b=modelBuilder(T);
  b.box(0,-.35,0,.15,.7,.19,0x394956);
  b.box(0,-.72,.045,.16,.12,.29,0x343333);
  return b.finish();
}
function companion(T){
  const b=modelBuilder(T),coat=0xa5825f;
  b.box(.83,.34,.07,.25,.3,.48,coat);
  b.round(.83,.49,.3,.12,.12,.22,coat);
  for(const x of [.74,.92])for(const z of [-.1,.22])b.box(x,.14,z,.065,.27,.07,coat);
  b.box(.83,.43,-.22,.055,.21,.06,coat,-.5);
  // A thin rod from the hand to the collar.
  b.round(.54,.7,.16,.012,.012,.71,0x514537,0,0,.86);
  return b.finish();
}
// Walkers on the mapped pavements (about every third one has a dog); they step aside for the journey party (avoidParty).
export const MAX_WALKERS=10;
export function pedestriansLayer(){
  return {
    id:'pedestrians',animated:true,optionalQuality:true,region:c=>{const [x,z]=c.transform.anchor;return [x,z,x,z];},minDist:0,maxDist:430,
    build(c){
      const T=c.THREE,root=new T.Group(),home=c.transform.anchor,selected=[];
      for(const walk of sidewalkWalks(c.data,home)){
        const mid=pathPoint(walk.path,Math.max(1,Math.min(walk.path.length-1,walk.nearAt+4)));
        if(selected.some(w=>Math.hypot(w.mid.x-mid.x,w.mid.z-mid.z)<10))continue;
        selected.push({...walk,mid});if(selected.length===MAX_WALKERS)break;
      }
      const material=new T.MeshLambertMaterial({vertexColors:true}),geometries=[person(T),leg(T),companion(T)];
      const meshes=geometries.map((g,i)=>{
        const m=new T.InstancedMesh(g,material,i===1?MAX_WALKERS*2:MAX_WALKERS);m.frustumCulled=false;root.add(m);return m;
      });
      const walkers=selected.map((w,i)=>({...w,at:Math.max(1,Math.min(w.path.length-1,w.nearAt+4)),
        direction:i%2?-1:1,phase:i*2.1,dog:i%3===1}));
      meshes[0].count=walkers.length;meshes[1].count=walkers.length*2;meshes[2].count=walkers.filter(w=>w.dog).length;
      const dummy=new T.Object3D();
      function animate(dt,state={}){
        let dogIndex=0;
        const visibleWalkers=[];
        walkers.forEach((w,i)=>{
          const people=state.people??[],elapsed=Math.min(.1,Math.max(0,dt));
          let step=elapsed*1.18;
          let q=pathPoint(w.path,w.at);
          const distance=(p)=>Math.hypot(p[0]-q.x,p[1]-q.z);
          const closest=people.reduce((a,p)=>!a||distance(p)<distance(a)?p:a,null);
          if(state.greet){
            // Ease the stride down while the family passes. Keep the lead
            // anchored to the hand by rotating both instances together.
            const gap=closest?distance(closest):Infinity;
            const interest=Math.max(0,Math.min(1,(5-gap)/3));
            const side=closest?((closest[0]-q.x)*q.dz-(closest[1]-q.z)*q.dx)*w.direction:0;
            const ease=-Math.expm1(-5*elapsed);
            w.pause=(w.pause??0)+(interest-(w.pause??0))*ease;
            w.glance=(w.glance??0)+(Math.tanh(side)*interest*.48-(w.glance??0))*ease;
            step*=1-.92*w.pause;
          }else if(closest&&distance(closest)<3.3){
            const dot=(closest[0]-q.x)*q.dx+(closest[1]-q.z)*q.dz;
            if(Math.abs(dot)>.25)w.direction=dot>0?-1:1;
          }
          w.at+=w.direction*step;
          if(w.at<1){w.at=1;w.direction=1;}
          if(w.at>w.path.length-1){w.at=w.path.length-1;w.direction=-1;}
          q=pathPoint(w.path,w.at);w.phase+=step*5;
          const sign=w.direction,dx=q.dx*sign,dz=q.dz*sign,yaw=Math.atan2(dx,dz)+(state.greet?w.glance:0);
          const target=avoidParty({...q,dx,dz},people,w.width,w.dog);
          let {x,z}=target;
          if(state.greet){
            const ease=-Math.expm1(-8*elapsed);
            w.shiftX=(w.shiftX??0)+(x-q.x-(w.shiftX??0))*ease;
            w.shiftZ=(w.shiftZ??0)+(z-q.z-(w.shiftZ??0))*ease;
            x=q.x+w.shiftX;z=q.z+w.shiftZ;
          }
          visibleWalkers.push({x,z,dog:w.dog});
          const y=c.ground(x,z)+.11+w.rise;
          function put(mesh,slot,px,py,pz,rx,scale=1){
            dummy.position.set(px,py,pz);dummy.rotation.set(rx,yaw,0,'YXZ');
            dummy.scale.setScalar(scale);dummy.updateMatrix();mesh.setMatrixAt(slot,dummy.matrix);
          }
          put(meshes[0],i,x,y,z,0);
          for(let j=0;j<2;j++){
            const side=j?1:-1,swing=Math.sin(w.phase)*.45*side*(state.greet?1-.92*w.pause:1);
            put(meshes[1],i*2+j,x+Math.cos(yaw)*side*.1,y+.79,z-Math.sin(yaw)*side*.1,swing);
          }
          if(w.dog)put(meshes[2],dogIndex++,x,y,z,0);
        });
        state.walkers=visibleWalkers;
        root.userData.mobility=state;
        meshes.forEach(m=>{m.instanceMatrix.needsUpdate=true;});
      }
      root.userData.animate=animate;animate(0);
      root.userData.dispose=()=>{if(root.userData.mobility)root.userData.mobility.walkers=[];
        meshes.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());material.dispose();};
      return root;
    },
    dispose(root){root.userData.dispose();}
  };
}
