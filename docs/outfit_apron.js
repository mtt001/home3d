// A single skinned apron, mounted just clear of the fitted shirt.
export function makeApron(T,body){
  const g=body.geometry, p=g.attributes.position, si=g.attributes.skinIndex, sw=g.attributes.skinWeight;
  const parts=body.userData.parts, shirt=parts.find(q=>q.name==='outfit-smooth-shirt-torso');
  if(!shirt)return null;
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), ix=g.index;
  const triangles=part=>{
    const out=[];
    for(let j=part.indexStart;j<part.indexStart+part.indexCount;j+=3){
      const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)];
      const [a,b,c]=ids.map(i=>v().fromBufferAttribute(p,i));
      const tri=new T.Triangle(a,b,c);
      if(tri.getArea()>1e-9)out.push({ids,tri});
    }
    return out;
  };
  const cloth=triangles(shirt), legs=parts.filter(q=>q.name.startsWith('outfit-continuous-trouser-')||
    q.name==='outfit-round-trouser-pelvis').flatMap(triangles);
  const bones=body.skeleton.bones, slot=name=>bones.findIndex(b=>b.name.toLowerCase()===name);
  const base=slot('spine-base');
  const hipL=slot('trouser-hip-l'),hipR=slot('trouser-hip-r'),thighL=slot('upperlegl'),thighR=slot('upperlegr');
  function weights(face,q){
    const b=face.tri.getBarycoord(q,v()), w=new Map();
    if(!b)return [[0,1]];
    face.ids.forEach((id,k)=>{
      const f=Math.max(0,b.getComponent(k));
      for(let n=0;n<4;n++){
        const weight=sw.getComponent(id,n)*f, bone=si.getComponent(id,n);
        if(weight>0)w.set(bone,(w.get(bone)||0)+weight);
      }
    });
    return [...w].sort((a,b)=>b[1]-a[1]).slice(0,4);
  }
  // Intersect the fitted surface in the frontal plane.
  function front(x,y,faces=cloth){
    let best=null,z=-Infinity;
    for(const f of faces){
      const {a,b,c}=f.tri, d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
      if(Math.abs(d)<1e-9)continue;
      const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d;
      const w=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d, h=1-u-w;
      if(Math.min(u,w,h)<-1e-5)continue;
      const t=u*a.z+w*b.z+h*c.z;
      if(t>z){z=t;best=f;}
    }
    return best?{point:v(x,y,z),weights:weights(best,v(x,y,z))}:null;
  }
  function nearest(point){
    let face=null,dist=Infinity,at=v();
    for(const f of cloth){
      const q=f.tri.closestPointToPoint(point,v()),d=q.distanceToSquared(point);
      if(d<dist){dist=d;face=f;at=q;}
    }
    const n=face.tri.getNormal(v());
    const outward=v(at.x,Math.max(0,at.y-.65)*3,at.z-.035);
    if(n.dot(outward)<0)n.negate();
    return {point:at.addScaledVector(n,.028),weights:weights(face,at.clone().addScaledVector(n,-.028))};
  }
  const pos=[],idx=[],skin=[],weight=[],color=[];
  const teal=new T.Color(0x537b77),trim=new T.Color(0x385b58);
  function add(q,w,tint=teal){
    pos.push(q.x,q.y,q.z);color.push(tint.r,tint.g,tint.b);
    const list=w.filter(([i,x])=>i>=0&&x>1e-6).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=list.reduce((n,e)=>n+e[1],0)||1;
    for(let k=0;k<4;k++){skin.push(list[k]?.[0]??0);weight.push((list[k]?.[1]??0)/sum);}
  }
  function grid(rows,cols,fn){
    const start=pos.length/3;
    for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
      const [q,w,tint]=fn(r/rows,c/cols,r,c);add(q,w,tint);
      if(r<rows&&c<cols){const i=start+r*(cols+1)+c;idx.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1);}
    }
  }
  const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
  function bib(x,y,extra=0){
    // Follow the shirt's weights all the way to its hem before blending
    // into the thigh weights. Otherwise the shirt can emerge on a stride.
    const sample=front(x,Math.max(y,-.87));
    const t=Math.max(0,Math.min(1,(-.88-y)/.54)), blend=t*t*(3-2*t);
    const shape=.035+(.38+.035*t)*Math.sqrt(Math.max(.15,1-(x/.62)**2));
    let z=sample?T.MathUtils.lerp(sample.point.z,shape,blend):shape;
    const fitted=front(x,y);
    if(fitted)z=Math.max(z,fitted.point.z+.012);
    const leg=front(x,y,legs);
    if(leg)z=Math.max(z,leg.point.z+.012);
    let w=sample?.weights??[[base>=0?base:0,1]];
    if(t>0){
      const follow=.50*blend;
      const other=[[hipR>=0?hipR:Math.max(0,base),(1-follow)/2],[hipL>=0?hipL:Math.max(0,base),(1-follow)/2],
        [thighR,follow/2],[thighL,follow/2]];
      const mix=smooth(0,.32,t),all=new Map();
      for(const [i,k] of w)all.set(i,(all.get(i)||0)+k*(1-mix));
      for(const [i,k] of other)all.set(i,(all.get(i)||0)+k*mix);
      w=[...all];
    }
    // The hanging skirt clears the advancing thigh even at full stride.
    return [v(x,y,z+.028+.19*blend+extra),w];
  }
  grid(18,12,(t,u,r,c)=>{
    const y=.56-1.98*t+.025*t**8*(2*u-1)**2, width=.23+.20*smooth(0,.65,t);
    const [q,w]=bib((2*u-1)*width,y);
    return [q,w,r===18||c===0||c===12?trim:teal];
  });
  for(const sign of [-1,1])grid(30,2,(t,u)=>{
    const x=sign*.18+(u-.5)*.058;
    let y,z;
    if(t<.3){y=.53+t/.3*.32;z=.34-(t/.3)*.08;}
    else if(t<.7){const a=(t-.3)/.4*Math.PI;y=.85+.10*Math.sin(a);z=.04+.22*Math.cos(a);}
    else {const a=(t-.7)/.3;y=.85-1.07*a;z=-.18-.12*Math.sin(a*Math.PI);}
    const q=nearest(v(x,y,z));return [q.point,q.weights,teal];
  });
  grid(2,40,(t,u)=>{
    const a=1.05+(2*Math.PI-2.10)*u,q=nearest(v(.43*Math.sin(a),-.20+(t-.5)*.09,.035+.35*Math.cos(a)));
    return [q.point,q.weights,trim];
  });
  grid(5,8,(t,u,r)=>{
    const [q,w]=bib((u-.5)*.44,-.42-t*.33,.014);
    return [q,w,r===0?trim:teal];
  });
  const geo=new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4));
  geo.computeVertexNormals();
  const apron=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide}));
  apron.name='outfit-apron';apron.visible=false;apron.frustumCulled=false;
  apron.castShadow=apron.receiveShadow=true;
  return apron;
}
