// A single local mask for fixed park furniture and foliage. The sun in
// walk3d sits at (-300,500,200), so a metre up casts 60 cm east and 40 cm north.
export function paintShade(ctx,trees){
  let seed=137;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  ctx.setTransform(32,0,0,32,384,0);
  ctx.fillStyle=ctx.strokeStyle='#162536';
  function oval(x,z,w,h,alpha){
    ctx.globalAlpha=alpha;
    ctx.beginPath();ctx.ellipse(x,z,w,h,0,0,2*Math.PI);ctx.fill();
  }
  function line(x,z,X,Z,width,alpha){
    ctx.globalAlpha=alpha;ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(X,Z);ctx.stroke();
  }
  for(const [x,z] of trees){
    line(x,z,x+2.16,z-1.44,.31,.73);
    oval(x,z,.33,.31,.45);
    for(let i=0;i<7;i++){
      const h=4.6+i%3*.48;
      const a=x+Math.cos(i*2.4)*1.2+h*.6,c=z+Math.sin(i*2.4)*1.2-h*.4;
      oval(a,c,1.23,1.18,.55);
      for(let j=0;j<48;j++){
        const r=.84+.56*random(),t=random()*2*Math.PI;
        oval(a+Math.cos(t)*r,c+Math.sin(t)*r,.09+random()*.19,.08+random()*.17,.34);
      }
    }
  }
  // Open small gaps in the crowns before drawing the bench slats and lamps.
  ctx.globalCompositeOperation='destination-out';
  for(let i=0;i<1850;i++)oval(random()*26-9,4+random()*11,.035+random()*.11,.025+random()*.07,.7);
  ctx.globalCompositeOperation='source-over';
  for(const side of [-1,1]){
    const x=4.8*side,z=2.8;
    for(const end of [-1,1]){
      const c=z+end*.77;
      line(x,c,x+.28,c-.18,.27,.8);
      line(x+side*.24,c,x+side*.24+.56,c-.38,.08,.88);
      oval(x,c,.32,.11,.63);
    }
    for(let i=0;i<4;i++){
      const a=x+side*(i-.5)*.134+.27;
      line(a,z-1.23,a,z+.87,.12,.83);
      const h=.59+i*.11,b=x+side*.25+h*.6;
      line(b,z-1.05-h*.4,b,z+1.05-h*.4,.06,.75);
    }
    line(x,z+1.8,x+1.95,z+.5,.125,.8);
    oval(x+1.95,z+.5,.34,.31,.88);
    oval(x,z+1.8,.19,.17,.56);
  }
}

export function gardenShade(T,meadow,ground,trees){
  if(!globalThis.document)return null;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  paintShade(ctx,trees);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;
  const geometry=new T.PlaneGeometry(32,16,64,32).rotateX(-Math.PI/2);
  const {position,uv}=geometry.attributes,light=[];
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)+4,z=position.getZ(i)+8;
    const a=meadow.x+x,c=meadow.z+z;
    const rise=Math.abs(x)<1.8 ? .082 : x< -3 ? .051 : .009;
    position.setXYZ(i,a,ground(a,c)+rise,c);
    uv.setXY(i,(x+12)/32,z/16);
    const distance=Math.hypot(Math.abs(x)-4.8,z-4.6);
    const intensity=Math.max(0,1-distance/3.35)**2;
    light.push(intensity,intensity*.62,intensity*.22);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(light,3));
  const shade=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:0}));
  // Share buffers, but only rasterize triangles reached by a lamp at night.
  const lit=new T.BufferGeometry(),faces=[],index=geometry.index.array;
  lit.setAttribute('position',position);
  lit.setAttribute('color',geometry.attributes.color);
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(light[a*3]||light[b*3]||light[c*3])faces.push(a,b,c);
  }
  lit.setIndex(faces);
  const pools=new T.Mesh(lit,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,opacity:0}));
  shade.name='Canopy and bench shadows';pools.name='Lantern pools';
  const root=new T.Group();root.add(shade,pools);root.visible=false;
  let blend=0;
  return {root,update(dt,reduced,dusk,wet){
    blend+=((reduced?0:1)-blend)*-Math.expm1(-6*dt);
    root.visible=blend>.001;
    shade.material.opacity=blend*.51*(1-dusk)*(1-.62*wet);
    shade.visible=shade.material.opacity>.001;
    pools.material.opacity=blend*dusk*.48;
    pools.visible=pools.material.opacity>.001;
  }};
}
