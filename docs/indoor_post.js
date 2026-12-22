import * as T from 'three';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
import {SAOShader} from 'three/addons/shaders/SAOShader.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Use the beauty pass depth texture for r160 SAO. Derivatives avoid drawing
// the entire apartment again for normals. All targets are linear until output.
export function createPost(renderer){
  const size=new T.Vector2(),quad=new FullScreenQuad(null);
  const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)});
  const ao=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const bright=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType});
  const common={depthTest:false,depthWrite:false,toneMapped:false};
  const sao=new T.ShaderMaterial({...SAOShader,...common,defines:{...SAOShader.defines},
    uniforms:T.UniformsUtils.clone(SAOShader.uniforms),
    fragmentShader:SAOShader.fragmentShader.replace(
      'unpackRGBToNormal( texture2D( tNormal, screenPosition ).xyz )',
      'normalize(cross(dFdx(viewPosition),dFdy(viewPosition)))')});
  const u=sao.uniforms;
  u.tDepth.value=hdr.depthTexture;
  u.intensity.value=.065;u.bias.value=.45;
  const extract=new T.ShaderMaterial({...common,uniforms:{source:{value:hdr.texture}},
    vertexShader:SAOShader.vertexShader,fragmentShader:`
      varying vec2 vUv; uniform sampler2D source;
      void main(){
        vec3 c=texture2D(source,vUv).rgb;
        gl_FragColor=vec4(min(c,vec3(4.))*smoothstep(.82,1.85,max(c.r,max(c.g,c.b))),1.);
      }`});
  const combine=new T.ShaderMaterial({...common,toneMapped:true,
    uniforms:{tDiffuse:{value:hdr.texture},resolution:{value:new T.Vector2()},occlusion:{value:ao.texture},glow:{value:bright.texture},pixel:{value:new T.Vector2()}},
    vertexShader:SAOShader.vertexShader,fragmentShader:`
      ${FXAAShader.fragmentShader.split('void main()')[0]}
      uniform sampler2D occlusion,glow;uniform vec2 pixel;
      void main(){
        vec4 base=FxaaPixelShader(vUv,tDiffuse,resolution,.14,1./.14);
        vec3 bloom=vec3(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          bloom+=texture2D(glow,vUv+vec2(float(i),float(j))*pixel).rgb;
        }
        float shade=max(.72,texture2D(occlusion,vUv).r);
        gl_FragColor=vec4(base.rgb*shade+bloom*.009,base.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const clear=new T.Color();
  function pass(target,material){
    renderer.setRenderTarget(target);quad.material=material;quad.render(renderer);
    if(renderer.properties.get(material).currentProgram?.diagnostics?.runnable===false)
      throw Error('Inactive post shader');
  }
  function draw(scene,camera,samples){
    renderer.getDrawingBufferSize(size);
    const w=Math.max(1,size.x),h=Math.max(1,size.y);
    hdr.setSize(w,h);ao.setSize(Math.ceil(w/2),Math.ceil(h/2));
    bright.setSize(Math.ceil(w/4),Math.ceil(h/4));
    combine.uniforms.resolution.value.set(1/w,1/h);
    combine.uniforms.pixel.value.set(1.3/bright.width,1.3/bright.height);
    u.size.value.set(ao.width,ao.height);u.kernelRadius.value=ao.height*.024;
    u.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    u.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
    u.cameraNear.value=camera.near;u.cameraFar.value=camera.far;
    u.scale.value=camera.far/22;u.minResolution.value=.7/camera.far;
    if(sao.defines.NUM_SAMPLES!==samples){sao.defines.NUM_SAMPLES=samples;sao.needsUpdate=true;}
    renderer.setRenderTarget(hdr);renderer.render(scene,camera);
    const alpha=renderer.getClearAlpha();renderer.getClearColor(clear);
    try{renderer.setClearColor(0xffffff,1);pass(ao,sao);}
    finally{renderer.setClearColor(clear,alpha);}
    pass(bright,extract);pass(null,combine);
  }
  // Link the three pass shaders in the background, so the first draw does not wait.
  function warm(samples){
    sao.defines.NUM_SAMPLES=samples;
    const camera=new T.OrthographicCamera(-1,1,1,-1,0,1),current=renderer.getRenderTarget(),jobs=[];
    try{
      for(const [target,material] of [[ao,sao],[bright,extract],[null,combine]]){
        quad.material=material;renderer.setRenderTarget(target);
        // compile() runs inside the call; only the wait is asynchronous.
        jobs.push(renderer.compileAsync?.(quad._mesh,camera));
      }
    }finally{renderer.setRenderTarget(current);}
    return Promise.all(jobs);
  }
  function dispose(){
    for(const resource of [hdr,ao,bright,sao,extract,combine,quad])resource.dispose();
  }
  return {draw,warm,dispose};
}
