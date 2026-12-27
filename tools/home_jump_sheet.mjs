// Side-view proof sheets from the same state-path audit used for measurements.
export function makeSideSheet(D,{columns=4,rows=2,furniture=[],props=[]}={}) {
  const {THREE:T,scene,renderer}=D,render=renderer.render.bind(renderer);
  const w=420,h=360,canvas=document.createElement('canvas');
  canvas.width=w*columns;canvas.height=h*rows;
  const ctx=canvas.getContext('2d');let count=0,viewSide;
  // Inspect the drawn rig without the partitions between it and the side camera.
  const layer=31, floor=new T.Mesh(new T.PlaneGeometry(600,600),
    new T.MeshStandardMaterial({color:0x68747a,roughness:1,side:T.DoubleSide}));
  floor.rotation.x=-Math.PI/2;floor.layers.set(layer);
  const grid=new T.GridHelper(600,30,0xabb7be,0x87949b);
  grid.layers.set(layer);
  for(const m of [].concat(grid.material)){m.transparent=true;m.opacity=.35;m.depthWrite=false;}
  function capture(cur,label) {
    if(count>=columns*rows)return false;
    viewSide??=cur.side.clone().normalize();
    const side=viewSide,forward=new T.Vector3(side.z,0,-side.x);
    const camera=new T.PerspectiveCamera(68,w/(h-24),2,550);
    camera.position.copy(cur.body).addScaledVector(side,165).addScaledVector(forward,12);
    camera.position.y=112;
    camera.lookAt(cur.body.x+forward.x*9,86,cur.body.z+forward.z*9);
    camera.layers.set(layer);camera.updateMatrixWorld(true);
    const masks=[];
    const enable=o=>{masks.push([o,o.layers.mask]);o.layers.enable(layer);};
    D.fpv.avatarRoot.traverse(enable);
    scene.traverse(o=>{if(o.isLight)enable(o);});
    for(const id of furniture)D.groups.get(id)?.traverse(enable);
    for(const name of props)scene.getObjectByName(name)?.traverse(enable);
    floor.position.set(cur.body.x,-10,cur.body.z);
    grid.position.set(Math.round(cur.body.x/20)*20,0,Math.round(cur.body.z/20)*20);
    scene.add(floor,grid);
    try{render(scene,camera);}finally{
      scene.remove(floor,grid);for(const [o,mask] of masks.reverse())o.layers.mask=mask;
    }
    const x=count%columns*w,y=Math.floor(count/columns)*h;
    ctx.drawImage(renderer.domElement,x,y,w,h-24);
    ctx.fillStyle='#17212b';ctx.fillRect(x,y+h-24,w,24);
    ctx.fillStyle='#fff';ctx.font='15px sans-serif';ctx.fillText(label,x+8,y+h-7);
    count++;return true;
  }
  return {capture,setSide:v=>{viewSide=v.clone().normalize();},get count(){return count;},png:()=>canvas.toDataURL('image/png')};
}
