// Shared resilient fetch for tile / world JSON. GitHub Pages answers 503/429
// for a single request now and then; retry those, never retry 404 or abort.
export const RETRY_DELAYS=[500,1500,4000];
const abortError=()=>new DOMException('Aborted','AbortError');
const isAbort=(e,signal)=>!!signal?.aborted||e?.name==='AbortError';
const retryable=status=>status===429||status>=500;

function pause(ms,signal){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(abortError());
    const onAbort=()=>{clearTimeout(timer);reject(abortError());};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',onAbort);resolve();},ms);
    signal?.addEventListener('abort',onAbort,{once:true});
  });
}
// Returns the Response (also a final non-ok one, so callers keep checking .ok).
// Network errors are retried and finally thrown.
export async function fetchWithRetry(url,init={},{fetchImpl=globalThis.fetch,delays=RETRY_DELAYS,
  sleep=pause,random=Math.random}={}){
  const signal=init?.signal;
  for(let attempt=0;;attempt++){
    if(signal?.aborted)throw abortError();
    let response=null,failure=null;
    try{response=await fetchImpl(url,init);}catch(error){
      if(isAbort(error,signal))throw error;
      failure=error;
    }
    if(response&&!retryable(response.status))return response;
    if(attempt>=delays.length){if(response)return response;throw failure;}
    await sleep(delays[attempt]*(1+random()*0.25),signal);
  }
}
export async function fetchJson(url,init,options){
  const response=await fetchWithRetry(url,init,options);
  if(!response.ok)throw Error('HTTP '+response.status+' '+url);
  return response.json();
}
// Re-run an async setup step (e.g. one that uses dynamic import()) after a pause.
export async function retryAsync(run,{retries=1,delay=1500,sleep=pause,signal}={}){
  for(let attempt=0;;attempt++){
    try{return await run();}catch(error){
      if(attempt>=retries||isAbort(error,signal))throw error;
      await sleep(delay,signal);
    }
  }
}
