// A single low-poly umbrella draw, parented to the owner's hand position.
export const UMBRELLA_RADIUS=65;
const TEAL=0x287f7b, RIB=0x185b59, HANDLE=0x49372c;

export function createUmbrella(T,party){
  const group=new T.Group();
  const material=new T.MeshStandardMaterial({color:TEAL,roughness:.82,side:T.DoubleSide});
  const positions=[],indices=[];
  const sectors=12,steps=5;
  // Canopy is shallow domed; alternating sector radii make a subtle scalloped hem.
  for(let ring=0;ring<=steps;ring++){
    const f=ring/steps,r=UMBRELLA_RADIUS*f;
    for(let i=0;i<sectors;i++){
      const a=2*Math.PI*i/sectors;
      const scallop=ring===steps?(i%2===0?1:.965):1;
      positions.push(r*Math.cos(a)*scallop, 115-22*f*f, r*Math.sin(a)*scallop);
    }
  }
  for(let j=0;j<steps;j++)for(let i=0;i<sectors;i++){
    const a=j*sectors+i,b=j*sectors+(i+1)%sectors,c=(j+1)*sectors+i,d=(j+1)*sectors+(i+1)%sectors;
    indices.push(a,c,b,b,c,d);
  }
  // Use a single vertex-coloured mesh for the fabric, ferrule and grip.
  const colors=[],color=new T.Color();
  function paint(hex){color.setHex(hex);while(colors.length<positions.length) colors.push(color.r,color.g,color.b);}
  paint(TEAL);
  function shaft(start,end,r,hex){
    const offset=positions.length/3;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=r*Math.cos(a),z=r*Math.sin(a);
      positions.push(x,start,z,x,end,z);
      const j=offset+i*2,k=offset+((i+1)%8)*2;
      indices.push(j,j+1,k,k,j+1,k+1);
    }
    paint(hex);
  }
  shaft(-6,118,1,RIB);shaft(-9,7,1.8,HANDLE);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  material.color.set(0xffffff);material.vertexColors=true;
  group.add(new T.Mesh(geometry,material));group.visible=false;party.add(group);
  return {update(hand,enabled){
    group.visible=!!enabled;party.userData.umbrella=!!enabled;
    if(enabled)group.position.copy(hand);
  },dispose(){party.remove(group);geometry.dispose();material.dispose();}};
}
