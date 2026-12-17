import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraPose,embedURL,isLive} from '../docs/streetview_panel.js';

const origin={lat:25,lon:121};

test('cameraPose maps cardinal directions to headings',()=>{
  assert.equal(cameraPose(0,0,{x:0,y:0,z:-1},origin).heading,0);
  assert.equal(cameraPose(0,0,{x:1,y:0,z:0},origin).heading,90);
  assert.equal(cameraPose(0,0,{x:0,y:0,z:1},origin).heading,180);
  assert.equal(cameraPose(0,0,{x:-1,y:0,z:0},origin).heading,270);
});

test('cameraPose preserves pitch from the direction vector',()=>{
  assert.ok(Math.abs(cameraPose(0,0,{x:0,y:1,z:0},origin).pitch-90)<1e-9);
  assert.ok(Math.abs(cameraPose(0,0,{x:0,y:-1,z:0},origin).pitch+90)<1e-9);
  assert.ok(Math.abs(cameraPose(0,0,{x:0,y:1,z:-1},origin).pitch-45)<1e-9);
});

test('cameraPose offsets latitude north and longitude east in world metres',()=>{
  const north=cameraPose(0,-100,{x:0,y:0,z:-1},origin);
  const east=cameraPose(100,0,{x:0,y:0,z:-1},origin);
  assert.ok(north.lat>origin.lat);
  assert.ok(Math.abs(north.lon-origin.lon)<1e-10);
  assert.ok(east.lon>origin.lon);
  assert.ok(Math.abs(east.lat-origin.lat)<1e-10);
});

test('embedURL builds Street View Embed v1 URL and uses only the supplied mock key',()=>{
  const url=new URL(embedURL({lat:25.03,lon:121.56,heading:90,pitch:10},'MOCK_API_KEY'));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/maps/embed/v1/streetview');
  assert.equal(url.searchParams.get('key'),'MOCK_API_KEY');
  assert.equal(url.searchParams.get('location'),'25.03,121.56');
  assert.equal(url.searchParams.get('heading'),'90');
  assert.equal(url.searchParams.get('pitch'),'10');
});

test('isLive accepts only HTTPS URLs inside the published Home3D subtree',()=>{
  assert.equal(isLive('https://mtt001.github.io/home3d/'),true);
  assert.equal(isLive('https://mtt001.github.io/home3d/streetview/'),true);
  for(const url of [
    'http://mtt001.github.io/home3d/',
    'https://mtt001.github.io/home3d-evil/',
    'https://mtt001.github.io/other/',
    'https://evil.example/home3d/',
    'https://mtt001.github.io.evil.example/home3d/',
  ]) assert.equal(isLive(url),false,url);
});

import {streetSync} from '../docs/streetview_panel.js';
test('only settled camera changes navigate, closing cancels pending changes and removes the frame',async()=>{
  const writes=[],children=[];
  const mount={append(frame){children.push(frame);frame.parentNode=this}};
  const createFrame=()=>({
    set src(url){writes.push(url)},
    remove(){children.splice(children.indexOf(this),1);this.parentNode=null}
  });
  const sync=streetSync({mount,createFrame,makeURL:p=>'mock:'+p,delay:5});
  sync.update('north');
  sync.update('east');
  sync.update('south');
  await new Promise(r=>setTimeout(r,25));
  assert.deepEqual(writes,['mock:north','mock:south']);
  assert.equal(children.length,1);
  assert.equal(children[0].referrerPolicy,'no-referrer-when-downgrade');
  sync.update('west');
  sync.clear();
  await new Promise(r=>setTimeout(r,25));
  assert.equal(children.length,0);
  assert.equal(writes.length,2);
  sync.update('south');
  assert.equal(children.length,1);
  assert.equal(writes.length,3);
  sync.clear();
});
