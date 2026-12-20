// Axis-aligned exterior apertures. Use the adjacent room polygon to disambiguate
// the return windows on the bay (both lie west of the apartment centre).
function contains(points,x,z){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside;
  }
  return inside;
}
export function apertures(model){
  return model.openings.filter(o=>o.sill>0&&o.top>o.sill).map(o=>{
    const x=(o.x0+o.x1)/2,z=(o.y0+o.y1)/2,vertical=o.x0===o.x1;
    const dx=vertical?1:0,dz=1-dx;
    const rooms=model.rooms.filter(r=>contains(r.points,x+dx*12,z+dz*12));
    const sign=rooms.length?-1:1;
    return {...o,x,z,nx:dx*sign,nz:dz*sign,width:Math.hypot(o.x1-o.x0,o.y1-o.y0)};
  });
}

// Shadow proxies live only in the existing depth batch. The model's parapets
// stop at the sill. Add the lintel, centre stile and a closed ceiling.
export function blockers(M,windows){
  const boxes=[];
  for(const w of M.walls){
    boxes.push([(w.x0+w.x1)/2,w.h/2,(w.y0+w.y1)/2,
      Math.abs(w.x1-w.x0)||w.t,w.h,Math.abs(w.y1-w.y0)||w.t]);
  }
  for(const w of windows){
    const h=M.wallHeight-w.top;
    boxes.push([w.x,w.top+h/2,w.z,w.nx?w.t:w.width,h,w.nz?w.t:w.width],
      [w.x,(w.top+w.sill)/2,w.z,4,w.top-w.sill,4]);
  }
  boxes.push([435,M.wallHeight+2,310,1050,4,780]);
  return boxes;
}

// Thin slices across each light volume, aligned with the incoming rays.
// Fade the edges and limit penetration to the first intersected wall.
export function shafts(T,scene,M,windows,cx,cy){
  const root=new T.Group();
  root.name='Window light';scene.add(root);
  const geometry=new T.PlaneGeometry(1,1,1,1);
  geometry.deleteAttribute('normal');
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{ray:{value:new T.Vector3()},tint:{value:new T.Color()},strength:{value:0}},
    vertexShader:`uniform vec3 ray;varying vec2 st;
      void main(){
        st=uv;
        vec4 p=modelMatrix*vec4(position.x,0.,0.,1.);
        p.xyz-=ray*uv.y*length(modelMatrix[1].xyz);
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec2 st;uniform vec3 tint;uniform float strength;
      void main(){
        float edge=smoothstep(0.,.13,min(st.x,1.-st.x));
        gl_FragColor=vec4(tint,strength*edge*pow(1.-st.y,2.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const slices=windows.map(w=>{
    const mesh=new T.Mesh(geometry,material.clone());
    mesh.rotation.y=w.nx?Math.PI/2:0;
    mesh.position.set(w.x-cx,w.top-8,w.z-cy);
    mesh.frustumCulled=false;mesh.raycast=()=>{};root.add(mesh);
    return mesh;
  });
  const ray=new T.Vector3();
  return (enabled,sun)=>{
    root.visible=enabled;
    if(!enabled)return;
    ray.copy(sun.position).normalize();
    for(let i=0;i<windows.length;i++){
      const w=windows[i],mesh=slices[i],cos=w.nx*ray.x+w.nz*ray.z;
      mesh.visible=cos>.01&&ray.y>0&&ray.y<.75&&sun.intensity>0;
      if(!mesh.visible)continue;
      let reach=Math.min(315,(w.top-8)/ray.y);
      for(const b of M.walls){
        const v=b.x0===b.x1;
        const t=v?(w.x-b.x0)/ray.x:(w.z-b.y0)/ray.z;
        if(!(t>1&&t<reach)||w.top-8-t*ray.y>b.h)continue;
        const cross=v?w.z-t*ray.z:w.x-t*ray.x;
        if(v?(cross-b.y0)*(cross-b.y1)<=0:(cross-b.x0)*(cross-b.x1)<=0)reach=t;
      }
      mesh.scale.set(w.width,reach,1);
      const u=mesh.material.uniforms;
      u.ray.value.copy(ray);u.tint.value.copy(sun.color);
      u.strength.value=.12*sun.intensity*Math.min(1,cos*4)*Math.min(1,(.75-ray.y)*5);
    }
  };
}
