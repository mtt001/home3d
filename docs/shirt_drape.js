import {shirtProfile} from './shirt_r1_data.js';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const profile=t=>{
  const f=Math.max(0,Math.min(1,t))*(shirtProfile.length-1),i=Math.floor(f);
  return shirtProfile[i]+((shirtProfile[i+1]??shirtProfile[i])-shirtProfile[i])*(f-i);
};

// Shared bind-space displacement for cloth and attached panels.
export function drapePoint(x,y,z) {
  const upper=smooth(.12,.48,y)*(1-smooth(.78,.92,y));
  // Keep a shallow convex arc across the shoulder blades. Fade into
  // the lumbar cloth below and back toward the nape above.
  const back=smooth(.04,.24,-z)*smooth(.14,.46,y)*(1-smooth(.46,.78,y));
  const depth=1-.105*upper+.023*back;
  // Span the shallow channel down the middle instead of following the spine.
  const bridge=.010*(1-smooth(0,.13,Math.abs(x)))*smooth(.13,.27,-z)
    *smooth(.21,.38,y)*(1-smooth(.67,.80,y));
  // Start the drop lower on the front and rear armhole edges so a
  // forward reach can unfold the full length of those panels.
  const side=smooth(.04,.16,Math.abs(z-.035));
  const shoulder=smooth(.19,.57,Math.abs(x))*smooth(.59-.23*side,.82-.04*side,y);
  const t=(y+.86)/1.73;
  const slope=Math.max(0,profile(t)-profile(Math.min(1,t+.08)));
  return [x,y-shoulder*(.077+.018*slope),.035+(z-.035)*depth-bridge];
}

// How far the outside of the sleeve hangs clear of the arm, rings 12 to 19.
const HANG=[0,.003,.012,.032,.022,.008,.004,0];
export function drape(THREE,geometry,parts) {
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  const changed=[];
  for(const part of parts){
    const sleeve=part.name.startsWith('outfit-continuous-sleeve-');
    const panel=/^outfit-(smooth-shirt-torso|placket|breast-pocket.*|pocket-flap|collar|collar-leaf|shirt-button-.*)$/.test(part.name);
    if(!sleeve&&!panel)continue;
    const start=part.vertexStart, count=part.vertexCount;
    const centres=[];
    if(sleeve){
      for(let r=0;r<20;r++){
        let x=0,y=0,z=0;
        for(let j=0;j<18;j++){const i=start+r*18+j;x+=p.getX(i)/18;y+=p.getY(i)/18;z+=p.getZ(i)/18;}
        centres.push([x,y,z]);
      }
    }
    for(let j=0;j<count*(part.doubleSided?2:1);j++){
      const i=start+j,ring=Math.floor(j/18);
      if(sleeve && ring>=20)continue; // bare forearm
      let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(sleeve){
        const c=centres[ring];
        // Blend from the sewn edge to a slimmer upper sleeve. Keep the
        // rolled lip flat and leave its inner skin boundary untouched.
        const slim=.108*smooth(9,12,ring),base=.11*smooth(5,12,ring);
        const amount=base+slim;
        // Keep room for the deltoid above the narrower sleeve barrel.
        const lateral=base*(.07+.93*smooth(13,17,ring))+slim*smooth(12,15,ring);
        x=c[0]+(x-c[0])*(1-lateral);
        y=c[1]+(y-c[1])*(1-amount);
        z=c[2]+(z-c[2])*(1-amount);
        // Keep the width of the deltoid. Ease the outer contour into
        // the narrower sleeve below without shifting the underarm seam.
        x+=Math.sign(x)*(.011-.029*smooth(.46,.63,y))*smooth(.52,.645,Math.abs(x))*(1-smooth(12,15,ring));
        // Turn a flat band just outside the elbow. The last cloth ring
        // overlaps the bare arm rather than flaring into a bell.
        if(ring>=15){
          const radius=[.118,.116,.120,.120,.119][ring-15];
          const scale=radius/Math.max(1e-6,Math.hypot(x-c[0],y-c[1],z-c[2]));
          // Leave a turned-under return to the skin ring at the elbow.
          const offset=ring===17?.23:ring===18?.37:ring===19?.76:0;
          const next=centres[ring===18?17:18];
          x=c[0]+(x-c[0])*scale+(next[0]-c[0])*offset;
          y=c[1]+(y-c[1])*scale+(next[1]-c[1])*offset;
          z=c[2]+(z-c[2])*scale+(next[2]-c[2])*offset;
        }
        // The cloth hangs from the shoulder in one line. Following the arm it drew in again above the
        // elbow, and the shoulder stood out like a puffed sleeve.
        x+=Math.sign(x)*(HANG[ring-12]||0)*smooth(.01,.09,Math.abs(x)-Math.abs(c[0]));
      }
      const q=drapePoint(x,y,z);
      p.setXYZ(i,...q);
    }
    changed.push(part);
  }
  // Rebuild normals only for affected panels. Preserve the baked cloth
  // normal detail by applying the deformation Jacobian to the old normal.
  const eps=1e-4,normal=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),
    c=new THREE.Vector3(),d=new THREE.Vector3();
  const jac=new THREE.Matrix3(),inv=new THREE.Matrix3();
  for(const part of changed){
    for(let j=0;j<part.vertexCount*(part.doubleSided?2:1);j++){
      const i=part.vertexStart+j;
      if(part.name.startsWith('outfit-continuous-sleeve-')&&Math.floor(j/18)>=20)continue;
      // Evaluate at the displaced point, a first-order approximation.
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),q=drapePoint(x,y,z);
      a.fromArray(drapePoint(x+eps,y,z)).sub(b.fromArray(q)).divideScalar(eps);
      c.fromArray(drapePoint(x,y+eps,z)).sub(b.fromArray(q)).divideScalar(eps);
      d.fromArray(drapePoint(x,y,z+eps)).sub(b.fromArray(q)).divideScalar(eps);
      jac.set(a.x,c.x,d.x,a.y,c.y,d.y,a.z,c.z,d.z);
      inv.copy(jac).invert().transpose();
      normal.fromBufferAttribute(n,i).applyMatrix3(inv).normalize();
      n.setXYZ(i,normal.x,normal.y,normal.z);
    }
  }
  p.needsUpdate=n.needsUpdate=true;
}
