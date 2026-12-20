// One seamless 2 m square. Honey-coloured cut stone, staggered joints,
// narrower edge courses and a small amount of mineral grain.
export function stonePattern(ctx){
  let seed=53;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  const palette=['#bea685','#c6af90','#c4ab8b','#bda280','#cbb494','#c6ad8c'];
  ctx.fillStyle='#88765f';ctx.fillRect(0,0,512,512);
  function stone(x,y,w,h,edge){
    ctx.fillStyle=edge?'#b9a48a':'#e0ceb1';ctx.fillRect(x+1,y+1,w-2,h-2);
    ctx.fillStyle=edge?'#89745c':'#a08a6d';ctx.fillRect(x+2,y+2,w-3,h-3);
    ctx.fillStyle=edge?['#a58f72','#a28d72','#998569'][Math.floor(rnd()*3)]:palette[Math.floor(rnd()*6)];
    ctx.fillRect(x+2,y+2,w-5,h-5);
  }
  for(let row=0;row<8;row++){
    for(let col=0;col<4+(row%2);col++){
      const x=Math.max(0,col*112-(row%2)*56);
      stone(32+x,row*64,Math.min(448-x,row%2&&col===0?56:112),64,false);
    }
  }
  for(const x of [0,480])for(let i=0;i<4;i++)stone(x,i*128,32,128,true);
  for(let i=0;i<13500;i++){
    ctx.fillStyle=i%2?'rgba(255,251,218,.18)':'rgba(79,52,37,.13)';
    ctx.fillRect(Math.floor(512*rnd()),Math.floor(512*rnd()),1+Math.floor(2*rnd()),1);
  }
}

// Use the existing footway knots and width. Shared cross sections join the
// two edges through bends without overlapping tiles or a break in the UVs.
export function pavingStrip(T,road,index,ground){
  const points=road.p.slice(Math.max(0,index-2),index+5);
  const positions=[],uv=[],indices=[],half=road.w/2;
  let distance=0;
  function normal(a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    return [-dz/len,dx/len,len];
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=normal(a,b);
    const end=i+1<points.length?normal(b,points[i+1]):n;
    const m=half/(1+n[0]*end[0]+n[1]*end[1]);
    const prev=i>1?normal(points[i-2],a):n;
    const k=half/(1+n[0]*prev[0]+n[1]*prev[1]);
    const steps=Math.ceil(n[2]/.6);
    for(let j=i===1?0:1;j<=steps;j++){
      const t=j/steps;
      const dx=(1-t)*k*(n[0]+prev[0])+t*m*(n[0]+end[0]);
      const dz=(1-t)*k*(n[1]+prev[1])+t*m*(n[1]+end[1]);
      const base=positions.length/3;
      for(const side of [-1,1]){
        const x=a[0]+(b[0]-a[0])*t+side*dx,z=a[1]+(b[1]-a[1])*t+side*dz;
        positions.push(x,ground(x,z)+.074,z);
        uv.push((side+1)/2,(distance+t*n[2])/road.w);
      }
      if(base)indices.push(base-2,base-1,base,base,base-1,base+1);
    }
    distance+=n[2];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

export function parkPaving(T,roads,meadow,ground){
  const matches=([x,z])=>Math.hypot(x-meadow.x,z-meadow.z)<.05;
  const road=roads.find(r=>r.k==='footway'&&!r.br&&r.p.some(matches));
  if(!road||!globalThis.document)return null;
  const index=road.p.findIndex(matches);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  stonePattern(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;
  const mesh=new T.Mesh(pavingStrip(T,road,index,ground),new T.MeshLambertMaterial({map,transparent:true,opacity:0,depthWrite:false}));
  mesh.renderOrder=-1; // lay the stone down before transparent contact shadows
  mesh.name='Lakeside paving';
  return mesh;
}
