import {profiles} from '../../season_clock.js';
import * as nightClock from './night_clock.js';
import {disposeGeometry} from '../world.js';
import {DUSK,SKY_TINT,stepDusk,duskTarget,resetDusk,eased,createLampGlow,createStars} from './dusk.js';

const palettes={
  default:[0x72a9d4,0xcbe4ef,0xb7cbd2,0x6f9a80],
  morning:[0x659ed1,0xe5d9c4,0xc9d5dd,0x6b9479],
  day:[0x579bd3,0xd5e6ed,0xbacfd7,0x67947a],
  dusk:[0x695f96,0xf0a471,0xc89380,0x986f76],
  night:[0x111b39,0x354366,0x202c48,0x35445b]
};
// Cloud tint per period: bright warm white by day, rose-lit undersides at dusk.
const cloudTints={default:0xf2eee1,morning:0xfff6e8,day:0xf2eee1,dusk:0xe99a80,night:0x637398};
// Low sun glow: colour (brightness = strength) and direction per period.
// Morning light rises over the eastern hills, dusk sets in the west.
const sunGlow={default:0x2a2620,morning:0x8a6a44,day:0x221f1a,dusk:0xb8582a,night:0x000000};
const sunDirs={default:[.3,.75,.55],morning:[.88,.1,.45],day:[.3,.8,.5],dusk:[-.86,.07,.5],night:[-.86,.07,.5]};
// Linear fog (centimetres) per period: hazier mornings and dusks, so far
// blocks and ridges sink into the air.
const fogRange={default:[8500,65000],morning:[7000,58000],day:[8500,65000],dusk:[7500,60000],night:[7000,60000]};
export const SKY_FADE_SECONDS=1;

// Journey owns its selector while visible. Outside a journey the daylight
// control reflects the active preset even when shadow tracking moves the sun.
export function createSkyPeriodReader(doc=globalThis.document){
  let journey=null,daylight=null;
  return ()=>{
    if(!doc)return 'default';
    journey??=doc.querySelector('.journey-hud');
    daylight??=doc.getElementById('daylightToggle');
    if(journey && !journey.hidden){
      const value=journey.querySelector('select[aria-label="時段"]')?.value;
      if(value==='morning'||value==='dusk'||value==='night')return value;
    }
    switch(daylight?.textContent){
      case '光線：早上':return 'morning';
      case '光線：白天':return 'day';
      case '光線：傍晚':return 'dusk';
      case '光線：夜晚':return 'night';
      default:return 'default';
    }
  };
}

function ridges(T,layer,altitude){
  const positions=[],colors=[],indices=[],n=160;
  const radius=[920,680,440][layer], height=[145,105,66][layer];
  const rows=layer===0?6:5;
  for(let row=0;row<rows;row++)for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2;
    const wave=Math.max(.12,.52+.20*Math.sin(3*a+layer*1.7)+.16*Math.sin(7*a+layer)
      +.10*Math.sin(13*a+2*layer)+.045*Math.sin(27*a));
    const r=radius+([65,30,0,-30,-75,-20][row])+12*Math.sin(5*a+layer);
    const rise=[0,.62,1,.51,0][row]*height*wave;
    positions.push(Math.cos(a)*r,row===5?altitude-1500:altitude-16+rise,Math.sin(a)*r);
    const shade=[.78,.94,1,.86,.78,.78][row]*(.94+.06*Math.sin(11*a));
    colors.push(shade,shade,shade);
    if(row<rows-1){
      const v=row*n+i,next=row*n+(i+1)%n;
      indices.push(v,next,v+n,next,next+n,v+n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);
  return g;
}

export function skyLayer({scene,camera,cx,cy}){
  return {id:'sky',region:[-1e6,-1e6,1e6,1e6],animated:true,
    build(context){
      const {THREE:T,transform}=context;
      const group=new T.Group();
      // Leave an existing scene fog effect intact. Otherwise own it only while
      // this layer is loaded, and restore the previous scene state on disposal.
      if(!scene.fog){
        group.userData.ownedFog=new T.Fog(0xcbe4ef,8500,65000);
        scene.fog=group.userData.ownedFog;
      }
      const sky=new T.Mesh(new T.SphereGeometry(1150,32,16),
        new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,
          uniforms:{top:{value:new T.Color()},horizon:{value:new T.Color()},low:{value:new T.Color()},fogTint:{value:new T.Color()},
            sunColor:{value:new T.Color()},sunDir:{value:new T.Vector3(.3,.75,.55)}},
          vertexShader:`varying vec3 dir;
            void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
          fragmentShader:`uniform vec3 top,horizon,low,fogTint,sunColor,sunDir; varying vec3 dir;
            void main(){vec3 d=normalize(dir);
              vec3 c=mix(horizon,top,smoothstep(0.0,0.78,d.y));
              // Soft sun glow and a warm haze band along the horizon under it.
              float sun=max(dot(d,normalize(sunDir)),0.0);
              c+=sunColor*(pow(sun,24.0)*1.1+pow(sun,4.0)*0.45)*(1.0-0.6*smoothstep(0.05,0.5,d.y));
              c=mix(c,low,1.0-smoothstep(-0.38,0.0,d.y));
              c=mix(fogTint,c,smoothstep(0.0,0.16,abs(d.y)));
              gl_FragColor=vec4(c,1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`
        }));
      sky.renderOrder=-10001;sky.frustumCulled=false;group.add(sky);
      const horizon=new T.Group();group.add(horizon);
      // Draw behind all world geometry, immediately after the journey sky.
      // A horizon fade hides the lower slopes when viewed from above.
      const mountains=[0,1,2].map(i=>{
        const material=new T.ShaderMaterial({
          side:T.DoubleSide,vertexColors:true,depthTest:false,depthWrite:false,
          uniforms:{tint:{value:new T.Color()},haze:{value:new T.Color()}},
          vertexShader:`varying float elevation,shade; varying vec2 vRidge;
            void main(){
              vec4 world=modelMatrix*vec4(position,1.0);
              elevation=normalize(world.xyz-cameraPosition).y;
              shade=color.r;vRidge=position.xz+vec2(0.0,position.y*0.7);
              gl_Position=projectionMatrix*viewMatrix*world;
            }`,
          fragmentShader:`uniform vec3 tint,haze; varying float elevation,shade; varying vec2 vRidge;
            void main(){
              ${i===0?"":"if(elevation < -0.09) discard;"}
              // Layered forest: patches of darker and yellower canopy, stronger on nearer ridges.
              float n1=sin(vRidge.x*0.045+sin(vRidge.y*0.031)*2.0)*cos(vRidge.y*0.052-vRidge.x*0.017);
              float n2=sin(vRidge.x*0.16+vRidge.y*0.13)*sin(vRidge.y*0.19-vRidge.x*0.08);
              vec3 forest=tint*shade*(1.0+${['0.04','0.09','0.13'][i]}*n1+${['0.02','0.05','0.08'][i]}*n2);
              forest.g*=1.0+${['0.01','0.03','0.05'][i]}*n2;
              vec3 c=mix(haze,forest,smoothstep(-0.09,0.025,elevation));
              gl_FragColor=vec4(c,1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`
        });
        const mesh=new T.Mesh(ridges(T,i,transform.altitude),material);
        mesh.renderOrder=-9999+i;mesh.frustumCulled=false;
        horizon.add(mesh);return mesh;
      });
      // One batch of irregular, high cloud banks. Lobes follow the tangent
      // around the horizon and vary in size, spacing and altitude.
      const unit=new T.IcosahedronGeometry(1,1),p=unit.attributes.position,verts=[],shades=[];
      // Soft cumulus banks: flat, slightly grey bases and brighter rounded tops,
      // plus a few long thin stratus streaks lower in the haze.
      for(let i=0;i<20;i++){
        const a=i*2.39996, r=330+(i%5)*70;
        const dx=Math.cos(a),dz=Math.sin(a);
        const stratus=i%4===3;
        const cx=dx*r,cz=dz*r,cy=transform.altitude+(stratus?118:150)+(i%5)*17;
        const count=stratus?3:3+i%4;
        for(let j=0;j<count;j++){
          const offset=(j-(count-1)/2)*(stratus?30:15);
          const x=cx-dz*offset,z=cz+dx*offset;
          const size=1-Math.abs(j-(count-1)/2)*(stratus?.12:.16);
          const lift=stratus?0:(1-size)*-8+((i*7+j*3)%5)*1.4;
          for(let k=0;k<p.count;k++){
            const tangent=p.getX(k)*(stratus?34:(20+i%3*3))*size;
            const radial=-p.getZ(k)*(stratus?10:14)*size;
            const up=p.getY(k),flat=up<0?up*.3:up;
            verts.push(x-dz*tangent+dx*radial,cy+lift+flat*(stratus?3.2:(12+i%3*3))*size,
              z+dx*tangent+dz*radial);
            const shade=stratus?.9:.76+.22*(up+1)/2;
            shades.push(shade,shade,shade*1.01);
          }
        }
      }
      unit.dispose();
      const cg=new T.BufferGeometry();
      cg.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      cg.setAttribute('color',new T.Float32BufferAttribute(shades,3));
      // Opaque, low-contrast colors keep clouds in the background render pass.
      const clouds=new T.Mesh(cg,new T.MeshBasicMaterial({vertexColors:true,fog:false,
        depthTest:false,depthWrite:false}));
      clouds.renderOrder=-9995;clouds.frustumCulled=false;horizon.add(clouds);
      const readPeriod=createSkyPeriodReader();
      // Dusk lamp glow and ground pools (one Points + one InstancedMesh) and
      // a few stars (one Points); all hidden until the dusk fade starts.
      const lamps=createLampGlow(T,context),stars=createStars(T);
      group.add(lamps.group,stars.stars);   // stars follow the dome by position (below), so the dome can be skipped on its own
      group.userData.glow=lamps;group.userData.stars=stars;
      const pos=new T.Vector3();let period='',season='',fade=1;
      // Palette, fog tint and cloud colour glide to the new period over ~1 s.
      const from=[0,0,0,0,0,0].map(()=>new T.Color()),to=[0,0,0,0,0,0].map(()=>new T.Color());
      const now=[0,0,0,0,0,0].map(()=>new T.Color());let fromPeriod='default';
      function update(dt=0){
        camera.getWorldPosition(pos);
        const [x,y,z]=transform.sceneToWorld(pos.x,pos.y,pos.z,cx,cy);
        sky.position.set(x,y,z);horizon.position.set(x,0,z);
        stars.stars.position.copy(sky.position);
        // The walk's own sky dome (journey_lighting) is drawn right after this one with no depth test and covers it completely.
        sky.visible=!context.journeyActive;
        const preset=readPeriod();
        const next=nightClock.skyPeriod?.(preset)??preset;
        const clock=nightClock.solarSky;
        if(next!==period||season!==clock?.season){
          season=clock?.season;
          const first=period==='';fromPeriod=first?next:period;period=next;
          from.forEach((c,i)=>c.copy(now[i]));
          [...palettes[next],cloudTints[next],sunGlow[next]].forEach((hex,i)=>to[i].setHex(hex));
          if(profiles[season]&&next!=='night'){
            to[0].lerp(new T.Color(profiles[season].sky),.33);
            to[3].lerp(new T.Color(profiles[season].sky),.18);
          }
          if(first)from.forEach((c,i)=>c.copy(to[i]));
          fade=first?1:0;
        }
        stepDusk(dt,duskTarget(period));
        lamps.update();stars.update();
        fade=Math.min(1,fade+dt/SKY_FADE_SECONDS);
        const k=eased(fade);
        now.forEach((c,i)=>c.copy(from[i]).lerp(to[i],k));
        const [top,edge,low,mount,cloud,sun]=now,u=sky.material.uniforms;
        group.userData.ownedFog?.color.copy(edge);
        u.top.value.copy(top);u.horizon.value.copy(edge);u.low.value.copy(low);
        u.fogTint.value.copy(scene.fog?.color??u.horizon.value);
        u.sunColor.value.copy(sun);
        const d0=sunDirs[fromPeriod]??sunDirs.default,d1=sunDirs[period]??sunDirs.default;
        u.sunDir.value.set(d0[0]+(d1[0]-d0[0])*k,d0[1]+(d1[1]-d0[1])*k,d0[2]+(d1[2]-d0[2])*k);
        if(clock?.vector)u.sunDir.value.fromArray(clock.vector);
        const own=group.userData.ownedFog;
        if(own){
          const f0=fogRange[fromPeriod]??fogRange.default,f1=fogRange[period]??fogRange.default;
          own.near=f0[0]+(f1[0]-f0[0])*k;own.far=f0[1]+(f1[1]-f0[1])*k;
        }
        SKY_TINT.top.value[0]=top.r;SKY_TINT.top.value[1]=top.g;SKY_TINT.top.value[2]=top.b;
        SKY_TINT.horizon.value[0]=edge.r;SKY_TINT.horizon.value[1]=edge.g;SKY_TINT.horizon.value[2]=edge.b;
        mountains.forEach((m,i)=>{
          m.material.uniforms.tint.value.copy(mount).lerp(edge,[.70,.46,.20][i]);
          m.material.uniforms.haze.value.copy(u.fogTint.value);
        });
        clouds.material.color.copy(cloud);
      }
      group.userData.animate=update;update();return group;
    },
    dispose(obj){
      obj.userData.glow?.dispose();obj.userData.stars?.dispose();resetDusk();
      if(obj.userData.ownedFog && scene.fog===obj.userData.ownedFog)scene.fog=null;
      disposeGeometry(obj);obj.traverse(m=>{if(m.isMesh)m.material.dispose();});
    }
  };
}
