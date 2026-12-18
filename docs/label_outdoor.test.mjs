import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {labelOutdoorFactor,LABEL_OUTDOOR} from './label_outdoor.js';

test('room labels are hidden at street eye level and shown from the 4F floor up',()=>{
  assert.equal(labelOutdoorFactor(-1065+160),0);      // street eye, 1.6 m above grade
  assert.equal(labelOutdoorFactor(-500),0);           // lift shaft / lower storeys
  assert.equal(labelOutdoorFactor(160),1);            // standing on 4F
  assert.equal(labelOutdoorFactor(1800),1);           // bird / plan views keep their labels
  assert.equal(labelOutdoorFactor(LABEL_OUTDOOR.floorY),1);
  const mid=labelOutdoorFactor(LABEL_OUTDOOR.floorY-LABEL_OUTDOOR.fadeCm/2);
  assert.ok(mid>0&&mid<1,'smooth fade between');
  assert.equal(labelOutdoorFactor(NaN),1);
});
test('index.html applies the outdoor factor to every label sprite in the render loop',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/import \* as LabelOutdoor from '\.\/label_outdoor\.js'/);
  assert.match(html,/outdoorFade=\(LabelOutdoor\.labelOutdoorFactor\?\.\(eye\.y\)\?\?1\)/);
  assert.match(html,/\*outdoorFade;/);
});
