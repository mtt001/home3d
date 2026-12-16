import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUD_HTML,HUD_CSS,HUD_MIN_TOUCH,formatDistance,formatClock,formatReadout,walkedMetres,stageTicks,renderTicks} from './journey_hud.js';

test('distance and time readout formats',()=>{
  assert.equal(formatDistance(0),'0 公尺');
  assert.equal(formatDistance(320.4),'320 公尺');
  assert.equal(formatDistance(1250),'1.25 公里');
  assert.equal(formatClock(155),'2:35');
  assert.equal(formatClock(3755),'1:02:35');
  assert.equal(formatClock(NaN),'0:00');
  assert.equal(formatReadout(320,1250,155),'已走 320 公尺／共 1.25 公里・散步時間 2:35');
  assert.equal(formatReadout(5000,1250,0),'已走 1.25 公里／共 1.25 公里・散步時間 0:00');
});
test('walked distance counts on past the turning point on the way back',()=>{
  assert.equal(walkedMetres({walkDistance:30000,returning:false},1000),300);
  assert.equal(walkedMetres({walkDistance:30000,returning:true},1000),700);
});
const segs=[{label:'客廳出發',start:0},{label:'走樓梯',start:10},{label:'走樓梯',start:20},{label:'庭院',start:50},{label:'庭院出口',start:50.5},{label:'回程',start:80}];
test('stage ticks sit where each stage begins',()=>{
  const ticks=stageTicks(segs,100);
  assert.deepEqual(ticks.map(t=>t.label),['走樓梯','庭院','回程']);
  assert.deepEqual(ticks.map(t=>t.at),[.1,.5,.8]);
  assert.deepEqual(stageTicks([],0),[]);
});
test('ticks are drawn as positioned marks',()=>{
  const made=[];
  const doc={createElement:()=>{const e={style:{},append(c){made.push(c);}};return e;}};
  const box={ownerDocument:doc,replaceChildren(){made.length=0;},append(c){made.push(c);}};
  renderTicks(box,segs,100);
  assert.deepEqual(made.map(e=>e.style.left),['10.00%','50.00%','80.00%']);
  assert.deepEqual(made.map(e=>e.title),['走樓梯','庭院','回程']);
});
test('every control is at least 44 px and the stage name is readable',()=>{
  assert.equal(HUD_MIN_TOUCH,44);
  assert.match(HUD_CSS,/\.journey-hud button,\.journey-hud select\{min-width:44px;min-height:44px/);
  assert.match(HUD_CSS,/\.journey-badge\{min-height:44px;min-width:44px/);
  assert.match(HUD_CSS,/\.journey-hud input\[type=range\]\{[^}]*height:44px/);
  assert.match(HUD_CSS,/\.journey-hud label\{[^}]*min-height:44px/);
  assert.match(HUD_CSS,/-webkit-slider-thumb\{[^}]*width:32px;height:32px/);
  const size=px=>Number(HUD_CSS.match(px)[1]);
  assert.ok(size(/\.journey-stage\{font-size:(\d+)px/)>=16);
  assert.ok(size(/@media\(max-width:600px\)\{[\s\S]*?\.journey-stage\{font-size:(\d+)px/)>=16);
  assert.ok(size(/\.journey-readout\{font-size:(\d+)px/)>=16);
  // every interactive element in the markup is a button, select or the slider, all covered above
  const tags=[...HUD_HTML.matchAll(/<(button|select|input)\b/g)].map(m=>m[1]);
  assert.ok(tags.length>=9);
  assert.equal([...HUD_HTML.matchAll(/<(a|textarea)\b/g)].length,0);
});
test('controls are grouped and the quality badge is outside the control row',()=>{
  const cameraSelect=HUD_HTML.match(/<select aria-label="鏡頭">([\s\S]*?)<\/select>/)?.[1]??'';
  assert.match(cameraSelect,/value="follow"/);assert.match(cameraSelect,/value="first"/);assert.doesNotMatch(cameraSelect,/wide|far|遠景/);
  const row=HUD_HTML.slice(HUD_HTML.indexOf('journey-row'));
  assert.equal([...row.matchAll(/class="journey-group/g)].length,4);
  assert.ok(!row.includes('已降低畫質'));
  assert.match(HUD_HTML,/data-quality[^>]*hidden/);
  assert.match(HUD_HTML,/class="journey-note"[^>]*hidden/);
});
test('the player wires the HUD module',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/hud\.innerHTML=HUD_HTML/);
  assert.match(src,/renderTicks\(ticks,journey\.segments,journey\.total\)/);
  assert.match(src,/readout\.textContent=formatReadout\(/);
});
