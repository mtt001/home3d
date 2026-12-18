import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {tvSeat} from '../docs/fpv_seats.js';

test('TV uses the middle cushion and skips distant or reversed seating',()=>{
  const sofa={id:'seat',category:'daybed',x:896,y:163,w:98,d:191,h:60,angle:0};
  const screen={x:621.2,y:249.8,nx:1,ny:0};
  const seat=tvSeat([sofa],screen);
  assert.equal(seat.y,163);
  assert.equal(seat.x,847);
  assert.equal(seat.height,41);
  assert.equal(tvSeat([{...sofa,x:1220},{...sofa,angle:Math.PI}],screen),null);
});

test('entry decorations rotate around the hinge and return without moving layout data',async()=>{
  const html=await readFile(new URL('../docs/index.html',import.meta.url),'utf8');
  const swing=html.slice(html.indexOf('const swingEntry='),html.indexOf('openRoot.userData.setJourneyEntry ='));
  const f=Object.freeze({category:'doordeco',id:'a',x:951,y:600,angle:0});
  const g={position:{},rotation:{}};
  const rotate=new Function('items','groups','hx','hy','cx','cy','o','pivot','closedYaw',swing+';return swingEntry;')(
    [f],new Map([['a',g]]),952.7,641,0,0,{x0:952.7,t:15,y0:562.6,y1:641},{rotation:{}},Math.PI/2);
  rotate(Math.PI/2);
  assert.ok(Math.abs(g.position.x-911.7)<1e-6);
  assert.ok(Math.abs(g.position.z-642.7)<1e-6);
  rotate(0);
  assert.deepEqual(g.position,{x:f.x,z:f.y});
  assert.equal(g.rotation.y,0);
});
