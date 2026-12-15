// Share in-flight stream requests across layers. A removed tile cannot attach
// geometry after its request completes.
const caches=new WeakMap();

function acquire(context,key) {
  let cache=caches.get(context);
  if(!cache){cache=new Map();caches.set(context,cache);}
  let entry=cache.get(key);
  if(!entry){
    const controller=new AbortController();
    entry={controller,refs:0};
    entry.promise=Promise.resolve().then(()=>context.loadTile(key,controller.signal));
    cache.set(key,entry);
  }
  entry.refs++;
  return {promise:entry.promise,release(){
    if(--entry.refs===0){
      entry.controller.abort();
      if(cache.get(key)===entry)cache.delete(key);
    }
  }};
}

export function streamRegions(context) {
  return context.data.stream.tiles;
}

// create returns a detached object. destroy releases its owned resources.
export function streamedTile(context,tile,create,destroy) {
  const group=new context.THREE.Group(), lease=acquire(context,tile.key);
  let active=true,object=null;
  lease.promise.then(data=>{
    if(!active)return;
    object=create(data);
    if(object)group.add(object);
  }).catch(error=>{
    if(active&&error?.name!=='AbortError')console.error('Outdoor tile unavailable',tile.key,error);
  });
  group.release=()=>{
    if(!active)return;
    active=false;
    lease.release();
    if(object){group.remove(object);destroy(object);object=null;}
  };
  return group;
}

export function disposeStreamedTile(group) {
  group.release();
}
