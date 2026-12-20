let weave={};
export function setRoomSurfaces(module){weave=module??{};}
// Reusable procedural finishes. All distances in cm. No image assets.
const materialCache=new WeakMap();
export function indoorFinish(T,kind='wood',base='#98643a'){
  let cache=materialCache.get(T);if(!cache){cache=new Map();materialCache.set(T,cache)}
  const key=`${kind}:${base}`;if(cache.has(key))return cache.get(key);
  let mat;
  if(kind==='floor'){
    // World-aligned 11.4 cm boards. The same repeat and origin across doorways.
    const {map}=timber(T,base,false,true);
    map.repeat.set(1/182,1/182);
    mat=new T.MeshStandardMaterial({map,roughness:.61,envMapIntensity:.47,bumpMap:map,bumpScale:.072,side:T.DoubleSide});
  }else if(kind==='tile'||kind==='linen'){
    const map=weave.surfaceMap?.(T,kind);
    if(map){
      map.wrapS=map.wrapT=T.RepeatWrapping;
      const repeat=kind==='tile'?1/30:2;
      map.repeat.set(repeat,repeat);
    }
    mat=new T.MeshStandardMaterial({color:base,map,roughness:kind==='tile' ? .39:.93,
      bumpMap:map,bumpScale:kind==='tile' ? .088:.04,side:T.DoubleSide});
    if(kind==='linen'&&mat.color?.isColor){
      // Retain the dye contrast of pastel fabric under the ACES shoulder.
      const dye=mat.color;
      if(Math.max(dye.r,dye.g,dye.b)-Math.min(dye.r,dye.g,dye.b)>.12)
        dye.offsetHSL(0,.13,-.055);
    }
  }else if(kind==='basin'){
    mat=new T.MeshStandardMaterial({color:base,metalness:.54,roughness:.35});
    weave.basin?.(mat);
  }else if(kind==='cooktop'){
    mat=new T.MeshStandardMaterial({color:base,metalness:.17,roughness:.14});
    weave.satin?.(mat);
  }else if(kind==='metal'){
    mat=new T.MeshStandardMaterial({color:base,roughness:.28,metalness:.58});
    weave.satin?.(mat);
  }else if(kind==='glass'){
    mat=new T.MeshStandardMaterial({color:base,roughness:.36,transparent:true,opacity:.56,depthWrite:false});
    weave.satin?.(mat);

  }else{
    const {map}=timber(T,base,true);
    mat=new T.MeshStandardMaterial({map,roughness:.54,bumpMap:map,bumpScale:.075});
  }
  if(kind==='floor'||kind==='wood')weave.grainNormal?.(T,mat,kind==='wood');
  if(kind==='linen')weave.threadSheen?.(mat);
  cache.set(key,mat);
  return mat;
}
export function timber(T,base,across=false,planks=false){
  const cv=document.createElement('canvas');cv.width=cv.height=512;
  const c=cv.getContext('2d');c.fillStyle=base;c.fillRect(0,0,512,512);
  if(across){c.translate(512,0);c.rotate(Math.PI/2)}
  for(let i=0;i<1024;i++){
    const x=i*.5, bend=4*Math.sin(x*.15)+2*Math.sin(x*.53);
    c.strokeStyle=i%7<3?'#451b0a18':'#ffdfa313';c.lineWidth=.3+(i*7%13)*.085;
    c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+bend,144,x-bend,358,x,512);c.stroke();
  }
  // Long growth rings, tapered at both ends across the board.
  for(let i=0;i<9;i++){
    const x=16+32*(i*7%16),y=123+(i*113%260);
    for(let k=1;k<8;k++){
      c.strokeStyle=k%2?'#49230c32':'#ffe6bb26';c.lineWidth=.8;
      c.beginPath();c.moveTo(x,y-k*16);
      c.bezierCurveTo(x+k*2,y-9,x+k*1.7,y+14,x,y+k*16);
      c.bezierCurveTo(x-k*1.5,y+13,x-k*1.8,y-11,x,y-k*16);c.stroke();
    }
  }
  if(planks)for(let i=0;i<16;i++){
    c.fillStyle=['#3a0d0017','#ffcd8a14','#31080008'][i%3];c.fillRect(32*i,0,32,512);
    c.fillStyle='#34170677';c.fillRect(i*32,0,1.3,512);c.fillRect(i*32,(i*203)%512,32,1);
  }
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  return new T.MeshLambertMaterial({map});
}

// Consolidate small opaque components within a single selectable item.
export function batchParts(T,g){
  const xyz=[],rgb=[],normals=[];
  for(const m of [...g.children]){
    if(!m.isMesh||m.material.map||m.material.transparent||m.material.vertexColors)continue;
    m.updateMatrix();
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    const {position,normal}=geo.attributes,c=m.material.color;
    for(let i=0;i<position.count;i++){
      xyz.push(position.getX(i),position.getY(i),position.getZ(i));
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));rgb.push(c.r,c.g,c.b);
    }
    geo.dispose();g.remove(m);
  }
  if(!xyz.length)return;
  const geo=new T.BufferGeometry();
  for(const [key,data] of [['position',xyz],['color',rgb],['normal',normals]])geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
  mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
}

export function ledgeDetails(T,parent,x1,x2,x3,x4,top,base){
  const parts=new T.Group();
  const place=(geo,x,y,z,color)=>{
    const m=new T.Mesh(geo,new T.MeshLambertMaterial({color}));m.position.set(x,y,z);parts.add(m);return m;
  };
  const box=(w,h,d,...p)=>place(new T.BoxGeometry(w,h,d),...p);
  const cream='#eee4cd',oak='#814722',ink='#3c3935';
  const books=['#793133','#31514c','#b78447','#605b52',cream,'#314663'];
  for(const [a,b] of [[x1,x2],[x3,x4]]){
    for(let row=0;row<3;row++){
      const bottom=base+(row?(top-base)*row/3+1:4);
      for(let i=0;i<9;i++){
        const h=15+(i*5+row*3)%10;
        box(4,h,16,a+9+i*5,bottom+h/2,12,books[(i+row)%6]);
      }
    }
  }
  // Table calendar and two small standing frames, blank picture inserts.
  const y=top+4;
  box(24,1,11,x2+8,y+.5,11,oak);
  box(22,15,.6,x2+8,y+8.2,14,cream).rotation.x=-.21;
  for(let i=0;i<5;i++)box(18,.35,.4,x2+8,y+3+2*i,15.5-.42*i,'#ad947d');
  for(let i=0;i<2;i++){
    const x=x3-17+i*17;
    box(14,2,8,x,y+1,10,oak);box(13,16,1.5,x,y+10,10,ink);
    box(11,14,.4,x,y+10,10.9,cream);box(9,10,.3,x,y+10,11.2,i?'#73807b':'#ad8268');
  }
  // Soft toy with round ears, feet and muzzle.
  const ball=(x,b,z,r,col)=>place(new T.SphereGeometry(r,12,8),x1+x,y+b,z,col);
  ball(23,6,10,6,cream);ball(23,14,10,6.4,cream);
  for(const sign of [-1,1]){
    ball(23+sign*4.5,18,10,2.6,'#c39470');ball(23+sign*2.5,15,15.8,.64,ink);
    ball(23+sign*4,2.5,14,2.5,cream);
  }
  ball(23,12.7,16,2.4,'#e1b894');ball(23,13.2,18.2,.85,ink);
  batchParts(T,parts);parent.add(parts);
}

export function fan(T,g,w,h){
  const ivory='#e5e1d6',silver='#aaa9a4',r=w*.48,y=h-r-1;
  const add=(geo,color,x,cy,z)=>{
    const m=new T.Mesh(geo,new T.MeshLambertMaterial({color}));
    m.position.set(x,cy,z);g.add(m);return m;
  };
  add(new T.CylinderGeometry(r*.83,r*.94,3,36),ivory,0,1.5,0);
  add(new T.CylinderGeometry(2,3.3,27,16),ivory,0,16,0);
  add(new T.CylinderGeometry(1.4,1.4,y-26,12),silver,0,(y+26)/2,-2);
  add(new T.CylinderGeometry(6,6,15,22),ivory,0,y,-4).rotation.x=Math.PI/2;
  for(let j=0;j<5;j++){
    const a=j*Math.PI*.4;
    const blade=add(new T.SphereGeometry(1,12,8),'#c1bdb4',Math.cos(a)*r*.51,y+Math.sin(a)*r*.51,4);
    blade.scale.set(.43*r,.21*r,1);blade.rotation.z=a+.3;
  }
  for(const k of [.28,.65,1])add(new T.TorusGeometry(k*r,k===1?.7:.23,5,48),ivory,0,y,6.5);
  for(let i=0;i<30;i++)add(new T.BoxGeometry(.18,2*r,.18),ivory,0,y,6.6).rotation.z=i*Math.PI/30;
  add(new T.CylinderGeometry(5,5,6,28),silver,0,y,6).rotation.x=Math.PI/2;
  batchParts(T,g);
}

// A continuous fabric strip over the chair, including the rolled top and hem.
export function quilt(T,g,w,d,h){
  const cv=document.createElement('canvas');cv.width=256;cv.height=512;
  const c=cv.getContext('2d');c.fillStyle='#e9e0d4';c.fillRect(0,0,256,512);
  c.fillStyle='rgba(122,22,40,.74)';
  for(let i=0;i<512;i+=16){c.fillRect(0,i,256,8);c.fillRect(i,0,8,512)}
  c.fillStyle='#253851';c.fillRect(45,0,166,512);
  for(let x=50;x<211;x+=10)for(let y=1;y<512;y+=11){
    c.fillStyle='#c6c6ba';c.fillRect(x,y+((x/10)%2)*4,2,2);
  }
  for(const x of [52,194]){
    c.fillStyle='#d7d3c9';c.fillRect(x,0,10,512);
    for(let y=2;y<512;y+=8){c.fillStyle='#344460';c.fillRect(x+3,y,4,4)}
  }
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  const path=new T.CatmullRomCurve3([[h-12,-d/2+2],[h,-d/2+5],[h-1,-d/2+10],[53,-d/2+16],[48,-d/2+21],[48,d/2-10],[46,d/2-3],[41,d/2-1],[9,d/2-1]].map(([y,z])=>new T.Vector3(0,y,z)));
  const cloth=new T.PlaneGeometry(1,1,36,48),p=cloth.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=.5-p.getY(i),a=path.getPointAt(v),fold=Math.cos(35*u+v)*.65+u*u*4;
    p.setXYZ(i,u*(w-14),a.y+fold,a.z+Math.sin(43*u)*.65);
  }
  cloth.computeVertexNormals();
  g.add(new T.Mesh(cloth,new T.MeshLambertMaterial({map,side:T.DoubleSide})));
}

// Photo-based movable accessory, deliberately separate from the measured plan
// and existing shared-layout fingerprint. A saved placement takes precedence.
export const windowFan=Object.freeze({id:'客廳-7',category:'fan',name:'窗邊立扇',x:683,y:70,w:40,d:38,h:101,angle:.52,source:'客廳窗邊照片（推估）'});

export function windowShelf(T){
  const g=new T.Group();
  // Mounted on the window return. Local X points into the room, Z along wall.
  const block=(x,y,z,w,h,d,c)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:c}));
    m.position.set(x,y,z);g.add(m);return m;
  };
  block(11,101,-1,22,3,46,'#89502c');
  for(const z of [-17,17]){
    block(z>0?9.8:1,92,z,2,16,2,'#56493f');
    block(z>0?15:9,z>0?94:92,z,2,z>0?15:21,2,'#56493f').rotation.z=-Math.PI/4;
  }
  // The 8.8 cm return starts at plan z=35. The charm faces into the room.
  block(9.6,158,20,1,14,14,'#9b1d20').rotation.x=Math.PI/4;
  block(10.2,158,20,.5,4,4,'#ddba65').rotation.x=Math.PI/4;
  block(9.6,179,20,1,23,1,'#ad8645');
  block(16,190,20,14,1.5,1.5,'#ddd6bd');
  for(const [z,color,h] of [[-14,'#895b37',13],[-5,'#b78045',10],[7,'#d3b284',8],[15,'#e0d5bf',11]]){
    const jar=new T.Mesh(new T.CylinderGeometry(3,3.7,h,16),new T.MeshLambertMaterial({color}));
    jar.position.set(15,102.5+h/2,z);g.add(jar);
    block(15,103+h,z,6,1,6,'#473b32');
  }
  batchParts(T,g);return g;
}

export function woodRoom(name){
  return ['臥室1','凸窗','和室','餐廳','走道','玄關'].includes(name)||name.startsWith('客廳');
}

// Round only the edges. The central contact patch stays at the sofa-seat height.
export function paddedBox(T, mesh, radius, tucked=false) {
  const {width:w,height:h,depth:d}=mesh.geometry.parameters;
  const r=Math.min(radius,w*.24,h*.48,d*.24);
  const geo=new T.BoxGeometry(w,h,d,8,4,8);
  const {position,normal}=geo.attributes;
  const inner=new T.Vector3(w/2-r,h/2-r,d/2-r);
  const low=inner.clone().negate(), v=new T.Vector3(), core=v.clone(), n=v.clone();
  // Concentrate vertices at the seams rather than tessellating the whole face.
  const edge=(x,size)=>{
    const step=Math.round(Math.abs(x)*8/size);
    if(step<2)return x;
    return Math.sign(x)*(size/2-(4-step)*r/2);
  };
  for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i);
    v.set(edge(v.x,w),edge(v.y,h),edge(v.z,d));
    core.copy(v).clamp(low,inner);
    n.copy(v).sub(core).normalize();
    v.copy(core).addScaledVector(n,r);
    if(tucked && v.y>0){
      const hem=Math.max(0,1-Math.min(w/2-Math.abs(v.x),d/2-Math.abs(v.z))/5);
      v.y-=hem*(.55+.36*Math.sin(.31*v.x+.49*v.z));
    }
    position.setXYZ(i,v.x,v.y,v.z);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  mesh.geometry.dispose();
  mesh.geometry=geo;
  return mesh;
}
