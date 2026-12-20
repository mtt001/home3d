// One static vertex-colour batch. Concentrate detail within the fetch camera's reach.
export function meadowGeometry(T,x,z,ground,space){
  let seed=19;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const points=[],colors=[],tint=new T.Color();
  function triangle(a,b,c,color){
    points.push(...a,...b,...c);
    tint.setHex(color);
    for(let i=0;i<3;i++)colors.push(tint.r,tint.g,tint.b);
  }
  const greens=[0x6c993d,0x80ab46,0x97b951,0xb2c864];
  for(let i=0;i<2450;i++){
    const near=i<1800;
    const u=(random()-.5)*(near?9:20),v=near?random()*6-1:random()*17-6;
    const a=x+u,c=z+v;
    // Keep both footways clear. The lakeside path curves west after the lawn.
    if(Math.abs(u)<1.55||u< -5||!space.safe(a,c,.15))continue;
    const y=ground(a,c),height=.022+random()*.042;
    for(let j=0;j<5;j++){
      const theta=j*2.4+random(),dx=Math.cos(theta),dz=Math.sin(theta);
      const X=a+.024*dx,Z=c+.024*dz,h=height*(.65+random()*.55);
      triangle([X-.008*dz,y-.004,Z+.008*dx],[X+.008*dz,y-.004,Z-.008*dx],
        [X+h*.55*dx,y+h,Z+h*.55*dz],greens[(i+j)%4]);
    }
    // Leave the full chase corridor low, including the ball's last roll.
    if(i%12||Math.abs(Math.abs(u)-.68-.722*(v-.67))<.51)continue;
    const top=y+.078+random()*.045;
    triangle([a-.006,y-.004,c],[a+.006,y-.004,c],[a,top,c+.012],0x548235);
    const center=[a,top,c+.012];
    const rim=(angle,rise,r)=>[a+Math.cos(angle)*r,top+rise,c+.012+Math.sin(angle)*r];
    for(let j=0;j<7;j++){
      const t=j*2*Math.PI/7;
      triangle(center,rim(t-.4,.01,.035),rim(t+.4,.01,.035),i%36?0xfff5db:0xffce49);
      triangle([a,top+.012,c+.012],rim(t-.45,.004,.013),rim(t+.45,.004,.013),0xe58a19);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}
