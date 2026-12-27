import {ballFaceX,ballSideZ} from './dog_jaw.js';
// Shape the loaded sculpt in author centimetres. Keep the rig pivots and the
// cached source untouched. The same deformation is applied to skin and coat.
export function refineFace(T,mesh,sara){
  const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position,c=g.attributes.color,uv=g.attributes.uv,ix=g.index;
  // Identify connected shells before deformation.
  const parent=Array.from({length:p.count},(_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const join=(a,b)=>{parent[find(a)]=find(b);};
  const weld=new Map();
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join(',');
    if(weld.has(key))join(i,weld.get(key));else weld.set(key,i);
  }
  for(let j=0;j<ix.count;j+=3){join(ix.getX(j),ix.getX(j+1));join(ix.getX(j),ix.getX(j+2));}
  const groups=new Map();
  for(let i=0;i<p.count;i++){
    const k=find(i);if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(i);
  }
  const earRoots=[],browRoots=[];
  const removed=new Set(),eyeY=sara?6.93:5.15;
  for(const [k,ids] of groups){
    let x=0,y=0,z=0,r=0,gr=0,b=0;
    for(const i of ids){x+=p.getX(i);y+=p.getY(i);z+=p.getZ(i);r+=c.getX(i);gr+=c.getY(i);b+=c.getZ(i);}
    const n=ids.length;x/=n;y/=n;z/=n;r/=n;gr/=n;b/=n;
    const nose=x>14.5&&y>0&&r<.20;
    const eye=x>8.3&&x<12&&Math.abs(y-eyeY)<1.65&&Math.abs(z)>2.5&&r<1.01;
    const lip=x>11&&y<.6&&r<.48&&gr<r*.83&&b<r*.85;
    if(n>800)for(const i of ids){
      const xx=p.getX(i),yy=p.getY(i),zz=Math.abs(p.getZ(i));
      if(xx>9.5&&xx<12.7&&Math.abs(yy-eyeY-1.3)<.7&&zz>2.5&&zz<5.7)browRoots.push(i);
    }
    if(n<500&&x<9&&Math.abs(z)>6&&y>3){
      for(const i of ids)if(Math.abs(p.getZ(i))>7.5)earRoots.push(i);
    }
    if(nose||eye||lip)removed.add(k);
  }
  const muzzleFaces=[], cheekFaces=[], browFaces=[], skinIds=[];
  for(const ids of groups.values())if(ids.length>800)for(const i of ids)skinIds.push(i);
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),d=ix.getX(j+2);
    if(groups.get(find(a)).length>800){
      const x=(p.getX(a)+p.getX(b)+p.getX(d))/3,y=(p.getY(a)+p.getY(b)+p.getY(d))/3;
      const z=Math.abs((p.getZ(a)+p.getZ(b)+p.getZ(d))/3);
    if(x>11.1&&y<(sara?3:1.5)&&y>-3.1&&z>2.2)muzzleFaces.push([a,b,d]);
      if(x>6.8&&x<12.8&&z>3.1&&y> -2.8&&y<eyeY-.95)cheekFaces.push([a,b,d]);
      if(x>7.8&&x<12.7&&z>2.8&&y>eyeY+.72&&y<eyeY+3.1)browFaces.push([a,b,d]);
    }
  }
  const keep=[];
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),d=ix.getX(j+2);
    if(removed.has(find(a)))continue;
    const x=(p.getX(a)+p.getX(b)+p.getX(d))/3,y=(p.getY(a)+p.getY(b)+p.getY(d))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(d))/3;
    const hair=uv.getY(a)>.75||uv.getX(a)<.78;
    if(hair&&(x>7||Math.abs(z)>7||y>7))continue;
    keep.push(a,b,d);
  }
  g.setIndex(keep);
  const ease=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const jaw=ease(10.8,14,x)*(1-ease(sara?.05:-1.5,sara?.7:-.8,y));
    p.setY(i,y+.86*jaw);
    p.setX(i,x-.32*jaw);
    p.setZ(i,z*(1-.22*ease(10.5,14.5,x)));
    // Carry the original orbital surface inward with the replacement eye.
    const orbit=1-ease(.45,2.85,Math.hypot((x-10.2)*.8,y-eyeY,Math.abs(z)-4.7));
    if(orbit>0){
      p.setX(i,x+1.35*orbit);p.setZ(i,z-Math.sign(z)*1.4*orbit);
    }
    // Recess the bridge slightly at the inner canthus so it meets the lid softly.
    const canthus=(1-ease(.15,1.35,Math.hypot((x-11.6)*.8,y-eyeY+.1,Math.abs(z)-2.5)));
    p.setX(i,p.getX(i)-.32*canthus);
    p.setY(i,p.getY(i)-.18*canthus);
    // Lift the noseward end of the brow into the forehead gradually.
    const browLift=(1-ease(.35,3.1,Math.hypot((x-10.7)*.8,y-eyeY-1.7,Math.abs(z)-4.1)));
    p.setY(i,p.getY(i)+.45*browLift*ease(10.2,12,x));
    if(browLift>0){
      const normal=g.attributes.normal,nn=new T.Vector3(normal.getX(i),normal.getY(i),normal.getZ(i));
      nn.lerp(new T.Vector3(.25,.70,Math.sign(z)*.67).normalize(),.32*browLift).normalize();
      normal.setXYZ(i,nn.x,nn.y,nn.z);
    }
    const brow=(1-ease(.7,sara?4.5:3.6,Math.hypot((x-10.6)*.75,y-eyeY-1.5,Math.abs(z)-4.5)))*(sara?.65:.94);
    if(brow&&c.getX(i)>.12){
      const r=c.getX(i),gr=c.getY(i),b=c.getZ(i),target=sara?[.66,.47,.32]:[.88,.80,.68];
      c.setXYZ(i,r*(1-brow)+target[0]*brow,gr*(1-brow)+target[1]*brow,b*(1-brow)+target[2]*brow);
    }
    const patch=(1-ease(.65,1.65,Math.hypot((p.getX(i)-11.55)*.65,y-eyeY,Math.abs(p.getZ(i))-3.3)))*.52;
    if(patch>0&&c.getX(i)>.2){
      const r=c.getX(i),gr=c.getY(i),b=c.getZ(i);
      c.setXYZ(i,r*(1-patch)+.39*patch,gr*(1-patch)+.23*patch,b*(1-patch)+.13*patch);
    }
    // Turn the lower cheek normals toward the jaw.
    if(!sara){
      const w=1-ease(.30,2.15,Math.hypot(p.getX(i)-11.6,p.getY(i)+1.25,Math.abs(p.getZ(i))-4.4));
      if(w>0){
        const normal=g.attributes.normal,nn=new T.Vector3(normal.getX(i),normal.getY(i),normal.getZ(i));
        nn.lerp(new T.Vector3(.04,-.78,Math.sign(z)*.62).normalize(),w).normalize();
        normal.setXYZ(i,nn.x,nn.y,nn.z);
      }
    }
    if(!sara&&Math.abs(z)>3.4&&y>2){
      const a=.18*ease(3.4,6,Math.abs(z));
      c.setXYZ(i,c.getX(i)*(1-a)+.85*a,c.getY(i)*(1-a)+.76*a,c.getZ(i)*(1-a)+.61*a);
    }
  }
  addMoustache(T,g,sara,earRoots,muzzleFaces,browRoots,cheekFaces,browFaces,skinIds,mesh);
  p.needsUpdate=true;c.needsUpdate=true;g.computeBoundingSphere();
}

// Short broken locks, swept out from the muzzle. They share the head draw
// call and its material. Roots are staggered in three rows on each cheek.
function addMoustache(T,g,sara,earRoots,muzzleFaces,browRoots,cheekFaces,browFaces,skinIds,mesh){
  const attrs=['position','normal','color','uv'];
  const arrays={};
  for(const key of attrs){
    const a=g.attributes[key];if(!a)return;
    const out=[];for(let i=0;i<a.count;i++){
      out.push(a.getX(i),a.getY(i));if(a.itemSize===3)out.push(a.getZ(i));
    }arrays[key]=out;
  }
  const ix=Array.from(g.index.array);let base=g.attributes.position.count,seed=810;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const put=(p,n,col)=>{arrays.position.push(...p);arrays.normal.push(...n);
    arrays.color.push(...col);arrays.uv.push(.91,.65);};
  const p=g.attributes.position,norm=g.attributes.normal;
  for(let k=0;k<560&&muzzleFaces.length;k++){
    const ids=muzzleFaces[Math.floor(rand()*muzzleFaces.length)];
    let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v;}
    const weights=[1-u-v,u,v],q=new T.Vector3(),n=new T.Vector3();
    for(let j=0;j<3;j++){
      const i=ids[j],w=weights[j];
      q.addScaledVector(new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)),w);
      n.addScaledVector(new T.Vector3(norm.getX(i),norm.getY(i),norm.getZ(i)),w);
    }
    n.normalize();
    const side=Math.sign(q.z),dir=new T.Vector3(-.45,-.75-rand()*.4,side*.85);
    dir.addScaledVector(n,-dir.dot(n)).normalize();
    const across=new T.Vector3().crossVectors(dir,n).normalize();
    const len=.25+rand()*.45,w=.06+rand()*.07,tone=.67+rand()*.20;
    const col=[0,1,2].map(ch=>{
      const c=g.attributes.color,read=ch===0?'getX':ch===1?'getY':'getZ';
      return ids.reduce((sum,i,j)=>sum+c[read](i)*weights[j],0)*(.90+.14*rand());
    }),mid=q.clone().addScaledVector(dir,len*.55).addScaledVector(n,.14);
    // Hair grows over the outside of the pad. The folded inner lip stays bare.
    const lipY=sara?.45:-1.15;
    if(q.x>10.3&&Math.abs(q.z)<4.7&&q.y<lipY+.45&&q.y>lipY-2.3)continue;
    put(q.clone().addScaledVector(across,-w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(across,w).toArray(),n.toArray(),col);
    put(mid.clone().addScaledVector(across,-w*.45).toArray(),n.toArray(),col);
    put(mid.clone().addScaledVector(across,w*.45).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(dir,len).addScaledVector(n,.10).toArray(),n.toArray(),col);
    ix.push(base,base+1,base+3,base,base+3,base+2,base+2,base+3,base+4);base+=5;
  }
  for(let k=0;k<100&&earRoots.length;k++){
    const i=earRoots[Math.floor(rand()*earRoots.length)];
    const q=new T.Vector3(p.getX(i),p.getY(i),p.getZ(i));
    const n=new T.Vector3(norm.getX(i),norm.getY(i),norm.getZ(i)).normalize();
    const dir=new T.Vector3(.15,-1,Math.sign(q.z)*.12);
    dir.addScaledVector(n,-dir.dot(n)).normalize();
    const across=new T.Vector3().crossVectors(dir,n).normalize();
    const w=.045+.055*rand(),len=.24+.43*rand();
    const col=[g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i)];
    put(q.clone().addScaledVector(across,-w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(across,w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(dir,len).addScaledVector(n,.10).toArray(),n.toArray(),col);
    ix.push(base,base+1,base+2);base+=3;
  }
  // Lay overlapping, uneven locks on the cheek and brow. The roots and
  // interpolated normals come from the loaded surface triangles.
  function locks(faces,count,brow){
    for(let k=0;k<count&&faces.length;k++){
      const ids=faces[Math.floor(rand()*faces.length)];
      let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v;}
      const weights=[1-u-v,u,v],q=new T.Vector3(),n=new T.Vector3(),col=new T.Color(0,0,0);
      for(let j=0;j<3;j++){
        const i=ids[j],w=weights[j];
        q.addScaledVector(new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)),w);
        n.addScaledVector(new T.Vector3(norm.getX(i),norm.getY(i),norm.getZ(i)),w);
        col.r+=g.attributes.color.getX(i)*w;col.g+=g.attributes.color.getY(i)*w;col.b+=g.attributes.color.getZ(i)*w;
      }
      n.normalize();
      // Keep loose cards clear of the lower lid and the mouth opening.
      const eyeY=sara?6.93:5.15;
      if(!brow&&((q.x>9.4&&Math.abs(q.z)<5.8&&q.y>eyeY-2.4)||
        (q.x>10.1&&q.y<2.4&&Math.abs(q.z)<6.5)))continue;
      const dir=new T.Vector3(-1,brow?.35+rand()*.55:-.6-rand()*.6,Math.sign(q.z)*(.15+rand()*.4));
      dir.addScaledVector(n,-dir.dot(n)).normalize();
      const across=new T.Vector3().crossVectors(dir,n).normalize();
      const len=(brow?.20:.65)+rand()*(brow?.70:1.35),width=brow?.065+rand()*.12:.12+rand()*.22;
      const shade=brow?.96+rand()*.08:.88+rand()*.22,colour=[col.r*shade,col.g*shade,col.b*shade];
      const mid=q.clone().addScaledVector(dir,len*.48).addScaledVector(n,.07+rand()*.10);
      put(q.clone().addScaledVector(across,-width).addScaledVector(n,-.035).toArray(),n.toArray(),colour);
      put(q.clone().addScaledVector(across,width).addScaledVector(n,-.035).toArray(),n.toArray(),colour);
      put(mid.clone().addScaledVector(across,-width*.65).toArray(),n.toArray(),colour);
      put(mid.clone().addScaledVector(across,width*.65).toArray(),n.toArray(),colour);
      put(q.clone().addScaledVector(dir,len).addScaledVector(n,.07).toArray(),n.toArray(),colour);
      ix.push(base,base+1,base+3,base,base+3,base+2,base+2,base+3,base+4);base+=5;
    }
  }
  locks(cheekFaces,480,false);locks(browFaces,260,true);
  const mouthStart=base;
  for(let j=0;j<=32;j++){
    const t=j/16-1, a=Math.abs(t), z=3.0*t;
    const x=16.55-4.15*a*a, y=(sara?.40:-1.18)+.82*a*a;
    const h=.52*Math.sqrt(Math.max(0,1-t*t));
    const fringe=0;
    const n=[.85,.08,t*.45];
    put([x-1.45,y+1.35+fringe,z],n,[.18,.09,.065]);
    put([x,y+.10+fringe,z],n,[.058,.026,.020]);
    put([x+.025,y-h*.42,z],n,[.10,.037,.029]);
    const tongue=1-Math.min(1,Math.abs(t)*2.4);
    // The lower lip rolls back into the chin. A deep vertical fringe
    // reads as a hanging tab when the muzzle is seen from the front.
    put([x-.08,y-h*.60,z],n,[.12+.10*tongue,.055+.035*tongue,.042+.03*tongue]);
    put([x-1.85,y-h-.30,z],n,[.32,.22,.16]);
    if(j)for(let k=0;k<4;k++){
      const a=mouthStart+(j-1)*5+k,b=mouthStart+j*5+k;
      ix.push(a,b,a+1,b,b+1,a+1);
    }
    base+=5;
  }
  mesh.userData.mouthSample=mouthStart+16*5+3;
  const mouthRest=arrays.position.slice(mouthStart*3,base*3);
  const mouthNormal=arrays.normal.slice(mouthStart*3,base*3),mouthColor=arrays.color.slice(mouthStart*3,base*3);
  // Open the lip strip into the inside of the mouth and the rounded chin.
  // The corners stay at the cheek while the lower lip follows the jaw.
  const chin=[];
  for(let j=0;j<=32;j++)for(let k=0;k<5;k++){
    const t=j/16-1,a=Math.abs(t),x=16.55-4.15*a*a,y=(sara?.40:-1.18)+.82*a*a;
    const spread=Math.sqrt(Math.max(0,1-a*a));
    const xx=k===0?x-1.45:k===1?x:x+([15.4,14.2,11.8][k-2]-x)*spread;
    const yy=k===0?y+1.35:k===1?y:y+([-4.2,-5.4,-4.7][k-2]-y)*spread;
    const n=new T.Vector3(k<2?.85:k===4?-.2:.7,k<2?.08:-.6,t*.45).normalize();
    const col=[[.18,.09,.065],[.058,.026,.020],[.10,.037,.029],[.22,.12,.08],[.78,.69,.56]][k];
    chin.push([xx,yy,3*t,...n.toArray(),...col]);
  }
  const easeShut=s=>{const t=Math.max(0,Math.min(1,(s-.55)/.45));return t*t*(3-2*t);};
  let prevOpen=0,prevShut=0,prevOut=0,prevGrip=0;
  mesh.userData.mouthFlex=(open=0,shut=0,out=0,grip=0)=>{
    if(open===prevOpen&&shut===prevShut&&out===prevOut&&grip===prevGrip)return;
    const paint=!!(grip||prevGrip);
    prevOpen=open;prevShut=shut;prevOut=out;prevGrip=grip;
    if(!open&&!shut&&!out&&!grip&&!mesh.userData.mouthActive)return;
    mesh.userData.mouthActive=!!(open||shut||out||grip);
    const pos=mesh.geometry.attributes.position,norm=mesh.geometry.attributes.normal,col=mesh.geometry.attributes.color;
    const tuck=easeShut(shut), bite=Math.max(0,Math.min(1,(open-.8)/.85));
    for(let j=0;j<33;j++)for(let k=0;k<5;k++){
      const i=mouthStart+j*5+k, r=(j*5+k)*3;
      const lower=[0,0,.28,.78,1][k], mid=1-Math.abs(j/16-1);
      const pant=out*(1-bite);
      const x=mouthRest[r]+mid*(bite*(.30*lower-.9*(1-lower))+.30*pant*lower);
      const y=mouthRest[r+1]+lower*(.32*shut-1.35*open)+(sara?.38:0)*bite*mid*lower;
      const z=mouthRest[r+2]*(1-tuck),x2=x*(1-tuck)+10*tuck,y2=y*(1-tuck);
      const target=chin[j*5+k],mix=(a,b)=>a+(b-a)*grip;
      let px=mix(x2,target[0]);const py=mix(y2,target[1]),pz=mix(z,target[2]);
      if(k>=2&&py< -1)px+=Math.min(0,ballFaceX(py,pz)-px)*grip;
      pos.setXYZ(i,px,py,k>=2?ballSideZ(px,py,pz,grip):pz);
      if(paint){
        norm.setXYZ(i,mix(mouthNormal[r],target[3]),mix(mouthNormal[r+1],target[4]),mix(mouthNormal[r+2],target[5]));
        col.setXYZ(i,mix(mouthColor[r],target[6]),mix(mouthColor[r+1],target[7]),mix(mouthColor[r+2],target[8]));
      }
    }
    pos.needsUpdate=true;if(paint)norm.needsUpdate=col.needsUpdate=true;
  };
  for(let k=0;k<70&&browRoots.length;k++){
    const i=browRoots[Math.floor(rand()*browRoots.length)];
    const q=new T.Vector3(p.getX(i),p.getY(i),p.getZ(i));
    const n=new T.Vector3(norm.getX(i),norm.getY(i),norm.getZ(i)).normalize();
    const dir=new T.Vector3(-1,.15,Math.sign(q.z)*.35);
    dir.addScaledVector(n,-dir.dot(n)).normalize();
    const across=new T.Vector3().crossVectors(dir,n).normalize(),w=.035+.035*rand(),len=.25+.4*rand();
    const col=[g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i)];
    put(q.clone().addScaledVector(across,-w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(across,w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(dir,len).addScaledVector(n,.06).toArray(),n.toArray(),col);
    ix.push(base,base+1,base+2);base+=3;
  }
  // Rounded leather pad, using the same draw call.
  function dome(center,normal,shape,color){
    const n=new T.Vector3(...normal).normalize();
    const u=new T.Vector3().crossVectors(new T.Vector3(0,1,0),n).normalize();
    const v=new T.Vector3().crossVectors(n,u).normalize();
    const start=base, rings=10, slices=20;
    for(let j=0;j<=rings;j++)for(let k=0;k<=slices;k++){
      const lat=Math.PI*j/rings, ang=2*Math.PI*k/slices;
      const ax=Math.sin(lat)*Math.cos(ang),ay=Math.sin(lat)*Math.sin(ang),az=Math.cos(lat);
      const taper=1+.30*ay;
      const xx=ax*shape[0]*taper, yy=ay*shape[1];
      let zz=az*shape[2], shade=1;
      if(az>0){
        const pit=Math.exp(-((Math.abs(ax)-.56)**2/.025+(ay-.02)**2/.06));
        zz-=.28*pit;shade=1-.78*pit;
      }
      const q=new T.Vector3(...center).addScaledVector(u,xx).addScaledVector(v,yy).addScaledVector(n,zz);
      const nn=new T.Vector3().addScaledVector(u,ax/shape[0]).addScaledVector(v,ay/shape[1]).addScaledVector(n,az/shape[2]).normalize();
      const col=color.map(x=>x*shade);
      put(q.toArray(),nn.toArray(),col);
    }
    for(let j=0;j<rings;j++)for(let k=0;k<slices;k++){
      const a=start+j*(slices+1)+k,b=a+slices+1;
      ix.push(a,b,a+1,b,b+1,a+1);
    }
    base+=(rings+1)*(slices+1);
  }
  dome([16.85,sara?3.55:1.9,0],[1,.10,0],[1.75,1.65,.78],[.024,.019,.016]);
  // Project each eye and its lid onto the actual deformed orbital skin.
  // Recess skin under the aperture. This keeps the bridge from covering
  // the noseward corner of the cornea when viewed from the front.
  for(const side of [-1,1]){
    const n=new T.Vector3(.86,.16,side*.49).normalize();
    const u=new T.Vector3().crossVectors(new T.Vector3(0,1,0),n).normalize();
    const v=new T.Vector3().crossVectors(n,u).normalize();
    const center=new T.Vector3(11.46,sara?6.93:5.15,side*3.30);
    for(const i of skinIds){
      const q=new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)),d=q.clone().sub(center);
      const ax=d.dot(u)/1.39,ay=d.dot(v)/.96,rad=Math.hypot(ax,ay);
      if(rad>1.55||Math.abs(d.dot(n))>2.8)continue;
      const target=-.10-.30*ax*ax-.16*ay*ay-.22*Math.max(0,ax*side)**2-.65;
      const t=Math.max(0,Math.min(1,(1.55-rad)/.40)),weight=t*t*(3-2*t);
      q.addScaledVector(n,-Math.max(0,d.dot(n)-target)*weight);
      p.setXYZ(i,q.x,q.y,q.z);
    }
  }
  const eyeRanges=[];
  // The output arrays were allocated before the orbital recess. Preserve
  // the carved skin when the combined head buffer is assembled.
  for(const i of skinIds){
    arrays.position[3*i]=p.getX(i);arrays.position[3*i+1]=p.getY(i);arrays.position[3*i+2]=p.getZ(i);
  }
  const skinSet=new Set(skinIds),skinTris=[];
  for(let j=0;j<g.index.count;j+=3){
    const ids=[g.index.getX(j),g.index.getX(j+1),g.index.getX(j+2)];
    if(!ids.every(i=>skinSet.has(i)))continue;
    const xyz=ids.map(i=>new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)));
    const mid=xyz[0].clone().add(xyz[1]).add(xyz[2]).multiplyScalar(1/3);
    if(mid.x>8&&mid.x<15&&Math.abs(mid.y-(sara?6.93:5.15))<3.5&&Math.abs(mid.z)>1)
      skinTris.push({ids,xyz,mid});
  }
  for(const side of [-1,1]){
    const n=new T.Vector3(.86,.16,side*.49).normalize();
    const u=new T.Vector3().crossVectors(new T.Vector3(0,1,0),n).normalize();
    const v=new T.Vector3().crossVectors(n,u).normalize();
    const center=new T.Vector3(11.46,sara?6.93:5.15,side*3.30);
    const tris=skinTris.filter(t=>Math.sign(t.mid.z)===side);
    const ray=new T.Ray(),hit=new T.Vector3(),bestHit=new T.Vector3(),bary=new T.Vector3();
    function surface(q){
      ray.origin.copy(q).addScaledVector(n,3);ray.direction.copy(n).negate();
      let best=null,dist=Infinity;
      for(const tri of tris){
        if(tri.mid.distanceToSquared(q)>16)continue;
        if(!ray.intersectTriangle(...tri.xyz,false,hit))continue;
        const d=hit.distanceToSquared(q);
        if(d<dist){dist=d;best=tri;bestHit.copy(hit);}
      }
      if(!best)return {point:q.clone(),normal:n.clone(),color:[.7,.52,.35]};
      T.Triangle.getBarycoord(bestHit,...best.xyz,bary);
      const nn=new T.Vector3(),col=[0,0,0],weights=bary.toArray();
      for(let j=0;j<3;j++){
        const i=best.ids[j],w=weights[j];
        nn.addScaledVector(new T.Vector3(norm.getX(i),norm.getY(i),norm.getZ(i)),w);
        col[0]+=g.attributes.color.getX(i)*w;col[1]+=g.attributes.color.getY(i)*w;col[2]+=g.attributes.color.getZ(i)*w;
      }
      return {point:bestHit.clone(),normal:nn.normalize(),color:col};
    }
    const slices=32,rings=12,start=base;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    for(let j=0;j<=rings;j++)for(let k=0;k<=slices;k++){
      const rad=j/rings*1.23,a=2*Math.PI*k/slices,ax=rad*Math.cos(a),ay=rad*Math.sin(a);
      const q=center.clone().addScaledVector(u,ax*1.39).addScaledVector(v,ay*.96);
      const d=-.10-.30*ax*ax-.16*ay*ay-.22*Math.max(0,ax*side)**2;
      const point=q.clone().addScaledVector(n,d+.04);
      const sample=rad>.90?surface(q):{point:q,normal:n,color:[0,0,0]},edge=clamp((rad-1)/.23,0,1),blend=clamp((rad-.88)/.16,0,1);
      if(edge>0)point.lerp(sample.point.clone().addScaledVector(sample.normal,.012),edge*edge);
      const nn=n.clone().addScaledVector(u,(.6*ax+.44*Math.max(0,ax*side)*side)/1.39)
        .addScaledVector(v,.32*ay/.96).lerp(sample.normal,edge).normalize();
      const eye=[.028,.018,.012],lid=[.055,.031,.020];
      const fade=clamp((rad-.90)/.15,0,1);
      const glint=.38*Math.exp(-((ax+.27)**2+(ay-.34)**2)/.018)*(1-blend);
      const col=eye.map((x,i)=>(x*(1-blend)+lid[i]*blend)*(1-fade)+sample.color[i]*fade+glint);
      put(point.toArray(),nn.toArray(),col);
    }
    for(let j=0;j<rings;j++)for(let k=0;k<slices;k++){
      const a=start+j*(slices+1)+k,b=a+slices+1;ix.push(a,b,a+1,b,b+1,a+1);
    }
    eyeRanges.push({start,rings,slices,side,center:center.toArray(),n:n.toArray(),u:u.toArray(),v:v.toArray()});
    base+=(rings+1)*(slices+1);
  }
  // Cache blink displacements.
  const eyeMoves=[];
  for(const e of eyeRanges)for(let j=0;j<=e.rings;j++)for(let k=0;k<=e.slices;k++){
      const i=e.start+j*(e.slices+1)+k,rad=j/e.rings*1.23,a=2*Math.PI*k/e.slices;
    const out=Math.max(0,Math.min(1,(rad-.42)/.81)),line=Math.min(1,rad/.42);
    const ax=Math.cos(a)*(line*.98+(1.23-.98)*out),ay=Math.sin(a)*(line*.05+(1.23-.05)*out)-.2*(1-ax*ax/1.5129)*(1-out);
    const d=-.06-.30*ax*ax-.16*ay*ay-.22*Math.max(0,ax*e.side)**2,keep=Math.max(0,Math.min(1,(out-.6)/.4));
    const move=[0,1,2].map(h=>(e.center[h]+e.u[h]*ax*1.39+e.v[h]*ay*.96+e.n[h]*d-arrays.position[i*3+h])*(1-keep));
    eyeMoves.push(i,...move,0,0,0,0,0,0);
  }
  const moves=Float32Array.from(eyeMoves);
  let previousBlink=0,captured=false;
  function captureColours(){
    const col=mesh.geometry.attributes.color;
    let m=0;
    for(const e of eyeRanges)for(let j=0;j<=e.rings;j++)for(let k=0;k<=e.slices;k++){
      const i=e.start+j*(e.slices+1)+k,r=e.start+e.rings*(e.slices+1)+k;
      const rad=j/e.rings*1.23,out=Math.max(0,Math.min(1,(rad-.42)/.81));
      const lid=Math.max(0,Math.min(1,out/.12)),dark=[.055,.031,.020];
      const rgb=[col.getX(i),col.getY(i),col.getZ(i)],rim=[col.getX(r),col.getY(r),col.getZ(r)];
      for(let h=0;h<3;h++){moves[m+4+h]=rgb[h];moves[m+7+h]=dark[h]+(rim[h]*.93-dark[h])*lid;}
      m+=10;
    }
    captured=true;
  }
  mesh.userData.eyeFlex=(blink=0)=>{
    if(!captured)captureColours();
    const t=Math.max(0,Math.min(1,blink));
    if(Math.abs(t-previousBlink)<.001&&!(t===0&&previousBlink!==0))return;
    previousBlink=t;
    if(mesh.userData.eyeShade)mesh.userData.eyeShade.value=t;
    const pos=mesh.geometry.attributes.position,col=mesh.geometry.attributes.color;
    const pa=pos.array,ca=col.array;
    for(let m=0;m<moves.length;m+=10){
      const k=moves[m]*3;
      // Position and colour are relative to the previous expression.
      for(let h=0;h<3;h++){
        pa[k+h]+=(t-mesh.userData.lastEyeT)*moves[m+1+h];
        ca[k+h]=moves[m+4+h]+(moves[m+7+h]-moves[m+4+h])*t;
      }
    }
    mesh.userData.lastEyeT=t;
    pos.needsUpdate=true;col.needsUpdate=true;
  };
  mesh.userData.lastEyeT=0;
  for(const key of attrs)g.setAttribute(key,new T.Float32BufferAttribute(arrays[key],key==='uv'?2:3));
  g.setIndex(ix);
}


// Compose the authored expression with the indexed replacement surfaces.
export function bindFaceExpression(mesh,flex,head){
  const mouthShade=mesh.userData.mouthShade={value:0};
  return (ear=0,open=0,blink=0,shut=0,out=0,grip=0)=>{
    mouthShade.value=shut;
    flex(ear,open,mesh.userData.eyeFlex?0:blink,shut,out,grip);
    mesh.userData.mouthFlex?.(open,shut,out,grip);
    mesh.userData.eyeFlex?.(Math.max(blink,mesh.userData.sleepEye||0));
  };
}
