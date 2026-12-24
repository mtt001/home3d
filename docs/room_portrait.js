// How far lamp light wraps round skin: WRAP on the edge-on parts, TURN added towards the lamp.
const WRAP='.32',TURN='.19',CALM='.26';
// Layer room light over the model's own skin, markings and custom roughness.
// Reconstruct world position after skinning, so moving limbs use the same
// window and lamp directions as the floor. No additional geometry or lights.
// hours: hour_light.js's uniforms, for the rooms the probes do not cover.
export function portraitLighting(T,gi,cx,cy,hours={hourOn:{value:0},hourNight:{value:0},hourKey:{value:new T.Vector3()}}){
  const seen=new WeakSet(),origin={value:new T.Vector2(cx,cy)};
  const source={value:new T.Vector4(0,0,0,0)},point=new T.Vector3();
  function desk(group,dt){
    const shade=group?.visible&&group.userData.lampUpdate?.diffuser;
    const v=source.value;
    if(shade){
      shade.getWorldPosition(point);
      v.set(point.x+cx,point.y,point.z+cy,v.w);
    }
    v.w+=((shade?1:0)-v.w)*(1-Math.exp(-8*dt));
  }
  function apply(material,dog){
    if(!material?.isMeshStandardMaterial||material.metalness>.45||seen.has(material))return;
    seen.add(material);
    const previous=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+(dog?'/room-fur-v3':'/room-owner-v8');
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      if(!shader.fragmentShader.includes('#include <opaque_fragment>'))return;
      // The merged outfit carries a roughness channel per piece. Its cloth
      // is often tan as well, so colour alone would light trousers like skin.
      const merged=shader.fragmentShader.includes('varying float vRough;');
      // Detailed outfits tag the scalp and lock ribbons 2 and 3. The
      // compact outfit retains the original hair roughness instead.
      // The head marks its own hair (detail.w); by roughness it was missed, and the full sheen made it
      // look wet and blue and lit every turned triangle of the coarse distant cap white.
      const portrait=material.userData.portraitShader&&shader.fragmentShader.includes('varying vec4 detail;');
      const hair=portrait?'step(detail.w,-.5)':dog?'0.':shader.fragmentShader.includes('varying vec4 vBody;')
        ? 'step(1.5,vBody.w)' : merged?'step(abs(vRough-.64),.005)':'step(abs(roughness-.64),.005)';
      // The photographed head carries its own roughness, so the outfit's
      // test never finds it. Its evening lift goes by colour.
      const face=material.userData.portraitShader?'smoothstep(.04,.2,diffuseColor.r-diffuseColor.b)':'skin';
      const skin=dog?'0.':merged
        ? 'step(abs(vRough-.9),.006)*smoothstep(.04,.19,diffuseColor.r-diffuseColor.b)'
        : 'smoothstep(.04,.23,diffuseColor.r-diffuseColor.b)';
      Object.assign(shader.uniforms,{portraitDesk:source,portraitOrigin:origin,portraitMap:{value:gi.map},portraitPower:gi.power,
        portraitOn:hours.hourOn,portraitNight:hours.hourFace??hours.hourNight,portraitKey:hours.hourKey});
      // A lamp close to one side lit half his face and left the rest brown, with
      // a ragged edge along every bump of the scan. Skin takes the same lamps
      // wrapped round it, so the far side stays at two thirds or more.
      const soft=dog?'0.':material.userData.portraitShader?(portrait?'step(-.5,detail.w)':'0.'):skin;
      shader.fragmentShader='uniform float portraitOn,portraitNight; uniform vec3 portraitKey; uniform vec4 portraitDesk; uniform vec2 portraitOrigin; uniform sampler2D portraitMap; uniform vec3 portraitPower;\n'+
        shader.fragmentShader.replace('#include <lights_fragment_end>',`
        float softSkin=portraitOn*(${soft});
        if(softSkin>0.){
          vec3 wrapped=vec3(0.);
          #if NUM_DIR_LIGHTS>0
            for(int i=0;i<NUM_DIR_LIGHTS;i++){
              getDirectionalLightInfo(directionalLights[i],directLight);
              wrapped+=directLight.color*(${WRAP}+${TURN}*dot(geometryNormal,directLight.direction));
            }
          #endif
          #if NUM_POINT_LIGHTS>0
            for(int i=0;i<NUM_POINT_LIGHTS;i++){
              getPointLightInfo(pointLights[i],geometryPosition,directLight);
              wrapped+=directLight.color*(${WRAP}+${TURN}*dot(geometryNormal,directLight.direction));
            }
          #endif
          reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,wrapped*diffuseColor.rgb*RECIPROCAL_PI,softSkin);
          reflectedLight.directSpecular*=1.-.7*softSkin;
        }
        #include <lights_fragment_end>
        // Evening lamps turned his skin orange. Where the light on him is that warm,
        // bring its colour part of the way to white, at the same brightness.
        if(softSkin>0.){
          vec3 lit=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.01));
          float calm=${CALM}*softSkin*smoothstep(1.25,2.1,lit.r/max(lit.b,.001));
          vec3 weights=vec3(.2126,.7152,.0722);
          reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,
            diffuseColor.rgb*dot(reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.01)),weights),calm);
          reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,
            diffuseColor.rgb*dot(reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.01)),weights),calm);
        }`).replace('#include <opaque_fragment>',`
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
          // Preserve the painted temple gradient even at grazing angles.
          // His face takes a third of the sheen: the whole of it drew a bright line round the jaw.
          float sheenGain=mix(${portrait?'.3':'1.'},.018+.19*smoothstep(.035,.51,diffuseColor.g),${hair});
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
          // Lamps hang above, so a bowed head turned his eyes and mouth dark
          // brown. Lamp-lit skin keeps more of its own paint and gets a soft
          // neutral fill from the viewer's side.
          float evening=${dog?'0.':face}*clamp(bulb*1.6-day,0.,1.);
          float facing=max(0.,dot(normal,normalize(vViewPosition)));
          vec3 shade=outgoingLight*(1.-strength*(.42-.28*evening+.31*low));
          vec3 response=diffuseColor.rgb*(key*.51+bounce+transmission+vec3(.84,.79,.75)*.14*evening*(.4+.6*facing)*(1.-.5*smoothstep(0.,.7,n.y)));
          outgoingLight=shade+room*(1.-.68*low)*(response+sheenGain*rim*(.36+.54*diffuseColor.rgb));
          // Three street-facing openings (centre, half-width, depth). Project to the closest point on
          // each opening, softening the direction across its width.
          vec3 pane=plan.x<338.?vec3(163.,81.,-73.5):
            (plan.x<601.?vec3(500.,60.,-7.5):vec3(783.,124.,-7.3));
          float dx=plan.x-pane.x;
          vec2 offset=vec2(dx-clamp(dx,-pane.y,pane.y),plan.y-pane.z);
          float nearPane=(1.-smoothstep(${dog?'104.':'52.'},212.,length(offset)))*smoothstep(0.,24.,offset.y);
          vec3 incident=normalize(vec3(-mix(offset.x,dx,.25),max(18.,145.-pos.y),-offset.y));
          float grazing=smoothstep(.02,.85,-dot(incident,toEye));
          float scatter=smoothstep(-.65,.46,dot(n,incident));
          float fibre=edge*edge*(.42+.58*velvet);
          outgoingLight+=vec3(1.,.92,.76)*portraitPower.x*nearPane*grazing*
            sheenGain*fibre*(.58+2.8*scatter)*(.42+.58*upper);
          // The task lamp can move with the desk outside the probe atlas.
          vec3 delta=portraitDesk.xyz-local;
          float range=length(delta);
          float pool=portraitDesk.w*portraitPower.y*(1.-smoothstep(80.,213.,range));
          float side=max(0.,dot(n,delta/max(range,.01))*.74+.26);
          // Keep the bedroom lamp from reaching through the partition.
          if(portraitDesk.x<330.)pool*=1.-smoothstep(308.,330.,plan.x);
          outgoingLight+=pool*vec3(1.,.41,.135)*side*(1.+.52*side)*sheenGain*
            (${dog?'3.1':'2.15'}*diffuseColor.rgb+.34+.88*fibre);
        }
        // At night his face keeps a little warm fill, more on the lamp's side.
        float nightFace=portraitOn*portraitNight*${dog?'0.':face.replace('skin',skin)};
        if(nightFace>0.){
          vec3 at=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
          vec3 world=normalize((vec4(normal,0.)*viewMatrix).xyz);
          vec3 toLamp=portraitKey-vec3(at.x+portraitOrigin.x,at.y,at.z+portraitOrigin.y);
          toLamp.y*=.25;
          float side=smoothstep(-.85,.85,dot(world,normalize(toLamp)));
          float up=smoothstep(.1,.75,world.y);
          outgoingLight+=diffuseColor.rgb*vec3(.92,.84,.77)*nightFace*(.06+.06*side)*(1.-.7*up);
        }
        ${portrait?`// The light that evens out his skin also faded his brows: keep them dark.
        vec2 brow=vec2((abs(detail.x)-.17)/.092,(detail.y-.208+1.1*(abs(detail.x)-.17)*(abs(detail.x)-.17))/.022);
        outgoingLight*=1.-.36*softSkin*step(.25,detail.w)*step(detail.w,1.5)*exp(-brow.x*brow.x*brow.x*brow.x-brow.y*brow.y);`:''}
        #include <opaque_fragment>`);
    };
    material.needsUpdate=true;
  }
  return {apply,desk};
}
