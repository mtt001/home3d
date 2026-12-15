import test from 'node:test';
import assert from 'node:assert/strict';
import {loadWorld} from '../docs/walk3d/outdoor-world-loader.js';

const size=256*1024;
// The first Chinese character straddles the first range boundary.
const prefix='{"text":"';
const value='x'.repeat(size-Buffer.byteLength(prefix)-1)+'白鷺鷥山'+'y'.repeat(size*4);
const data=Buffer.from(prefix+value+'"}');

function server({body=data,intercept,full=body}={}){
  const calls=[];
  let active=0,peak=0;
  const fetch=async(url,options={})=>{
    const headers=options.headers||{},range=headers.Range;
    calls.push({url,range,tag:headers['If-Range'],cache:options.cache});
    active++;peak=Math.max(peak,active);
    try{
      await new Promise(resolve=>setImmediate(resolve));
      const special=intercept?.(range,options);
      if(special)return special;
      if(!range)return new Response(full,{status:200});
      const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(range);
      const start=Number(a),end=Math.min(Number(b),body.length-1);
      return new Response(body.subarray(start,end+1),{status:206,headers:{
        'Content-Range':`bytes ${start}-${end}/${body.length}`,'ETag':'"v1"'
      }});
    }finally{active--;}
  };
  return {fetch,calls,get peak(){return peak;}};
}

test('assembles bounded ranges before decoding UTF-8',async()=>{
  const s=server(),world=await loadWorld('world.json',s.fetch);
  assert.equal(world.text,value);
  assert.equal(s.calls[0].range,`bytes=0-${size-1}`);
  assert.ok(s.calls.slice(1).every(c=>c.tag==='"v1"'));
  assert.ok(s.peak<=3&&s.peak>1);
  assert.ok(s.calls.every(c=>c.range));
});

test('accepts a full 200 response when Range is ignored',async()=>{
  const s=server({intercept:()=>new Response('{"ok":"完整"}',{status:200,headers:{'Content-Encoding':'gzip'}})});
  assert.deepEqual(await loadWorld('world.json',s.fetch),{ok:'完整'});
  assert.equal(s.calls.length,1);
});

test('discards partial data on inconsistent or failed ranges and retries whole',async()=>{
  const failures=[
    ()=>new Response('x',{status:206,headers:{'Content-Range':'bytes 0-1/2','ETag':'"v1"'}}),
    ()=>new Response('x',{status:206,headers:{'Content-Range':`bytes ${size}-${size*2-1}/${data.length}`,'ETag':'"v2"'}}),
    ()=>new Response(data.subarray(size,size*2),{status:206,headers:{
      'Content-Range':`bytes ${size}-${size*2-1}/${data.length+1}`,'ETag':'"v1"'}}),
    ()=>new Response('x',{status:206,headers:{'Content-Range':`bytes ${size}-${size*2-1}/${data.length}`,'ETag':'"v1"'}}),
    ()=>new Response('{"stale":true}',{status:200}),
    ()=>{throw Error('network');}
  ];
  for(const failure of failures){
    const s=server({full:Buffer.from('{"fresh":true}'),
      intercept:range=>range&&!range.startsWith('bytes=0-')?failure():null});
    assert.deepEqual(await loadWorld('world.json',s.fetch),{fresh:true});
    assert.equal(s.calls.at(-1).range,undefined);
    assert.equal(s.calls.at(-1).cache,'reload');
  }
});

test('rejects missing validators, encoded ranges and malformed range headers',async()=>{
  for(const headers of [
    {'Content-Range':`bytes 0-${size-1}/${data.length}`,'ETag':'W/"v1"'},
    {'Content-Range':`bytes 0-${size-1}/${data.length}`},
    {'Content-Range':`bytes 0-${size-1}/${data.length}`,'ETag':'"v1"','Content-Encoding':'gzip'},
    {'Content-Range':'bytes nonsense','ETag':'"v1"'}
  ]){
    const s=server({full:Buffer.from('{"fresh":true}'),
      intercept:range=>range?new Response(data.subarray(0,size),{status:206,headers}):null});
    assert.deepEqual(await loadWorld('world.json',s.fetch),{fresh:true});
    assert.equal(s.calls.length,2);
  }
});

test('reports a friendly error if the full retry also fails',async()=>{
  await assert.rejects(loadWorld('world.json',async()=>{throw Error('offline');}),/無法載入步行地圖資料/);
});
