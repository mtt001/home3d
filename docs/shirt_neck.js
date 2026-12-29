import {foldProfile,leafProfile} from './shirt_r1_data.js';

// The throat is continuous with the neck and ends underneath the top button.
// It is part of the same skinned draw as the shirt. The sides tuck beneath
// the folded leaves rather than capping the opening with a horizontal strip.
export function throatPanel(T) {
  const g=new T.BufferGeometry(),pos=[],tri=[];
  for(let j=0;j<=6;j++)for(let i=0;i<=8;i++){
    const u=i/4-1,v=j/6;
    // The two leaf tips diverge toward the first button. Carry the skin
    // under both edges and curve its lower boundary up toward the sides.
    const w=[.116,.108,.097,.103,.114,.121,.125][j];
    const z=[.122,.171,.211,.244,.270,.293,.311][j];
    pos.push(u*w,.926-.231*v+.032*u*u*v*v,z-.022*u*u);
    const k=j*9+i;
    if(i&&j)tri.push(k-10,k-1,k,k-10,k,k-9);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(tri);g.computeVertexNormals();
  return g;
}

// Rebuild local normals after fitting. Keep the separate back faces of the
// band so a view down into the V also sees the underside of the turn.
function relight(T,g,part,first=0){
  const {position:p,normal:n}=g.attributes,idx=g.index.array;
  const start=part.vertexStart,end=start+part.vertexCount*(part.doubleSided?2:1);
  const a=new T.Vector3(),b=a.clone(),c=a.clone();
  for(let i=start;i<end;i++)if((i-start)%21>=first)n.setXYZ(i,0,0,0);
  for(let i=part.indexStart;i<part.indexStart+part.indexCount;i+=3){
    a.fromBufferAttribute(p,idx[i]);b.fromBufferAttribute(p,idx[i+1]);c.fromBufferAttribute(p,idx[i+2]);
    b.sub(a).cross(c.sub(a));
    for(let j=i;j<i+3;j++){
      const v=idx[j];if((v-start)%21<first)continue;
      n.setXYZ(v,n.getX(v)+b.x,n.getY(v)+b.y,n.getZ(v)+b.z);
    }
  }
  // Both sides of the UV cut contribute to the same front-facing normal.
  if(part.name==='outfit-smooth-shirt-torso')for(let j=first;j<21;j++){
    const i=start+j,k=i+24*21;
    a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,k));
    for(const v of [i,k])n.setXYZ(v,a.x,a.y,a.z);
  }
  for(let i=start;i<end;i++)if((i-start)%21>=first){
    a.fromBufferAttribute(n,i).normalize();n.setXYZ(i,a.x,a.y,a.z);
  }
}

export function fitNeckline(T,g,parts){
  const part=name=>parts.find(o=>o.name==='outfit-'+name);
  const shirt=part('smooth-shirt-torso'),neck=part('neck'),band=part('collar'),leaf=part('collar-leaf');
  if(!neck||!leaf||!band)return;
  const p=g.attributes.position,smooth=T.MathUtils.smoothstep;
  // The two hidden end rings remain anchored in skull and chest.
  for(let j=1;j<8;j++)for(let i=0;i<24;i++){
    const k=neck.vertexStart+j*24+i;
    const taper=[1,1.047,1.012,.957,.932,.982,1.005,1.022,1][j];
    p.setXYZ(k,p.getX(k)*taper,p.getY(k),.022+(p.getZ(k)-.022)*taper);
  }
  // softenNape blended the upper rear rings into the hair and scalp before
  // baking. Fade that shared normal into the refitted surface at the collar.
  const n=g.attributes.normal,start=neck.vertexStart;
  const prior=n.array.slice(3*start,3*(start+neck.vertexCount));
  relight(T,g,neck);
  const a=new T.Vector3(),b=a.clone();
  for(let j=0;j<neck.vertexCount;j++){
    const i=start+j;
    const mix=smooth(-p.getZ(i),.012,.085)*(1-smooth(Math.floor(j/24),4,7));
    if(!mix)continue;
    a.fromBufferAttribute(n,i).lerp(b.fromArray(prior,3*j),mix).normalize();
    n.setXYZ(i,a.x,a.y,a.z);
  }
  // Blend the throat into the front of the neck below the jaw.
  const throat=part('throat');
  for(let k=0;k<throat.vertexCount;k++){
    const i=throat.vertexStart+k;
    const u=k%9/4-1;
    a.fromBufferAttribute(n,i).lerp(b.set(.6*u,.33,1).normalize(),smooth(p.getY(i),.72,.88)).normalize();
    n.setXYZ(i,a.x,a.y,a.z);
  }
  // Lower the cloth beneath the stand. Radial courses turn into the
  // neckline, clearing the opening while the nape retains its support.
  for(let col=0;col<=24;col++){
    const front=Math.cos(col*Math.PI/12),v=Math.max(0,front);
    for(let j=15;j<=20;j++){
      const k=shirt.vertexStart+col*21+j;
      const z=p.getZ(k),x=p.getX(k),y=p.getY(k);
      const drop=[.016,.038,.104,.187,.209,.231][j-15];
      const f=Math.max(0,1-Math.abs(x)/.31);
      const side=.066*smooth(j,16,19);
      const target=y-(front>=0?side+(drop-side)*v*v+.035*f*v*v:side*(1-front*front)+.05*front*front);
      p.setXYZ(k,x,target,z-.043*f*v*smooth(j,14,17));
    }
  }
  relight(T,g,shirt,15);
  // The joined ends form a V rather than a tube closing over the throat.
  // The top remains high only at the nape, well behind the jaw.
  for(let k=0;k<band.vertexCount*2;k++){
    const i=band.vertexStart+k,j=k%28,r=Math.floor(k%140/28);
    const a=j*Math.PI/14,front=Math.sin(a),v=Math.max(0,front);
    const top=.927-.064*v*v+.074*Math.max(0,-front)**3;
    const radius=[.246,.201,.194,.181,.169][r]+.021*(1-front**4);
    const y=top+[-.115,-.043,0,-.005,-.076][r];
    // Tuck the ends of the inner stand behind the exposed throat.
    if(j===7)p.setXYZ(i,0,.700,.247-.006*r);
    else if(j===6||j===8)p.setXYZ(i,Math.sign(Math.cos(a))*.078,y,.174-.006*r);
    else p.setXYZ(i,radius*Math.cos(a)*(1+.23*v**5),y,.022+radius*front);
  }
  relight(T,g,band);
  const tri=[],v=i=>new T.Vector3().fromBufferAttribute(p,i);
  for(let k=shirt.indexStart;k<shirt.indexStart+shirt.indexCount;k+=3){
    const a=v(g.index.array[k]),b=v(g.index.array[k+1]),c=v(g.index.array[k+2]);
    if(Math.max(a.y,b.y,c.y)<.49)continue;
    const t=new T.Triangle(a,b,c);
    if(t.getArea()>1e-7)tri.push(t);
  }
  const hit=new T.Vector3(),near=hit.clone(),normal=hit.clone();
  function project(point,gap){
    let best=Infinity;
    for(const face of tri){
      const d=face.closestPointToPoint(point,hit).distanceToSquared(point);
      if(d<best){best=d;near.copy(hit);face.getNormal(normal);}
    }
    if(normal.dot(hit.set(near.x,near.y-.5,near.z-.035))<0)normal.negate();
    return point.copy(near).addScaledVector(normal,gap);
  }
  // Both halves use the same fold and outer-edge meridians sampled from
  // the selected simulated garment. Follow the finished mesh at the edge.
  for(let j=0;j<=20;j++){
    const side=j<=10?1:-1,u=Math.min(j,20-j);
    const [x,y,z]=foldProfile[u],[w,h,d]=leafProfile[u];
    const F=new T.Vector3(side*.204*x,.86+.138*y,.022+.207*z);
    const E=project(new T.Vector3(side*.248*w,.695+.215*h,.022+.306*d),.018);
    for(let r=0;r<6;r++){
      const t=[0,.17,.52,.84,1,1][r],q=F.clone().lerp(E,t);
      const lift=[0,.008,.012,.007,0,0][r];
      q.x+=lift*side*x;q.y+=lift;q.z+=lift*z;
      if(r===5)project(q,.003);
      p.setXYZ(leaf.vertexStart+r*21+j,q.x,q.y,q.z);
    }
  }
  relight(T,g,leaf);
}
