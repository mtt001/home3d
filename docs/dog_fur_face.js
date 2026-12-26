import {bendCoat} from './dog_fur_motion.js';
// All positions are GLB local cm. Keep the sculpt's own nose, eyes and
// pink tongue. Deform only their existing vertices, never the cached model.
const legs=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip'];
function whiskers(T,head,sara){
  const points=[];
  for(const sign of [-1,1])for(let i=1;i<6;i++){
    const x=12.7+i*.57,y=(sara?1.37:-.12)+.43*(i%3),z=sign*(3.52-i*.12);
    const end=[x+1.4+i*.36,y-.9+i*.33,z+sign*(1.8-i*.18)];
    const middle=[x+1+i*.18,y+.22+i*.12,z+sign*1.1];
    const [a,b,c]=middle;
    points.push(x,y-.035,z,x,y+.035,z,a,b+.020,c,
      x,y-.035,z,a,b+.020,c,a,b-.020,c,
      a,b-.020,c,a,b+.020,c,...end);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const mat=new T.MeshBasicMaterial({color:0xffefcb,transparent:true,opacity:0,
    side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
  const mesh=new T.Mesh(g,mat);
  mesh.name='dog-whiskers';mesh.visible=false;mesh.userData.dogDetail=true;
  head.add(mesh);
  return mesh;
}

function shade(mesh,kind,uniforms){
  if(!mesh?.material?.vertexColors)return;
  const mat=mesh.material,base=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=> 'terrier-v9-'+kind;
  mat.onBeforeCompile=function(s,...args){
    base.call(this,s,...args);
    Object.assign(s.uniforms,uniforms);
    if(kind==='face'){
      s.vertexShader='uniform float fold,sleep,eyeY,gape,mouthY;varying float vLower,vLip;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float glint=1.-step(.022,min(distance(color.rgb,vec3(.965,.947,.888)),distance(color.rgb,vec3(.597,.651,.753))));
        float lid=step(8.,position.x)*step(position.x,12.)*step(abs(position.y-eyeY),1.6)*max(glint,step(max(color.r,color.g),.14));
        transformed.x-=sleep*lid*(.32+.7*glint);
        transformed.y=mix(transformed.y,eyeY+.13*(abs(position.z)-4.),sleep*.96*lid);
        float pinna=smoothstep(7.1,10.5,abs(position.z))*(1.-smoothstep(5.,8.,position.x));
        transformed.xy+=pinna*vec2(fold,-abs(fold)*.6);
        // A yawn: the lower jaw swings down about its hinge.
        vLip=smoothstep(13.2,14.4,position.x)*(1.-smoothstep(2.5,3.25,abs(position.z)))*(1.-smoothstep(-.85,-.45,normal.y))*(1.-smoothstep(mouthY+.65,mouthY+1.,position.y))*smoothstep(mouthY-.5,mouthY-.1,position.y);
        vLower=step(11.,position.x)*(1.-smoothstep(mouthY-.2,mouthY+.2,position.y));
        float open=-.42*gape*vLower*smoothstep(11.,13.,position.x);
        vec2 chin=transformed.xy-vec2(11.,mouthY);
        transformed.xy=vec2(11.,mouthY)+mat2(cos(open),sin(open),-sin(open),cos(open))*chin;`);
      s.fragmentShader='uniform float gape,eyeY,eyeBlink,mouthShut;varying float vLower,vLip;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.10,.07),.85*vLip*(1.-mouthShut));
        float oral=smoothstep(.04,.18,vLower)*(1.-smoothstep(.80,.96,vLower))*(1.-smoothstep(.35,.45,diffuseColor.r))*smoothstep(.05,.20,gape);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.012,.014),oral);
        #include <roughnessmap_fragment>
        float dark=1.-smoothstep(.048,.092,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));
        float nose=dark*step(14.4,dogLocal.x)*step(.05,dogLocal.y);
        vec3 orbit=(dogLocal-vec3(11.46,eyeY,sign(dogLocal.z)*3.30))/vec3(1.35,1.0,1.15);
        float eye=(1.-smoothstep(.88,1.24,length(orbit)))*(1.-eyeBlink);
        roughnessFactor=mix(roughnessFactor,.52,nose);
        roughnessFactor=mix(roughnessFactor,.38,eye);`)
        .replace('#include <opaque_fragment>',`
        vec3 catchlight=normalize(vec3(-.34,.52,1.)+normalize(vViewPosition));
        float sheen=max(0.,dot(normal,catchlight));
        outgoingLight+=vec3(.87,.94,1.)*(eye*(pow(sheen,240.)*.85+pow(sheen,30.)*.1)+nose*pow(sheen,24.)*.07);
        #include <opaque_fragment>`);
    }else if(kind==='rib'){
      s.vertexShader=bendCoat+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed=coatCurve(transformed);');
      s.fragmentShader='uniform float effort,beat;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        float side=smoothstep(4.,8.,abs(dogLocal.z));
        float ribs=sin(2.4*dogLocal.x+.54*dogLocal.y+.28*sin(beat));
        float flank=1.-smoothstep(4.,12.,abs(dogLocal.x));
        float shoulder=cos(dogLocal.y*.56+dogLocal.x*.27-beat);
        outgoingLight*=1.+side*effort*(flank*ribs*.026+shoulder*.045);
        #include <opaque_fragment>`);
    }else{
      // Weight spreads the pad laterally. Preserve the support plane and
      // stance solver's exact longitudinal contact.
      s.vertexShader='uniform float pressure,swing,front;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float elbow=smoothstep(5.,9.,-position.y);
        float toe=smoothstep(11.,16.,-position.y);
        float angle=mix(.54,-.50,front)*elbow*swing;
        vec2 limb=position.xy+vec2(0.,7.);
        transformed.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*limb-vec2(0.,7.);
        transformed.y+=toe*swing*.92;
        transformed.z*=1.+.074*pressure*smoothstep(12.,16.,-position.y);`);
    }
  };
}
export function expressionLayer(T,root,tier,sara,motion){
  const part=name=>root.getObjectByName('sculpt-'+name)?.children[0];
  const head=part('head');
  if(!head)return;
  const whisk=tier===2?whiskers(T,head,sara):null;
  const fold={value:0},effort={value:0},beat={value:0},gape={value:0};
  const eyeShade=head.userData.eyeShade={value:0};
  shade(head,'face',{fold,gape,mouthShut:head.userData.mouthShade,eyeBlink:eyeShade,sleep:head.userData.eyeFlex?{value:0}:motion.sleep,eyeY:{value:sara?6.93:5.15},mouthY:{value:sara?.4:-1.3}});
  shade(part('body'),'rib',{effort,beat,...motion});
  const pads=legs.map(name=>{
    const pressure={value:0};
    const mesh=part(name);
    shade(mesh,'pad',{pressure,swing:mesh?.userData.swing??{value:0},front:{value:name.startsWith('front')?1:0}});
    return pressure;
  });
  let age=0;
  return (dt,pose)=>{
    head.userData.sleepEye=Math.max(motion.sleep.value,pose.activity==='sleep'&&pose.nap>=2?1:0);
    const speed=pose.speed||0,run=Math.min(1,speed/95);
    age+=dt;
    const blend=1-Math.exp(-dt*9);
    effort.value+=(run-effort.value)*blend;
    beat.value=pose.phase??age*10;
    gape.value=root.userData.yawn||0;
    fold.value+=((run*.72*Math.sin(beat.value-.85)+.11*Math.sin(age*4))-fold.value)*blend;
    for(let i=0;i<4;i++){
      const planted=!pose.airborne&&(root.userData.pawContacts?.[i]||speed<1);
      pads[i].value+=((planted?1:0)-pads[i].value)*(1-Math.exp(-dt*24));
    }
    if(whisk){
      const fade=Math.max(0,Math.min(1,(190-(pose.cameraDistance??Infinity))/90));
      whisk.visible=fade>0;whisk.material.opacity=.45*fade;
    }
  };
}
