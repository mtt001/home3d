import {makeKit,buildMeshes} from './detail_kit.js';

// Guard house (警衛室) at the north end of the vehicle gate, as in the owner's 4F window photos
// (2026-12-17): a small granite box, glazed on its courtyard (south) side, a dark grey curved metal
// awning with light ribs over that side, and a flat roof behind a granite parapet (the back edge
// higher). Plan centimetres, X east, Z south; y is height above the courtyard grade (推估 sizes).
// No text, sign or number anywhere. Built once with the site yard (office.js).
export const GUARDHOUSE=Object.freeze({
  x0:10,x1:300,z0:-1610,z1:-1360,
  plinth:12,wall:250,roof:Object.freeze([250,264]),
  parapet:Object.freeze({high:55,back:88,thick:14,coping:5}),
  front:Object.freeze({glass:Object.freeze([28,196]),sill:95,head:226,door:Object.freeze([206,286]),doorHead:222}),
  sideWindow:Object.freeze({z:Object.freeze([-1560,-1420]),sill:110,head:205}),
  // Awning profile: (outward distance from the south wall, height). Nearly flat, rolling down at the nose.
  awning:Object.freeze({x0:-8,x1:318,ribs:6,posts:Object.freeze([22,296]),
    profile:Object.freeze([[0,262],[45,259],[85,254],[108,246],[121,233],[127,219],[128,208]])}),
  joints:60
});

const PALETTE={
  granite:{color:0xa8a094},plinth:{color:0x6f6b65},coping:{color:0xcac4b7},roofTop:{color:0xd2ccc0},
  frame:{color:0x3b3e41},door:{color:0x5a5f62},joint:{color:0x8d877c},
  glass:{color:0x6d8c92,opacity:.45},lamp:{color:0xfff1cf,emissive:0xffcf8a,emissiveIntensity:.35}
};
export const GUARDHOUSE_AWNING={sheet:0x4a4e54,rib:0xd4d6d3,underside:0x3d4045};

export function guardhouseLayout(){
  const kit=makeKit(),G=GUARDHOUSE,{x0,x1,z0,z1}=G,P=G.parapet,F=G.front;
  // Plinth, granite walls (south wall split around the glazing and door).
  kit.box('plinth',x0-3,x1+3,0,G.plinth,z0-3,z1+3);
  kit.box('granite',x0,x1,G.plinth,G.wall,z0,z0+16);                       // north (street side)
  kit.box('granite',x0,x0+16,G.plinth,G.wall,z0+16,z1-16);                 // west (gate lane side)
  kit.box('granite',x1-16,x1,G.plinth,G.wall,z0+16,z1-16);                 // east (garden side)
  kit.box('granite',x0,F.glass[0],G.plinth,G.wall,z1-16,z1);               // south piers and spandrels
  kit.box('granite',F.glass[1],F.door[0],G.plinth,G.wall,z1-16,z1);
  kit.box('granite',F.door[1],x1,G.plinth,G.wall,z1-16,z1);
  kit.box('granite',F.glass[0],F.glass[1],G.plinth,F.sill,z1-16,z1);
  kit.box('granite',F.glass[0],F.glass[1],F.head,G.wall,z1-16,z1);
  kit.box('granite',F.door[0],F.door[1],F.doorHead,G.wall,z1-16,z1);
  // Courtyard glazing with dark frames, and the glazed door.
  kit.box('glass',F.glass[0],F.glass[1],F.sill,F.head,z1-9,z1-7);
  for(const x of [F.glass[0],(F.glass[0]+F.glass[1])/2-2,F.glass[1]-4])kit.box('frame',x,x+4,F.sill,F.head,z1-10,z1-5);
  kit.box('frame',F.glass[0],F.glass[1],F.sill-4,F.sill,z1-12,z1-3);
  kit.box('frame',F.glass[0],F.glass[1],F.head,F.head+4,z1-10,z1-5);
  kit.box('door',F.door[0]+4,F.door[1]-4,G.plinth,F.doorHead-4,z1-10,z1-6);
  kit.box('glass',F.door[0]+12,F.door[1]-12,G.plinth+80,F.doorHead-14,z1-6,z1-5);
  for(const x of [F.door[0],F.door[1]-4])kit.box('frame',x,x+4,G.plinth,F.doorHead,z1-11,z1-5);
  // Small barred windows on the lane (west) and garden (east) sides.
  const W=G.sideWindow;
  for(const [xa,xb] of [[x0-1,x0+2],[x1-2,x1+1]]){
    kit.box('glass',xa,xb,W.sill,W.head,W.z[0],W.z[1]);
    kit.box('frame',xa-1,xb+1,W.sill-4,W.sill,W.z[0]-4,W.z[1]+4);
    for(let z=W.z[0]+14;z<W.z[1];z+=16)kit.box('frame',xa-2,xb+2,W.sill,W.head,z,z+2);
  }
  // Granite panel joints on the visible faces.
  for(let x=x0+G.joints;x<x1-10;x+=G.joints)kit.box('joint',x,x+1,G.plinth,G.wall,z0-1,z0);
  for(let z=z0+G.joints;z<z1-10;z+=G.joints)for(const [xa,xb] of [[x0-1,x0],[x1,x1+1]])kit.box('joint',xa,xb,G.plinth,G.wall,z,z+1);
  for(const y of [G.plinth+80,G.plinth+160])for(const [xa,xb,za,zb] of [[x0,x1,z0-1,z0],[x0-1,x0,z0,z1],[x1,x1+1,z0,z1]])kit.box('joint',xa,xb,y,y+1,za,zb);
  // Flat roof slab and the parapet tray (back edge higher), granite coping.
  const [r0,r1]=G.roof;
  kit.box('granite',x0-6,x1+6,r0,r1,z0-6,z1+6);
  kit.box('roofTop',x0+P.thick,x1-P.thick,r1,r1+1,z0+P.thick,z1-P.thick);
  const top=r1+P.high,back=r1+P.back;
  kit.box('granite',x0-6,x1+6,r1,back,z0-6,z0-6+P.thick);
  kit.box('granite',x0-6,x0-6+P.thick,r1,top,z0-6+P.thick,z1+6);
  kit.box('granite',x1+6-P.thick,x1+6,r1,top,z0-6+P.thick,z1+6);
  kit.box('granite',x0-6+P.thick,x1+6-P.thick,r1,top,z1+6-P.thick,z1+6);
  kit.box('coping',x0-9,x1+9,back,back+P.coping,z0-9,z0-3+P.thick);
  for(const [xa,xb] of [[x0-9,x0-3+P.thick],[x1+3-P.thick,x1+9]])kit.box('coping',xa,xb,top,top+P.coping,z0-3+P.thick,z1+9);
  kit.box('coping',x0-3+P.thick,x1+3-P.thick,top,top+P.coping,z1+3-P.thick,z1+9);
  // Slim posts carrying the awning nose and a ceiling light under it.
  const A=G.awning,tip=A.profile[A.profile.length-1];
  for(const x of A.posts)kit.box('frame',x-3,x+3,0,tip[1],z1+tip[0]-8,z1+tip[0]-2);
  kit.box('lamp',(x0+x1)/2-25,(x0+x1)/2+25,A.profile[1][1]-6,A.profile[1][1]-4,z1+20,z1+40);
  return {items:kit.items,blobs:kit.blobs};
}

// Curved awning sheet as vertex-coloured triangles: [x,y,z] triples and a colour per triangle.
export function awningTriangles(){
  const G=GUARDHOUSE,A=G.awning,pr=A.profile,z1=G.z1,tris=[];
  const pt=(x,k,lift=0)=>{
    const [d,y]=pr[k],[d0,y0]=pr[Math.max(0,k-1)],[d1,y1]=pr[Math.min(pr.length-1,k+1)];
    const tz=d1-d0,ty=y1-y0,l=Math.hypot(tz,ty)||1;
    return [x,y+lift*tz/l,z1+d-lift*ty/l];
  };
  const quad=(a,b,c,d,col)=>{tris.push({p:[a,b,c],col},{p:[a,c,d],col});};
  for(let k=0;k+1<pr.length;k++){
    quad(pt(A.x0,k),pt(A.x1,k),pt(A.x1,k+1),pt(A.x0,k+1),GUARDHOUSE_AWNING.sheet);
    quad(pt(A.x0,k,-1.2),pt(A.x0,k+1,-1.2),pt(A.x1,k+1,-1.2),pt(A.x1,k,-1.2),GUARDHOUSE_AWNING.underside);
    for(let r=0;r<=A.ribs;r++){
      const x=A.x0+6+(A.x1-A.x0-12)*r/A.ribs;
      quad(pt(x-1.6,k,.8),pt(x+1.6,k,.8),pt(x+1.6,k+1,.8),pt(x-1.6,k+1,.8),GUARDHOUSE_AWNING.rib);
    }
  }
  // Light rib along the front roll and a dark end cap on each side.
  const n=pr.length-1;
  quad(pt(A.x0,n-2,.9),pt(A.x1,n-2,.9),pt(A.x1,n-1,.9),pt(A.x0,n-1,.9),GUARDHOUSE_AWNING.rib);
  for(const x of [A.x0,A.x1])for(let k=0;k+1<pr.length;k++){
    const a=pt(x,k),b=pt(x,k+1);quad(a,b,[x,b[1]-6,b[2]],[x,a[1]-6,a[2]],GUARDHOUSE_AWNING.underside);
  }
  return tris;
}

// Builds the guard house into `parent` (plan cm, y = 0 at the courtyard grade). Returns the group.
// The guard house is static: bake its pieces into plain single-colour meshes (one per colour, no vertex colours) so
// the outdoor yard batcher merges them with the rest of the office yard instead of adding draws of its own.
function plainMesh(T,pos,nor,material,name,cast){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  if(nor)g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));else g.computeVertexNormals();
  const m=new T.Mesh(g,material);m.name=name;m.castShadow=cast;m.receiveShadow=true;return m;
}

export function buildGuardhouse(T,parent,y0=0){
  const group=new T.Group();group.name='警衛室';group.position.y=y0;
  const made=buildMeshes(T,new T.Group(),guardhouseLayout(),PALETTE);
  const m4=new T.Matrix4(),n3=new T.Matrix3(),c=new T.Color(),v=new T.Vector3(),byColour=new Map();
  for(const mesh of made){
    const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry;
    const P=g.attributes.position,N=g.attributes.normal;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m4);n3.getNormalMatrix(m4);mesh.getColorAt(i,c);
      const key=mesh.name+'|'+c.getHex();
      if(!byColour.has(key))byColour.set(key,{src:mesh,hex:c.getHex(),pos:[],nor:[]});
      const out=byColour.get(key);
      for(let k=0;k<P.count;k++){
        v.fromBufferAttribute(P,k).applyMatrix4(m4);out.pos.push(v.x,v.y,v.z);
        v.fromBufferAttribute(N,k).applyMatrix3(n3).normalize();out.nor.push(v.x,v.y,v.z);
      }
    }
    if(g!==mesh.geometry)g.dispose();
  }
  for(const {src,hex,pos,nor} of byColour.values()){
    const mat=src.material.clone();mat.color.setHex(hex);
    group.add(plainMesh(T,pos,nor,mat,'警衛室 '+src.name.slice(7),src.name!=='detail glass'));
  }
  const tri=new Map();
  for(const {p,col} of awningTriangles()){if(!tri.has(col))tri.set(col,[]);for(const q of p)tri.get(col).push(...q);}
  for(const [col,pos] of tri)
    group.add(plainMesh(T,pos,null,new T.MeshLambertMaterial({color:col,side:T.DoubleSide}),'警衛室 awning',true));
  for(const m of made)m.material.dispose();
  for(const g of new Set(made.map(m=>m.geometry)))g.dispose();
  parent.add(group);
  return group;
}


