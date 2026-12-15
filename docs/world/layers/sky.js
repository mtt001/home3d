import {disposeGeometry} from '../world.js';
import {DUSK,stepDusk,duskTarget,resetDusk,eased,createLampGlow,createStars} from './dusk.js';

const palettes={
  default:[0x72a9d4,0xcbe4ef,0xb7cbd2,0x849e9a],
  morning:[0x659ed1,0xe5d9c4,0xc9d5dd,0x799a91],
  day:[0x579bd3,0xd5e6ed,0xbacfd7,0x799b94],
  dusk:[0x695f96,0xf0a471,0xc89380,0x986f76],
  night:[0x111b39,0x354366,0x202c48,0x35445b]
};
// Cloud tint per period: bright warm white by day, rose-lit undersides at dusk.
const cloudTints={default:0xf2eee1,morning:0xfff6e8,day:0xf2eee1,dusk:0xe99a80,night:0x637398};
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
      const value=journey.querySelector('[aria-label="時間"]')?.value;
      if(value==='morning'||value==='dusk')return value;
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
          uniforms:{top:{value:new T.Color()},horizon:{value:new T.Color()},low:{value:new T.Color()},fogTint:{value:new T.Color()}},
          vertexShader:`varying vec3 dir;
            void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
          fragmentShader:`uniform vec3 top,horizon,low,fogTint; varying vec3 dir;
            void main(){vec3 d=normalize(dir);
              vec3 c=mix(horizon,top,smoothstep(0.0,0.78,d.y));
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
          vertexShader:`varying float elevation,shade;
            void main(){
              vec4 world=modelMatrix*vec4(position,1.0);
              elevation=normalize(world.xyz-cameraPosition).y;
              shade=color.r;
              gl_Position=projectionMatrix*viewMatrix*world;
            }`,
          fragmentShader:`uniform vec3 tint,haze; varying float elevation,shade;
            void main(){
              ${i===0?"":"if(elevation < -0.09) discard;"}
              vec3 c=mix(haze,tint*shade,smoothstep(-0.09,0.025,elevation));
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
      for(let i=0;i<14;i++){
        const a=i*2.39996, r=340+(i%4)*76;
        const dx=Math.cos(a),dz=Math.sin(a);
        const cx=dx*r,cz=dz*r,cy=transform.altitude+155+(i%5)*17;
        const count=2+i%4;
        for(let j=0;j<count;j++){
          const offset=(j-(count-1)/2)*17;
          const x=cx-dz*offset,z=cz+dx*offset;
          const size=1-Math.abs(j-(count-1)/2)*.18;
          for(let k=0;k<p.count;k++){
            const tangent=p.getX(k)*(22+i%3*3)*size;
            const radial=-p.getZ(k)*15*size;
            verts.push(x-dz*tangent+dx*radial,cy+(1-size)*-9+p.getY(k)*(13+i%3*3)*size,
              z+dx*tangent+dz*radial);
            const shade=.77+.18*(p.getY(k)+1)/2;
            shades.push(shade,shade,shade);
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
      group.add(lamps.group);sky.add(stars.stars);
      group.userData.glow=lamps;group.userData.stars=stars;
      const pos=new T.Vector3();let period='',fade=1;
      // Palette, fog tint and cloud colour glide to the new period over ~1 s.
      const from=[0,0,0,0,0].map(()=>new T.Color()),to=[0,0,0,0,0].map(()=>new T.Color());
      const now=[0,0,0,0,0].map(()=>new T.Color());
      function update(dt=0){
        camera.getWorldPosition(pos);
        const [x,y,z]=transform.sceneToWorld(pos.x,pos.y,pos.z,cx,cy);
        sky.position.set(x,y,z);horizon.position.set(x,0,z);
        const next=readPeriod();
        if(next!==period){
          const first=period==='';period=next;
          from.forEach((c,i)=>c.copy(now[i]));
          [...palettes[next],cloudTints[next]].forEach((hex,i)=>to[i].setHex(hex));
          if(first)from.forEach((c,i)=>c.copy(to[i]));
          fade=first?1:0;
        }
        stepDusk(dt,duskTarget(period));
        lamps.update();stars.update();
        fade=Math.min(1,fade+dt/SKY_FADE_SECONDS);
        const k=eased(fade);
        now.forEach((c,i)=>c.copy(from[i]).lerp(to[i],k));
        const [top,edge,low,mount,cloud]=now,u=sky.material.uniforms;
        group.userData.ownedFog?.color.copy(edge);
        u.top.value.copy(top);u.horizon.value.copy(edge);u.low.value.copy(low);
        u.fogTint.value.copy(scene.fog?.color??u.horizon.value);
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
