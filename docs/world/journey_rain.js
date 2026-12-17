// Scene positions are centimetres. Reflections use actual lamp positions in
// view space, so the highlights track the viewer without a second scene pass.
export function journeyRain(T,root,road) {
  const wet={value:0},time={value:0};
  const before=road?.onBeforeCompile,key=road?.customProgramCacheKey;
  if(road){
    road.customProgramCacheKey=()=> 'journey-wet-road-1';
    road.onBeforeCompile=function(s,...args){
      before?.call(this,s,...args);
      Object.assign(s.uniforms,{wet,walkTime:time});
      s.fragmentShader='uniform float wet,walkTime;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        #if NUM_POINT_LIGHTS > 0
        if(wet>0.0){
          vec3 eye=normalize(vViewPosition);
          vec3 n=normalize(normal + vec3(.018*sin(vViewPosition.x*.21+walkTime),.012*sin(vViewPosition.z*.3),0.0));
          vec3 sheen=vec3(.09,.13,.2)*pow(1.0-max(0.0,dot(eye,n)),3.0);
          for(int i=0;i<NUM_POINT_LIGHTS;i++){
            vec3 l=pointLights[i].position+vViewPosition;
            float shine=pow(max(dot(reflect(-normalize(l),n),eye),0.0),24.0);
            sheen+=shine*pointLights[i].color/max(1.0,dot(l,l));
          }
          outgoingLight=mix(outgoingLight,outgoingLight*.76+sheen,wet);
        }
        #endif
        #include <opaque_fragment>`);
    };
    road.needsUpdate=true;
  }
  const count=660,points=new Float32Array(count*6);
  for(let i=0;i<points.length;i+=6){
    const x=Math.random()*1600-800,z=Math.random()*1600-800,y=Math.random()*600;
    points.set([x,y,z,x+2,y-18,z],i);
  }
  const geom=new T.BufferGeometry(),attr=new T.BufferAttribute(points,3);
  geom.setAttribute('position',attr);
  const drops=new T.LineSegments(geom,new T.LineBasicMaterial({color:0xcde6ff,transparent:true,opacity:.46,depthWrite:false}));
  drops.frustumCulled=false;root.add(drops);
  return {
    update(pos,amount,dt){
      wet.value=amount;drops.visible=amount>0;
      if(!drops.visible)return;
      time.value+=dt;drops.position.set(...pos);drops.material.opacity=.46*amount;
      for(let i=1;i<points.length;i+=6){
        points[i]=(points[i]+600-770*dt)%600;
        points[i+3]=Math.max(0,points[i]-18);
      }
      attr.needsUpdate=true;
    },
    dispose(){
      if(road){road.onBeforeCompile=before;road.customProgramCacheKey=key;road.needsUpdate=true;}
      root.remove(drops);geom.dispose();drops.material.dispose();
    }
  };
}
