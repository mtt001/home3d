// Small, vertex-coloured models. Each kind is drawn in one instanced batch.
export function modelBuilder(T){
  const positions=[],normals=[],colors=[];
  function add(shape,color,x,y,z,rx=0,ry=0,rz=0){
    const g=shape.index?shape.toNonIndexed():shape;
    const rotation=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz));
    g.applyMatrix4(rotation);g.translate(x,y,z);
    const p=g.getAttribute('position'),n=g.getAttribute('normal'),c=new T.Color(color);
    for(let i=0;i<p.count;i++){
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(c.r,c.g,c.b);
    }
    if(g!==shape)g.dispose();shape.dispose();
  }
  return {
    box(x,y,z,w,h,d,c,rx=0,ry=0,rz=0){add(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);},
    round(x,y,z,top,bottom,h,c,rx=0,ry=0,rz=0){
      add(new T.CylinderGeometry(top,bottom,h,7),c,x,y,z,rx,ry,rz);
    },
    finish(){
      const g=new T.BufferGeometry();
      for(const [name,values] of [['position',positions],['normal',normals],['color',colors]])
        g.setAttribute(name,new T.Float32BufferAttribute(values,3));
      return g;
    }
  };
}
