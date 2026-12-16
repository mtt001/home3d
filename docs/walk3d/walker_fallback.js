// Lightweight metre-scale owner for use while the shared rig loads or fails.
export function createWalker(T) {
  const root=new T.Group(), legs=[];
  // Same palette as avatar_outfit.js: beige field shirt with darker pocket flaps, warm tan skin,
  // dark short hair greying at the temples.
  const colors={shirt:0xd9d1bf,pants:0x74797c,shoes:0x333638,
    skin:0xe3b496,hair:0x342921,eyes:0x30241e,flap:0xc4bba8,temple:0x6e655c};
  const materials=Object.fromEntries(Object.entries(colors).map(([name,color])=>
    [name,new T.MeshLambertMaterial({color})]));
  const sphere=new T.SphereGeometry(1,12,8);
  function add(parent,geometry,material,x,y,z) {
    const obj=new T.Mesh(geometry,materials[material]);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function oval(parent,material,x,y,z,a,b,c) {
    const obj=add(parent,sphere,material,x,y,z);
    obj.scale.set(a,b,c);
    return obj;
  }
  // Shirt hem covers the waist. Local -Z is forward.
  const shirt=add(root,new T.CylinderGeometry(.205,.23,.59,12),'shirt',0,1.185,0);
  shirt.scale.z=.68;
  oval(root,'shirt',0,1.46,0,.205,.09,.135);
  oval(root,'skin',0,1.53,0,.075,.10,.075);
  oval(root,'skin',0,1.665,-.012,.135,.175,.13);
  const scalp=add(root,new T.SphereGeometry(1,14,8,0,Math.PI*2,0,Math.PI*.57),
    'hair',0,1.70,.006);
  scalp.scale.set(.143,.145,.14);
  scalp.rotation.z=.16;
  const sweep=oval(root,'hair',-.042,1.775,-.083,.105,.046,.064);
  sweep.rotation.z=-.27;
  oval(root,'skin',0,1.655,-.14,.028,.044,.032);
  oval(root,'eyes',0,1.61,-.127,.032,.006,.008);
  for(const side of [-1,1]) {
    oval(root,'skin',side*.135,1.655,0,.027,.046,.026);
    oval(root,'eyes',side*.049,1.68,-.132,.018,.012,.009);
    const brow=oval(root,'hair',side*.05,1.705,-.13,.03,.008,.009);
    oval(root,'temple',side*.128,1.69,-.03,.022,.04,.05);
    oval(root,'flap',side*.085,1.36,-.142,.06,.014,.012);
    brow.rotation.z=side*.1;
    const leg=new T.Group();
    leg.position.set(side*.105,.86,0);
    root.add(leg);
    legs.push(leg);
    add(leg,new T.CylinderGeometry(.088,.065,.76,10),'pants',0,-.38,0);
    oval(leg,'shoes',0,-.80,-.052,.079,.06,.15);
    // Hands are centred on the existing leash attachment coordinates.
    oval(root,'shirt',side*.223,1.235,0,.075,.255,.085);
    oval(root,'skin',side*.26,.96,0,.05,.082,.05);
  }
  root.userData.pose=phase=>legs.forEach((leg,i)=>{
    leg.rotation.x=Math.sin(phase+i*Math.PI)*.39;
  });
  return root;
}
