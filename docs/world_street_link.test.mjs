import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStreetLink,walkLinkHref} from './world_street_link.js';
import {createCoreNav} from './world_core_nav.js';

const core=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).buildingCore;
const {streetX:x,gateZ:z}=core.outdoor, y=core.lobby.grade;
const point=(x0,z0=z,y0=y)=>({x:x0,z:z0,y:y0});

test('walking west through the real gate crosses once after 1.3 metres',()=>{
  const link=createStreetLink(core), nav=createCoreNav(core);
  let p=point(x);
  assert.equal(link.nearGate(p),true);
  let count=0;
  for(let i=0;i<50;i++){
    const next=nav.move(p,-4,0,{});
    if(link.crossed(p,next,-4)) count++;
    p=next;
  }
  assert.equal(count,1);
  assert.equal(p.x,x-200);
  assert.equal(link.nearGate(p),false);
});

test('idle, eastward, off-corridor and other levels never cross',()=>{
  const link=createStreetLink(core), edge=x-130;
  assert.equal(link.crossed(point(edge),point(edge),0),false);
  assert.equal(link.crossed(point(edge-1),point(edge+1),2),false);
  assert.equal(link.crossed(point(edge+1),point(edge-1),0),false);
  assert.equal(link.crossed(point(edge+1,z+131),point(edge-1,z+131),-2),false);
  assert.equal(link.crossed(point(edge+1,z,y+50),point(edge-1,z,y+50),-2),false);
  assert.equal(link.nearGate(point(x,z,y+50)),false);
  assert.equal(link.crossed(point(edge+1),point(edge-1),-2),true);
});

test('back/forward restoration requires returning east before another crossing',()=>{
  const link=createStreetLink(core), edge=x-130;
  assert.equal(link.crossed(point(edge+1),point(edge-1),-2),true);
  link.suspend();
  assert.equal(link.crossed(point(edge+1),point(edge-1),-2),false);
  assert.equal(link.crossed(point(edge-1),point(edge+26),27),false);
  assert.equal(link.crossed(point(edge+1),point(edge-1),-2),true);
});

test('walk destination carries only device and stats preferences',()=>{
  const url=new URL(walkLinkHref('https://example.test/app/world_core.html?entry=street',
    '?entry=street&device=ipad13&stats=1&address=private'));
  assert.equal(url.pathname,'/app/walk3d/walk3d.html');
  assert.deepEqual([...url.searchParams],[['from','core'],['device','ipad13'],['stats','1']]);
  assert.equal(new URL(walkLinkHref(url.origin+'/world_core.html','')).search,'?from=core');
});
