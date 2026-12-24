// Low-poly parked cars: a hatchback, an SUV and a van, each in a near and a far version, and the covered one.
// Metres, +X forward, +Y up from the ground. Blank plates, no marks. All parked cars far from the lens are one
// merged mesh; the few beside it are instanced per type (near_vehicles.js), which hides their part of that mesh.

export const CAR_TYPES={
  // length, width, roof, belt line, nose height, axle, wheel radius, arch radius; windscreen foot and top, rear window
  // foot and top, door posts (x, metres from the middle)
  hatch:{L:3.85,W:1.68,H:1.5,belt:.93,nose:.72,axle:1.22,R:.31,arch:.38,front:[.98,.22],rear:[-1.86,-1.45],posts:[-.3]},
  suv:{L:4.35,W:1.72,H:1.68,belt:1.03,nose:.84,axle:1.38,R:.34,arch:.42,front:[1.08,.36],rear:[-2.08,-1.65],posts:[-.26,-1.2]},
  van:{L:4.38,W:1.7,H:1.88,belt:1.08,nose:.9,axle:1.42,R:.32,arch:.39,front:[1.62,.85],rear:[-2.09,-1.93],posts:[.28,-.86]}
};
export const carType=index=>['hatch','suv','van'][index%3];

const GLASS=0x3c5266,TYRE=0x1b1d20,RIM=0xb6bec6,HUB=0x596066,TRIM=0x2b2f33,DARK=0x121416,HEAD=0xf3eed6,TAIL=0xa82a24,
  PLATE=0xd8d7cf,COVER=0xaeb4b8;
const NOSE_BOW=.1,CORNER=.3,CORNER_IN=.17,CREASE=Math.cos(52*Math.PI/180);

// paint=null marks the vertices that take the car's own colour. Faces added with `soft` share their normals with their
// neighbours, unless the two meet at more than the crease angle.
function mesher(T){
  const faces=[],color=new T.Color();
  const tri=(a,b,c,paint,hint,soft=false)=>{
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const l=Math.hypot(...n);
    if(l<1e-7)return;
    if(n[0]*hint[0]+n[1]*hint[1]+n[2]*hint[2]<0){[b,c]=[c,b];n=n.map(x=>-x);}
    faces.push({p:[a,b,c],n:[n[0]/l,n[1]/l,n[2]/l],area:l,paint,soft});
  };
  const quad=(a,b,c,d,paint,hint,soft)=>{tri(a,b,c,paint,hint,soft);tri(a,c,d,paint,hint,soft);};
  const finish=()=>{
    const at=new Map(),key=p=>`${Math.round(p[0]*1000)},${Math.round(p[1]*1000)},${Math.round(p[2]*1000)}`;
    for(const f of faces)if(f.soft)for(const p of f.p){const k=key(p);(at.get(k)??at.set(k,[]).get(k)).push(f);}
    const pos=[],norm=[],rgb=[],mask=[];
    for(const f of faces){
      color.set(f.paint??0xffffff);
      for(const p of f.p){
        let [x,y,z]=f.n;
        if(f.soft){
          x=y=z=0;
          for(const o of at.get(key(p)))if(o.n[0]*f.n[0]+o.n[1]*f.n[1]+o.n[2]*f.n[2]>CREASE){x+=o.n[0]*o.area;y+=o.n[1]*o.area;z+=o.n[2]*o.area;}
          const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
        }
        pos.push(...p);norm.push(x,y,z);rgb.push(color.r,color.g,color.b);mask.push(f.paint==null?1:0);
      }
    }
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',pos,3],['normal',norm,3],['color',rgb,3],['paint',mask,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    return g;
  };
  return {tri,quad,finish};
}
const mix=(a,b,t)=>a+(b-a)*t;
// The height of a polyline of [x,y] (x rising) at x.
function along(line,x){
  let i=1;
  while(i<line.length-1&&line[i][0]<x)i++;
  const [a,b]=[line[i-1],line[i]];
  return mix(a[1],b[1],Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0]||1))));
}
const stations=list=>[...list].sort((a,b)=>a-b).filter((x,i,all)=>!i||x-all[i-1]>.02);

export function carShape(T,type,level='near'){
  const covered=type==='cover',k=CAR_TYPES[covered?'hatch':type],near=level==='near'&&!covered;
  const m=mesher(T),{tri,quad}=m,L=k.L/2,w=k.W/2,paint=covered?COVER:null,body=k.axle;
  // Seen from above the corners are rounded and the nose and the tail bow.
  const fromEnd=x=>Math.max(0,L-Math.abs(x));
  const half=x=>{const t=Math.max(0,CORNER-fromEnd(x))/CORNER;return w-CORNER_IN*(1-Math.sqrt(1-t*t*.96));};
  const bowed=(x,z)=>{const f=Math.max(0,1-fromEnd(x)/.45);return x-Math.sign(x)*NOSE_BOW*f*Math.min(1,(z/w)**2);};
  const P=(x,y,z)=>[bowed(x,z),y,z];
  // Bonnet, shoulder and boot line, and the lower edge with the wheel arches.
  const top=[[-L,k.belt-.14],[-L+.1,k.belt],[k.rear[1],k.belt+.015],[0,k.belt],[k.front[0],k.belt-.01],
    [(k.front[0]+L)/2+.1,mix(k.belt,k.nose,.6)],[L-.14,k.nose],[L,k.nose-.13]];
  const bottom=x=>{
    let y=fromEnd(x)<.16?.3+(.16-fromEnd(x))*.5:.27;
    for(const a of [-body,body]){const d=Math.abs(x-a);if(d<k.arch)y=Math.max(y,k.R+Math.sqrt(k.arch*k.arch-d*d));}
    return y;
  };
  // The cross-section at x, from the sill up to the middle of the bonnet: [y, half width].
  const section=x=>{
    const b=bottom(x),t=along(top,x),h=half(x);
    const y1=b+.07,y2=Math.max(.6,y1+.04),y4=Math.max(t,y2+.04),y3=Math.max(y2+.02,y4-.1);
    return [[b,h-.08],[y1,h-.012],[Math.min(y2,y3),h],[y3,h-.012],[y4,h-.075],[y4+.028,(h-.075)*.6],[y4+.04,0]];
  };
  // End tuck per level, so bumpers and the top of the tail are rounded.
  const TUCK=[.06,.005,0,.012,.07,.09,.1];
  const at=(x,i,side)=>{
    // spread over 30 cm, so that no station passes its neighbour
    const [y,z]=section(x)[i],end=Math.max(0,1-fromEnd(x)/.3);
    return P(x-Math.sign(x)*TUCK[i]*end,y,side*z);
  };
  const xs=stations([-L,L,-L+.06,L-.06,-L+.15,L-.15,-L+.3,L-.3,k.front[0],k.rear[1],0,
    ...(near?[-L+.02,L-.02,(k.front[0]+L)/2+.1,-.55,.55]:[]),
    ...[-body,body].flatMap(a=>(near?[-1,-.87,-.6,-.3,0,.3,.6,.87,1]:[-1,-.55,.55,1]).map(f=>a+f*k.arch))]
    .filter(x=>Math.abs(x)<=L));
  const rows=near?[0,1,2,3,4,5,6]:[0,2,4,5,6];
  const skin=(x,i,j)=>{
    const d=fromEnd(x),arch=Math.min(Math.abs(x-body),Math.abs(x+body))<k.arch;
    if(covered)return paint;
    if(j<=1)return TRIM;                                              // sill, arch lips and bumper bottoms
    if(j===2&&near&&arch)return TRIM;
    if(x>0&&d<.24&&j===4)return HEAD;
    return paint;
  };
  for(let n=1;n<xs.length;n++){
    const a=xs[n-1],b=xs[n],mid=(a+b)/2;
    for(let r=1;r<rows.length;r++){
      const i=rows[r-1],j=rows[r];
      for(const s of [-1,1])quad(at(a,i,s),at(b,i,s),at(b,j,s),at(a,j,s),skin(mid,i,j),[0,j>4?1:.15,j>4?s*.2:s],true);
    }
    // The roof of the wheel arch, from the body's edge in to the dark wall, so that nobody sees through.
    if(near&&Math.min(Math.abs(mid-body),Math.abs(mid+body))<k.arch)for(const s of [-1,1])
      quad(at(a,0,s),at(b,0,s),[b,bottom(b),s*(w-.27)],[a,bottom(a),s*(w-.27)],DARK,[0,-1,0]);
  }
  // Nose and tail faces: the section closed across, in strips so that they bow.
  for(const e of [-1,1]){
    const x=e*L,sec=section(x),z4=sec[4][1];
    const row=i=>[-1,-sec[5][1]/z4,0,sec[5][1]/z4,1].map(f=>{const p=at(x,i,Math.sign(f)||1);return P(x-e*TUCK[i],p[1],f*sec[i][1]);});
    const cap=rows.filter(i=>i<=4).map(row);
    cap.push([at(x,4,-1),at(x,5,-1),at(x,6,1),at(x,5,1),at(x,4,1)]);
    const levels=[...rows.filter(i=>i<=4),6];
    for(let r=1;r<cap.length;r++){
      const i=levels[r-1],j=levels[r];
      for(let c=0;c<4;c++){
        const outer=c===0||c===3;
        let color=covered?paint:j<=1?TRIM:paint;
        if(!covered&&e>0&&outer&&j===4)color=HEAD;
        if(!covered&&e>0&&!outer&&(j===2||j===3))color=DARK;          // air intake
        quad(cap[r-1][c],cap[r-1][c+1],cap[r][c+1],cap[r][c],color,[e,0,0],true);
      }
    }
  }
  // Tail lamps: one clean shape laid on the body, wrapping round the corner. Its points lie on the faces below it.
  if(!covered){
    const tail=(x,level,s)=>{
      const i=Math.floor(level),j=rows.find(r=>r>=level),h=rows.filter(r=>r<=i).pop();
      const a=at(x,h,s),b=at(x,j,s),f=j===h?0:(level-h)/(j-h);
      return a.map((v,n)=>mix(v,b[n],f));
    };
    const low=2.6,high=4,out=.007;
    for(const s of [-1,1]){
      const side=(x,level)=>{const p=tail(x,level,s);p[2]+=s*out;p[0]-=out*.5;return p;};
      const back=level=>{                                             // on the tail face, a little way in from the corner
        const p=tail(-L,level,s),z=p[2]*.6;
        return [bowed(-L+mix(TUCK[3],TUCK[4],Math.max(0,level-3)),Math.abs(z))-out,p[1],z];
      };
      quad(back(low+.1),side(-L,low),side(-L,high),back(high),TAIL,[-1,0,0]);
      const path=near?[[-L,low,high],[-L+.06,low,high],[-L+.15,low+.2,high],[-L+.25,3.4,3.8]]:[[-L,low,high],[-L+.06,low,high],[-L+.2,3.2,3.9]];
      for(let n=1;n<path.length;n++){
        const [x0,l0,h0]=path[n-1],[x1,l1,h1]=path[n];
        quad(side(x0,l0),side(x1,l1),side(x1,h1),side(x0,h0),TAIL,[-.4,0,s]);
      }
    }
  }
  // Glasshouse: a raked and curved screen, an arched roof and a curved rear window, leaning in towards the top.
  const rf=k.rear[0],rt=k.rear[1],ft=k.front[1],ff=k.front[0],rise=k.H-k.belt;
  const roof=[[rf,along(top,rf)-.01],[mix(rf,rt,.45),k.belt+rise*.64],[rt,k.H-.09],[mix(rt,ft,.25),k.H-.022],[mix(rt,ft,.6),k.H],
    [ft,k.H-.055],[mix(ft,ff,.45),k.belt+rise*.6],[ff,along(top,ff)-.01]];
  const gx=stations([...roof.map(p=>p[0]),...(near?[mix(rf,rt,.72),mix(rt,ft,.92),mix(ft,ff,.18),mix(ft,ff,.74),
    ...k.posts.flatMap(x=>[x-.045,x+.045])]:[])]);
  const lo=w-.075,house=x=>{
    const h=along(roof,x),base=along(top,x)-.01,tall=Math.max(0,h-base);
    const zb=Math.min(lo,half(x)-.075),lean=y=>zb-(y-base)*.2;
    const y1=base+Math.min(.04,tall*.3),y2=Math.max(y1,h-.095),y3=Math.max(y2,h-.03);
    return [[base,zb],[y1,lean(y1)],[y2,lean(y2)],[y3,lean(y3)-.045],[Math.max(y3,h)+.012,(lean(y3)-.045)*.6],[Math.max(y3,h)+.022,0]];
  };
  const hr=near?[0,1,2,3,4,5]:[0,2,3,5];
  for(let n=1;n<gx.length;n++){
    const a=gx[n-1],b=gx[n],mid=(a+b)/2,A=house(a),B=house(b);
    const screen=mid>ft||mid<rt,post=k.posts.some(x=>Math.abs(mid-x)<.05);
    for(let r=1;r<hr.length;r++){
      const i=hr[r-1],j=hr[r];
      let color=paint;
      if(!covered&&j===2&&!post&&mid>rf+.12&&mid<ff-.1)color=GLASS;
      if(!covered&&screen&&j>3&&Math.min(A[5][0],B[5][0])>k.belt+.08)color=GLASS;
      for(const s of [-1,1])quad(P(a,A[i][0],s*A[i][1]),P(b,B[i][0],s*B[i][1]),P(b,B[j][0],s*B[j][1]),P(a,A[j][0],s*A[j][1]),
        color,[screen?Math.sign(mid)*.3:0,j>3?1:.2,j>3?0:s],true);
    }
  }
  // Wheels inside the arches: tread, shoulder and side wall of the tyre, then the rim with five spokes. A dark wall
  // behind each arch closes the see-through.
  const sides=near?18:8,outer=w-.045;
  for(const x of [-k.axle,k.axle])for(const s of [-1,1]){
    const p=(i,r,z)=>[x+r*Math.cos(i*2*Math.PI/sides),k.R+r*Math.sin(i*2*Math.PI/sides),s*z];
    const rings=near?[[k.R,outer-.19],[k.R,outer-.035],[k.R-.03,outer],[k.R*.74,outer+.012],[k.R*.66,outer-.008]]
      :[[k.R,outer-.19],[k.R,outer],[k.R*.66,outer]];
    for(let i=0;i<sides;i++){
      const a=(i+.5)*2*Math.PI/sides,n=[Math.cos(a),Math.sin(a),0],face=[0,0,s];
      if(!covered)for(let r=1;r<rings.length;r++){
        const [r0,z0]=rings[r-1],[r1,z1]=rings[r];
        quad(p(i,r0,z0),p(i+1,r0,z0),p(i+1,r1,z1),p(i,r1,z1),TYRE,r<2?n:[n[0]*.3,n[1]*.3,s],true);
      }
      if(!near){tri([x,k.R,s*(outer-.01)],p(i,k.R*.66,outer),p(i+1,k.R*.66,outer),covered?TYRE:RIM,face);continue;}
      quad(p(i,k.R*.66,outer-.008),p(i+1,k.R*.66,outer-.008),p(i+1,k.R*.55,outer-.004),p(i,k.R*.55,outer-.004),RIM,face);
      tri([x,k.R,s*(outer-.05)],p(i,k.R*.55,outer-.045),p(i+1,k.R*.55,outer-.045),DARK,face);
    }
    if(near){
      for(let i=0;i<5;i++){
        const a=Math.PI/2+i*2*Math.PI/5,q=(r,d,z)=>[x+r*Math.cos(a+d),k.R+r*Math.sin(a+d),s*z];
        quad(q(k.R*.12,-.7,outer),q(k.R*.57,-.16,outer-.008),q(k.R*.57,.16,outer-.008),q(k.R*.12,.7,outer),RIM,[0,0,s]);
      }
      for(let i=0;i<10;i++){
        const q=j=>[x+k.R*.16*Math.cos(j*Math.PI/5),k.R+k.R*.16*Math.sin(j*Math.PI/5),s*(outer+.002)];
        tri([x,k.R,s*(outer+.012)],q(i),q(i+1),HUB,[0,0,s]);
      }
    }
    const z=s*(w-.27),r=k.arch-.01;
    quad([x-r,.27,z],[x+r,.27,z],[x+r,k.R+k.arch,z],[x-r,k.R+k.arch,z],DARK,[0,0,s]);
  }
  if(covered)return m.finish();
  // Blank plates.
  for(const e of [-1,1]){
    const x=e*(L+.008),y0=e>0?.36:.6,y1=y0+.13;
    quad([x,y0,-.18],[x,y0,.18],[x,y1,.18],[x,y1,-.18],PLATE,[e,0,0]);
  }
  if(!near)return m.finish();
  // Door gaps, handles, the trim under the windows and the mirrors.
  for(const s of [-1,1]){
    const face=(x,y)=>{
      const sec=section(x);let i=1;
      while(i<4&&sec[i][0]<y)i++;
      const [a,b]=[sec[i-1],sec[i]];
      return s*(mix(a[1],b[1],Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0]||1))))+.004);
    };
    const flat=(x0,x1,y0,y1,color)=>quad([x0,y0,face(x0,y0)],[x1,y0,face(x1,y0)],[x1,y1,face(x1,y1)],[x0,y1,face(x0,y1)],color,[0,0,s]);
    const front=k.axle-k.arch-.04,rear=-k.axle+k.arch+.04;
    for(const x of [front,k.posts[0],rear]){
      const cuts=section(x).map(p=>p[0]).filter(y=>y>.4&&y<k.belt-.06),ys=[.4,...cuts,k.belt-.04];
      for(let i=1;i<ys.length;i++)flat(x-.006,x+.006,ys[i-1],ys[i],DARK);
    }
    for(const x of [k.posts[0],rear])flat(x+.1,x+.26,k.belt-.19,k.belt-.15,TRIM);
    const mx=ff-.2,my=k.belt+.03,za=s*(w-.09),zb=s*(w+.09);
    const shell=[[mx-.06,my],[mx+.04,my-.01],[mx+.085,my+.05],[mx+.05,my+.12],[mx-.03,my+.135],[mx-.065,my+.09]];
    for(let i=0;i<shell.length;i++){
      const a=shell[i],b=shell[(i+1)%shell.length];
      quad([...a,za],[...b,za],[...b,zb],[...a,zb],paint,[b[1]-a[1],a[0]-b[0],0],true);
      tri([mx,my+.06,zb+s*.012],[...a,zb],[...b,zb],paint,[0,0,s],true);
    }
    quad([mx-.067,my+.015,za],[mx-.067,my+.015,zb],[mx-.067,my+.095,zb],[mx-.067,my+.095,za],GLASS,[-1,0,0]);
  }
  return m.finish();
}

// The far meshes of the whole row, in the coordinates of `group` (origin in world metres, `scale` units per metre):
// one merged mesh and one soft contact shadow under them. Returns the cars with `hide(on)` for the near ones.
export function buildParkedCars(T,group,cars,{origin,scale,material}){
  const pos=[],norm=[],rgb=[],shade=[],shadeColor=[],list=[];
  const matrix=new T.Matrix4(),turn=new T.Matrix3(),v=new T.Vector3(),tint=new T.Color(),dummy=new T.Object3D();
  const put=(out,p)=>out.push((p.x-origin.x)*scale,(p.y-origin.y)*scale,(p.z-origin.z)*scale);
  for(const [index,car] of cars.entries()){
    const type=car.covered?'cover':car.type??carType(index),g=carShape(T,type,'far');
    dummy.position.set(car.x,car.y,car.z);dummy.rotation.set(0,-Math.atan2(car.tz,car.tx),car.pitch??0);dummy.updateMatrix();
    matrix.copy(dummy.matrix);turn.getNormalMatrix(matrix);tint.set(car.color);
    const a=g.attributes,start=pos.length/3;
    for(let i=0;i<a.position.count;i++){
      put(pos,v.fromBufferAttribute(a.position,i).applyMatrix4(matrix));
      v.fromBufferAttribute(a.normal,i).applyMatrix3(turn).normalize();norm.push(v.x,v.y,v.z);
      const own=a.paint.getX(i);
      rgb.push(own?tint.r:a.color.getX(i),own?tint.g:a.color.getY(i),own?tint.b:a.color.getZ(i));
    }
    g.dispose();
    // Two rings of an octagon: dark under the body, fading out past it.
    const k=CAR_TYPES[type==='cover'?'hatch':type],l=k.L/2,w=k.W/2;
    const ring=(e,cut)=>[[l+e-cut,-w-e],[l+e,-w-e+cut],[l+e,w+e-cut],[l+e-cut,w+e],[-l-e+cut,w+e],[-l-e,w+e-cut],[-l-e,-w-e+cut],[-l-e+cut,-w-e]];
    const inner=ring(-.18,.25),outer=ring(.28,.55);
    const corner=(p,alpha)=>{put(shade,v.set(p[0],.012,p[1]).applyMatrix4(matrix));shadeColor.push(0,0,0,alpha);};
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      corner([0,0],.5);corner(inner[j],.42);corner(inner[i],.42);
      corner(inner[i],.42);corner(inner[j],.42);corner(outer[j],0);
      corner(inner[i],.42);corner(outer[j],0);corner(outer[i],0);
    }
    list.push({...car,type,start,count:pos.length/3-start});
  }
  if(!list.length)return list;
  const mesh=(name,attributes,mat)=>{
    const g=new T.BufferGeometry();
    for(const [key,data,n] of attributes)g.setAttribute(key,new T.Float32BufferAttribute(data,n));
    g.computeBoundingSphere();
    const o=new T.Mesh(g,mat);o.name=name;group.add(o);return o;
  };
  const far=mesh('Parked cars',[['position',pos,3],['normal',norm,3],['color',rgb,3]],material);
  mesh('Parked car shadows',[['position',shade,3],['color',shadeColor,4]],
    new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));
  const at=far.geometry.attributes.position;
  for(const car of list){
    let saved=null;
    car.hide=on=>{
      if(on&&!saved){
        saved=new Float32Array(car.count);
        for(let i=0;i<car.count;i++){saved[i]=at.getY(car.start+i);at.setY(car.start+i,-1e7);}
      }else if(!on&&saved){
        for(let i=0;i<car.count;i++)at.setY(car.start+i,saved[i]);
        saved=null;
      }else return;
      at.needsUpdate=true;
    };
  }
  return list;
}
