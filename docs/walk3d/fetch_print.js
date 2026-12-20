// Four paw prints around the equator. Generate a single small, mipmapped
// albedo map so the print rolls with the shell without extra draw calls.
export function fetchPrint(T){
  const width=256,height=128,pixels=new Uint8Array(width*height*4);
  const orange=0xff5621,cream=0xffefbf,ink=0x174969,rim=0xba361a;
  function sample(i,j){
    const x=(i+45)%64-31.5,y=j-63.5,r=x*x+y*y;
    const edge=Math.abs(y);
    let c=edge>=12&&edge<=18?cream:edge>=10&&edge<=20?rim:orange;
    if(r<16*16)c=r>14*14?rim:cream;
    if(r<12*12){
      const a=Math.abs(x);
      const central=(a-2.9)**2/5.5+(y-6)**2/11;
      const outer=(a-7.7)**2/5+(y-2.4)**2/8;
      const pad=(a-2.5)**2/19+(y+4.6)**2/12;
      if(Math.min(central,outer,pad,x*x/18+(y+2)**2/14)<1)c=ink;
    }
    // Printed grip dots on the orange end panels.
    if(edge>22&&edge<44&&((i%8)-3.5)**2+((j%8)-3.5)**2<2)c=0xd53d18;
    return c;
  }
  // Supersample just one repeating panel. A stamp faces +X, +Z while
  // the ball is held. No larger texture is allocated for close views.
  for(let j=0;j<height;j++)for(let i=0;i<64;i++){
    let red=0,green=0,blue=0;
    for(let v=0;v<4;v++)for(let u=0;u<4;u++){
      const c=sample(i+(u-1.5)/4,j+(v-1.5)/4);
      red+=c>>16;green+=(c>>8)&255;blue+=c&255;
    }
    for(let n=4*(j*width+i);n<4*(j+1)*width;n+=4*64){
      pixels[n]=red>>4;pixels[n+1]=green>>4;pixels[n+2]=blue>>4;pixels[n+3]=255;
    }
  }
  const map=new T.DataTexture(pixels,width,height);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
