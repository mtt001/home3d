// Local centimetres. The back is on -Z. All members use centreline endpoints.
export function foldingChair(T,g,box,w,d,h){
  const oak='#ac7548',edge='#815433',seat=46;
  const half=Math.min(w/2-3,19),span=Math.min(d/2-8,17);
  const add=(...args)=>g.add(box(...args));
  const link=(x,y,z,Y,Z)=>{
    const beam=box(2.6,Math.hypot(Y-y,Z-z),3,oak,x,(y+Y)/2,(z+Z)/2);
    beam.rotation.x=Math.atan2(Z-z,Y-y);
    g.add(beam);
  };
  const bolt=new T.CylinderGeometry(1.45,1.45,7,12);
  const brass=new T.MeshLambertMaterial({color:'#b08c51'});
  for(const side of [-1,1]){
    const x=side*half;
    link(x,1.5,span,42,-span);
    link(x-side*3,1.5,-span,42,span);
    for(const end of [-1,1])add(3,2.3,4,edge,end===1?x:x-side*3,1.15,end*span);
    const pin=new T.Mesh(bolt,brass);
    pin.rotation.z=Math.PI/2;pin.position.set(x-1.5*side,21.75,0);g.add(pin);
    add(6,4,2*span+3,edge,x-side*1.5,42.5,0);
    link(x,42,-span,h-1,-span-4);
  }
  for(const side of [-1,1]){
    add(2*half+(side===1?0:-6),3,3,oak,0,10,side*span*(1-17/40.5));
    add(2*half-6,4,3,oak,0,42.5,side*(span-1));
  }
  add(2*half-3,3,2*span+1,oak,0,seat,1);
  add(2*half-3,6,2*span-1,'#f0e5d2',0,50.5,1);
  for(const y of [h-8,h-23])add(2*half,10,2.6,oak,0,y,-span-4*(y-42)/(h-43));
  // Padded U leans against the slats with its ends on the cushion.
  const curve=new T.CatmullRomCurve3([[-10,58,-11],[-12,67,-12],[-9,74,-13],[0,77,-13],[9,74,-13],[12,67,-12],[10,58,-11]].map(a=>new T.Vector3(...a)));
  const grey=new T.MeshLambertMaterial({color:'#96999a'});
  g.add(new T.Mesh(new T.TubeGeometry(curve,28,4.5,12,false),grey));
  for(const x of [-10,10]){
    const end=new T.Mesh(new T.SphereGeometry(4.5,12,8),grey);
    end.position.set(x,58,-11);g.add(end);
  }
}
