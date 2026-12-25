// A soft screen-door aperture along the lens-to-party segment. No duplicate
// geometry, transparent sorting, CPU raycasts or per-instance buffer uploads.
const focus={value:[0,0,0,0]},cut={value:0};
// Section views: one outline per party member (him, then the dogs). centre is above the feet, half sizes in cm, so the
// floor under them stays.
export const PARTY_OUTLINES=[{up:120,rx:48,ry:90},{up:36,rx:45,ry:28},{up:36,rx:45,ry:28}];
const who=PARTY_OUTLINES.map(()=>({value:[0,0,0,0]})),high={value:PARTY_OUTLINES.map(o=>o.ry)},up={value:PARTY_OUTLINES.map(o=>o.up)};
// What a member stands on is drawn even in front of the section cut: this far round their feet, and this far below and
// little above (more, and a face of the stair stood up in front of their legs).
export const STEP_REACH=50,STEP_BELOW=25,STEP_ABOVE=5;
// A vertex nearer than the near plane, held just inside it, in order.
export const NEAR_BAND=.9995; // as thin as a 24-bit depth still orders (some 4000 steps)
const HOLD=`if(gl_Position.w>0.&&gl_Position.z<-${NEAR_BAND}*gl_Position.w){
            float nearer=-gl_Position.z/gl_Position.w-${NEAR_BAND};
            gl_Position.z=-(${NEAR_BAND}+${(1-NEAR_BAND)*.95}*nearer/(nearer+.2))*gl_Position.w;
          }`;
// Fade whatever stands between the lens and a member, wherever it stands; null = off. members: scene [x, floor y, z].
export function sectionFocus(members){
  for(let i=0;i<who.length;i++){
    const a=who[i].value,p=members?.[i],o=PARTY_OUTLINES[i];
    a[3]=p?o.rx:0;
    if(p){a[0]=p[0];a[1]=p[1]+o.up;a[2]=p[2];}
  }
}
// cutBefore: view depth up to which the wrapped materials are not drawn at all (0 = off), a section view.
export function followFocus(target,units=1,cutBefore=0){
  const a=focus.value;
  cut.value=target?cutBefore:0;
  if(!target)sectionFocus(null);
  a[3]=target?units:0;
  if(target){a[0]=target.x;a[1]=target.y;a[2]=target.z;}
}
// smooth: blend the aperture instead of screen-dooring it. Large plain walls close to the lens showed the discard
// noise as a fine diagonal hatch. Depth is still written; the party is opaque, so it is already drawn when a wall
// blends over it. A material someone later turns opaque again falls back to the screen door.
// clear: also give way to the section outlines. Floors and stairs (false) do not, and keep the steps under the party.
export function fadeObstruction(material,{smooth=false,clear=true}={}){
  if(smooth)material.transparent=true;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
  material.customProgramCacheKey=()=>key+(clear?'|walkfade':'|walkfade-floor');
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    if(!shader.vertexShader.includes('#include <project_vertex>'))return;
    shader.uniforms.walkFocus=focus;shader.uniforms.walkCut=cut;
    [shader.uniforms.walkA,shader.uniforms.walkB,shader.uniforms.walkC]=who;shader.uniforms.walkHigh=high;shader.uniforms.walkUp=up;
    shader.vertexShader='varying vec3 walkView;\n'+(clear?'':'uniform vec4 walkA; varying float walkNear;\n')+
      shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nwalkView=mvPosition.xyz;'+
      (clear?'':`\nwalkNear=projectionMatrix[3][2]/(projectionMatrix[2][2]-1.);
          if(walkA.w>0.){${HOLD}}`));
    shader.fragmentShader=`varying vec3 walkView; uniform vec4 walkFocus,walkA,walkB,walkC; uniform float walkCut; uniform vec3 walkHigh;
      ${clear?'':`varying float walkNear; uniform vec3 walkUp;
      bool walkUnder(vec4 member,float lift){
        if(member.w<=0.)return false;
        vec3 d=(walkView-(viewMatrix*vec4(member.x,member.y-lift,member.z,1.)).xyz)*mat3(viewMatrix);
        return length(d.xz)<${STEP_REACH}.&&d.y>-${STEP_BELOW}.&&d.y<${STEP_ABOVE}.;
      }`}
      const float SECTION_LEFT=.16; // faded, not cut: a hard outline reads as a hole
      float walkClear(vec4 member,float ry){
        if(member.w<=0.)return 1.;
        vec3 c=(viewMatrix*vec4(member.xyz,1.)).xyz;
        if(walkView.z<=c.z)return 1.; // behind the member
        return mix(SECTION_LEFT,1.,smoothstep(.9,1.35,length((walkView.xy*(c.z/walkView.z)-c.xy)/vec2(member.w,ry))));
      }
      `+shader.fragmentShader.replace('void main() {',`void main() {
      float walkKeep=${clear?'min(walkClear(walkA,walkHigh.x),min(walkClear(walkB,walkHigh.y),walkClear(walkC,walkHigh.z)))':'1.'};
      bool walkStep=${clear?'false':'walkUnder(walkA,walkUp.x)||walkUnder(walkB,walkUp.y)||walkUnder(walkC,walkUp.z)'};
      ${clear?'':'if(walkA.w>0.&&-walkView.z<walkNear&&!walkStep)discard;'}
      #ifdef OPAQUE
      if(walkKeep<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
      #endif
      if(walkFocus.w>0.0&&!walkStep){
        if(-walkView.z<walkCut)discard;
        vec3 axis=(viewMatrix*vec4(walkFocus.xyz,1.)).xyz;
        float t=dot(walkView,axis)/max(.001,dot(axis,axis));
        float r=length(walkView-t*axis)/walkFocus.w;
        float fade=(1.-smoothstep(.68,1.36,r))*(1.-smoothstep(.88,1.,t));
        #ifdef OPAQUE
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(noise<.82*fade)discard;
        #else
        walkKeep*=1.-.82*fade;
        #endif
      }`).replace('#include <opaque_fragment>','#include <opaque_fragment>\n      gl_FragColor.a*=walkKeep;');
  };
  return material;
}

// A section view cuts the building away with the near plane, which also reached into his shoulder or a dog's hips. The
// party's own shaders hold such vertices just inside the near plane, in their own order; nothing else changes.
const whole=new WeakSet();
export function keepWhole(root){
  root.traverse(o=>{
    if(!o.material)return;
    o.frustumCulled=false; // a part wholly nearer than the plane would be dropped before its shader runs
    for(const material of [o.material].flat()){
      if(whole.has(material))continue;
      whole.add(material);
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
      material.customProgramCacheKey=()=>key+'|whole';
      material.onBeforeCompile=function(shader,renderer){
        compile?.call(this,shader,renderer);
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          ${HOLD}`);
      };
      material.needsUpdate=true;
    }
  });
}

// For close passing vehicles the two dogs can be well outside the owner's
// aperture. Blend only the foreground pixels along each individual sightline.
export function passingVehicleFade(material){
  // Only the two moving scooters join the transparent pass. Keep depth
  // testing and writes so the nearer surfaces still hide their far sides.
  material.transparent=true;
  const dogs=[{value:[0,0,0,0]},{value:[0,0,0,0]}];
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    if(!shader.vertexShader.includes('#include <project_vertex>')||
       !shader.fragmentShader.includes('#include <opaque_fragment>'))return;
    Object.assign(shader.uniforms,{walkFocus:focus,walkLeft:dogs[0],walkRight:dogs[1]});
    shader.vertexShader='varying vec3 passView;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\npassView=mvPosition.xyz;');
    shader.fragmentShader=`varying vec3 passView;
      uniform vec4 walkFocus,walkLeft,walkRight;
      float sightline(vec4 target){
        vec3 ray=(viewMatrix*vec4(target.xyz,1.)).xyz;
        float t=dot(passView,ray)/max(.001,dot(ray,ray));
        float r=length(passView-ray*t)/max(.001,target.w);
        return (1.-smoothstep(.54,1.,r))*(1.-smoothstep(.92,1.,t));
      }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(walkFocus.w>0.){
          float aperture=sightline(walkFocus);
          if(walkLeft.w>0.)aperture=max(aperture,sightline(walkLeft));
          if(walkRight.w>0.)aperture=max(aperture,sightline(walkRight));
          diffuseColor.a*=1.-.91*aperture;
        }
        #include <opaque_fragment>`);
  };
  return people=>{
    for(let i=0;i<2;i++){
      const a=dogs[i].value,p=people[i];
      a[3]=p?.visible ? .67 : 0;
      if(a[3]){a[0]=p.position.x;a[1]=p.position.y+.24;a[2]=p.position.z;}
    }
  };
}
