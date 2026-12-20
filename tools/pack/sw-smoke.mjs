// Run with node tools/pack/sw-smoke.mjs OUTPUT.png on the shared test lane.
// A disposable localhost origin is the only scope touched by this test.
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {homedir} from 'node:os';
import assert from 'node:assert/strict';
import {once} from 'node:events';

const output=process.argv[2];
assert.match(output,/\.png$/);
const source=await readFile(new URL('../../docs/asset_sw.js',import.meta.url),'utf8');
let version='a',hits=0,result,finish;
const posted=new Promise(resolve=>{finish=resolve;});
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  console.log(req.method,url.pathname,version);
  const send=(type,body)=>{res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);};
  if(url.pathname==='/hold'){
    const timeout=setTimeout(finish,22000);
    await posted;clearTimeout(timeout);return send('text/plain','');
  }
  if(url.pathname==='/result'){
    let text='';for await(const chunk of req)text+=chunk;
    result=JSON.parse(text);finish();send('text/plain','ok');return;
  }
  if(url.pathname==='/deploy'){version='b';return send('text/plain','ok');}
  if(url.pathname==='/home3d/asset_sw.js')return send('text/javascript',source+'\n// build '+version);
  if(url.pathname==='/home3d/assets/avatar.opt.glb')return send('application/octet-stream',version+ ++hits);
  if(url.pathname==='/home3d/index.html')return send('text/html',version);
  if(url.pathname==='/home3d/app.js')return send('text/javascript',version);
  if(url.pathname==='/home3d/build.json')return send('application/json',JSON.stringify({sha:version.repeat(40)}));
  if(url.pathname==='/home3d/client')return send('text/html','<!doctype html><p>test client</p>');
  if(url.pathname!=='/'){res.writeHead(404);res.end();return;}
  send('text/html',`<!doctype html><img hidden src="/hold"><pre id="log"></pre><script type="module">
  const sw=navigator.serviceWorker,log=document.getElementById('log'),out={};
  const wait=async fn=>{for(let i=0;i<160;i++){if(await fn())return;await new Promise(r=>setTimeout(r,50));}throw Error('timeout '+fn);};
  const clientFrame=async()=>{
    const f=document.createElement('iframe');f.src='/home3d/client';
    const ready=new Promise(r=>f.onload=r);document.body.append(f);await ready;return f;
  };
  try{
    const reg=await sw.register('/home3d/asset_sw.js',{updateViaCache:'none'});
    await wait(()=>reg.active?.state==='activated');
    const f=await clientFrame(),win=f.contentWindow;
    const read=async file=>(await win.fetch('/home3d/'+file)).text();
    out.controlled=!!win.navigator.serviceWorker.controller;
    const snapshot=async()=>{
      const sha=JSON.parse(await read('build.json')).sha,model='assets/avatar.opt.glb?build='+sha;
      return [await read('index.html'),await read('app.js'),sha[0],await read(model),await read(model)];
    };
    out.before=await snapshot();log.textContent=JSON.stringify(out);
    await fetch('/deploy');out.oldWorkerAfterDeploy=await snapshot();log.textContent=JSON.stringify(out);
    const old=reg.active;
    await sw.register('/home3d/asset_sw.js?v=b',{updateViaCache:'none'});await wait(()=>reg.waiting);
    f.remove();await wait(()=>reg.active!==old&&reg.active?.state==='activated');
    out.upgraded=true;
    out.unregistered=await reg.unregister();
    await wait(async()=>!(await sw.getRegistration('/home3d/')));
    const fresh=await clientFrame();out.clean=!fresh.contentWindow.navigator.serviceWorker.controller;
  }catch(e){out.error=String(e);}
  log.textContent=JSON.stringify(out,null,2);
  await fetch('/result',{method:'POST',body:JSON.stringify(out)});
  </script>`);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
try{
  const child=spawn(homedir()+'/.codex/tools/macos_browser_render.py',['http://127.0.0.1:'+server.address().port+'/',output],{stdio:'inherit'});
  const [code]=await once(child,'exit');assert.equal(code,0);
  assert.ok(result,"Missing service worker result");
  await writeFile(output+'.json',JSON.stringify(result,null,2));
  assert.deepEqual(result,{controlled:true,before:['a','a','a','a1','a1'],oldWorkerAfterDeploy:['b','b','b','b2','b2'],upgraded:true,unregistered:true,clean:true});
}finally{server.close();}
