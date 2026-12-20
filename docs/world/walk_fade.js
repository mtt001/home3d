// A soft screen-door aperture along the lens-to-party segment. No duplicate
// geometry, transparent sorting, CPU raycasts or per-instance buffer uploads.
const focus={value:[0,0,0,0]};
export function followFocus(target,units=1){
  const a=focus.value;
  a[3]=target?units:0;
  if(target){a[0]=target.x;a[1]=target.y;a[2]=target.z;}
}
export function fadeObstruction(material){
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    if(!shader.vertexShader.includes('#include <project_vertex>'))return;
    shader.uniforms.walkFocus=focus;
    shader.vertexShader='varying vec3 walkView;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nwalkView=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 walkView; uniform vec4 walkFocus;\n'+shader.fragmentShader.replace('void main() {',`void main() {
      if(walkFocus.w>0.0){
        vec3 axis=(viewMatrix*vec4(walkFocus.xyz,1.)).xyz;
        float t=dot(walkView,axis)/max(.001,dot(axis,axis));
        float r=length(walkView-t*axis)/walkFocus.w;
        float fade=(1.-smoothstep(.68,1.36,r))*(1.-smoothstep(.88,1.,t));
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(noise<.82*fade)discard;
      }`);
  };
  return material;
}
