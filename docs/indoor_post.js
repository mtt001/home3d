import * as T from 'three';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Edge smoothing and lamp glow from one beauty pass. There is no screen-space
// ambient occlusion: its random samples and depth-derived normals drew streaks
// and grain on the white walls (owner 12/23). Baked floor contacts, the room
// probes and the actor contact shadows give the soft contact shading.
const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export function createPost(renderer){
  const size=new T.Vector2(),quad=new FullScreenQuad(null);
  const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  const bright=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType});
  const common={depthTest:false,depthWrite:false,toneMapped:false};
  const extract=new T.ShaderMaterial({...common,uniforms:{source:{value:hdr.texture}},
    vertexShader:vertex,fragmentShader:`
      varying vec2 vUv; uniform sampler2D source;
      void main(){
        vec3 c=texture2D(source,vUv).rgb;
        gl_FragColor=vec4(min(c,vec3(4.))*smoothstep(.82,1.85,max(c.r,max(c.g,c.b))),1.);
      }`});
  const combine=new T.ShaderMaterial({...common,toneMapped:true,
    uniforms:{tDiffuse:{value:hdr.texture},resolution:{value:new T.Vector2()},glow:{value:bright.texture},pixel:{value:new T.Vector2()}},
    vertexShader:vertex,fragmentShader:`
      ${FXAAShader.fragmentShader.split('void main()')[0]}
      uniform sampler2D glow;uniform vec2 pixel;
      void main(){
        vec4 base=FxaaPixelShader(vUv,tDiffuse,resolution,.14,1./.14);
        vec3 bloom=vec3(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          bloom+=texture2D(glow,vUv+vec2(float(i),float(j))*pixel).rgb;
        }
        gl_FragColor=vec4(base.rgb+bloom*.009,base.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  function pass(target,material){
    renderer.setRenderTarget(target);quad.material=material;quad.render(renderer);
    if(renderer.properties.get(material).currentProgram?.diagnostics?.runnable===false)
      throw Error('Inactive post shader');
  }
  function draw(scene,camera){
    renderer.getDrawingBufferSize(size);
    const w=Math.max(1,size.x),h=Math.max(1,size.y);
    hdr.setSize(w,h);
    bright.setSize(Math.ceil(w/4),Math.ceil(h/4));
    combine.uniforms.resolution.value.set(1/w,1/h);
    combine.uniforms.pixel.value.set(1.3/bright.width,1.3/bright.height);
    renderer.setRenderTarget(hdr);renderer.render(scene,camera);
    pass(bright,extract);pass(null,combine);
  }
  // Link the two pass shaders in the background, so the first draw does not wait.
  function warm(){
    const camera=new T.OrthographicCamera(-1,1,1,-1,0,1),current=renderer.getRenderTarget(),jobs=[];
    try{
      for(const [target,material] of [[bright,extract],[null,combine]]){
        quad.material=material;renderer.setRenderTarget(target);
        // compile() runs inside the call; only the wait is asynchronous.
        jobs.push(renderer.compileAsync?.(quad._mesh,camera));
      }
    }finally{renderer.setRenderTarget(current);}
    return Promise.all(jobs);
  }
  function dispose(){
    for(const resource of [hdr,bright,extract,combine,quad])resource.dispose();
  }
  return {draw,warm,dispose};
}
