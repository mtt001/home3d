// 10 cm floor probes. R/G are unit sky and lamp responses, B is obstacle
// height, A is the room mask. Lighting changes never invalidate the layout.
const W=96,H=70,N=W*H,slot='home3d.probes.v1';
const isRoom=name=>name==='廚房'||name.startsWith('客廳');
function contains(points,x,y){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
export function layoutKey(items){
  return JSON.stringify(items.filter(f=>f.visible!==false&&f.category!=='dog')
    .map(f=>[f.x,f.y,f.w,f.d,f.h,f.elev,f.angle,f.category]));
}
export function solve(model,items){
  const data=new Uint8Array(N*4),rooms=model.rooms.filter(r=>isRoom(r.name));
  const objects=items.filter(f=>f.visible!==false&&f.category!=='dog'&&!(f.elev>90))
    .map(f=>({...f,c:Math.cos(f.angle||0),s:Math.sin(f.angle||0)}));
  const sky=new Float32Array(N),lamp=new Float32Array(N),cells=[];
  const window=model.openings.find(o=>o.style==='living_street');
  const door=model.openings.find(o=>o.name.startsWith('廚房後門'));
  for(let i=0;i<N;i++){
    const x=i%W*10+5,y=Math.floor(i/W)*10+5;
    const room=rooms.find(r=>contains(r.points,x,y));
    if(!room)continue;
    cells.push(i);data[i*4+3]=255;
    for(const f of objects){
      const u=x-f.x,v=y-f.y;
      if(Math.abs(u*f.c+v*f.s)<f.w/2&&Math.abs(v*f.c-u*f.s)<f.d/2)
        data[i*4+2]=Math.max(data[i*4+2],Math.min(255,f.h+(f.elev||0)));
    }
    const kitchen=room.name==='廚房',o=kitchen?door:window;
    const dx=x-(kitchen?270:777),dy=y-(kitchen?600:190);
    lamp[i]=.18+.5*Math.exp(-(dx*dx+dy*dy)/20500);
    if(o){
      const u=x-(o.x0+o.x1)/2,v=y-(o.y0+o.y1)/2;
      sky[i]=(kitchen?.54:.98)*Math.exp(-(u*u+v*v)/26000);
    }
  }
  // Jacobi transport between neighbouring patches. At boundaries plaster
  // returns part of the incident energy, tall furniture absorbs more.
  for(const [channel,source] of [sky,lamp].entries()){
    let a=source.slice(),b=new Float32Array(N);
    for(let pass=0;pass<12;pass++){
      for(const i of cells){
        let light=0;
        for(const j of [i-1,i+1,i-W,i+W])light+=data[j*4+3]?a[j]:.73*a[i];
        const openness=1-Math.min(.85,data[i*4+2]/210);
        b[i]=openness*(.29*source[i]+.71*light*.25);
      }
      [a,b]=[b,a];
    }
    for(const i of cells)data[i*4+channel]=Math.round(255*a[i]);
  }
  // Store clearance in the mask as well. Avoid filtering across doorway edges.
  for(const i of cells){
    let near=0,weight=0;
    for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
      const j=i+x+y*W,w=Math.max(0,4.5-Math.hypot(x,y));
      near+=w*(!data[j*4+3]?1:Math.min(1,data[j*4+2]/64));
      weight+=w;
    }
    data[i*4+3]=Math.round(255-145*near/weight);
  }
  return data;
}
export function cached(model,items,storage,key=layoutKey(items)){
  const signature=JSON.stringify([model.rooms,model.openings,key]);
  try{
    const entry=JSON.parse(storage.getItem(slot));
    if(entry?.signature===signature&&entry.bytes.length===4*N)
      return Uint8Array.from(entry.bytes);
  }catch{}
  const bytes=solve(model,items);
  try{storage.setItem(slot,JSON.stringify({signature,bytes:Array.from(bytes)}))}catch{}
  return bytes;
}
export function probes(T,model,cx,cy){
  const map=new T.DataTexture(new Uint8Array(4*N),W,H);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const power=new T.Vector3(),origin=new T.Vector2(cx,cy);
  let last,pending,changed=0,storage,elapsed=1;
  try{storage=globalThis.localStorage}catch{}
  function update(items,day,lamps,tier,dt){
    elapsed+=dt;
    if(elapsed>=.05){
      const key=layoutKey(items);
      if(pending!==key){pending=key;changed=0}else changed+=elapsed;
      elapsed=0;
      if(last!==key&&(last===undefined||changed>.18)){
        map.image.data=cached(model,items,storage,key);map.needsUpdate=true;last=key;
      }
    }
    const k=1-Math.exp(-dt*7);
    power.x+=(Math.min(1,day)*.88-power.x)*k;
    power.y+=(Math.min(1,lamps)*.68-power.y)*k;
    power.z+=((tier.samples?.85:0)-power.z)*k;
  }
  function attach(shader,floor){
    Object.assign(shader.uniforms,{probeMap:{value:map},probeOrigin:{value:origin},probePower:{value:power}});
    shader.vertexShader='varying vec3 probeWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nprobeWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 probeWorld; uniform vec2 probeOrigin; uniform sampler2D probeMap; uniform vec3 probePower;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(probePower.x+probePower.y>0.001){
        vec2 uvP=(probeWorld.xz+probeOrigin)/vec2(960.,700.);
        vec4 field=texture2D(probeMap,uvP);
        vec3 light=field.r*probePower.x*vec3(1.,.91,.81)+field.g*probePower.y*vec3(1.,.73,.45);
        float roomMask=smoothstep(.01,.39,field.a);
        float clearance=smoothstep(.35,1.,field.a);
        float daylightWeight=clamp(probePower.x+probePower.y,0.,1.);
        float baseShade=mix(.40,.88,clearance);
        outgoingLight*=mix(1.,baseShade,roomMask*daylightWeight);
        outgoingLight+=diffuseColor.rgb*light*field.a*(1.-.58*smoothstep(0.,270.,probeWorld.y));
        ${floor?`
        if(probePower.z>.005&&field.a>.5){
          vec3 ray=normalize(probeWorld-cameraPosition);
          vec2 dir=ray.xz/vec2(960.,700.);
          float block=0.;
          for(int i=1;i<=8;i++){
            float d=float(i)*10.;
            float h=texture2D(probeMap,uvP+dir*d).b*255.;
            block+=smoothstep(0.,42.,h+ray.y*d)*(1.-d/110.);
          }
          block=1.-exp(-block*.93);
          float fresnel=.22+.78*pow(1.-clamp(-ray.y,0.,1.),2.);
          float depth=(probeWorld.z+probeOrigin.y+7.)/max(.01,-ray.z);
          vec2 hit=vec2(probeWorld.x+probeOrigin.x+ray.x*depth,-ray.y*depth);
          float sky=smoothstep(-20.,20.,min(124.-abs(hit.x-783.),65.-abs(hit.y-155.)))*step(ray.z,0.);
          vec2 ceiling=probeWorld.xz+probeOrigin+ray.xz*255./max(.05,-ray.y);
          vec2 delta=(ceiling-(uvP.x>.58?vec2(777.,190.):vec2(270.,600.)))/vec2(78.,45.);
          float frame=smoothstep(0.,19.,abs(hit.x-783.))*smoothstep(0.,16.,abs(hit.y-172.));
          float oak=step(.58,uvP.x);
          vec3 varnish=mix(vec3(1.),vec3(1.,.74,.49),oak);
          float grain=clamp(diffuseColor.r*2.8,.32,1.);
          vec3 reflected=vec3(.49,.51,.53)*sky*probePower.x*(.35+.65*frame)+light*.18
            +vec3(1.,.81,.57)*probePower.y*exp(-dot(delta,delta));
          outgoingLight+=probePower.z*fresnel*((1.-block)*reflected*varnish*mix(1.,grain,oak)-.80*block*outgoingLight);
          outgoingLight*=mix(vec3(1.),vec3(1.06,1.,.86),oak*probePower.z);
        }`:''}
      }
      #include <opaque_fragment>`);
  }
  return {attach,update,power:{value:power},disable(){power.set(0,0,0)},map};
}
