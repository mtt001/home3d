// Linear scene colour and perspective depth in one pass, then a small disc blur.
export function lens(T,renderer){
  if(!renderer.capabilities.isWebGL2)return null;
  const rt=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const material=new T.ShaderMaterial({
    uniforms:{photo:{value:rt.texture},depthMap:{value:rt.depthTexture},pixel:{value:new T.Vector2()},
      plane:{value:new T.Vector3()},grade:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform sampler2D photo,depthMap;
      uniform vec2 pixel;
      uniform vec3 plane;
      uniform float grade;
      void main(){
        vec3 c=texture2D(photo,v).rgb;
        if(plane.z>0.){
          float d=texture2D(depthMap,v).x;
          float z=plane.x*plane.y/mix(plane.y,plane.x,d);
          float r=smoothstep(.035,.58,abs(1.-plane.z/z));
          if(r>.01){
            for(int i=1;i<=16;i++){
              float a=float(i)*2.39996;
              c+=texture2D(photo,v+pixel*vec2(cos(a),sin(a))*sqrt(float(i))*r).rgb;
            }
            c/=17.;
          }
        }
        float l=dot(c,vec3(.2126,.7152,.0722));
        if(grade==1.) c=mix(vec3(l),c,1.12)*vec3(1.12,1.03,.88)+vec3(.024,.013,.006);
        if(grade==2.) c=mix(vec3(l),c,.92)*vec3(.93,1.09,1.07)+vec3(.006,.018,.026);
        if(grade==3.) c=mix(vec3(l),c,.79)*vec3(1.08,.92,1.04)+vec3(.04,.016,.029);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  scene.add(quad);
  return {
    draw(world,view,focus,grade){
      const {width,height}=renderer.domElement;
      rt.setSize(width,height);
      const u=material.uniforms;
      u.pixel.value.set(height/650/width,1/650);
      u.grade.value=grade;
      view.updateMatrixWorld();
      u.plane.value.set(view.near,view.far,focus?-focus.clone().applyMatrix4(view.matrixWorldInverse).z:0);
      try{
        renderer.setRenderTarget(rt);
        const gl=renderer.getContext();
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('景深暫不可用');
        renderer.render(world,view);
      }finally{renderer.setRenderTarget(null);}
      renderer.render(scene,camera);
    },
    dispose(){rt.dispose();material.dispose();quad.geometry.dispose();}
  };
}
