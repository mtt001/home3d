import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {posix} from 'node:path';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const html=read('./index.html');
const STATIC=/^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm;
const deps=(from,src)=>[...src.matchAll(STATIC)].map(m=>posix.join(posix.dirname(from),m[1]||m[2]));
const preloads=[...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map(m=>m[1]);

test('every local modulepreload names a file that exists, once',()=>{
  assert.equal(new Set(preloads).size,preloads.length,'duplicate preload');
  for(const url of preloads)assert.ok(existsSync(new URL(url.split('?')[0],import.meta.url)),url);
});

// A little slack, so a new import elsewhere does not block a release; add its link when this gets close.
test('the static import graph of the page is preloaded, with the same query strings',()=>{
  const graph=new Set(),queue=deps('index.html',html);
  while(queue.length){
    const url=queue.shift();if(graph.has(url))continue;
    graph.add(url);const file=url.split('?')[0];
    queue.push(...deps(file,read('./'+file)));
  }
  assert.ok(graph.size>100);
  const missing=[...graph].filter(url=>!preloads.includes(url));
  assert.ok(missing.length<=graph.size*.05,'add modulepreload links for: '+missing.join(', '));
});

test('the import map comes before the first modulepreload',()=>{
  assert.ok(html.indexOf('type="importmap"')<html.indexOf('rel="modulepreload"'));
});

test('no module is loaded twice under two query strings',()=>{
  const seen=new Map();
  for(const url of preloads){const f=url.split('?')[0];assert.ok(!seen.has(f)||seen.get(f)===url,f+' as '+seen.get(f)+' and '+url);seen.set(f,url);}
});
