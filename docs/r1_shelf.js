// Bedroom 1 shelf assemblies use the same editable furniture records as the plan.
export function makeR1Shelf(THREE, f) {
  const g=new THREE.Group(), box=(w,h,d,c,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);};
  if(f.id==='臥室1-16'){
    const rope=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,79,8),new THREE.MeshLambertMaterial({color:'#8c795b'}));rope.position.set(0,39.5,0);g.add(rope);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(14,1.5,8,24),new THREE.MeshLambertMaterial({color:'#b7b9b7'}));ring.rotation.x=Math.PI/2;ring.position.y=2;g.add(ring);
    box(28,1.5,1.5,'#8c795b',0,2,0);
    box(1.5,1.5,14,'#8c795b',0,2,0);
    box(1.5,1.5,14,'#8c795b',0,79,7);
    for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a)*f.w*.32,z=Math.sin(a)*f.w*.32;box(3,12,3,'#d5d6d4',x,4,z);box(5,3,3,'#55595b',x,-3,z);}
    return g;
  }
  if (f.category==='wallshelf' && ['臥室1-12','臥室1-13'].includes(f.id)) {
    box(f.w,3,f.d,'#b07a45',0,1.5,0);
    for(const x of [-f.w*.35,f.w*.35]) box(3,14,f.d*.8,'#8d5a2b',x,-7,0);
  } else if (f.category==='shelfcustom' && ['臥室1-19','臥室1-20','臥室1-21'].includes(f.id)) {
    const palette=['#d9eef1','#e8e2d7','#f1eee8'];
    if(f.id==='臥室1-19'){
      const clear=new THREE.MeshLambertMaterial({color:'#b9d6d8',transparent:true,opacity:.3,depthWrite:false});
      box(f.w,2,f.d,'#a86f3e',0,1,0);
      for(const x of [-f.w/2+1, f.w/2-1]){const m=new THREE.Mesh(new THREE.BoxGeometry(2,f.h,f.d),clear);m.position.set(x,f.h/2,0);g.add(m);}
      for(const z of [-f.d/2+1,f.d/2-1]){const m=new THREE.Mesh(new THREE.BoxGeometry(f.w,f.h,2),clear);m.position.set(0,f.h/2,z);g.add(m);}
      const lid=new THREE.Mesh(new THREE.BoxGeometry(f.w,2,f.d),clear);lid.position.y=f.h;g.add(lid);
      for(let i=0;i<3;i++)box(8,5,7,['#d8d2c5','#aab6b4','#eee7da'][i],-10+i*10,6,0);
      box(16,2,3,'#303234',0,f.h*.55,-f.d/2-1);box(3,5,3,'#303234',-6,f.h*.55,-f.d/2-1);box(3,5,3,'#303234',6,f.h*.55,-f.d/2-1);
    }
    else if(f.id==='臥室1-20'){for(let i=0;i<5;i++){const x=-f.w*.4+i*f.w*.2;for(let j=0;j<4;j++)box(f.w*.17,2.75,f.d*.75,palette[(i+j)%3],x,.375+j*2.75,0);}}
    else {
      const rod=new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.8,f.w,12),new THREE.MeshLambertMaterial({color:'#777'}));rod.rotation.z=Math.PI/2;rod.position.set(0,f.h-5,0);g.add(rod);
      for(const x of [-f.w*.38,f.w*.38]){const supportH=Math.max(1,f.h-5-78);box(3,supportH,3,'#777',x,(78+f.h-5)/2,0);box(8,2,8,'#777',x,78,0);}
      for(let i=0;i<7;i++){const x=-f.w*.38+i*f.w*.126,height=40+(i%4)*3,top=f.h-18;box(2,11,2,'#333',x,f.h-12,0);box(11,2,2,'#333',x,top,2);box(9,height,f.d*.72,palette[i%3],x,top-height/2,0);}
    }
  } else return null;
  return g;
}
