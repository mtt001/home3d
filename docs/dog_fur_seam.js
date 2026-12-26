// Blend the two overlapping sculpt shells at the forechest. The shoulder
// surfaces share a normal field in the body sculpt's coordinates. The leg
// carrier's neutral seated rotation supplies the change of basis at its root.
export function blendForecoat(T,mesh,name,sara){
  const body=name==='body',side=name.includes('near')?-1:1;
  const src=mesh.geometry;
  if(!src?.index||!src.attributes.color||!src.attributes.uv)return;
  const g=mesh.geometry=src.clone(),p=g.attributes.position,n=g.attributes.normal;
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  const M=new T.Matrix4().set(
    .6967067,.998,0,9.65,
    -.735, .994,0,sara?17.2:15.94,
    0,0,1,side*(sara?3.88:4.05),
    0,0,0,1);
  const toBody=new T.Matrix3().getNormalMatrix(M);
  const toLeg=toBody.clone().invert();
  const q=new T.Vector3(),nn=new T.Vector3(),target=new T.Vector3();
  function field(v,out){
    return out.set((v.x-5)/12,(v.y-23)/16,v.z/12).normalize();
  }
  function bodyWeight(v){
    return smooth(4,9,v.x)*(1-smooth(18,23,v.x))*
      smooth(9,13,v.y)*(1-smooth(17,22,v.y));
  }
  for(let i=0;i<p.count;i++){
    q.fromBufferAttribute(p,i);
    if(body){
      const w=bodyWeight(q);
      if(w){nn.fromBufferAttribute(n,i).lerp(field(q,target),w*.96).normalize();n.setXYZ(i,nn.x,nn.y,nn.z);}
    }else{
      const w=smooth(-8,-2,q.y);
      if(!w)continue;
      q.applyMatrix4(M);
      field(q,target).applyMatrix3(toLeg).normalize();
      nn.fromBufferAttribute(n,i).lerp(target,w*.96).normalize();
      n.setXYZ(i,nn.x,nn.y,nn.z);
    }
  }
  n.needsUpdate=true;
  if(!body)return;
  // Tapered locks hang over the actual lower front edge. Their roots and
  // normals and pigment are sampled on the chest surface.
  const c=g.attributes.color,uv=g.attributes.uv,ix=g.index,faces=[];
  for(let j=0;j<ix.count;j+=3){
    const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)];
    const avg=(a,k)=>ids.reduce((s,i)=>s+a[k](i),0)/3;
    const x=avg(p,'getX'),y=avg(p,'getY'),z=avg(p,'getZ');
    const red=avg(c,'getX'),green=avg(c,'getY'),blue=avg(c,'getZ');
    if(x>7&&x<18&&y>12&&y<17.5&&Math.abs(z)<11&&red>.45&&green>red*.85&&blue>red*.70)faces.push(ids);
  }
  if(!faces.length)return;
  let seed=786;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const a={};
  for(const key of ['position','normal','color','uv']){
    const attr=g.attributes[key],v=[];
    for(let i=0;i<attr.count;i++){v.push(attr.getX(i),attr.getY(i));if(key!=='uv')v.push(attr.getZ(i));}
    a[key]=v;
  }
  const indices=Array.from(ix.array);let base=p.count;
  for(let k=0;k<190;k++){
    const ids=faces[Math.floor(rand()*faces.length)];
    let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v;}
    const ws=[1-u-v,u,v],root=new T.Vector3(),normal=new T.Vector3(),col=new T.Vector3();
    ids.forEach((i,j)=>{root.addScaledVector(new T.Vector3().fromBufferAttribute(p,i),ws[j]);
      normal.addScaledVector(new T.Vector3().fromBufferAttribute(n,i),ws[j]);
      col.addScaledVector(new T.Vector3().fromBufferAttribute(c,i),ws[j]);});
    normal.normalize();
    const dir=new T.Vector3(.12,-1,Math.sign(root.z)*.05);
    const across=new T.Vector3().crossVectors(dir,normal).normalize();
    const len=1.1+rand()*1.65,width=.14+rand()*.17;
    const mid=root.clone().addScaledVector(dir,len*.52).addScaledVector(normal,.22);
    const points=[root.clone().addScaledVector(across,-width).addScaledVector(normal,-.05),
      root.clone().addScaledVector(across,width).addScaledVector(normal,-.05),
      mid.clone().addScaledVector(across,-width*.5),mid.clone().addScaledVector(across,width*.5),
      root.clone().addScaledVector(dir,len).addScaledVector(normal,.12)];
    const tex=new T.Vector2();
    ids.forEach((i,j)=>{tex.x+=uv.getX(i)*ws[j];tex.y+=uv.getY(i)*ws[j];});
    points.forEach(pt=>{a.position.push(...pt.toArray());a.normal.push(...normal.toArray());a.color.push(...col.toArray());a.uv.push(tex.x,tex.y);});
    indices.push(base,base+1,base+3,base,base+3,base+2,base+2,base+3,base+4);base+=5;
  }
  const out=new T.BufferGeometry();
  for(const key of Object.keys(a))out.setAttribute(key,new T.Float32BufferAttribute(a[key],key==='uv'?2:3));
  out.setIndex(indices);out.computeBoundingSphere();mesh.geometry=out;
  // The locks follow the coat indices. Keep the blended normals with either range.
  mesh.userData.forecoatStart=ix.count;
}
