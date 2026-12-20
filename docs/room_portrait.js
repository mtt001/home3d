// Layer room light over the model's own skin, markings and custom roughness.
// Reconstruct world position after skinning, so moving limbs use the same
// window and lamp directions as the floor. No additional geometry or lights.
export function portraitLighting(T,gi,cx,cy){
  const seen=new WeakSet(),origin={value:new T.Vector2(cx,cy)};
  function apply(material,dog){
    if(!material?.isMeshStandardMaterial||material.metalness>.45||seen.has(material))return;
    seen.add(material);
    const previous=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+(dog?'/room-fur-v1':'/room-owner-v1');
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      if(!shader.fragmentShader.includes('#include <opaque_fragment>'))return;
      // The merged outfit carries a roughness channel per piece. Its cloth
      // is often tan as well, so colour alone would light trousers like skin.
      const skin=dog?'0.':shader.fragmentShader.includes('varying float vRough;')
        ? 'step(abs(vRough-.9),.006)*smoothstep(.04,.19,diffuseColor.r-diffuseColor.b)'
        : 'smoothstep(.04,.23,diffuseColor.r-diffuseColor.b)';
      Object.assign(shader.uniforms,{portraitOrigin:origin,portraitMap:{value:gi.map},portraitPower:gi.power});
      shader.fragmentShader='uniform vec2 portraitOrigin; uniform sampler2D portraitMap; uniform vec3 portraitPower;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(portraitPower.x+portraitPower.y>.001){
          vec3 pos=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
          vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
          vec2 plan=pos.xz+portraitOrigin;
          vec4 field=texture2D(portraitMap,plan/vec2(960.,700.));
          vec2 bounds=min(plan,vec2(960.,700.)-plan);
          float room=smoothstep(.08,.38,field.a)*smoothstep(0.,10.,min(bounds.x,bounds.y));
          float kitchen=1.-step(540.,plan.x);
          vec3 local=vec3(plan.x,pos.y,plan.y);
          vec3 windowPos=mix(vec3(783.,164.,-7.),vec3(59.,142.,582.),kitchen);
          vec3 lampPos=mix(vec3(777.,255.,190.),vec3(270.,255.,600.),kitchen);
          vec3 sky=normalize(windowPos-local),lamp=normalize(lampPos-local);
          float day=portraitPower.x*(.50+.64*field.r);
          float bulb=portraitPower.y*(.50+.72*field.g);
          float strength=clamp(day+bulb,0.,1.)*room;
          float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float wrap=max(.0,dot(n,sky)*.67+.33);
          float top=max(.0,dot(n,lamp)*.68+.32);
          float low=1.-smoothstep(2.,${dog?'19.':'36.'},pos.y);
          float skin=${skin};
          float velvet=${dog?'smoothstep(.44,.82,roughnessFactor)':'mix(.71,.89,skin)'};
          vec3 warm=vec3(1.,.64,.37),cool=vec3(.85,.94,1.);
          vec3 bounce=warm*(.14+.21*max(0.,-n.y))*(day*field.r+bulb*field.g);
          vec3 key=cool*wrap*day+warm*top*bulb;
          // A broad window behind the subject still lights grazing fibres
          // when its centre lies just beyond the normal's hemisphere.
          vec3 toEye=normalize(cameraPosition-pos);
          float back=smoothstep(.05,.9,-dot(toEye,sky));
          float upper=smoothstep(-.62,.4,n.y);
          vec3 fringe=cool*day*back*(.40+.65*upper)+warm*bulb*upper;
          vec3 rim=(key+fringe)*edge*edge*velvet;
          vec3 transmission=vec3(1.,.29,.12)*skin*.21*edge*(day+bulb);
          vec3 shade=outgoingLight*(1.-strength*(.42+.31*low));
          vec3 response=diffuseColor.rgb*(key*.51+bounce+transmission);
          outgoingLight=shade+room*(1.-.68*low)*(response+rim*(.36+.54*diffuseColor.rgb));
        }
        #include <opaque_fragment>`);
    };
    material.needsUpdate=true;
  }
  return {apply};
}
