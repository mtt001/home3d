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
  const facing=birds.map(()=>new T.Vector3());
  const body=new T.Vector3(0,.069,0),head=new T.Vector3(0,.309,.194),bill=new T.Vector3(0,.28,.339);
  const crowns=birds.map(()=>head.clone()),beaks=birds.map(()=>bill.clone());
  water.onBeforeCompile=shader=>{
    if(!shader.vertexShader.includes('#include <begin_vertex>')||
       !shader.fragmentShader.includes('#include <opaque_fragment>'))return;
    Object.assign(shader.uniforms,{lakeWind:{value:wind},lakeWeather:{value:weather},lakeBirds:{value:birds},
      chickHeads:{value:crowns},chickBills:{value:beaks},
      lakeFacing:{value:facing},duckHead:{value:head},duckBody:{value:body},duckBill:{value:bill}});
    shader.vertexShader='varying vec3 lakePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlakePoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`varying vec3 lakePoint;
      uniform sampler2D lakeWind;
      uniform vec4 lakeWeather;
      uniform vec2 lakeBirds[4];
      uniform vec3 chickHeads[4],chickBills[4],lakeFacing[4],duckHead,duckBody,duckBill;
      // Soft silhouette of a reflected ellipsoid. Measure the nearest
      // approach of the reflected viewing ray in unit-sphere coordinates.
      float duckShape(vec3 origin,vec3 ray,vec3 center,vec3 radii){
        vec3 q=(center-origin)/radii, d=ray/radii;
        vec3 edge=q-d*max(0.,dot(q,d)/dot(d,d));
        return 1.-smoothstep(.52,1.24,dot(edge,edge));
      }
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
        float chop=sin(lakePoint.z*91.+lakePoint.x*74.+timeLake*4.)*.016+slope*.24;
        vec3 reflected=vec3(-viewDirLake.x,abs(viewDirLake.y),-viewDirLake.z);
        for(int i=0;i<4;i++){
          float radius=i==0 ? .39 : .22;
          vec2 delta=(lakePoint.xz-lakeBirds[i])/radius;
          delta+=viewDirLake.xz*(.18+slope*.46);
          tint*=.54+.46*smoothstep(.02,1.,dot(delta,delta));
          vec2 offset=lakePoint.xz-lakeBirds[i];
          float sizeDuck=i==0 ? 1. : .56;
          float dist2=dot(offset,offset)/(sizeDuck*sizeDuck);
          if(dist2<3.24){
            vec3 pose=lakeFacing[i];
            mat2 localDuck=mat2(pose.y,pose.x,-pose.x,pose.y);
            vec3 origin=vec3(localDuck*offset,-pose.z).xzy/sizeDuck;
            vec3 ray=vec3(localDuck*reflected.xz,reflected.y).xzy;
            origin.xz+=vec2(chop*.33,chop*.48);
            ray.y+=chop;
            vec3 chest=i==0 ? duckBody : vec3(0.,.069,0.);
            vec3 crown=i==0 ? duckHead : chickHeads[i];
            vec3 beak=i==0 ? duckBill : chickBills[i];
            float plumage=duckShape(origin,ray,chest,vec3(.178,.134,.309));
            vec3 throat=mix(vec3(0.,.16,.144),crown,.36);
            float collar=duckShape(origin,ray,throat,vec3(.099,.071,.095));
            float face=duckShape(origin,ray,crown,vec3(.122,.122,.127));
            float tip=duckShape(origin,ray,beak,vec3(.079,.032,.095));
            vec3 feather=i==0 ? vec3(.22,.089,.043) : vec3(.93,.48,.063);
            feather=mix(feather,vec3(.73,.55,.30),collar*.72);
            vec3 duckColor=mix(feather,i==0 ? vec3(.007,.123,.092) : vec3(.99,.69,.15),face);
            duckColor=mix(duckColor,vec3(.97,.34,.023),tip);
            float strength=(1.-smoothstep(.26,3.24,dist2))*(.69-.28*rain-.2*glint);
            tint=mix(tint,duckColor*(1.-dusk*.76),max(max(plumage,collar),max(face,tip))*strength);
          }
        }
      }
      outgoingLight=mix(outgoingLight,tint,lakeWeather.w);
      #include <opaque_fragment>`);
  };
  return (active,dt,night,rain,poses,reflection)=>{
    const f=-Math.expm1(-3*Math.min(dt,.1));
    weather.w+=(Number(active)-weather.w)*f;
    if(!active&&weather.w<.002){plane.material=original;weather.w=0;return;}
    plane.material=water;
    weather.x+=Math.min(.1,dt);
    weather.y+=(Number(night)-weather.y)*f;
    weather.z+=(Number(rain)-weather.z)*f;
    if(poses)for(let i=0;i<4;i++){
      const q=poses[i];
      birds[i].set(q.x,q.z);
      if(i&&reflection?.chicks){
        crowns[i].copy(reflection.chicks[i-1].head);
        beaks[i].copy(reflection.chicks[i-1].bill);
      }
      facing[i].set(Math.sin(q.yaw),Math.cos(q.yaw),q.bob);
    }
    if(reflection){
      body.copy(reflection.body);head.copy(reflection.head);bill.copy(reflection.bill);
    }
  };
}
