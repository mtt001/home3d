import {streetPrototype} from '../walk3d/streetscape.js';
import {createStreetContact} from './layers/streetscape.js';
import {vehicleGreen} from './signal_cycle.js';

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
  const contact=createStreetContact(context.data,ground);
  const points=(source.details?.points??[]).filter(p=>p.class==='highway=traffic_signals'&&p.face);
  const positions=new Map(points.map(p=>{
    const [x,z]=p.placement??p.p;
    return [p.id,transform.worldToScene(x,contact(x,z),z,cx,cy)];
  }));
  const geometry=makeStreetGeometry(T,'traffic_signals');
  const body=new T.MeshLambertMaterial({vertexColors:true});
  const lens=new T.CircleGeometry(.157,16);
  const pedestrianGeometry=new T.SphereGeometry(.108,12,8);
  const colors=[0xff3925,0xffbc24,0x28f58a].map(c=>new T.MeshBasicMaterial({
    color:c,toneMapped:false,side:T.DoubleSide,depthTest:false}));
  const off=new T.MeshBasicMaterial({color:0x26373c});
  const activeOff=new T.MeshBasicMaterial({color:0x26373c,side:T.DoubleSide,depthTest:false});
  const root=new T.Group();scene.add(root);
  const pool=Array.from({length:16},()=>{
    const group=new T.Group(),model=new T.Mesh(geometry,body);
    group.add(model);root.add(group);group.scale.setScalar(100);
    const lights=[0,1,2].map(i=>{
      const m=new T.Mesh(lens,off);m.position.set(.94+.41*i,4.31,.205);m.renderOrder=100;group.add(m);return m;
    });
    const pedestrian=new T.Mesh(pedestrianGeometry,off);
    pedestrian.position.set(0,2.36,.23);pedestrian.renderOrder=100;group.add(pedestrian);
    return {group,model,lights,pedestrian};
  });
  function update(position,state){
    const [x,,z]=transform.sceneToWorld(...position,cx,cy);
    const nearby=points.map(p=>({p,d:Math.hypot(p.p[0]-x,p.p[1]-z)}))
      .filter(v=>v.d<120).sort((a,b)=>a.d-b.d).slice(0,pool.length);
    pool.forEach(({group,model,lights,pedestrian},i)=>{
      const p=nearby[i]?.p;group.visible=!!p;if(!p)return;
      const [px,pz]=p.placement??p.p;
      const [sx,sy,sz]=positions.get(p.id);
      group.position.set(sx,sy,sz);
      group.rotation.y=Math.atan2(...p.face);
      model.visible=Math.hypot(px-home[0],pz-home[1])>400;
      const selected=state?.signal===p.id,active=vehicleGreen(p.id,context.mobility?.time??0,state)?2:0;
      const show=selected||nearby[i].d<55;
      lights.forEach((m,j)=>{m.visible=show;m.material=j===active?colors[j]:activeOff;});
      pedestrian.visible=show;
      pedestrian.material=colors[active===2?0:2];
    });
  }
  function focus(id){
    const p=points.find(p=>p.id===id);if(!p)return null;
    const [a,b,c]=positions.get(id);
    return [a+cx,b+431,c+cy];
  }
  return {update,focus,dispose(){
    scene.remove(root);geometry.dispose();body.dispose();lens.dispose();pedestrianGeometry.dispose();
    colors.forEach(c=>c.dispose());off.dispose();activeOff.dispose();
  }};
}
