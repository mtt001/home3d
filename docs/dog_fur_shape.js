// Shape the loaded sculpt in author centimetres. Keep the rig pivots and the
// cached source untouched. The same deformation is applied to skin and coat.
export function refineFace(T,mesh,sara){
  const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position,c=g.attributes.color,uv=g.attributes.uv,ix=g.index;
  // The sculpt contains separate connected shells for nose, lids, eyes and
  // lips. Identify whole shells before changing any vertices.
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
  const muzzleFaces=[];
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),d=ix.getX(j+2);
    if(groups.get(find(a)).length>800){
      const x=(p.getX(a)+p.getX(b)+p.getX(d))/3,y=(p.getY(a)+p.getY(b)+p.getY(d))/3;
      const z=Math.abs((p.getZ(a)+p.getZ(b)+p.getZ(d))/3);
      if(x>11.1&&y<(sara?3:1.5)&&y>-3.1&&z>1.0)muzzleFaces.push([a,b,d]);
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
    const brow=(1-ease(.4,2.3,Math.hypot((x-10.6)*.8,y-eyeY-1.35,Math.abs(z)-4.5)))*.46;
    if(brow&&c.getX(i)>.12){
      const r=c.getX(i),gr=c.getY(i),b=c.getZ(i),target=sara?[.64,.40,.22]:[.86,.77,.63];
      c.setXYZ(i,r*(1-brow)+target[0]*brow,gr*(1-brow)+target[1]*brow,b*(1-brow)+target[2]*brow);
    }
    const patch=(1-ease(.65,1.65,Math.hypot((p.getX(i)-11.55)*.65,y-eyeY,Math.abs(p.getZ(i))-3.3)))*.52;
    if(patch>0&&c.getX(i)>.2){
      const r=c.getX(i),gr=c.getY(i),b=c.getZ(i);
      c.setXYZ(i,r*(1-patch)+.39*patch,gr*(1-patch)+.23*patch,b*(1-patch)+.13*patch);
    }
    if(!sara&&Math.abs(z)>3.4&&y>2){
      const a=.18*ease(3.4,6,Math.abs(z));
      c.setXYZ(i,c.getX(i)*(1-a)+.85*a,c.getY(i)*(1-a)+.76*a,c.getZ(i)*(1-a)+.61*a);
    }
  }
  addMoustache(T,g,sara,earRoots,muzzleFaces,browRoots);
  p.needsUpdate=true;c.needsUpdate=true;g.computeBoundingSphere();
}

// Short broken locks, swept out from the muzzle. They share the head draw
// call and its material. Roots are staggered in three rows on each cheek.
function addMoustache(T,g,sara,earRoots,muzzleFaces,browRoots){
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
    arrays.color.push(...col);arrays.uv.push(.91,.20);};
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
    const len=1.3+rand()*1.7,w=.085+rand()*.085,tone=.62+rand()*.22;
    const col=[tone,tone*.94,tone*.84],mid=q.clone().addScaledVector(dir,len*.55).addScaledVector(n,.14);
    put(q.clone().addScaledVector(across,-w).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(across,w).toArray(),n.toArray(),col);
    put(mid.clone().addScaledVector(across,-w*.45).toArray(),n.toArray(),col);
    put(mid.clone().addScaledVector(across,w*.45).toArray(),n.toArray(),col);
    put(q.clone().addScaledVector(dir,len).addScaledVector(n,.10).toArray(),n.toArray(),col);
    ix.push(base,base+1,base+3,base,base+3,base+2,base+2,base+3,base+4);base+=5;
  }
  // Short hairs soften the folded ear rims. Sample the authored ear surface.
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
  // Curved mouth opening, with a soft lower lip connected to the jaw.
  for(const side of [-1,1]){
    for(let j=0;j<=16;j++){
      const t=j/16,x=16.1-3.7*t,y=(sara?.55:-1.05)-.48*Math.sin(Math.PI*t)+.78*t*t;
      const z=side*(.03+2.85*t),h=.48*Math.sin(Math.PI*(.08+.90*t));
      const n=[.65,.15,side*.72];
      put([x,y+.12,z],n,[.075,.030,.023]);
      put([x-.12,y-h,z],n,[.16,.070,.051]);
      put([x-.18,y-h-.13,z],n,[.48,.31,.23]);
      if(j){const a=base-3;ix.push(a,a+1,base,a+1,base+1,base,a+1,a+2,base+1,a+2,base+2,base+1);}
      base+=3;
    }
  }
  // Short brow wisps grow from the actual skin surface.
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
  // Rounded leather pad and almond-shaped eyes, using the same draw call.
  function dome(center,normal,shape,color,mode){
    const n=new T.Vector3(...normal).normalize();
    const u=new T.Vector3().crossVectors(new T.Vector3(0,1,0),n).normalize();
    const v=new T.Vector3().crossVectors(n,u).normalize();
    const start=base, rings=10, slices=20;
    for(let j=0;j<=rings;j++)for(let k=0;k<=slices;k++){
      const lat=Math.PI*j/rings, ang=2*Math.PI*k/slices;
      const ax=Math.sin(lat)*Math.cos(ang),ay=Math.sin(lat)*Math.sin(ang),az=Math.cos(lat);
      const taper=mode==='nose'?1+.30*ay:1;
      const xx=ax*shape[0]*taper, yy=ay*shape[1]*(mode==='eye'?1-.22*Math.abs(ax):1);
      let zz=az*shape[2], shade=1;
      if(mode==='nose'&&az>0){
        const pit=Math.exp(-((Math.abs(ax)-.56)**2/.025+(ay-.02)**2/.06));
        zz-=.28*pit;shade=1-.78*pit;
      }
      const q=new T.Vector3(...center).addScaledVector(u,xx).addScaledVector(v,yy).addScaledVector(n,zz);
      const nn=new T.Vector3().addScaledVector(u,ax/shape[0]).addScaledVector(v,ay/shape[1]).addScaledVector(n,az/shape[2]).normalize();
      let col=color.map(x=>x*shade);
      if(mode==='eye'&&az>0){
        const glint=Math.exp(-((ax+.27)**2+(ay-.34)**2)/.012);
        col=col.map(x=>x+glint*.55);
      }
      put(q.toArray(),nn.toArray(),col);
    }
    for(let j=0;j<rings;j++)for(let k=0;k<slices;k++){
      const a=start+j*(slices+1)+k,b=a+slices+1;
      ix.push(a,b,a+1,b,b+1,a+1);
    }
    base+=(rings+1)*(slices+1);
  }
  dome([16.85,sara?3.55:1.9,0],[1,.10,0],[1.75,1.65,.78],[.024,.019,.016],'nose');
  for(const side of [-1,1]){
    const n=new T.Vector3(.86,.16,side*.49).normalize();
    const u=new T.Vector3().crossVectors(new T.Vector3(0,1,0),n).normalize();
    const v=new T.Vector3().crossVectors(n,u).normalize();
    const center=new T.Vector3(11.46,sara?6.93:5.15,side*3.30);
    // Annular lid follows the eyeball and fades into the orbital coat.
    const start=base;
    for(let j=0;j<=3;j++)for(let k=0;k<=32;k++){
      const t=j/3,a=2*Math.PI*k/32;
      const q=center.clone().addScaledVector(u,Math.cos(a)*(1.29+.45*t))
        .addScaledVector(v,Math.sin(a)*(.88+.36*t))
        .addScaledVector(n,.12-.26*t);
      const col=[.065+.49*t,.035+.39*t,.022+.27*t];
      put(q.toArray(),n.toArray(),col);
    }
    for(let j=0;j<3;j++)for(let k=0;k<32;k++){
      const a=start+j*33+k,b=a+33;ix.push(a,b,a+1,b,b+1,a+1);
    }
    base+=4*33;
    dome(center.toArray(),n.toArray(),[1.39,.96,.24],[.028,.018,.012],'eye');
  }
  for(const key of attrs)g.setAttribute(key,new T.Float32BufferAttribute(arrays[key],key==='uv'?2:3));
  g.setIndex(ix);
}

