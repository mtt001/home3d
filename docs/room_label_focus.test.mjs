import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as LabelOutdoor from './label_outdoor.js';
import { livingPose, overviewPose } from './world/home_overview.js';

function lens(aspect, fov, distance) {
  const f = 1 / Math.tan(fov * Math.PI / 360);
  return {
    isPerspectiveCamera:true,
    projectionMatrix:{elements:[f/aspect,0,0,0,0,f]},
    position:{x:286,y:324,z:155,distanceTo:()=>distance},
  };
}
const target = {};
const fromPose = (aspect, {camera, target, fov}) =>
  lens(aspect, fov, Math.hypot(...camera.map((x,i)=>x-target[i])));
const fade = camera => LabelOutdoor.roomDetailFactor(camera, target);

test('room names stay clear of the opening dogs and come back in the complete plan', () => {
  for (const aspect of [1.48, 1.79, .62, 2.88]) {
    const layout = {cx:472.5,cy:341.5,aspect};
    assert.equal(fade(fromPose(aspect,livingPose(layout))),0);
    assert.equal(fade(fromPose(aspect,overviewPose(layout))),1);
    assert.equal(fade(lens(aspect,45,1500*Math.max(1,1.05/aspect))),1);
  }
});

test('pinch reveals names gradually in either orientation, with safe fallbacks', () => {
  for (const aspect of [.62, 1.48, 2.88]) {
    let prev=0, middle=0;
    for(let d=390;d<=2700;d++){
      const value=fade(lens(aspect,49,d));
      assert.ok(value>=prev && value<=1 && value-prev<.012);
      if(value>0 && value<1)middle++;
      prev=value;
    }
    assert.ok(middle>100);
    assert.equal(prev,1);
  }
  assert.equal(fade(lens(1.5,49,0)),0);
  assert.equal(fade(lens(1.5,49,NaN)),1);
  assert.equal(fade({}),1);
});

test('manual name toggle survives a close shot without overriding the street or neighbour rules', () => {
  const source=readFileSync(new URL('./index.html', import.meta.url),'utf8');
  const block=source.slice(source.indexOf('  if(labels.length){'),source.indexOf('  // Scope the cut'));
  const draw=new Function('camera','cx','cy','labels','THREE','LabelOutdoor','controls',block);
  const el={};
  const rewire=source.match(/document\.getElementById\('lbl'\)\.onchange[^]*?\n\}\);/);
  const room={visible:true,userData:{},material:{opacity:.9}};
  const other={visible:true,userData:{neighborLabel:true,overviewOpacity:.7},material:{opacity:1}};
  const labels=[room,other];
  new Function('document','labels',rewire[0])({getElementById:()=>el},labels);
  const toggle=checked=>el.onchange({target:{checked}});
  function render(dist,y){
    const camera=lens(1.48,49,dist);camera.position.y=y;
    camera.position.distanceTo=p=>p===target?dist:800;
    draw(camera,472.5,341.5,labels,{MathUtils:{clamp:(x,l,h)=>Math.max(l,Math.min(h,x))}},LabelOutdoor,{target});
  }
  render(390,324);
  assert.equal(room.material.opacity,0);
  assert.ok(other.material.opacity>0 && other.material.opacity<.7);
  toggle(false);render(1500,1250);
  assert.ok(labels.every(s=>!s.visible));
  toggle(true);render(390,324);
  assert.equal(room.material.opacity,.9);
  render(390,-920);
  assert.ok(labels.every(s=>s.material.opacity===0));
  render(1500,1250);
  assert.equal(room.material.opacity,.9);
  assert.equal(other.material.opacity,.7);
  render(390,324);
  assert.equal(room.material.opacity,0);
});
