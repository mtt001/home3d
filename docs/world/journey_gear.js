// The two real outfit meshes supply the shapes. While an item is off the body,
// only its rigid copy is drawn. All positions follow the journey playhead.
// A floor-standing rack stays put when furniture is moved
// or hidden. During a transfer the drawn mesh approaches the live outfit mesh.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'],acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
// The cabinet top and storage box are nearby, but the rack stays independent of both.
export const GEAR_RACK={pack:[806,100,515],cap:[834,145,515]};
function phase(segments,s,name){
  const act=segments[s.segment]?.gear;
  if(acts[act]===name){
    const on=act.endsWith('On'),u=smooth((s.t-.30)/.40);
    return {u:on?u:1-u,worn:on?s.t>=.70:s.t<=.30,act};
  }
  const on=segments.findIndex(v=>v.gear===name+'On'),off=segments.findIndex(v=>v.gear===name+'Off');
  const worn=on>=0&&off>=0&&s.segment>on&&s.segment<off;
  return {u:+worn,worn};
}
export function gearState(segments,s){
  return Object.fromEntries(names.map(n=>[n,phase(segments,s,n).worn]));
}
export function createJourneyGear({T,party,avatar,cx=0,cy=0}){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const items={},v=V(),center=V(),local=V(),rootQ=Q(),invQ=Q(),box=new T.Box3();
  let rack=null;
  const at=a=>V(a[0]-cx,a[1],a[2]-cy);
  function stand(){
    if(rack)return;
    rack=new T.Group();rack.name='journey-gear-rack';party.add(rack);
    const wood=new T.MeshStandardMaterial({color:0x76543c,roughness:.72});
    const metal=new T.MeshStandardMaterial({color:0x765d44,roughness:.55,metalness:.25});
    function plank(x,y,z,a,b,c,material){
      const m=new T.Mesh(new T.BoxGeometry(a,b,c),material);
      m.position.copy(at([x,y,z]));m.castShadow=m.receiveShadow=true;rack.add(m);
    }
    // A single rear column and its weighted foot leave the hands and
    // equipment visible from the dining room.
    function beam(a,b,width,material){
      const from=at(a),to=at(b),delta=to.clone().sub(from);
      const m=new T.Mesh(new T.BoxGeometry(width,delta.length(),width),material);
      m.position.copy(from).lerp(to,.5);
      m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());
      m.castShadow=m.receiveShadow=true;rack.add(m);
    }
    plank(789,2,525,20,4,34,metal);
    plank(785,74,538,2.5,144,2.5,metal);
    for(const [name,[x,y,z]] of Object.entries(GEAR_RACK)){
      const w=name==='pack'?37:23,d=name==='pack'?48:29;
      plank(x,y-1.25,z,w,2.5,d,wood);
      beam([785,y-5,538],[x,y-5,z],2.3,metal);
      beam([785,y-22,538],[x,y-5,z],1.6,metal);
    }
  }
  function sample(item){
    const {source,live}=item;
    avatar.root.getWorldQuaternion(rootQ);invQ.copy(rootQ).invert();
    box.makeEmpty();
    for(let i=0;i<live.length/3;i++){
      source.getVertexPosition(i,v).applyMatrix4(source.matrixWorld);
      box.expandByPoint(v);v.toArray(live,3*i);
    }
    box.getCenter(center);
    for(let i=0;i<live.length;i+=3){
      local.fromArray(live,i).sub(center).applyQuaternion(invQ).toArray(live,i);
    }
  }
  function build(name){
    if(items[name])return items[name];
    const source=avatar.root.getObjectByName('hike-'+name);
    if(!source)return null;
    avatar.root.updateMatrixWorld(true);
    const geo=source.geometry.clone(),pos=geo.attributes.position;
    const item={source,live:new Float32Array(pos.count*3),base:new Float32Array(pos.count*3),
      p:V(),q:Q(),grip:V(),index:0,geo,resting:true};
    sample(item);item.base.set(item.live);
    box.getSize(local);
    const size=local.clone();item.baseMinY=-size.y/2;
    const wanted=name==='pack'?V(0,size.y/2,0):V(size.x/2,0,0);
    let nearest=Infinity;
    for(let i=0;i<pos.count;i++){
      v.fromArray(item.base,3*i);
      const d=v.distanceToSquared(wanted);
      if(d<nearest){nearest=d;item.index=i;}
      pos.setXYZ(i,v.x,v.y,v.z);
    }
    geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,source.material);
    mesh.name='held-'+name;mesh.castShadow=mesh.receiveShadow=true;mesh.raycast=()=>{};
    party.add(mesh);item.mesh=mesh;return items[name]=item;
  }
  function place(name,item,u){
    const pos=item.geo.attributes.position,origin=at(GEAR_RACK[name]);
    origin.y-=item.baseMinY;
    if(u>0){
      // The caller has updated the rig. Sample its actual deformed vertices,
      // then express them in the same centred frame as the resting item.
      sample(item);
      item.p.copy(origin).lerp(center,u);
      // The hand carries the pack around the shoulder, clear of the chest.
      const arc=Math.sin(Math.PI*u);
      local.set(name==='pack'?60:0,name==='pack'?30:22,name==='pack'?55*u:0).applyQuaternion(rootQ);
      item.p.addScaledVector(local,arc);
      item.q.identity().slerp(rootQ,u);
      for(let i=0;i<pos.count;i++){
        const j=3*i;
        pos.setXYZ(i,
          item.base[j]+(item.live[j]-item.base[j])*u,
          item.base[j+1]+(item.live[j+1]-item.base[j+1])*u,
          item.base[j+2]+(item.live[j+2]-item.base[j+2])*u);
      }
      pos.needsUpdate=true;item.geo.computeBoundingSphere();item.resting=false;
    }else{
      item.p.copy(origin);item.q.identity();
      // Restore the resting shape after a transfer.
      if(!item.resting){
        pos.array.set(item.base);pos.needsUpdate=true;
        item.geo.computeBoundingSphere();item.resting=true;
      }
    }
    // Contact on the side of the cap or the pack's top handle.
    const i=item.index;
    item.grip.fromBufferAttribute(pos,i).applyQuaternion(item.q).add(item.p);
  }
  return {
    pose(segments,s,owner){
      const name=acts[segments[s.segment]?.gear],item=name&&items[name];
      if(!item)return null;
      const {u}=phase(segments,s,name);
      place(name,item,u);
      const weight=smooth(s.t/.28)*(1-smooth((s.t-.72)/.28));
      return weight>.001?{bend:0,reaches:[{side:name==='pack'?'R':'L',target:item.grip.clone(),weight,style:'grip'}]}:null;
    },
    render(segments,s,owner){
      // Do not create a floating rack before the real outfit has loaded.
      for(const name of names){
        const item=build(name);if(!item)continue;
        stand();
        const {u,worn}=phase(segments,s,name);
        if(!worn)place(name,item,u);
        item.source.visible=worn;item.mesh.visible=!worn;
        if(!worn){item.mesh.position.copy(item.p);item.mesh.quaternion.copy(item.q);}
      }
      if(rack)rack.visible=true;
    },
    hide(){if(rack)rack.visible=false;for(const item of Object.values(items))item.mesh.visible=false;},
    // Read-only geometry for contact probes.
    item:name=>items[name]
  };
}
