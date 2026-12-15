import {streetPrototype} from '../walk3d/streetscape.js';

// Street furniture is streamed near home. Along the rest of the route reuse
// its prototypes in a small pool around the walker.
export function makeStreetGeometry(T,kind){
  const painted=(geometry,color)=>{
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(g!==geometry)geometry.dispose();
    const c=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
    g.setAttribute('color',new T.BufferAttribute(rgb,3));return g;
  };
  return streetPrototype(kind,painted);
}
export function createJourneySignals({THREE:T,scene,context,source,cx,cy}){
  const {transform,ground}=context,home=transform.anchor;
  const points=(source.details?.points??[]).filter(p=>p.class==='highway=traffic_signals'&&p.face);
  const geometry=makeStreetGeometry(T,'traffic_signals');
  const body=new T.MeshLambertMaterial({vertexColors:true});
  const lens=new T.CircleGeometry(.157,16);
  const colors=[0xff3925,0xffbc24,0x28f58a].map(c=>new T.MeshBasicMaterial({color:c,toneMapped:false}));
  const off=new T.MeshBasicMaterial({color:0x26373c});
  const root=new T.Group();scene.add(root);
  const pool=Array.from({length:16},()=>{
    const group=new T.Group(),model=new T.Mesh(geometry,body);
    group.add(model);root.add(group);group.scale.setScalar(100);
    const lights=[0,1,2].map(i=>{
      const m=new T.Mesh(lens,off);m.position.set(.94+.41*i,4.31,.205);group.add(m);return m;
    });
    return {group,model,lights,id:null};
  });
  function update(position,state){
    const [x,,z]=transform.sceneToWorld(...position,cx,cy);
    const nearby=points.map(p=>({p,d:Math.hypot(p.p[0]-x,p.p[1]-z)}))
      .filter(v=>v.d<120).sort((a,b)=>a.d-b.d).slice(0,pool.length);
    pool.forEach(({group,model,lights},i)=>{
      const p=nearby[i]?.p;group.visible=!!p;if(!p)return;
      const [px,pz]=p.placement??p.p;
      const [sx,sy,sz]=transform.worldToScene(px,ground(px,pz)+.11,pz,cx,cy);
      group.position.set(sx,sy,sz);
      group.rotation.y=Math.atan2(...p.face);
      model.visible=Math.hypot(px-home[0],pz-home[1])>400;
      const active=state?.signal===p.id?(state.green?2:0):0;
      lights.forEach((m,j)=>{m.material=j===active?colors[j]:off;});
    });
  }
  return {update,dispose(){
    scene.remove(root);geometry.dispose();body.dispose();lens.dispose();
    colors.forEach(c=>c.dispose());off.dispose();
  }};
}
