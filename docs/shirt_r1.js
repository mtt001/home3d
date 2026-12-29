import {shirtProfile,neckProfile,normalRG} from './shirt_r1_data.js';

const sample=(values,t)=>{
  const f=Math.max(0,Math.min(1,t))*(values.length-1),i=Math.floor(f);
  return values[i]+((values[i+1]??values[i])-values[i])*(f-i);
};
export const neckWidth=t=>sample(neckProfile,t);
export const shirtWidth=t=>sample(shirtProfile,t);

// Map the relative outline of the shown cloth to the existing sewn panels.
// The armhole is cut after this operation, so its sleeve shares the edge.
export function fitShirtOutline(geometry) {
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),t=(y+.86)/1.73;
    const width=shirtWidth(t);
    p.setX(i,p.getX(i)*(1+.42*(width-1)));
  }
  p.needsUpdate=true;
  geometry.computeVertexNormals();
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

export function finishGreenShirt(THREE,geometry,parts) {
  const p=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color;
  const green=new THREE.Color(0x879575);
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
      const tone=(c.getX(i)/base.r+c.getY(i)/base.g+c.getZ(i)/base.b)/3;
      const lift=detail?1.06:1;
      c.setXYZ(i,green.r*tone*lift,green.g*tone*lift,green.b*tone*lift);
      if(!torso)continue;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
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
