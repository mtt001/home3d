const PART_SIZE=256*1024;
const CONCURRENCY=3;
const MAX_PARTIAL_SIZE=64*1024*1024;

function decode(bytes){
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

function rangeInfo(response,start,end,expectedTotal,expectedTag){
  const encoding=response.headers.get('Content-Encoding');
  if(response.status!==206||(encoding&&encoding.toLowerCase()!=='identity'))
    throw Error('Range response unavailable');
  const match=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(response.headers.get('Content-Range')||'');
  if(!match)throw Error('Invalid Content-Range');
  const [a,b,total]=match.slice(1).map(Number);
  if(![a,b,total].every(Number.isSafeInteger)||total<1||total>MAX_PARTIAL_SIZE||
      a!==start||b!==Math.min(end,total-1)||b<a||
      (expectedTotal!==undefined&&total!==expectedTotal))
    throw Error('Inconsistent Content-Range');
  const tag=response.headers.get('ETag');
  if(expectedTag!==undefined&&tag!==expectedTag)throw Error('World changed during loading');
  return {total,tag,length:b-a+1};
}

async function readPart(response,length){
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength!==length)throw Error('Incomplete range');
  return bytes;
}

// A strong ETag and If-Range protect the assembled bytes across requests.
export async function loadWorld(url='world.json',fetchImpl=globalThis.fetch){
  const controller=new AbortController();
  try{
    const first=await fetchImpl(url,{headers:{Range:'bytes=0-'+(PART_SIZE-1)},signal:controller.signal});
    if(first.status===200)return decode(await first.arrayBuffer());
    const info=rangeInfo(first,0,PART_SIZE-1);
    const initial=await readPart(first,info.length);
    if(info.length===info.total)return decode(initial);
    if(!info.tag||!/^"[^"]*"$/.test(info.tag))throw Error('Strong ETag required');
    const bytes=new Uint8Array(info.total);
    bytes.set(initial);
    const starts=[];
    for(let start=PART_SIZE;start<info.total;start+=PART_SIZE)starts.push(start);
    let cursor=0,failed=false;
    async function worker(){
      while(!failed&&cursor<starts.length){
        const start=starts[cursor++],end=Math.min(start+PART_SIZE-1,info.total-1);
        try{
          const response=await fetchImpl(url,{
            headers:{Range:'bytes='+start+'-'+end,'If-Range':info.tag},signal:controller.signal
          });
          const part=rangeInfo(response,start,end,info.total,info.tag);
          bytes.set(await readPart(response,part.length),start);
        }catch(error){
          failed=true;controller.abort();throw error;
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(CONCURRENCY,starts.length)},worker));
    return decode(bytes);
  }catch(error){
    controller.abort();
    // Discard all partial data. A fresh full response is the only fallback.
    try{
      const response=await fetchImpl(url,{cache:'reload'});
      if(response.status!==200)throw Error('Full response unavailable');
      return decode(await response.arrayBuffer());
    }catch(fallbackError){
      throw new Error('無法載入散步地圖資料，請確認網路後重新整理。',{cause:fallbackError});
    }
  }
}
