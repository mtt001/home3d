// Share in-flight stream requests across layers. A removed tile cannot attach
// geometry after its request completes.
const caches=new WeakMap();

function acquire(context,key) {
  let cache=caches.get(context);
  if(!cache){cache=new Map();caches.set(context,cache);}
  let entry=cache.get(key);
  if(!entry){
    const controller=new AbortController();
    entry={controller,refs:0,ready:false,data:null};
    let timeout;
    const deadline=new Promise((_,reject)=>{
      controller.signal.addEventListener('abort',()=>reject(Error('Tile request aborted')),{once:true});
      timeout=setTimeout(()=>controller.abort(),12000);
    });
    entry.promise=Promise.race([Promise.resolve().then(()=>context.loadTile(key,controller.signal)),deadline])
      .then(data=>{entry.ready=true;entry.data=data;return data;})
      .catch(error=>{if(cache.get(key)===entry)cache.delete(key);throw error;})
      .finally(()=>clearTimeout(timeout));
    cache.set(key,entry);
  }
  entry.refs++;
  let released=false;
  return {promise:entry.promise,get ready(){return entry.ready;},get data(){return entry.data;},release(){
    if(released)return;released=true;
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
  const attach=data=>{
    if(!active)return;
    object=create(data);
    if(object)group.add(object);
  };
  const schedule=data=>{
    if(!active)return;
    if(!context.attachQueue||context.journeyActive)return attach(data);
    context.attachQueue.push(()=>{
      try{attach(data);}catch(error){console.error('Outdoor geometry unavailable',tile.key,error);}
    });
  };
  if(lease.ready)schedule(lease.data);
  else lease.promise.then(schedule).catch(error=>{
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

// Retain the data until the journey ends so streamed layers can attach
// synchronously when the camera enters a tile.
export async function preloadStreamTiles(context,keys,{onProgress=()=>{},signal,retries=2,concurrency=4}={}){
  const leases=new Set();let next=0,completed=0,failed=false;
  const abortError=()=>new DOMException('Aborted','AbortError');
  const check=()=>{if(signal?.aborted||failed)throw abortError();};
  const release=()=>{for(const lease of leases)lease.release();leases.clear();};
  const abort=()=>{failed=true;release();};
  signal?.addEventListener('abort',abort,{once:true});
  async function worker(){
    while(next<keys.length){
      check();const key=keys[next++];
      for(let attempt=0;;attempt++){
        check();const lease=acquire(context,key);leases.add(lease);
        try{await lease.promise;check();break;}
        catch(error){
          lease.release();leases.delete(lease);check();
          if(attempt>=retries)throw error;
          await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
        }
      }
      onProgress(++completed,keys.length);
    }
  }
  onProgress(0,keys.length);
  try{
    await Promise.all(Array.from({length:Math.min(concurrency,keys.length)},worker));
    check();return {release};
  }catch(error){failed=true;release();throw error;}
  finally{signal?.removeEventListener('abort',abort);}
}

export function disposeStreamedTile(group) {
  group.release();
}
