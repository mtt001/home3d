import {modelBuilder} from '../world/mobility_geometry.js';

export function greeting(previous,gap,dt){
  const t=Math.max(0,Math.min(1,(7-gap)/4));
  return previous+(t*t*(3-2*t)-previous)*-Math.expm1(-4*Math.min(.12,dt));
}

// Local +Z faces the lane. The lead and its two anchors stay fixed as
// the dog turns its head and the neighbour raises their free hand.
export function makeNeighbour(T,route,space,floorAt){
  const p=route.sample(32),x=p.x,z=p.z+2.35;
  if(!space.safe(x,z,.42)||!space.safe(x-.83,z-.35,.4))return null;
  const root=new T.Group(),mat=new T.MeshLambertMaterial({vertexColors:true});
  root.position.set(x,floorAt(x,z),z);root.rotation.y=Math.PI;
  root.name='Lane greeting';
  function part(parent,a,h,c,build){
    const b=modelBuilder(T);build(b);
    const o=new T.Mesh(b.finish(),mat);o.position.set(a,h,c);parent.add(o);return o;
  }
  const skin=0xd6976b,jacket=0xcf5234,ink=0x273642,cream=0xffebc5,coat=0xb7612c;
  part(root,0,0,0,b=>{
    for(const s of [-1,1]){
      b.round(s*.106,.44,0,.095,.079,.75,ink);
      b.box(s*.106,.066,.048,.175,.126,.3,cream);
      b.box(s*.106,.028,.048,.18,.046,.31,ink);
    }
    b.round(0,1.1,0,.2,.24,.63,jacket);
    b.round(0,1.36,0,.18,.23,.09,cream);
    b.box(0,1.05,.219,.021,.49,.015,cream);
    b.round(.258,1.16,.036,.09,.065,.49,jacket,-.16,0,.18);
    b.round(.303,.89,.08,.062,.055,.14,skin);
    // Lead from the lowered hand to the teal collar.
    const dx=.527,dy=-.49,dz=.37;
    b.round(.303+dx/2,.89+dy/2,.08+dz/2,.012,.012,Math.hypot(dx,dy,dz),ink,
      Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz)));
  });
  const face=part(root,0,1.55,0,b=>{
    b.round(0,0,0,.145,.117,.265,skin);
    b.round(0,.13,0,.135,.158,.107,ink);
    b.round(0,.16,0,.133,.165,.09,0x218c84);
    b.box(0,.113,.143,.258,.028,.16,0x218c84);
    for(const s of [-1,1])b.box(.053*s,.02,.127,.023,.029,.019,ink);
    b.box(0,-.048,.126,.06,.012,.013,ink);
  });
  const arm=part(root,-.202,1.32,0,b=>{
    b.round(0,-.2,0,.085,.065,.46,jacket);
    b.round(0,-.48,0,.064,.059,.155,skin);
    b.round(.055,-.45,.015,.025,.024,.09,skin,0,0,.55);
  });
  const pup=part(root,.83,floorAt(x-.83,z-.35)-root.position.y,.35,b=>{
    b.box(0,.285,0,.257,.24,.51,coat);
    b.box(0,.255,.204,.23,.225,.112,cream);
    b.box(0,.391,.147,.26,.056,.166,0x168887);
    for(const s of [-1,1])for(const f of [-1,1]){
      b.box(s*.086,.138,f*.164,.08,.208,.082,coat);
      b.box(s*.086,.044,f*.164+.016,.093,.088,.126,cream);
    }
  });
  const muzzle=part(pup,0,.482,.197,b=>{
    b.box(0,0,0,.287,.219,.21,coat);
    b.box(0,-.058,.123,.174,.112,.108,cream);
    b.box(0,-.028,.183,.07,.052,.034,ink);
    for(const s of [-1,1]){
      b.round(s*.105,.146,0,.008,.073,.147,coat,0,0,-s*.2,4);
      b.box(s*.072,.017,.11,.031,.032,.018,ink);
    }
  });
  const tail=part(pup,0,.343,-.21,b=>{
    b.round(0,.082,-.072,.047,.041,.22,coat,-.72);
    b.round(0,.176,-.152,.036,.049,.086,cream,-.72);
  });
  let attention=0,time=0,wag=0;
  const target={x:x-.83,z:z-.35};
  return {root,update(owner,dt){
    const gap=Math.hypot(owner.x-x,owner.z-z);
    root.visible=gap<65;
    attention=greeting(attention,gap,dt);
    if(!root.visible)return null;
    time+=dt;
    const angle=Math.atan2(x-owner.x,z-owner.z);
    face.rotation.y=attention*Math.max(-1,Math.min(1,angle));
    arm.rotation.z=-.23-attention*(2.14+.26*Math.sin(7*time));
    muzzle.rotation.y=face.rotation.y*.92;
    muzzle.rotation.z=attention*.19*Math.sin(time*3);
    wag+=dt*(4+8*attention);
    tail.rotation.z=(.09+.86*attention)*Math.sin(wag);
    return gap<4.6?target:null;
  }};
}
