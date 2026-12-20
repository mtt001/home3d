// A small, periodic slope field. The two drifting samples below share the
// same mip chain so ripples soften in the distance without a reflection pass.
export function windMap(T){
  const n=128,bytes=new Uint8Array(n*n*4);
  let seed=109;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  // Integer harmonics wrap at the tile edge. Reuse one period instead
  // of evaluating trigonometry per pixel while the walk is loading.
  const period=Float32Array.from({length:n},(_,i)=>Math.sin(i*Math.PI*2/n));
  const waves=Array.from({length:22},()=>[1+Math.floor(random()*10),Math.floor(random()*9)-4,Math.floor(random()*n)]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let h=0;
    for(const w of waves)h+=period[(w[0]*x+w[1]*y+w[2])&(n-1)];
    const k=(y*n+x)*4;
    bytes[k]=Math.max(0,Math.min(255,128+17*h));
    bytes[k+1]=random()*255;bytes[k+2]=0;bytes[k+3]=255;
  }
  const map=new T.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function lakeSurface(T,plane){
  if(!plane?.material?.isMeshPhongMaterial)return null;
  const original=plane.material,water=original.clone();
  const weather=new T.Vector4(0,0,0,0),birds=Array.from({length:4},()=>new T.Vector2());
  const wind=windMap(T);
  water.onBeforeCompile=shader=>{
    if(!shader.vertexShader.includes('#include <begin_vertex>')||
       !shader.fragmentShader.includes('#include <opaque_fragment>'))return;
    Object.assign(shader.uniforms,{lakeWind:{value:wind},lakeWeather:{value:weather},lakeBirds:{value:birds}});
    shader.vertexShader='varying vec3 lakePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlakePoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`varying vec3 lakePoint;
      uniform sampler2D lakeWind;
      uniform vec4 lakeWeather;
      uniform vec2 lakeBirds[4];
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=lakePoint.xz+vec2(49.,766.);
      vec3 viewDirLake=normalize(cameraPosition-lakePoint);
      float timeLake=lakeWeather.x, dusk=lakeWeather.y, rain=lakeWeather.z;
      vec2 a=texture2D(lakeWind,p*vec2(.44,.16)-timeLake*vec2(.042,.009)).rg;
      vec2 b=texture2D(lakeWind,p*vec2(.83,.31)+timeLake*vec2(.051,-.013)).rg;
      float slope=(a.r-.5)*.72+(b.r-.5)*.42+rain*(a.g-.5)*.23;
      float sky=pow(clamp(1.-abs(viewDirLake.y)+slope*.42,0.,1.),3.);
      vec3 deep=mix(vec3(.014,.194,.183),vec3(.008,.038,.063),dusk);
      vec3 pale=mix(vec3(.40,.70,.78),vec3(.07,.15,.26),dusk);
      vec3 tint=mix(deep,pale,sky*.81);
      tint=mix(tint,tint.bgr*.71,rain*.29);
      float glint=smoothstep(.21,.39,slope)*(.38-.23*rain);
      tint+=vec3(.79,.93,1.)*glint*(1.-.66*dusk);
      if(dot(p,p)<90.){
        for(int i=0;i<4;i++){
          float radius=i==0 ? .39 : .22;
          vec2 delta=(lakePoint.xz-lakeBirds[i])/radius;
          delta+=viewDirLake.xz*(.18+slope*.46);
          tint*=.54+.46*smoothstep(.02,1.,dot(delta,delta));
        }
      }
      outgoingLight=mix(outgoingLight,tint,lakeWeather.w);
      #include <opaque_fragment>`);
  };
  return (active,dt,night,rain,poses)=>{
    const f=-Math.expm1(-3*Math.min(dt,.1));
    weather.w+=(Number(active)-weather.w)*f;
    if(!active&&weather.w<.002){plane.material=original;weather.w=0;return;}
    plane.material=water;
    weather.x+=Math.min(.1,dt);
    weather.y+=(Number(night)-weather.y)*f;
    weather.z+=(Number(rain)-weather.z)*f;
    if(poses)for(let i=0;i<4;i++)birds[i].set(poses[i].x,poses[i].z);
  };
}
