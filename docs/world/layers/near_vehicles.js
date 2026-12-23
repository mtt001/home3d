// Metres, local +X forward. One indexed instance batch per body type.
// The paint mask leaves the lamps, chrome, glass and tyres independent
// of the paint colour, especially on the dark scooters.
export function vehicleShape(T,car){
  const pos=[],norm=[],rgb=[],mask=[],indices=[];
  const rubber=0x22262b,alloy=0xbec6cf,trim=0x424950,glass=0x304552;
  function add(g,c,x,y,z){
    const p=g.attributes.position,n=g.attributes.normal,base=pos.length/3;
    const color=new T.Color(c??0xffffff);
    for(let i=0;i<p.count;i++){
      pos.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i));
      norm.push(n.getX(i),n.getY(i),n.getZ(i));rgb.push(color.r,color.g,color.b);mask.push(c==null?1:0);
    }
    for(const i of g.index.array)indices.push(i+base);
    g.dispose();
  }
  const ball=(x,y,z,l,h,w,c,angle=0)=>add(new T.SphereGeometry(1,12,7).scale(l,h,w).rotateZ(angle),c,x,y,z);
  const box=(x,y,z,l,h,w,c,angle=0)=>add(new T.BoxGeometry(l,h,w).rotateZ(angle),c,x,y,z);
  function shaft(a,b,r,c){
    const v=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const g=new T.CylinderGeometry(r,r,v.length(),7,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    add(g,c,...a.map((x,i)=>(x+b[i])/2));
  }
  function wheel(x,r,z,width){
    const disc=(d,w,c)=>add(new T.CylinderGeometry(d,d,w,20).rotateX(Math.PI/2),c,x,r,z);
    disc(r,width,rubber);disc(r*.7,width+.01,alloy);disc(r*.59,width+.016,trim);
    disc(r*.2,width+.036,alloy);
    for(let i=0;i<4;i++)box(x,r,z,r*1.25,.024,width+.024,alloy,i*Math.PI/4);
  }
  // Horizontal sections with round corners. Rings taper independently
  // at the nose and tail and share normals through the painted shoulders.
  function shell(rows,c){
    const p=[],f=[],count=16;
    rows.forEach(([y,back,front,w],j)=>{
      for(let i=0;i<count;i++){
        const a=i*2*Math.PI/count;
        const round=x=>Math.sign(x)*Math.pow(Math.abs(x),.55);
        p.push((back+front+(front-back)*round(Math.cos(a)))/2,y,w*round(Math.sin(a)));
        const k=j*count+i,b=j*count+(i+1)%count;
        if(j)f.push(k-count,k,b,b,b-count,k-count);
      }
    });
    const end=(rows.length-1)*count;
    for(let i=1;i<count-1;i++)f.push(0,i,i+1,end,end+i+1,end+i);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(f);g.computeVertexNormals();add(g,c,0,0,0);
  }
  if(car){
    shell([[.23,-2,2,.72],[.36,-2.18,2.15,.82],[.68,-2.18,2.17,.84],[.89,-2.12,2.1,.82],[.97,-1.84,1.25,.75]],null);
    shell([[.93,-1.92,1.34,.766],[1.06,-1.81,1.19,.758],[1.46,-1.22,.58,.665]],glass);
    shell([[1.43,-1.32,.66,.68],[1.51,-1.2,.55,.64],[1.54,-1.04,.42,.53]],null);
    for(const s of [-1,1]){
      for(const x of [-1.4,1.4])wheel(x,.315,s*.77,.2);
      shaft([-.19,.94,s*.75],[-.24,1.46,s*.66],.044,trim);
      shaft([.77,1,s*.7],[.71,1.09,s*.9],.034,trim);
      ball(.71,1.1,s*.91,.102,.077,.13,null);
      ball(-1.985,.756,s*.52,.155,.075,.206,0xda3422);
      ball(1.98,.747,s*.52,.147,.072,.212,0xfff3c9);
      for(const x of [-.85,.36])box(x,.86,s*.81,.17,.024,.032,alloy);
    }
    box(2.17,.56,0,.03,.19,.96,trim);
  }else{
    wheel(-.65,.215,0,.141);wheel(.62,.215,0,.141);
    shell([[.23,-.58,.51,.11],[.3,-.65,.56,.157],[.347,-.62,.51,.162]],trim);
    shell([[.3,-.68,-.17,.13],[.46,-.8,-.08,.207],[.59,-.845,-.095,.225],[.68,-.8,-.13,.193],[.72,-.76,-.18,.17]],null);
    shell([[.67,-.795,-.13,.19],[.744,-.81,-.114,.207],[.79,-.78,-.15,.18],[.817,-.735,-.26,.14]],rubber);
    shell([[.31,.34,.57,.14],[.51,.39,.67,.18],[.72,.385,.615,.206],[.87,.36,.5,.15],[.94,.36,.45,.073]],null);
    ball(.62,.414,0,.208,.063,.099,null);
    shaft([.62,.209,0],[.406,1.05,0],.041,alloy);
    shaft([.39,1.052,-.31],[.39,1.052,.31],.022,rubber);
    ball(.416,1.044,0,.126,.106,.166,null);
    ball(.527,1.06,0,.043,.075,.107,0xfff4d7);
    ball(-.81,.6,0,.049,.061,.13,0xe0291c);
    for(const s of [-1,1]){
      shaft([.388,1.05,s*.164],[.39,1.245,s*.245],.011,alloy);
      ball(.39,1.245,s*.245,.028,.056,.072,rubber);
      ball(.375,1.246,s*.245,.019,.045,.063,0xb5d5df);
      ball(.562,.753,s*.15,.04,.042,.056,0xf2a034);
      ball(-.812,.585,s*.134,.029,.035,.047,0xffac31);
    }
    shaft([-.753,.21,.154],[-.252,.178,.154],.058,trim);
    shaft([-.747,.21,.154],[-.643,.204,.154],.061,alloy);
  }
  box(car?-2.184:-.812,car?.605:.435,0,.023,car?.159:.112,car?.48:.215,0xe4e4d8);
  const g=new T.BufferGeometry();g.setIndex(indices);
  for(const [key,data,n] of [['position',pos,3],['normal',norm,3],['color',rgb,3],['paint',mask,1]])g.setAttribute(key,new T.Float32BufferAttribute(data,n));
  return g;
}

const LIMIT=4;
export function closeParking(T,world){
  const pools=[],selected=[],next=[],matrix=new T.Matrix4(),color=new T.Color(),dummy=new T.Object3D();
  let revision,lastX=Infinity,lastZ=Infinity,fx=0,fz=0;
  function pool(car){
    const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:31,specular:0x62676c});
    mat.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        // A sky reflection keeps the outline readable on charcoal paint.
        float rim=1.0-max(0.,dot(normal,normalize(vViewPosition)));
        outgoingLight+=vec3(.046,.057,.075)*rim*rim;
        #include <opaque_fragment>`);
      s.vertexShader='attribute float paint;\n'+s.vertexShader.replace('#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb=mix(color.rgb, vColor.rgb+vec3(.022,.027,.033),paint);');
    };
    const mesh=new T.InstancedMesh(vehicleShape(T,car),mat,LIMIT);
    mesh.name=car?'Close parked cars':'Close parked scooters';
    mesh.frustumCulled=false;mesh.count=0;world.root.add(mesh);return mesh;
  }
  // Stash the original heights exactly instead of accumulating roundoff as
  // the lens crosses a parking row. No additional draw for distant parking.
  function move(o,hide){
    const a=o.mesh.instanceMatrix;
    for(let i=0;i<o.count;i++){
      const j=(o.start+i)*16+13;
      if(hide){o.saved[i]=a.array[j];a.array[j]=-1e6;}
      else a.array[j]=o.saved[i];
    }
    a.needsUpdate=true;
  }
  function candidates(group){
    const mesh=group.userData.parkingMesh;
    if(!mesh)return;
    let list=group.userData.parkingList;
    if(!list){
      list=group.userData.parkingList=[];
      const cars=group.userData.carSlots;
      if(cars){
        for(const c of cars){
          if(c.covered)continue;
          dummy.position.set(c.x,c.y,c.z);dummy.rotation.set(0,-Math.atan2(c.tz,c.tx),c.pitch);dummy.updateMatrix();
          list.push({...c,car:1,mesh,matrix:dummy.matrix.clone(),saved:new Float32Array(c.count)});
        }
      }else for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);mesh.getColorAt(i,color);
        list.push({mesh,start:i,count:1,x:matrix.elements[12],z:matrix.elements[14],car:0,
          matrix:matrix.clone(),color:color.getHex(),saved:new Float32Array(1)});
      }
    }
    for(const o of list){
      o.distance=(o.x-lastX)**2+(o.z-lastZ)**2;
      if(o.distance>14**2)continue;
      // Do not spend the four slots on the row just behind the lens.
      const ahead=(o.x-lastX)*fx+(o.z-lastZ)*fz;
      const across=Math.abs((o.x-lastX)*fz-(o.z-lastZ)*fx);
      if(ahead+(o.car?2.4:1.2)<across*.78)continue;
      let i=0;
      while(i<next.length&&next[i].distance<=o.distance)i++;
      if(i>=LIMIT)continue;
      for(let j=Math.min(LIMIT-1,next.length);j>i;j--)next[j]=next[j-1];
      next[i]=o;
    }
  }
  function reset(){
    for(const o of selected)move(o,false);
    selected.length=0;
    for(const mesh of pools)if(mesh){mesh.visible=false;mesh.count=0;}
  }
  return {
    tick(x,z,dx=0,dz=0){
      if(world.context.journeyActive===false||!world.context.journeyOutdoor||world.reduced){
        if(selected.length)reset();
        lastX=Infinity;return;
      }
      if(revision===world.detailRevision&&(x-lastX)**2+(z-lastZ)**2<.25**2&&Math.abs(dx-fx)+Math.abs(dz-fz)<.08)return;
      revision=world.detailRevision;
      lastX=x;lastZ=z;fx=dx;fz=dz;next.length=0;
      for(const key of ['lanes','traffic','home-gate']){
        const layer=world.layers.get(key);
        if(layer)for(const group of layer.loaded.values())if(group.visible)candidates(group);
      }
      if(selected.length===next.length&&next.every(o=>selected.includes(o)))return;
      reset();
      for(const o of next){
        const m=pools[o.car]??=pool(o.car);
        m.setMatrixAt(m.count,o.matrix);m.setColorAt(m.count++,color.setHex(o.color));
        m.instanceColor.needsUpdate=m.instanceMatrix.needsUpdate=true;m.visible=true;
        move(o,true);selected.push(o);
      }
    },
    dispose(){
      reset();
      for(const mesh of pools)if(mesh){world.root.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}
    }
  };
}
