// Each face is one half of a herringbone repeat. Mirroring the adjacent
// face closes the seam on the six-sided tube without duplicating vertices.
function braidMap(T,sara,reflective=false){
  const pixels=new Uint8Array(32*128*4);
  const base=sara?[182,199,65]:[25,62,100];
  const thread=sara?[244,255,178]:[136,221,222];
  for(let j=0;j<128;j++)for(let i=0;i<32;i++){
    const row=j+i*.58,phase=row*Math.PI/16;
    const light=.94+.18*Math.sin(phase)+.06*Math.cos(phase*6);
    const stitch=(row%128<5||row%128>124)&&i>2&&i<29;
    const tracer=i>=13&&i<19&&j%32<21;
    const n=(j*32+i)*4;
    for(let k=0;k<3;k++)pixels[n+k]=stitch?thread[k]:tracer?Math.round((thread[k]+base[k])/2):Math.min(255,base[k]*light);
    if(reflective)pixels[n]=pixels[n+1]=pixels[n+2]=stitch?255:tracer?180:0;
    pixels[n+3]=255;
  }
  const map=new T.DataTexture(pixels,32,128);
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function leashWeave(T,leashes){
  // The two leads share one mask for the bright stitches. The darker
  // strands remain lit solely by the scene, even in the rain.
  const stitching=braidMap(T,false,true);
  const leads=leashes.map((mesh,index)=>{
    const {geometry,material:plain}=mesh,{ringCount,sides}=geometry.userData;
    const uv=new T.BufferAttribute(new Float32Array(ringCount*sides*2),2).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('uv',uv);
    const woven=new T.MeshStandardMaterial({
      map:braidMap(T,index===1),roughness:.85,emissiveMap:stitching,
      emissive:index?0xeeff93:0x74ebed,emissiveIntensity:0
    });
    return {mesh,plain,woven,uv,ringCount,sides};
  });
  const last=new T.Vector3(),point=new T.Vector3();
  return (detailed,dusk=0)=>{
    for(const {mesh,plain,woven,uv,ringCount,sides} of leads){
      woven.emissiveIntensity=.95*dusk;
      mesh.material=detailed?woven:plain;
      if(!detailed||!mesh.visible)continue;
      const pos=mesh.geometry.attributes.position;
      // Measure the deformed centreline back from the snap. The repeat
      // stays 52 mm long as the lead sags or pays out across the lawn.
      let distance=0;
      for(let r=ringCount-1;r>=0;r--){
        const n=r*sides,opposite=n+sides/2;
        point.set((pos.getX(n)+pos.getX(opposite))*.5,
          (pos.getY(n)+pos.getY(opposite))*.5,(pos.getZ(n)+pos.getZ(opposite))*.5);
        if(r<ringCount-1)distance+=point.distanceTo(last);
        last.copy(point);
        for(let s=0;s<sides;s++)uv.setXY(n+s,s%2,distance/.052);
      }
      uv.needsUpdate=true;
    }
  };
}
