// The cap and pack wait on the shoe cabinet. Their playhead follows the walk,
// including scrubbing and the return trip. The worn meshes remain the rig's own.
import {journeyAtHome} from '../outfit_choice.js';
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'];
const acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
function phase(segments,s,name){
  const act=segments[s.segment]?.act;
  if(acts[act]===name){
    const on=act.endsWith('On'),u=smooth((s.t-.32)/.36);
    return {u:on?u:1-u,worn:on?s.t>=.68:s.t<=.32,act};
  }
  const on=segments.findIndex(v=>v.act===name+'On'),off=segments.findIndex(v=>v.act===name+'Off');
  if(on<0||off<0)return {u:+!journeyAtHome(segments,s),worn:!journeyAtHome(segments,s)};
  const worn=s.segment>on&&s.segment<off;
  return {u:+worn,worn};
}
export function gearState(segments,s){
  return Object.fromEntries(names.map(n=>[n,phase(segments,s,n).worn]));
}

/** Rigid copies of the cap and pack while they are in his hand. The worn pack
 * is skinned to his torso. Bake its current shape into root space once. */
export function createJourneyGear({T,party,avatar,cx,cy}){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const shelf={pack:V(889-cx,128,566-cy),cap:V(912-cx,116,593-cy)};
  const shelfQ=Q().setFromAxisAngle(V(0,1,0),Math.PI/2);
  const items={};
  function build(name){
    if(items[name])return items[name];
    const source=avatar.root.getObjectByName('hike-'+name);
    if(!source)return null;
    avatar.root.updateMatrixWorld(true);
    if(source.isSkinnedMesh)source.skeleton.update();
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
    const grip=name==='pack'?V(0,size.y*.42,0):V(0,0,-size.z*.32);
    return items[name]={mesh,center,grip,worn:V(),rotation:Q(),ready:false};
  }
  function location(name,item,u){
    const q=shelfQ.clone().slerp(item.rotation,u),arc=Math.sin(Math.PI*u);
    const extra=(name==='pack'?V(1,0,0).multiplyScalar(32):V(0,0,-1).multiplyScalar(12))
      .applyQuaternion(item.rotation).multiplyScalar(arc);
    const p=shelf[name].clone().lerp(item.worn,u).add(extra);
    return {p,q};
  }
  return {
    pose(segments,s){
      const act=segments[s.segment]?.act,name=acts[act],item=name&&items[name];
      if(!item?.ready)return null;
      const {u}=phase(segments,s,name),{p,q}=location(name,item,u);
      const target=item.grip.clone().applyQuaternion(q).add(p);
      const weight=smooth(s.t/.2)*(1-smooth((s.t-.8)/.2));
      return weight>.001?{bend:0,reaches:[{side:'R',target,weight,style:'grip'}]}:null;
    },
    render(segments,s){
      avatar.root.updateMatrixWorld(true);
      for(const name of names){
        const item=build(name);if(!item)continue;
        item.worn.copy(item.center).applyMatrix4(avatar.root.matrixWorld);
        avatar.root.getWorldQuaternion(item.rotation);item.ready=true;
        const {u,worn}=phase(segments,s,name),{p,q}=location(name,item,u);
        item.mesh.visible=!worn;
        item.mesh.position.copy(p);item.mesh.quaternion.copy(q);
      }
    },
    hide(){for(const item of Object.values(items))item.mesh.visible=false;}
  };
}
