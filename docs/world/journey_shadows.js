// Limit the outdoor shadow pass to the walking party and nearby ground.
export function createJourneyShadows({THREE:T,scene,renderer,sun,setShadowsEnabled,isIPad}){
  let saved=null,disabled=false,elapsed=0,slow=0,offset=null;
  const casters=new Map();
  function suppress(root,party){
    root.traverse(o=>{
      if(!o.isMesh||!o.castShadow)return;
      let p=o;while(p&&p!==party)p=p.parent;
      if(p===party)return;
      if(!casters.has(o))casters.set(o,o.castShadow);
      o.castShadow=false;
    });
  }
  function resizeMap(size){
    if(!sun.shadow.mapSize.equals(size)){
      sun.shadow.map?.dispose();sun.shadow.map=null;
      sun.shadow.mapSize.copy(size);
    }
  }
  function stop(){
    if(!saved)return;
    for(const [mesh,value] of casters)mesh.castShadow=value;
    casters.clear();
    sun.position.copy(saved.position);sun.target.position.copy(saved.target);
    if(!saved.targetParent)scene.remove(sun.target);
    Object.assign(sun.shadow.camera,saved.camera);sun.shadow.camera.updateProjectionMatrix();
    resizeMap(saved.size);sun.shadow.bias=saved.bias;sun.shadow.normalBias=saved.normalBias;
    renderer.shadowMap.type=saved.type;setShadowsEnabled(saved.enabled);
    saved=null;elapsed=0;slow=0;
  }
  function markActors(actors){
    actors.forEach(root=>root.traverse(o=>{if(o.isMesh)o.castShadow=true;}));
  }
  function start(party,world,actors){
    const c=sun.shadow.camera;
    offset=sun.position.clone().sub(sun.target.position);
    saved={enabled:renderer.shadowMap.enabled,type:renderer.shadowMap.type,position:sun.position.clone(),
      target:sun.target.position.clone(),targetParent:sun.target.parent,size:sun.shadow.mapSize.clone(),
      camera:{left:c.left,right:c.right,top:c.top,bottom:c.bottom,near:c.near,far:c.far},
      bias:sun.shadow.bias,normalBias:sun.shadow.normalBias};
    suppress(scene,party);
    markActors(actors);
    if(!sun.target.parent)scene.add(sun.target);
    Object.assign(c,{left:-600,right:600,top:600,bottom:-600,near:100,far:4000});c.updateProjectionMatrix();
    resizeMap(new T.Vector2(1024,1024));sun.shadow.bias=-.00015;sun.shadow.normalBias=1;
    renderer.shadowMap.type=T.PCFSoftShadowMap;setShadowsEnabled(true);
    receivers(world);
  }
  function receivers(world){
    for(const id of ['terrain','roads']){
      for(const obj of world?.layers.get(id)?.loaded.values()??[])
        obj.traverse(o=>{if(o.isMesh)o.receiveShadow=true;});
    }
  }
  function update({outdoors,position,party,actors,world,dt}){
    if(!outdoors){stop();return;}
    if(isIPad||disabled)return;
    if(!saved)start(party,world,actors);
    const [x,y,z]=position;
    sun.position.set(x+offset.x,y+offset.y,z+offset.z);sun.target.position.set(x,y,z);
    elapsed+=Math.max(0,dt);count++;
    if(elapsed>=1){
      slow=elapsed>1/50*count?slow+1:0;
      elapsed=0;count=0;
      suppress(world.root,party);markActors(actors);receivers(world);
      if(slow>=3){disabled=true;stop();}
    }
  }
  let count=0;
  return {update,stop,get running(){return saved!==null;},reset(){stop();disabled=false;count=0;}};
}
