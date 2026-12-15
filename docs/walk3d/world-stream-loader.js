import {loadWorld} from './outdoor-world-loader.js';
import {fetchWithRetry,RETRY_DELAYS} from '../world/fetch_retry.js';
import {partitionWorld,globalWorld,STREAM_VERSION,TILE_SIZE} from './world-stream-format.js';

function validateBase(base){
  const s=base?.stream;
  if(s?.version!==STREAM_VERSION||s.size!==TILE_SIZE||!Array.isArray(s.tiles)||
    !base.grid||!Array.isArray(base.buildings)||!Array.isArray(base.routes))
    throw Error('Invalid streamed world');
  const keys=new Set();
  for(const tile of s.tiles){
    if(!/^[-\d]+,[-\d]+$/.test(tile.key)||keys.has(tile.key)||
      !/^tile-[-\d]+_[-\d]+-[a-f0-9]{16}\.json$/.test(tile.file)||
      !Array.isArray(tile.bounds)||tile.bounds.length!==4||!tile.bounds.every(Number.isFinite))
      throw Error('Invalid stream index');
    keys.add(tile.key);
  }
}
function validateTile(data){
  if(!Array.isArray(data?.buildings)||!Array.isArray(data.trees)||
    !['points','lines','derived'].every(k=>Array.isArray(data.details?.[k]))||
    !Array.isArray(data.refs))throw Error('Invalid scenery tile');
  return data;
}

// The original world is requested only if the index or a tile cannot be read.
export async function loadStreamWorld({baseUrl='./stream250/base.json',worldUrl='./world.json',
  fetchImpl=globalThis.fetch,fullLoader=loadWorld,retryDelays=RETRY_DELAYS}={}){
  const rawFetch=fetchImpl;
  fetchImpl=(url,init)=>fetchWithRetry(url,init,{fetchImpl:rawFetch,delays:retryDelays});
  // fullLoader keeps the raw fetch: its own range/fallback logic handles failures.
  let base,legacyTiles=null,recovery=null;
  function partition(world){
    return partitionWorld(world);
  }
  try{
    const response=await fetchImpl(baseUrl,{cache:'no-cache'});
    if(!response.ok)throw Error('Stream index unavailable');
    base=await response.json();validateBase(base);
  }catch(error){
    const full=await fullLoader(worldUrl,rawFetch);
    legacyTiles=partition(full);
    base=globalWorld(full);
    base.stream={version:STREAM_VERSION,size:TILE_SIZE,tiles:[...legacyTiles.values()]
      .map(({key,bounds})=>({key,bounds}))};
  }
  const index=new Map(base.stream.tiles.map(t=>[t.key,t]));
  async function recover(){
    if(legacyTiles)return legacyTiles;
    if(!recovery){
      recovery=(async()=>{
        const response=await fetchImpl(worldUrl,{cache:'reload'});
        if(!response.ok)throw Error('Recovery world unavailable');
        const bytes=await response.arrayBuffer();
        // Reject a different revision when the browser provides Web Crypto.
        if(base.stream.sourceHash&&globalThis.crypto?.subtle){
          const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
          const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
          if(hash!==base.stream.sourceHash)throw Error('Recovery world revision differs');
        }
        const world=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        legacyTiles=partition(world);
        return legacyTiles;
      })().catch(error=>{recovery=null;throw error;});
    }
    return recovery;
  }
  async function loadTile(key,signal){
    const tile=index.get(key);
    if(!tile)throw Error('Unknown scenery tile');
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    if(legacyTiles)return validateTile(legacyTiles.get(key)?.data);
    try{
      const url=baseUrl.slice(0,baseUrl.lastIndexOf('/')+1)+tile.file;
      const response=await fetchImpl(url,{signal});
      if(!response.ok)throw Error('Scenery tile unavailable');
      return validateTile(await response.json());
    }catch(error){
      if(signal?.aborted)throw error;
      const tiles=await recover();
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      return validateTile(tiles.get(key)?.data);
    }
  }
  return {world:base,loadTile};
}
