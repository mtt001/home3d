import {disposeGeometry} from '../world.js';

const palettes={
  default:[0x72a9d4,0xcbe4ef,0xb7cbd2,0x849e9a],
  morning:[0x659ed1,0xe5d9c4,0xc9d5dd,0x799a91],
  day:[0x579bd3,0xd5e6ed,0xbacfd7,0x799b94],
  dusk:[0x695f96,0xf0a471,0xc89380,0x986f76],
  night:[0x111b39,0x354366,0x202c48,0x35445b]
};

// Read the directional light presets used by daylight.js. Journey changes
// those same lights synchronously, including when its time selector changes.
export function skyPeriod(scene){
  const sun=scene.children.find(o=>o.isDirectionalLight);
  if(!sun)return 'default';
  const p=sun.position;
  const presets={morning:[-850,720,-540],day:[-600,1400,-900],dusk:[760,430,650],night:[300,900,-500]};
  for(const [name,[x,y,z]] of Object.entries(presets))
    if(Math.abs(p.x-x)+Math.abs(p.y-y)+Math.abs(p.z-z)<1)return name;
  return 'default';
}

function ridges(T,layer,altitude){
  const positions=[],colors=[],indices=[],n=160;
  const radius=[920,680,440][layer], height=[145,105,66][layer];
  for(let row=0;row<5;row++)for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2;
    const wave=Math.max(.12,.52+.20*Math.sin(3*a+layer*1.7)+.16*Math.sin(7*a+layer)
      +.10*Math.sin(13*a+2*layer)+.045*Math.sin(27*a));
    const r=radius+([65,30,0,-30,-75][row])+12*Math.sin(5*a+layer);
    const rise=[0,.62,1,.51,0][row]*height*wave;
    positions.push(Math.cos(a)*r,altitude-16+rise,Math.sin(a)*r);
    const shade=[.78,.94,1,.86,.78][row]*(.94+.06*Math.sin(11*a));
    colors.push(shade,shade,shade);
    if(row<4){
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
    build({THREE:T,transform}){
      const group=new T.Group();
      // Leave an existing scene fog effect intact. Otherwise own it only while
      // this layer is loaded, and restore the previous scene state on disposal.
      if(!scene.fog){
        group.userData.ownedFog=new T.Fog(0xcbe4ef,4500,14000);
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
      const mountains=[0,1,2].map(i=>{
        const mesh=new T.Mesh(ridges(T,i,transform.altitude),
          new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}));
        horizon.add(mesh);return mesh;
      });
      // One merged cloud mesh, with a few flattened lobes per bank.
      const unit=new T.IcosahedronGeometry(1,1),p=unit.attributes.position,verts=[];
      for(let i=0;i<18;i++)for(let j=0;j<3;j++){
        const a=i*2.39996, r=350+(i%4)*90;
        const x=Math.cos(a)*r+(j-1)*19,z=Math.sin(a)*r;
        const y=transform.altitude+65+(i%5)*12;
        for(let k=0;k<p.count;k++)verts.push(x+p.getX(k)*(23+j*4),y+p.getY(k)*(5+j),z+p.getZ(k)*17);
      }
      unit.dispose();
      const cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      const clouds=new T.Mesh(cg,new T.MeshBasicMaterial({transparent:true,opacity:.55,depthWrite:false,fog:false}));
      horizon.add(clouds);
      const pos=new T.Vector3();let period='';
      function update(){
        camera.getWorldPosition(pos);
        const [x,y,z]=transform.sceneToWorld(pos.x,pos.y,pos.z,cx,cy);
        sky.position.set(x,y,z);horizon.position.set(x,0,z);
        const next=skyPeriod(scene);
        if(next===period)return;
        period=next;
        const [top,edge,low,mount]=palettes[next],u=sky.material.uniforms;
        group.userData.ownedFog?.color.setHex(edge);
        u.top.value.setHex(top);u.horizon.value.setHex(edge);u.low.value.setHex(low);
        u.fogTint.value.copy(scene.fog?.color??u.horizon.value);
        const base=new T.Color(mount), haze=new T.Color(edge);
        mountains.forEach((m,i)=>m.material.color.copy(base).lerp(haze,[.70,.46,.20][i]));
        clouds.material.color.setHex(next==='dusk'?0xf3b898:next==='night'?0x637398:0xf2eee1);
      }
      group.userData.animate=update;update();return group;
    },
    dispose(obj){
      if(obj.userData.ownedFog && scene.fog===obj.userData.ownedFog)scene.fog=null;
      disposeGeometry(obj);obj.traverse(m=>{if(m.isMesh)m.material.dispose();});
    }
  };
}
