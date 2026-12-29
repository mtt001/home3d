import {fitNeckline} from './shirt_neck.js';
import {drape} from './shirt_drape.js';
import {shirtProfile,neckProfile,normalRG} from './shirt_r1_data.js';

const sample=(values,t)=>{
  const f=Math.max(0,Math.min(1,t))*(values.length-1),i=Math.floor(f);
  return values[i]+((values[i+1]??values[i])-values[i])*(f-i);
};
export const neckWidth=t=>sample(neckProfile,t);
export const shirtWidth=t=>sample(shirtProfile,t);

// Use the draped outline after the old CC fit has adjusted the cloth.
// The yoke is also the mounting surface for the pack. Blend below it.
function fitShirtOutline(THREE,geometry,part,pack){
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  const start=part.vertexStart,rings=part.vertexCount/25;
  const side=j=>p.getX(start+6*rings+j);
  const scale=side(13)/shirtWidth(9/16);
  const delta=Array.from({length:rings},(_,j)=>{
    const y=p.getY(start+6*rings+j);
    const t=5/16+(y+.1)*(y<-.1 ? .40 : .47);
    const fade=THREE.MathUtils.smoothstep(y,-.76,-.34)*(1-THREE.MathUtils.smoothstep(y,.27,.51));
    return (scale*shirtWidth(Math.min(9/16,t))-side(j))*fade;
  });
  if(pack){
    // Carry both layers of the strap together with the shirt underneath.
    const q=pack.attributes.position;
    for(const {start:base,steps} of pack.userData.straps)for(let i=base;i<base+4*(steps+1);i++){
      const y=q.getY(i);
      if(y<-.72||y>.52)continue;
      for(let j=5;j<13;j++){
        const lo=p.getY(start+j),hi=p.getY(start+j+1);
        if(y<lo||y>hi)continue;
        const t=(y-lo)/(hi-lo);
        const ratio=k=>delta[k]/side(k);
        q.setX(i,q.getX(i)*(1+(1-t)*ratio(j)+t*ratio(j+1)));
        break;
      }
    }
  }
  const tangent=new THREE.Vector3(),up=new THREE.Vector3(),normal=new THREE.Vector3();
  for(let col=0;col<=24;col++){
    const u=Math.sin(2*Math.PI*col/24);
    for(let j=0;j<rings;j++){
      const i=start+col*rings+j;
      p.setX(i,p.getX(i)+delta[j]*u);
    }
  }
  for(let col=0;col<=24;col++)for(let j=4;j<=11;j++){
    const i=start+col*rings+j;
    tangent.fromBufferAttribute(p,start+((col+1)%24)*rings+j)
      .sub(normal.fromBufferAttribute(p,start+((col+23)%24)*rings+j));
    up.fromBufferAttribute(p,i+1).sub(normal.fromBufferAttribute(p,i-1));
    normal.crossVectors(tangent,up).normalize();
    n.setXYZ(i,normal.x,normal.y,normal.z);
  }
}

// Reattach the long placket to the finished surface. Its lower end must
// ride on the very same hem bones as the fabric when he sits down.
function pinFront(T,g,parts,shirt){
  const {position:p,skinIndex:slots,skinWeight:weights}=g.attributes;
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1));
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),hit=a.clone(),uv=a.clone();
  const index=g.index.array;
  for(const part of parts){
    const button=part.name.startsWith('outfit-shirt-button-');
    if(!button&&!/^outfit-(placket|pocket-flap|breast-pocket.*)$/.test(part.name))continue;
    const first=part.vertexStart,end=first+part.vertexCount;
    const center=new T.Box3();
    if(button)for(let i=first;i<end;i++)center.expandByPoint(a.fromBufferAttribute(p,i));
    for(let i=first;i<end;i++){
      if(button)center.getCenter(ray.origin);else ray.origin.fromBufferAttribute(p,i);
      const old=ray.origin.z;
      ray.origin.z=1;
      for(let k=shirt.indexStart;k<shirt.indexStart+shirt.indexCount;k+=3){
        const ids=[index[k],index[k+1],index[k+2]];
        if(!ray.intersectTriangle(a.fromBufferAttribute(p,ids[0]),b.fromBufferAttribute(p,ids[1]),
          c.fromBufferAttribute(p,ids[2]),true,hit))continue;
        T.Triangle.getBarycoord(hit,a,b,c,uv);
        const shares=new Map();
        for(let j=0;j<3;j++)for(let h=0;h<4;h++){
          const at=4*ids[j]+h,key=slots.array[at];
          shares.set(key,(shares.get(key)||0)+weights.array[at]*uv.getComponent(j));
        }
        const best=[...shares].sort((a,b)=>b[1]-a[1]).slice(0,4);
        const sum=best.reduce((s,e)=>s+e[1],0);
        const lift=button?.016:part.name==='outfit-pocket-flap'?.018:.009;
        for(let v=i;v<(button?end:i+1);v++){
          p.setZ(v,p.getZ(v)+hit.z+lift-old);
          for(let h=0;h<4;h++){
            slots.array[4*v+h]=best[h]?.[0]??0;
            weights.array[4*v+h]=(best[h]?.[1]??0)/sum;
          }
        }
        break;
      }
      if(button)break;
    }
  }
}

const pixels=Uint8Array.from(atob(normalRG),c=>c.charCodeAt(0));
// Cylindrical RG normal map, baked from the shown pose's cloth triangles.
export function clothSlopes(u,v){
  const x=((u%1+1)%1)*64-.5,y=Math.max(0,Math.min(47,v*48-.5));
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const at=(a,b,k)=>pixels[2*(Math.min(47,b)*64+(a+64)%64)+k]/127.5-1;
  return [0,1].map(k=>(at(ix,iy,k)*(1-fx)+at(ix+1,iy,k)*fx)*(1-fy)
    +(at(ix,iy+1,k)*(1-fx)+at(ix+1,iy+1,k)*fx)*fy);
}

// Reuse the closest point on the undraped yoke for both corners of
// each padded strap. Keep the original air gap and padding thickness.
function fitStraps(T,g,shirt,pack,rest){
  const q=pack.attributes.position,p=g.attributes.position,idx=g.index.array;
  const at=i=>new T.Vector3().fromArray(rest,3*(i-shirt.vertexStart));
  const faces=[];
  for(let k=shirt.indexStart;k<shirt.indexStart+shirt.indexCount;k+=3){
    const a=at(idx[k]),b=at(idx[k+1]),c=at(idx[k+2]);
    if(Math.max(a.y,b.y,c.y)<.08)continue;
    const tri=new T.Triangle(a,b,c);
    if(tri.getArea()>1e-7)faces.push({tri,k});
  }
  const x=new T.Vector3(),hit=x.clone(),uv=x.clone(),delta=x.clone();
  for(const {start,steps} of pack.userData.straps)for(let r=0;r<=steps;r++)for(let j=0;j<2;j++){
    const i=start+4*r+j;
    x.fromBufferAttribute(q,i);
    if(x.y<.1)continue;
    let best=Infinity,k;
    for(const face of faces){
      const d=face.tri.closestPointToPoint(x,hit).distanceToSquared(x);
      if(d<best){best=d;k=face.k;face.tri.getBarycoord(hit,uv);}
    }
    delta.set(0,0,0);
    for(let h=0;h<3;h++){
      const v=idx[k+h];
      delta.addScaledVector(hit.fromBufferAttribute(p,v).sub(at(v)),uv.getComponent(h));
    }
    for(const v of [i,i+3-2*j]){
      hit.fromBufferAttribute(q,v).add(delta);
      q.setXYZ(v,hit.x,hit.y,hit.z);
    }
  }
}

export function finishGreenShirt(THREE,geometry,parts,pack) {
  const p=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color;
  const shirt=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  if(!shirt)return;
  fitShirtOutline(THREE,geometry,shirt,pack);
  const rest=pack&&p.array.slice(3*shirt.vertexStart,3*(shirt.vertexStart+shirt.vertexCount));
  drape(THREE,geometry,parts);
  fitNeckline(THREE,geometry,parts);
  if(pack)fitStraps(THREE,geometry,shirt,pack,rest);
  pinFront(THREE,geometry,parts,shirt);
  const green=new THREE.Color(0x81988f);
  const normal=new THREE.Vector3(),tangent=new THREE.Vector3(),up=new THREE.Vector3();
  for(const part of parts){
    const torso=part.name==='outfit-smooth-shirt-torso';
    const sleeve=part.name.startsWith('outfit-continuous-sleeve-');
    const detail=/^outfit-(collar|collar-leaf|placket|breast-pocket.*|pocket-flap)$/.test(part.name);
    if(!torso&&!sleeve&&!detail)continue;
    const base=new THREE.Color(part.color);
    const end=part.vertexStart+part.vertexCount*(part.doubleSided?2:1);
    for(let i=part.vertexStart;i<end;i++){
      if(sleeve && Math.floor(((i-part.vertexStart)%part.vertexCount)/18)>19)continue;
      const cuff=sleeve&&i-part.vertexStart>=17*18;
      const tone=cuff?1:(c.getX(i)/base.r+c.getY(i)/base.g+c.getZ(i)/base.b)/3;
      const flap=part.name==='outfit-pocket-flap';
      const lift=flap?1.20:detail?1.06:1;
      c.setXYZ(i,green.r*tone*lift,green.g*tone*lift,green.b*tone*lift);
      if(!torso&&!sleeve)continue;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // At the cut edge, the triangles turn down abruptly into the armhole.
      // Carry a single sloping highlight across the yoke and the sleeve cap.
      const smooth=THREE.MathUtils.smoothstep;
      const cap=smooth(Math.abs(x),.18,.35)*smooth(y,.53,.77);
      if(cap){
        const slope=.12+.95*smooth(Math.abs(x),.27,.62);
        tangent.set(Math.sign(x)*slope,1,(z-.035)*4.8).normalize();
        normal.fromBufferAttribute(n,i).lerp(tangent,.82*cap).normalize();
        n.setXYZ(i,normal.x,normal.y,normal.z);
      }
      if(!torso)continue;
      const u=Math.atan2(x,z-.035)/(2*Math.PI);
      const v=Math.max(0,Math.min(1,(y+.86)/1.7));
      const [du,dv]=clothSlopes(u,v);
      normal.fromBufferAttribute(n,i);
      tangent.set(Math.cos(2*Math.PI*u),0,-Math.sin(2*Math.PI*u));
      tangent.addScaledVector(normal,-tangent.dot(normal)).normalize();
      up.crossVectors(normal,tangent).normalize();
      normal.addScaledVector(tangent,du).addScaledVector(up,dv).normalize();
      n.setXYZ(i,normal.x,normal.y,normal.z);
    }
    part.renderColor=green.getHex();
  }
}
