// The Christmas tree in the living room (owner, 2026-12-24): a dressed tree in the free corner between
// the sofa bed and the white wall. December only, on the Taipei date. It is not furniture: nothing is
// saved, model.json is untouched. Walkers and dogs get it as an obstacle through `withTree`.
import {withRoomPieces} from './rooms_floor.js';
export const TREE={id:'xmas-tree',name:'聖誕樹',category:'xmastree',x:905,y:334,w:58,d:58,h:178,elev:0,angle:0,visible:true};
export const taipeiMonth=(now=Date.now())=>new Date(+now+28800000).getUTCMonth()+1;
let festive=()=>taipeiMonth()===12;
/** Another switch for the season (四季生活) can take over the date. */
export const setFestive=fn=>{festive=fn;};

/** The corner is free: no visible piece of furniture stands in it. */
export function cornerFree(items){
  return !items.some(f=>{
    if(f.visible===false||f.hidden||f.category==='dog'||f.id===TREE.id||(f.elev||0)>=TREE.h)return false;
    const a=f.angle||0,dx=TREE.x-f.x,dy=TREE.y-f.y,u=Math.abs(dx*Math.cos(a)+dy*Math.sin(a))-f.w/2,v=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a))-f.d/2;
    return Math.hypot(Math.max(0,u),Math.max(0,v))<33;
  });
}
export const treeStands=items=>!!items&&festive()&&cornerFree(items);
export const withTree=items=>treeStands(items)?[...items,TREE]:items;

// The tree came or went: nobody is put back to a starting place. The dogs' brain takes the new floor
// from where they stand (it moves one that is inside the tree), once no dog job is running.
export function refitDogs({brain,dogs,items,busy,later=fn=>setTimeout(fn,1000)}){
  let waiting=false;
  function go(){
    const b=brain();
    if(b&&busy(b)){later(go);return;}
    waiting=false;
    b?.rebuild(withTree(withRoomPieces(items()).filter(f=>f.category!=='dog')).concat(dogs()));
  }
  return ()=>{if(!waiting){waiting=true;go();}};
}
const hash=n=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s);};
const LOW=20,TOP=166;
/** The tree as a solid for the lens, in scene centimetres; it is no furniture, so no list has it. */
export const treeBoxes=(items,cx,cy)=>treeStands(items)?
  [{min:{x:TREE.x-cx-30,y:0,z:TREE.y-cy-30},max:{x:TREE.x-cx+30,y:TREE.h,z:TREE.y-cy+30}}]:[];
/** Outline of the tree: radius in cm at a height. */
export const outline=y=>y>=TOP?0:2+32*Math.pow(1-(Math.max(LOW,y)-LOW)/(TOP-LOW),.92);

/** The lens is in the tree or right at its needles (floor cm, height cm): it would see nothing else. */
export function lensInTree(x,y,height,was=false){
  if(height>TREE.h+(was?26:14))return false;
  return Math.hypot(x-TREE.x,y-TREE.y)<outline(height)+(was?34:22);
}

// Merge parts into one geometry; `paint` gives each corner its colour.
function merge(T,parts){
  const pos=[],nor=[],col=[],c=new T.Color();
  for(const [shape,paint] of parts){
    const g=shape.index?shape.toNonIndexed():shape,p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      pos.push(x,y,z);nor.push(n.getX(i),n.getY(i),n.getZ(i));
      if(typeof paint==='function')paint(c,x,y,z);else c.set(paint);
      col.push(c.r,c.g,c.b);
    }
    if(g!==shape)g.dispose();shape.dispose();
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  out.setAttribute('color',new T.Float32BufferAttribute(col,3));
  out.computeBoundingSphere();return out;
}

export function makeTree(T){
  const root=new T.Group();root.name='christmas-tree';root.userData.excludeFromAR=true;
  const up=new T.Vector3(0,1,0),dir=new T.Vector3(),turn=new T.Quaternion(),m=new T.Matrix4(),one=new T.Vector3(1,1,1),at=new T.Vector3();
  const dark=new T.Color(0x123a24),mid=new T.Color(0x2c6b3d),tip=new T.Color(0x6da35c);
  // A twig: a flat cone from (x,y,z) along (dx,dy,dz).
  const twig=(x,y,z,dx,dy,dz,len,r)=>{
    dir.set(dx,dy,dz).normalize();turn.setFromUnitVectors(up,dir);at.set(x,y,z);
    return new T.ConeGeometry(r,len,5,1,true).translate(0,len/2,0).applyMatrix4(m.compose(at,turn,one));
  };
  const green=(c,x,y,z)=>{
    const k=Math.min(1,Math.hypot(x,z)/(outline(y)+3));
    if(k<.6)c.copy(dark).lerp(mid,k/.6);else c.copy(mid).lerp(tip,(k-.6)/.4*.75);
    c.multiplyScalar(.88+.24*hash(Math.round(x)*3+Math.round(z)*7+Math.round(y)));
  };
  const body=[],shiny=[],bulbs=[],points=[[],[]];
  body.push([new T.CylinderGeometry(2.2,4,30,9).translate(0,15,0),0x5b3d28]);
  body.push([new T.ConeGeometry(15,132,12,1,true).translate(0,88,0),0x0f3320]);
  let seed=1;
  for(let t=0;t<17;t++){
    const y=LOW+4+t*8.55,R=outline(y),n=Math.max(5,Math.round(7+R*.36));
    for(let i=0;i<n;i++){
      const a=(i+hash(seed)*.55+t*.37)/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a),len=R*(.93+.16*hash(seed+5)),droop=-.34+.5*(t/17)+.12*(hash(seed+9)-.5);
      body.push([twig(c*2,y+6,s*2,c,droop,s,len,3.1+R*.075),green]);
      for(const side of [-1,1]){
        const f=.42+.12*hash(seed+side),b=a+side*(.62+.2*hash(seed+13));
        body.push([twig(c*len*f,y+6+droop*len*f*.9,s*len*f,Math.cos(b),droop*.9,Math.sin(b),len*(.5+.1*hash(seed+17)),2.4+R*.045),green]);
      }
      seed+=3;
    }
  }
  body.push([new T.ConeGeometry(4,17,7).translate(0,163,0),green]);
  // Skirt and wrapped presents.
  body.push([new T.CylinderGeometry(24,29,2.4,28).translate(0,1.4,0),0xa8242b]);
  body.push([new T.TorusGeometry(28.4,1.2,6,32).rotateX(Math.PI/2).translate(0,1.3,0),0xf3ede1]);
  const present=(w,h,d,x,z,a,paper,ribbon)=>{
    const put=g=>g.rotateY(a).translate(x,2.6,z);
    body.push([put(new T.BoxGeometry(w,h,d).translate(0,h/2,0)),paper]);
    shiny.push([put(new T.BoxGeometry(w+.5,h+.5,2.2).translate(0,h/2,0)),ribbon],[put(new T.BoxGeometry(2.2,h+.5,d+.5).translate(0,h/2,0)),ribbon]);
    for(const q of [-1,1])shiny.push([put(new T.TorusGeometry(2.3,.75,5,12).scale(1.25,.8,1).rotateZ(q*.5).translate(q*2.5,h+1.8,0)),ribbon]);
  };
  present(17,12,14,-23,-9,.35,0xb3262e,0xe9bd52);
  present(13,9,12,-25,10,-.3,0x23563c,0xf0e6d2);
  present(12,16,11,-12,-24,.15,0xefe5d2,0xb3262e);
  present(15,7,12,-10,24,.5,0xc9973a,0x7d1f26);
  present(9,7,9,-33,0,.7,0x2f4f74,0xefe5d2);
  // Baubles down a spiral, each hung a little below the branch tips.
  const colours=[0xc0202b,0xe2ad3c,0xf2ece0,0xa51c28,0xd98a3a,0x2f7f73];
  for(let i=0;i<52;i++){
    const k=(i+.5)/52,y=LOW+6+Math.pow(k,1.18)*132,a=i*2.39996,r=outline(y)*1.0+.6,size=3.5-1.3*k+.5*hash(i);
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    shiny.push([new T.SphereGeometry(size,12,8).translate(x,y,z),colours[i%6]],[new T.CylinderGeometry(.8,.8,1.2,6).translate(x,y+size+.4,z),0xe9c468]);
  }
  // A gold garland winding up.
  const line=[];
  for(let i=0;i<=150;i++){const k=i/150,y=LOW+5+k*134,a=-k*Math.PI*2*5.5;line.push(new T.Vector3(Math.cos(a)*(outline(y)+.9),y+1.6*Math.sin(k*150),Math.sin(a)*(outline(y)+.9)));}
  shiny.push([new T.TubeGeometry(new T.CatmullRomCurve3(line),300,.75,4),0xe3b64a]);
  // Two white bones, one for 瑪吉 and one for 莎拉, on the side that faces the room.
  for(const [y,a] of [[62,Math.PI*1.05],[92,Math.PI*.86]]){
    const r=outline(y)+2.2,put=g=>g.rotateZ(.35).rotateY(-a-Math.PI/2).translate(Math.cos(a)*r,y,Math.sin(a)*r);
    body.push([put(new T.CylinderGeometry(1.2,1.2,7,8).rotateZ(Math.PI/2)),0xfaf5ea]);
    for(const q of [-1,1])for(const v of [-1,1])body.push([put(new T.SphereGeometry(1.75,8,6).translate(q*3.9,v*1.25,0)),0xfaf5ea]);
    shiny.push([put(new T.TorusGeometry(1.7,.5,5,10).translate(0,2.6,0)),0xc0202b]);
  }
  // Fairy lights and the star: unlit, always bright.
  for(let i=0;i<110;i++){
    const k=(i+.5)/110,y=LOW+4+Math.pow(k,1.1)*140,a=i*2.39996+1.1,r=outline(y)*(.93+.1*hash(i+40)),x=Math.cos(a)*r,z=Math.sin(a)*r;
    bulbs.push([new T.IcosahedronGeometry(.95,0).translate(x,y,z),0xffe3a0]);points[i%2].push(x*1.03,y,z*1.03);
  }
  const star=new T.Shape();
  for(let i=0;i<10;i++){const r=i%2?4:9.4,a=Math.PI/2+i*Math.PI/5;star[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);}
  star.closePath();
  bulbs.push([new T.ExtrudeGeometry(star,{depth:1.6,bevelEnabled:true,bevelThickness:.9,bevelSize:.8,bevelSegments:1}).translate(0,0,-.8).rotateY(-Math.PI/2).translate(0,174,0),
    (c,x,y,z)=>c.set(0xffd35c).multiplyScalar(.82+.18*Math.min(1,Math.abs(x)/1.4))]);

  const paint=(roughness,metalness)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:T.DoubleSide});
  const add=(parts,material,name,cast)=>{const mesh=new T.Mesh(merge(T,parts),material);mesh.name=name;mesh.castShadow=cast;mesh.receiveShadow=cast;mesh.raycast=()=>{};root.add(mesh);return mesh;};
  add(body,paint(.86,0),'christmas-tree-body',true);
  add(shiny,paint(.26,.3),'christmas-tree-baubles',false);
  add(bulbs,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'christmas-tree-lights',false);
  // Soft round spot, shared by the halos, the warm wash and the shadow under the tree.
  const N=48,data=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const d=Math.min(1,Math.hypot(i-N/2+.5,j-N/2+.5)/(N/2)),v=Math.round(255*Math.pow(1-d,2.2));data.set([v,v,v,v],(j*N+i)*4);}
  const spot=new T.DataTexture(data,N,N);spot.magFilter=spot.minFilter=T.LinearFilter;spot.needsUpdate=true;
  points[0].push(0,174,0);
  points.forEach((list,k)=>{
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(list,3));
    const material=new T.PointsMaterial({map:spot,size:10,color:0xffc873,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity:.6});
    const halo=new T.Points(g,material);halo.name='christmas-tree-halo';halo.raycast=()=>{};
    // Slow, uneven breathing; no work when the tree is out of the picture.
    halo.onBeforeRender=()=>{const t=performance.now()/1000;material.opacity=.56+.26*Math.sin(t*1.7+k*Math.PI)+.08*Math.sin(t*4.3+k);};
    root.add(halo);
  });
  const flat=(size,x,y,z,wall)=>{const g=new T.PlaneGeometry(size,size);wall?g.rotateY(-Math.PI/2):g.rotateX(-Math.PI/2);return g.translate(x,y,z);};
  const sheet=(g,color,opacity,blending,order)=>{const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map:spot,color,opacity,transparent:true,depthWrite:false,blending,toneMapped:false}));mesh.renderOrder=order;mesh.raycast=()=>{};root.add(mesh);};
  sheet(flat(92,0,.45,0),0x000000,.55,T.NormalBlending,1);
  sheet(flat(230,-10,.55,0),0xff9a3c,.16,T.AdditiveBlending,2);
  root.userData.dispose=()=>{root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});spot.dispose();};
  return root;
}

export function installChristmasTree({T,scene,getItems,cx,cy,shown=()=>true,ceiling=()=>280,changed=()=>{}}){
  let root=null,standing=false,within=false;
  function refresh(){
    const next=treeStands(getItems());
    if(next&&!root){root=makeTree(T);root.position.set(TREE.x-cx,0,TREE.y-cy);scene.add(root);}
    if(root){root.visible=next&&shown()&&!within;root.scale.y=Math.min(1,Math.max(.05,ceiling()/184));}
    if(next!==standing){standing=next;changed();}
  }
  refresh();
  /** Every frame, with the camera in scene cm: the tree steps aside while the lens stands in it. */
  function see(eye){
    const now=standing&&lensInTree(eye.x+cx,eye.z+cy,eye.y,within);
    if(now===within)return;
    within=now;
    if(root)root.visible=standing&&shown()&&!within;
  }
  return {refresh,see,get root(){return root;},get standing(){return standing;}};
}

// Register a stable parent before the home captures its list of indoor objects.
// A tree first built in July by selecting 聖誕 must disappear outside as well.
export function installFestiveCorner({T,scene,getItems,cx,cy,installCouplet,load,changed}){
  const group=new T.Group();
  group.name='festive-corner';
  group.userData.excludeFromAR=true;
  scene.add(group);
  let top=Infinity, furniture=true, lastFestive, lastShown, lastHeight;
  const common={T,scene:group,cx,cy,ceiling:()=>top};
  const paper=installCouplet({...common,load});
  const tree=installChristmasTree({...common,getItems,shown:()=>furniture,changed});
  function sync(enabled,shown,height,force=false){
    if(!force && enabled===lastFestive && shown===lastShown && height===lastHeight)return;
    lastFestive=enabled;
    lastShown=furniture=shown;
    lastHeight=top=height;
    tree.refresh();
    paper.refresh();
  }
  return {group,tree,paper,sync};
}
