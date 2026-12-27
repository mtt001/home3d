// The two real outfit meshes supply the shapes. While an item is off the body,
// only its rigid copy is drawn. All positions follow the journey playhead.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'],acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
// Cabinet top and the storage box on it, in plan centimetres.
const shelf={pack:[846,105,561],cap:[850,145,612]};
function phase(segments,s,name){
  const act=segments[s.segment]?.gear;
  if(acts[act]===name){
    const on=act.endsWith('On'),u=smooth((s.t-.30)/.40);
    return {u:on?u:1-u,worn:on?s.t>=.70:s.t<=.30,act};
  }
  const on=segments.findIndex(v=>v.gear===name+'On'),off=segments.findIndex(v=>v.gear===name+'Off');
  if(on<0||off<0)return {u:0,worn:false};
  const worn=s.segment>on&&s.segment<off;
  return {u:+worn,worn};
}
export function gearState(segments,s){
  return Object.fromEntries(names.map(n=>[n,phase(segments,s,n).worn]));
}
export function createJourneyGear({T,party,avatar,cx=0,cy=0}){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const up=V(0,1,0),shelfQ=Q().setFromAxisAngle(up,Math.PI/2),items={};
  function build(name){
    if(items[name])return items[name];
    const source=avatar.root.getObjectByName('hike-'+name);
    if(!source)return null;
    avatar.root.updateMatrixWorld(true);source.skeleton?.update();
    const inv=avatar.root.matrixWorld.clone().invert(),geo=source.geometry.clone(),pos=geo.attributes.position;
    const box=new T.Box3(),v=V();
    for(let i=0;i<pos.count;i++){
      source.getVertexPosition(i,v).applyMatrix4(source.matrixWorld).applyMatrix4(inv);
      pos.setXYZ(i,v.x,v.y,v.z);box.expandByPoint(v);
    }
    const center=box.getCenter(V()),size=box.getSize(V());
    geo.translate(-center.x,-center.y,-center.z);
    geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,source.material);mesh.name='held-'+name;
    mesh.castShadow=mesh.receiveShadow=true;mesh.raycast=()=>{};party.add(mesh);
    // Contact on the side of the cap or the pack's top handle.
    const wanted=name==='pack'?V(0,size.y/2,0):V(-size.x*.42,0,0);
    const grip=V(),point=V();let nearest=Infinity;
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i);
      const d=point.distanceToSquared(wanted);
      if(d<nearest){nearest=d;grip.copy(point);}
    }
    return items[name]={mesh,center,grip,size};
  }
  function location(name,item,u,{x,z,yaw}){
    const rot=Q().setFromAxisAngle(up,-yaw);
    const worn=item.center.clone().applyQuaternion(rot).add(V(x,0,z));
    const p=V(shelf[name][0]-cx,shelf[name][1]+item.size.y/2,shelf[name][2]-cy).lerp(worn,u);
    // The hand carries it around the shoulder, clear of his face and chest.
    p.add(V(name==='pack'?24:-16,8,0).applyQuaternion(rot).multiplyScalar(Math.sin(Math.PI*u)));
    return {p,q:shelfQ.clone().slerp(rot,u)};
  }
  return {
    pose(segments,s,owner){
      const name=acts[segments[s.segment]?.gear],item=name&&items[name];
      if(!item)return null;
      const {u}=phase(segments,s,name),{p,q}=location(name,item,u,owner);
      const target=item.grip.clone().applyQuaternion(q).add(p);
      const weight=smooth(s.t/.28)*(1-smooth((s.t-.72)/.28));
      return weight>.001?{bend:0,reaches:[{side:name==='pack'?'R':'L',target,weight,style:'grip'}]}:null;
    },
    render(segments,s,owner){
      for(const name of names){
        const item=build(name);if(!item)continue;
        const {u,worn}=phase(segments,s,name),{p,q}=location(name,item,u,owner);
        item.mesh.visible=!worn;item.mesh.position.copy(p);item.mesh.quaternion.copy(q);
      }
    },
    hide(){for(const item of Object.values(items))item.mesh.visible=false;},
    // Read-only geometry for contact probes.
    item:name=>items[name]
  };
}
