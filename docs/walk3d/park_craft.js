import {modelBuilder} from '../world/mobility_geometry.js';

// Four timber cuts in one 512 x 256 atlas. Leave a white strip for the
// vertex-coloured fittings so the lamps and benches share a single draw.
export function timber(ctx){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,512,256);
  let seed=113;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let row=0;row<4;row++){
    const y=row*56,knot=80+rnd()*345;
    ctx.fillStyle=['#b36c3c','#bc7842','#a96234','#b97240'][row];
    ctx.fillRect(0,y,512,56);
    for(let i=0;i<110;i++){
      const base=y+8+rnd()*40,start=rnd()*540-140;
      ctx.strokeStyle=i%3?'rgba(77,30,13,.19)':'rgba(255,210,141,.29)';
      ctx.lineWidth=.5+rnd()*1.1;
      ctx.beginPath();
      for(let x=start;x<start+160;x+=3){
        const bend=Math.exp(-(((x-knot)/30)**2))*(base>y+28?6:-6);
        ctx.lineTo(x,base+Math.sin(x*.035+i)*1.3+bend);
      }
      ctx.stroke();
    }
    for(let j=0;j<3;j++){
      ctx.beginPath();ctx.ellipse(knot,y+28,4+j*6,2+j*2,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.fillStyle='#e1a364';ctx.fillRect(0,y+2,512,2);
    ctx.fillStyle='#7f4226';ctx.fillRect(0,y+52,512,2);
  }
}

export function craftGeometry(T,meadow,ground){
  const b=modelBuilder(T),uv=[],iron=0x2a4244,brass=0xc49a52;
  function plank(a,c,d,e,row){
    b.quad(a,c,d,e,0xffffff);
    const v=(56*row+2)/256,w=(56*row+54)/256;
    uv.push(0,v,1,v,1,w,0,v,1,w,0,w);
  }
  // All wood faces precede the fittings in the non-indexed batch.
  for(const s of [-1,1]){
    const a=meadow.x+4.8*s,c=meadow.z+2.8,y=ground(a,c);
    for(let i=0;i<4;i++){
      const x=a+s*(i-.5)*.134,h=y+.59+i*.11,X=a+s*.218;
      const seat=(u,v)=>[x+u,y+.482,c+v],back=(u,v)=>[X,h+u,c+v];
      plank(seat(-.06,-1.05),seat(-.06,1.05),seat(.06,1.05),seat(.06,-1.05),i);
      plank(back(-.047,-1.05),back(-.047,1.05),back(.047,1.05),back(.047,-1.05),3-i);
    }
  }
  for(const s of [-1,1]){
    const a=meadow.x+4.8*s,c=meadow.z+2.8,y=ground(a,c),z=c+1.8;
    for(const end of [-1,1]){
      for(let i=0;i<4;i++){
        b.round(a+s*(i-.5)*.134,y+.484,c+end*.77,.009,.014,.006,brass,0,0,0,5);
        b.round(a+s*.208,y+.59+i*.11,c+end*.77,.015,.015,.012,brass,0,0,Math.PI/2,5);
      }
      // Frame the outside edges of the seat with a low iron armrest.
      const arm=c+end*.91;
      for(const dx of [-.12,.23])b.round(a+dx*s,y+.585,arm,.018,.023,.225,iron);
      b.box(a+.055*s,y+.706,arm,.405,.036,.063,iron);
      b.box(a+.055*s,y+.727,arm,.376,.012,.052,brass);
    }
    b.round(a,y+.07,z,.136,.18,.14,iron);
    b.round(a,y+.235,z,.085,.129,.2,iron);
    for(const [h,r] of [[.15,.139],[.34,.105],[2.94,.091],[3.41,.244],[3.61,.065]]){
      b.round(a,y+h,z,r,r,.036,brass,0,0,0,12);
    }
    b.round(a,y+3,z,.208,.08,.12,iron,0,0,0,12);
    b.round(a,y+3.05,z,.238,.238,.038,iron,0,0,0,12);
    b.round(a,y+3.4,z,.266,.266,.036,iron,0,0,0,12);
    for(let i=0;i<8;i++){
      const t=i*Math.PI/4;
      b.round(a+Math.cos(t)*.234,y+3.225,z+Math.sin(t)*.234,.013,.013,.35,iron,0,0,0,5);
    }
  }
  const g=b.finish();
  while(uv.length<2*g.attributes.position.count)uv.push(.5,.94);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return g;
}

export function parkCraft(T,meadow,ground){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  timber(ctx);
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(craftGeometry(T,meadow,ground),new T.MeshLambertMaterial({
    map,vertexColors:true,side:T.DoubleSide,transparent:true,opacity:0
  }));
  mesh.material.forceSinglePass=true;
  mesh.visible=false;mesh.name='Park timber and fittings';
  return mesh;
}
