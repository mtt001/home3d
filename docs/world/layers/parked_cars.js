// Low-poly parked cars: a hatchback, an SUV and a van, each in a near and a far version, and the covered one.
// Metres, +X forward, +Y up from the ground. Blank plates, no marks. All parked cars far from the lens are one
// merged mesh; the few beside it are instanced per type (near_vehicles.js), which hides their part of that mesh.

export const CAR_TYPES={
  //      length width roof  belt  nose  axle wheel arch   windscreen foot/top, rear window foot/top, door posts
  hatch:{L:3.85,W:1.68,H:1.48,belt:.93,nose:.77,axle:1.2,R:.3,arch:.37,front:[.95,.2],rear:[-1.86,-1.6],posts:[-.38]},
  suv:{L:4.35,W:1.72,H:1.68,belt:1.03,nose:.9,axle:1.37,R:.33,arch:.41,front:[1.05,.4],rear:[-2.13,-1.98],posts:[-.3,-1.35]},
  van:{L:4.38,W:1.7,H:1.92,belt:1.1,nose:.98,axle:1.4,R:.31,arch:.38,front:[1.6,.95],rear:[-2.17,-2.13],posts:[.3,-.85]}
};
export const carType=index=>['hatch','suv','van'][index%3];

const GLASS=0x2b3b49,TYRE=0x1b1d20,RIM=0xaab2ba,HUB=0x596066,TRIM=0x2b2f33,DARK=0x121416,HEAD=0xf3eed6,TAIL=0x9e2b25,
  PLATE=0xd8d7cf,COVER=0xaeb4b8;

// paint=null marks the vertices that take the car's own colour.
function mesher(T){
  const pos=[],norm=[],rgb=[],mask=[],color=new T.Color();
  const tri=(a,b,c,paint,hint)=>{
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const l=Math.hypot(...n);
    if(l<1e-9)return;
    if(n[0]*hint[0]+n[1]*hint[1]+n[2]*hint[2]<0){[b,c]=[c,b];n=n.map(x=>-x);}
    color.set(paint??0xffffff);
    for(const p of [a,b,c]){
      pos.push(...p);norm.push(n[0]/l,n[1]/l,n[2]/l);rgb.push(color.r,color.g,color.b);mask.push(paint==null?1:0);
    }
  };
  const quad=(a,b,c,d,paint,hint)=>{tri(a,b,c,paint,hint);tri(a,c,d,paint,hint);};
  return {tri,quad,pos,norm,rgb,mask};
}

export function carShape(T,type,level='near'){
  const covered=type==='cover',k=CAR_TYPES[covered?'hatch':type],near=level==='near'&&!covered;
  const m=mesher(T),{tri,quad}=m,L=k.L/2,w=k.W/2,c=near?.05:0;
  const paint=covered?COVER:null;
  // Side outline of the body below the windows, counter-clockwise, with the wheel arches cut out of it.
  const outline=[[-L+.06,.26]],arched=new Set();
  for(const x of [-k.axle,k.axle]){
    const n=near?8:4;
    for(let i=0;i<=n;i++){
      const a=Math.PI*(1-i/n);
      arched.add(outline.length);
      outline.push([x+k.arch*Math.cos(a),Math.max(.26,k.R+k.arch*Math.sin(a))]);
    }
  }
  outline.push([L-.07,.27],[L,.45],[L-.02,k.nose-.13],[L-.13,k.nose],[k.front[0],k.belt],
    [-L+.06,k.belt+.02],[-L,k.belt-.14],[-L,.4]);
  const count=outline.length;
  // Outward normal of edge i and the outline pulled in by the chamfer.
  const out=outline.map((p,i)=>{
    const q=outline[(i+1)%count],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
    return [(q[1]-p[1])/l,-(q[0]-p[0])/l];
  });
  const inset=outline.map((p,i)=>{
    const a=out[(i+count-1)%count],b=out[i],x=a[0]+b[0],y=a[1]+b[1],d=Math.max(.6,1+a[0]*b[0]+a[1]*b[1]);
    return [p[0]-c*x/d,p[1]-c*y/d];
  });
  const faces=T.ShapeUtils.triangulateShape(inset.map(p=>new T.Vector2(...p)),[]);
  for(const s of [-1,1]){
    for(const f of faces)tri(...f.map(i=>[...inset[i],s*w]),paint,[0,0,s]);
    if(c)for(let i=0;i<count;i++){
      const j=(i+1)%count;
      quad([...inset[i],s*w],[...inset[j],s*w],[...outline[j],s*(w-c)],[...outline[i],s*(w-c)],paint,[...out[i],s]);
    }
  }
  for(let i=0;i<count;i++){
    const j=(i+1)%count,inner=arched.has(i)&&arched.has(j);
    quad([...outline[i],w-c],[...outline[j],w-c],[...outline[j],c-w],[...outline[i],c-w],inner?DARK:paint,[...out[i],0]);
  }
  // Glasshouse: painted roof and pillars, narrower at the top, with the glass set on each face.
  const lo=w-.06,hi=w-.19,rise=k.H-k.belt;
  const zAt=y=>lo+(hi-lo)*(y-k.belt)/rise;
  const foot=[[k.rear[0],k.belt],[k.front[0]-.04,k.belt-.01]],top=[[k.rear[1],k.H],[k.front[1],k.H]];
  const at=(p,s,off=0)=>[p[0],p[1],s*(zAt(p[1])+off)];
  for(const s of [-1,1])quad(at(foot[0],s),at(foot[1],s),at(top[1],s),at(top[0],s),paint,[0,.2,s]);
  quad(at(top[0],-1),at(top[1],-1),at(top[1],1),at(top[0],1),paint,[0,1,0]);
  const end=(i,glass)=>{
    const a=foot[i],b=top[i],sign=i?1:-1,n=[sign*(b[1]-a[1]),-sign*(b[0]-a[0])],l=Math.hypot(...n)||1;
    n[0]/=l;n[1]/=l;
    quad(at(a,-1),at(a,1),at(b,1),at(b,-1),paint,[...n,0]);
    if(!glass)return;
    const p=(t,s)=>{const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;return [x+n[0]*.008,y+n[1]*.008,s*(zAt(y)-.07)];};
    quad(p(.08,-1),p(.08,1),p(.9,1),p(.9,-1),GLASS,[...n,0]);
  };
  end(1,!covered);end(0,!covered);
  if(!covered){
    const y0=k.belt+.035,y1=k.H-.09;
    const edge=(i,y,d)=>foot[i][0]+(top[i][0]-foot[i][0])*(y-k.belt)/rise+d;
    for(const s of [-1,1]){
      const posts=near?[...k.posts].reverse():[];
      let from=[edge(0,y0,.09),edge(0,y1,.09)];
      for(const x of [...posts,null]){
        const to=x===null?[edge(1,y0,-.09),edge(1,y1,-.09)]:[x-.045,x-.045];
        const a0=Math.max(from[0],edge(0,y0,.09)),a1=Math.max(from[1],edge(0,y1,.09));
        const b0=Math.min(to[0],edge(1,y0,-.09)),b1=Math.min(to[1],edge(1,y1,-.09));
        if(b0>a0+.05&&b1>a1+.02)
          quad(at([a0,y0],s,.007),at([b0,y0],s,.007),at([b1,y1],s,.007),at([a1,y1],s,.007),GLASS,[0,.2,s]);
        if(x!==null)from=[x+.045,x+.045];
      }
    }
  }
  // Wheels, inside the arches: tread, tyre wall, rim and hub. A dark wall behind each arch closes the see-through.
  const sides=near?14:8,outer=w-.035;
  for(const x of [-k.axle,k.axle])for(const s of [-1,1]){
    const p=(i,r,z)=>[x+r*Math.cos(i*2*Math.PI/sides),k.R+r*Math.sin(i*2*Math.PI/sides),s*z];
    for(let i=0;i<sides;i++){
      const a=(i+.5)*2*Math.PI/sides,n=[Math.cos(a),Math.sin(a),0],face=[0,0,s];
      if(!covered)quad(p(i,k.R,outer),p(i+1,k.R,outer),p(i+1,k.R,outer-.2),p(i,k.R,outer-.2),TYRE,n);
      quad(p(i,k.R,outer),p(i+1,k.R,outer),p(i+1,k.R*.66,outer),p(i,k.R*.66,outer),TYRE,face);
      tri([x,k.R,s*(outer-.015)],p(i,k.R*.66,outer),p(i+1,k.R*.66,outer),covered?TYRE:RIM,face);
      if(near)tri([x,k.R,s*(outer+.008)],p(i,k.R*.2,outer-.008),p(i+1,k.R*.2,outer-.008),HUB,face);
    }
    const z=s*(w-.26),r=k.arch-.01;
    quad([x-r,.26,z],[x+r,.26,z],[x+r,k.R+r*.8,z],[x-r,k.R+r*.8,z],DARK,[0,0,s]);
  }
  if(covered)return finish(T,m);
  // Lamps set in a dark surround, bumpers, blank plates.
  const end2=(s,z0,z1,y0,y1,off,color)=>quad([s*(L+off),y0,z0],[s*(L+off),y0,z1],[s*(L+off),y1,z1],[s*(L+off),y1,z0],color,[s,0,0]);
  for(const s of [-1,1]){
    end2(s,-(w-.07),w-.07,.29,.46,.006,TRIM);
    end2(s,-.19,.19,s>0?.32:.52,s>0?.43:.63,.016,PLATE);
    for(const side of [-1,1]){
      const y=s>0?k.nose-.22:k.belt-.3,h=s>0?.11:.15;
      if(near)end2(s,side*(w-.42),side*(w-.08),y-.02,y+h+.02,.004,DARK);
      end2(s,side*(w-.4),side*(w-.1),y,y+h,.009,s>0?HEAD:TAIL);
    }
  }
  if(!near)return finish(T,m);
  end2(1,-.32,.32,k.nose-.27,k.nose-.14,.005,DARK);
  // Sill and bumper lines, door gaps, handles and mirrors.
  for(const s of [-1,1]){
    const z=s*(w+.004);
    const flat=(x0,x1,y0,y1,color)=>quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],color,[0,0,s]);
    flat(-k.axle+k.arch,k.axle-k.arch,.27+c,.38,TRIM);
    const front=k.axle-k.arch-.04,rear=-k.axle+k.arch+.04,posts=[front,k.posts[0],rear];
    for(const x of posts)flat(x-.007,x+.007,.38,k.belt-.04,DARK);
    for(const x of [k.posts[0],rear])flat(x+.1,x+.27,k.belt-.19,k.belt-.15,TRIM);
    flat(-k.axle+k.arch,k.axle-k.arch,k.belt-.055,k.belt-.043,DARK);
    const mx=k.front[0]-.2,my=k.belt+.03,za=s*(w-.03),zb=s*(w+.1);
    const box=[[mx-.06,my],[mx+.07,my],[mx+.04,my+.13],[mx-.06,my+.13]];
    for(let i=0;i<4;i++){
      const a=box[i],b=box[(i+1)%4];
      quad([...a,za],[...b,za],[...b,zb],[...a,zb],paint,[b[1]-a[1],a[0]-b[0],0]);
    }
    quad([...box[0],zb],[...box[1],zb],[...box[2],zb],[...box[3],zb],paint,[0,0,s]);
    quad([mx-.062,my+.015,za],[mx-.062,my+.015,zb],[mx-.062,my+.115,zb],[mx-.062,my+.115,za],GLASS,[-1,0,0]);
  }
  return finish(T,m);
}
function finish(T,m){
  const g=new T.BufferGeometry();
  for(const [key,data,n] of [['position',m.pos,3],['normal',m.norm,3],['color',m.rgb,3],['paint',m.mask,1]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,n));
  return g;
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
