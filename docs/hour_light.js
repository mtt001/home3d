// What the hour looks like indoors (living room, dining end and kitchen): a soft
// patch of light from the real openings, the day's colour on walls and floor,
// warm lamp pools with darker corners at night, and a blurred sheen on the floor.
// It is all in the materials the room already has: no light, pass or draw call is
// added, and a new hour only changes uniforms.

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ramp=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const RAD=Math.PI/180;

// The 光線 button has no clock, so each of its presets stands for one.
export const PRESETS={
  morning:{elevation:10,azimuth:118},
  day:{elevation:42,azimuth:180},
  dusk:{elevation:1,azimuth:242},
  night:{elevation:-35,azimuth:300},
};
const presetSkies=Object.create(null);
export const skyOf=period=>{
  const p=PRESETS[period];
  if(!p)return null;
  if(presetSkies[period])return presetSkies[period];
  const a=p.azimuth*RAD,h=p.elevation*RAD;
  return presetSkies[period]={...p,vector:[Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)]};
};

const COOL=[.88,.97,1.11],NOON=[1.03,1,.95],AMBER=[1.34,.83,.42],GREY=[.92,.96,1.04];
const veil={rain:.14,overcast:.22,cloudy:.6};

// Linear light from the sky. The low sun lights the horizon before the
// shorter wavelengths dominate. Fade back to the established day/night
// values outside the twilight interval.
export function twilightSky(elevation,clear,out,azimuth=242){
  const amount=ramp(-18,-12,elevation)*(1-ramp(4,10,elevation));
  const pm=ramp(170,215,azimuth),warm=ramp(-6,4,elevation),weather=clamp(clear);
  out[0]=mix(.19,mix(.10,mix(.34,.72,pm),warm),weather);
  out[1]=mix(.23,mix(.24,mix(.46,.38,pm),warm),weather);
  out[2]=mix(.29,mix(.52,mix(.65,.18,pm),warm),weather);
  return amount;
}

export function etchedSky(h,out,azimuth=242){
  const night=ramp(-18,-8,h),warm=ramp(-8,4,h),day=ramp(4,12,h);
  const pm=ramp(170,215,azimuth);
  out[0]=mix(mix(mix(.035,.12,night),.72,warm),mix(.80,.85,pm),day);
  out[1]=mix(mix(mix(.05,.22,night),.43,warm),mix(.90,.88,pm),day);
  out[2]=mix(mix(mix(.075,.38,night),.25,warm),mix(.98,.9,pm),day);
  const dawn=(1-ramp(170,215,azimuth))*warm*(1-day);
  out[0]=mix(out[0],.50,dawn);out[1]=mix(out[1],.73,dawn);out[2]=mix(out[2],.98,dawn);
}

// sky: {elevation, azimuth, vector (x east, y up, z south), sky, wet}. curtain:
// 1 open, 0 drawn. overcast: 0..1 from the real weather outside.
export function hourState(sky,{curtain=1,overcast=0}={},out={colour:[1,1,1],living:[0,.7,-.7],kitchen:[-.7,.7,0]}){
  const {elevation,azimuth,vector}=sky;
  const low=1-ramp(9,34,elevation),pm=ramp(170,215,azimuth);
  const clear=Math.min(sky.wet?veil.rain:veil[sky.sky]??1,1-.75*clamp(overcast));
  out.clear=clear;
  const dayness=ramp(-7,2,elevation);
  for(let i=0;i<3;i++){
    const hue=mix(NOON[i],mix(COOL[i],AMBER[i],pm),low);
    out.colour[i]=mix(GREY[i],hue,.25+.75*clear);
  }
  out.cast=dayness*(.45+.55*clear);
  out.night=1-ramp(-8,0,elevation);
  // How much twilight is left: rooms and panes sink into night over an evening.
  out.dusk=ramp(-18,-3,elevation);
  // The sky is brighter on the sun's side, so the patch leans away from it.
  const flat=Math.hypot(vector[0],vector[2])||1;
  const east=clamp(vector[0]/flat,-1,1),south=clamp(vector[2]/flat,-1,1);
  const rise=Math.tan(clamp(elevation*.45+24,27,38)*RAD);
  // Real sun through an opening: north for the living window, west for the door.
  const sunNorth=ramp(.12,.35,-vector[2])*ramp(1,5,elevation)*clear;
  const sunWest=ramp(.12,.45,-vector[0])*ramp(-6,4,elevation)*clear;
  aim(out.living,east*.5,rise,-1,vector,sunNorth);
  aim(out.kitchen,-1,rise,south*.55,vector,sunWest*ramp(3,8,elevation));
  // Drawn cloth leaves only a faint even glow by the living window.
  const cloth=mix(.12,1,clamp(curtain));
  out.gainLiving=dayness*clear*cloth*(1+.55*sunNorth);
  out.gainKitchen=dayness*clear*mix(.6,1.7,sunWest);
  return out;
}
function aim(out,x,y,z,sun,k){
  const n=Math.hypot(x,y,z),m=Math.hypot(...sun)||1;
  out[0]=mix(x/n,sun[0]/m,k);out[1]=mix(y/n,sun[1]/m,k);out[2]=mix(z/n,sun[2]/m,k);
  const l=Math.hypot(out[0],out[1],out[2])||1;
  out[0]/=l;out[1]/=l;out[2]/=l;
}

const pars=`
uniform float hourOn,hourNight,hourCast,hourDusk,hourTwilight,hourSoft,hourDiffuse,hourSun;
uniform vec3 hourColour,hourRayL,hourRayK,hourSky;
uniform vec2 hourGain,hourPlane;
uniform vec4 hourWin,hourDoor,hourLampA,hourLampB,hourLampC;
float hourRect(vec2 at,vec4 r,float blur){
  return smoothstep(-blur,blur,min(at.x-r.x,r.y-at.x))*smoothstep(-blur,blur,min(at.y-r.z,r.w-at.y));
}
// xyz of a lamp: plan x, height, plan y; w: how bright it is now.
float hourPool(vec3 p,vec4 lamp){
  vec3 d=p-lamp.xyz;d.y*=.3;
  return lamp.w*exp(-dot(d,d)/15000.);
}
float hourGlint(vec3 p,vec3 r,vec4 lamp){
  vec3 d=lamp.xyz-p;
  vec3 miss=d-r*max(0.,dot(d,r));
  return lamp.w*exp(-dot(miss,miss)/2300.);
}
`;
const body=floor=>`
if(hourOn>0.){
  vec3 p=vec3(probeWorld.x+probeOrigin.x,probeWorld.y,probeWorld.z+probeOrigin.y);
  // The living and dining end, then the kitchen; a wall's far face is outside.
  float liv=step(604.,p.x)*step(p.x,949.)*step(-11.,p.z)*step(p.z,687.);
  float kit=step(63.,p.x)*step(p.x,475.)*step(524.,p.z)*step(p.z,687.);
  if(liv+kit>0.){
    vec3 before=outgoingLight;
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    float spill=0.;
    // By day the light comes from the opening: brighter by it, softer deep in the room.
    float deep=liv>0.?max(0.,p.z-hourPlane.x):max(0.,p.x-hourPlane.y);
    outgoingLight*=1.+hourCast*(.09-.25*smoothstep(30.,liv>0.?560.:380.,deep));
    if(liv>0.&&hourRayL.z<-.1){
      float t=max(0.,p.z-hourPlane.x)/-hourRayL.z;
      vec3 h=p+hourRayL*t;
      float blur=6.+.13*t+hourSoft;
      float bars=(1.-.5*(1.-smoothstep(1.,blur+5.,abs(h.x-.5*(hourWin.x+hourWin.y)))))
        *(1.-.4*(1.-smoothstep(1.,blur+5.,abs(h.y-mix(hourWin.z,hourWin.w,.667)))));
      spill=hourSun*hourGain.x*hourRect(h.xy,hourWin,blur)*bars*smoothstep(0.,.45,dot(n,hourRayL))*exp(-t/520.);
    }else if(kit>0.&&hourRayK.x<-.1){
      float t=max(0.,p.x-hourPlane.y)/-hourRayK.x;
      vec3 h=p+hourRayK*t;
      float blur=6.+.11*t;
      spill=hourGain.y*hourRect(h.zy,hourDoor,blur)*smoothstep(0.,.45,dot(n,hourRayK))*exp(-t/420.);
    }
    // The hour's colour over the whole room, then the spill itself.
    // Blue over red timber turns magenta, so a cool hour tints the floor less.
    float warm=step(1.,hourColour.r);
    // A cool hour is only a touch cool on plaster too: clean white, not blue.
    outgoingLight*=mix(vec3(1.),hourColour,.75*hourCast*mix(${floor?'.3':'.2'},1.,warm));
    outgoingLight*=1.-${floor?'.10':'.07'}*hourCast*(1.-min(1.,spill*2.));
    // The morning's patch on the red floor leans to yellow, or it reads pink.
    vec3 patchHue=${floor?'mix(vec3(1.03,1.,.82),hourColour,warm)':'hourColour'};
    outgoingLight*=mix(vec3(1.),patchHue,min(1.,spill))*(1.+spill*${floor?'1.8':'.65'});
    vec3 beam=patchHue*patchHue;
    outgoingLight+=beam*spill*${floor?'.11':'.04'};
    ${floor?'':`// Plaster falls off towards the floor and into the corner above it.
    outgoingLight*=mix(.84,1.,smoothstep(0.,95.,p.y));`}
    // Night: warm round the lamps, dim and cooler away from them.
    float pool=min(1.,hourPool(p,hourLampA)+hourPool(p,hourLampB)+hourPool(p,hourLampC));
    // Away from the lamps a warm dim, not grey; at dusk the sky still lifts it.
    vec3 dim=mix(vec3(.45,.38,.32),vec3(.64,.52,.45),hourDusk);
    outgoingLight*=mix(vec3(1.),mix(dim,vec3(1.42,1.13,.78),pool),hourNight);
    outgoingLight+=diffuseColor.rgb*vec3(1.,.62,.30)*pool*hourNight*${floor?'.55':'.16'};
    float pane=liv>0.?length(vec2(p.x-.5*(hourWin.x+hourWin.y),p.z-hourPlane.x)):length(vec2(p.x-hourPlane.y,p.z-.5*(hourDoor.x+hourDoor.y)));
    outgoingLight+=diffuseColor.rgb*vec3(.006,.012,.028)*hourNight*exp(-pane*pane/20000.);
    // Dusk: the last low, warm light still reaches in from the opening.
    if(hourTwilight>0.){
      vec3 duskHue=mix(vec3(.20,.085,.025),hourSky*.42,hourTwilight);
      outgoingLight+=diffuseColor.rgb*duskHue*hourDusk*hourNight*mix(1.,hourDiffuse,hourTwilight)
        *exp(-pane/mix(260.,420.,hourTwilight))*(1.-.7*smoothstep(30.,230.,p.y));
      // Diffuse sky still reaches the room through cloth and cloud.
      outgoingLight+=diffuseColor.rgb*hourSky*.12*hourTwilight*(1.-hourNight)*hourDiffuse
        *exp(-pane/420.)*(1.-.7*smoothstep(30.,230.,p.y));
    }
    ${floor?`// A soft, rough reflection of the opening and of the lamps, not a mirror.
    vec3 r=reflect(normalize(probeWorld-cameraPosition),vec3(0.,1.,0.));
    if(r.y>0.){
      float grazing=.10+.90*pow(1.-clamp(r.y,0.,1.),3.);
      float window=0.;
      if(liv>0.&&r.z<-.05){
        float t=max(0.,p.z-hourPlane.x)/-r.z;
        window=hourGain.x*hourRect((p+r*t).xy,hourWin,16.+.22*t)*exp(-t/600.);
      }else if(kit>0.&&r.x<-.05){
        float t=max(0.,p.x-hourPlane.y)/-r.x;
        window=hourGain.y*hourRect((p+r*t).zy,hourDoor,16.+.22*t)*exp(-t/600.);
      }
      float glint=hourGlint(p,r,hourLampA)+hourGlint(p,r,hourLampB)+hourGlint(p,r,hourLampC);
      outgoingLight+=grazing*(patchHue*window*.34+vec3(1.,.74,.44)*glint*hourNight*.3);
    }`:''}
    outgoingLight=mix(before,outgoingLight,hourOn);
  }
}
`;

export function createHourLight(T,M,cx,cy,windows){
  const living=windows.find(w=>w.style==='living_street');
  const door=M.openings.find(o=>o.name.startsWith('廚房後門'));
  const centre=name=>{
    const points=M.rooms.find(r=>r.name.startsWith(name)).points;
    return [0,1].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length);
  };
  // Where the three lamps hang (room_lamps.js).
  const lamps=[['living',centre('客廳'),.72],['dining',centre('餐廳'),.72],['kitchen',[285,560],.9]];
  const u={
    hourOn:{value:0},hourNight:{value:0},hourFace:{value:0},hourCast:{value:0},hourDusk:{value:0},
    hourTwilight:{value:0},hourSky:{value:new T.Vector3()},hourSoft:{value:0},hourDiffuse:{value:1},hourSun:{value:1},
    hourColour:{value:new T.Vector3(1,1,1)},
    hourRayL:{value:new T.Vector3(0,.7,-.7)},hourRayK:{value:new T.Vector3(-.7,.7,0)},
    hourGain:{value:new T.Vector2()},
    hourPlane:{value:new T.Vector2(living?.y0??0,Math.max(door?.x0??0,67))},
    hourWin:{value:new T.Vector4(living?.x0??0,living?.x1??0,living?.sill??0,living?.top??0)},
    hourDoor:{value:new T.Vector4(Math.min(door?.y0??0,door?.y1??0),Math.max(door?.y0??0,door?.y1??0),0,door?.top??0)},
    hourKey:{value:new T.Vector3()},
    hourLampA:{value:new T.Vector4()},hourLampB:{value:new T.Vector4()},hourLampC:{value:new T.Vector4()},
  };
  const spots=[u.hourLampA,u.hourLampB,u.hourLampC];
  lamps.forEach(([,[x,y],h],i)=>spots[i].value.set(x,M.wallHeight*h,y,0));
  // Window panes: the light the glass itself gives to the picture.
  const pane={value:new T.Vector3()},paneShare={value:1},paneTwilight={value:0};
  const linear=n=>((n/255+.055)/1.055)**2.4;
  const oldFrost={r:linear(66),g:linear(72),b:linear(70)};
  const frost={value:new T.Vector3(oldFrost.r/.85,oldFrost.g/.85,oldFrost.b/.85)},frostDay={value:1},frostRGB=[0,0,0];
  const frostShare={value:0};
  const skyRGB=[0,0,0];
  const state={colour:[1,1,1],living:[0,.7,-.7],kitchen:[-.7,.7,0],dusk:0};
  const changing=[u.hourTwilight,u.hourSoft,u.hourDiffuse,u.hourSun,u.hourColour,u.hourSky,
    u.hourRayL,u.hourRayK,u.hourGain,u.hourCast,u.hourNight,u.hourDusk];
  const components=['x','y','z'],previous=new Float64Array(changing.length*3),goals=new Float64Array(changing.length*3);
  function readValues(out){
    for(let i=0;i<changing.length;i++){
      const v=changing[i].value;
      if(typeof v==='number')out[3*i]=v;
      else for(let j=0;j<3;j++)out[3*i+j]=v[components[j]]??0;
    }
  }
  function blendValues(from,to,k){
    for(let i=0;i<changing.length;i++){
      const u=changing[i],v=u.value,n=3*i;
      if(typeof v==='number')u.value=mix(from[n],to[n],k);
      else for(let j=0;j<3;j++)if(components[j] in v)v[components[j]]=mix(from[n+j],to[n+j],k);
    }
  }
  // What the uniforms were last worked out from; compared as values, every frame.
  let sun=null,on=false,stale=true,was,drawn,cover,lastSky,initialized=false;
  const hear=event=>{sun=event.detail;stale=true;};
  globalThis.addEventListener?.('home3d:solar',hear);

  // After gi.attach, which declares probeWorld and probeOrigin.
  function attach(shader,floor){
    Object.assign(shader.uniforms,u);
    shader.fragmentShader=pars+shader.fragmentShader.replace('#include <opaque_fragment>',body(floor)+'#include <opaque_fragment>');
  }
  // active: indoors; glow: the day's brightness on the glass; level(id): lamp 0..1.
  function update({active,period,curtain=1,overcast=0,glow=0,power=0,level,sky:provided,dt}){
    const sky=provided??sun??skyOf(period);
    on=!!(active&&sky);
    u.hourOn.value=on?1:0;
    if(!on){
      initialized=false;paneTwilight.value=0;pane.value.set(.5*glow,.74*glow,glow);
      frost.value.set(oldFrost.r/.85,oldFrost.g/.85,oldFrost.b/.85);
      frostDay.value=1;frostShare.value=0;
      u.hourNight.value=u.hourFace.value=0;
      return;
    }
    frostShare.value=1;
    const ease=initialized&&dt!=null?1-Math.exp(-Math.max(0,dt)*4):1;
    if(stale||sky!==lastSky||period!==was||curtain!==drawn||overcast!==cover){
      readValues(previous);
      stale=false;was=period;drawn=curtain;cover=overcast;lastSky=sky;
      hourState(sky,{curtain,overcast},state);
      state.twilight=twilightSky(sky.elevation,state.clear,skyRGB,sky.azimuth);
      u.hourTwilight.value=state.twilight;
      u.hourSky.value.set(...skyRGB);
      u.hourSoft.value=u.hourTwilight.value*(1-clamp(curtain)*state.clear)*45;
      u.hourDiffuse.value=mix(.12,1,clamp(curtain))*(.25+.75*state.clear);
      u.hourSun.value=mix(1,clamp(curtain)*ramp(.3,.65,state.clear)*ramp(-1,1,sky.elevation),u.hourTwilight.value);
      u.hourColour.value.set(...state.colour);
      u.hourRayL.value.set(...state.living);u.hourRayK.value.set(...state.kitchen);
      u.hourGain.value.set(state.gainLiving,state.gainKitchen);
      u.hourCast.value=state.cast;u.hourNight.value=state.night;u.hourDusk.value=state.dusk;
      readValues(goals);
      blendValues(previous,goals,0);
    }
    readValues(previous);
    blendValues(previous,goals,ease);
    initialized=true;
    u.hourFace.value=u.hourNight.value*power;   // his face glows only while lamps are lit
    for(let i=0;i<3;i++)spots[i].value.w=power*(level?level(lamps[i][0]):1);
    const r=state.colour[0],g=state.colour[1],b=state.colour[2],day=Math.max(glow,.3*state.cast)*(.4+.6*state.cast),night=state.night;
    const blue=night*state.dusk;   // the blue hour still shows in the glass
    const k=state.twilight;
    etchedSky(sky.elevation,frostRGB,sky.azimuth);
    const weather=mix(.7,1,state.clear);
    frost.value.set(mix(frost.value.x??0,frostRGB[0]*weather,ease),
      mix(frost.value.y??0,frostRGB[1]*weather,ease),mix(frost.value.z??0,frostRGB[2]*weather,ease));
    frostDay.value=mix(frostDay.value,ramp(-12,10,sky.elevation),ease);
    paneTwilight.value=mix(paneTwilight.value,k,ease);
    pane.value.set(mix(pane.value.x??0,mix(.5*r*day+.035*night+.10*blue,skyRGB[0],k),ease),
      mix(pane.value.y??0,mix(.74*g*day+.11*night+.14*blue,skyRGB[1],k),ease),
      mix(pane.value.z??0,mix(b*day+.32*night+.30*blue,skyRGB[2],k),ease));
  }
  // The bedtime dimmer and a walk away from home take the whole effect with them.
  // The etched pane goes with the walk only: at bedtime it darkens through `glass`, like the clear one.
  const share=(k,glass=k,etched=k)=>{u.hourOn.value=on?k:0;paneShare.value=glass;frostShare.value=on?etched:0;};
  // Where the light on his face comes from at night: the lamp of his room, else the living one.
  const key=spot=>{
    if(spot)u.hourKey.value.set(spot.x,M.wallHeight*spot.h,spot.y);
    else u.hourKey.value.set(spots[0].value.x,spots[0].value.y,spots[0].value.z);
  };
  // The hour's colour for the lights everything else in the room is lit by.
  const grade=()=>on?state:null;
  // Mats have their own shared material. Supply the same world coordinates
  // as the floor without adding the floor's reflection sampling.
  function attachMat(shader){
    shader.uniforms.probeOrigin={value:new T.Vector2(cx,cy)};
    shader.vertexShader='varying vec3 probeWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nprobeWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 probeWorld;uniform vec2 probeOrigin;\n'+shader.fragmentShader;
    attach(shader,true);
    shader.fragmentShader=shader.fragmentShader.replace('outgoingLight=mix(before,outgoingLight,hourOn);',
      'outgoingLight=mix(before,outgoingLight,hourOn*max(hourNight,hourTwilight));');
  }
  return {attach,attachMat,update,share,grade,key,pane,paneShare,paneTwilight,frost,frostDay,frostShare,uniforms:u,dispose(){globalThis.removeEventListener?.('home3d:solar',hear);}};
}
