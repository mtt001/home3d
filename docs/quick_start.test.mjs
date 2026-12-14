import test from 'node:test';
import assert from 'node:assert/strict';
import {canShowQuickStart, isQuickStartTarget, STEPS} from './quick_start.js';

test('first-run targeting accepts iPad preview links and exact landscape touch dimensions', () => {
  assert.equal(isQuickStartTarget({search:'?device=ipad13'}), true);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:5,orientation:'landscape'}), true);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:0,orientation:'landscape'}), false);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:5,orientation:'portrait'}), false);
  assert.equal(isQuickStartTarget({search:'?share=1',width:1376,height:1032,touchPoints:5,orientation:'landscape'}), true);
});

test('the three concise Traditional Chinese steps cover gestures, furniture, and first-person radar', () => {
  assert.equal(STEPS.length, 3);
  assert.match(STEPS[0].text, /拖曳.*兩指.*縮放/);
  assert.match(STEPS[1].text, /微調.*復原/);
  assert.match(STEPS[2].text, /第一人稱.*雷達.*喚醒/);
  for (const step of STEPS) assert.match(step.icon, /^<svg[\s\S]*<\/svg>$/);
});

test('unsafe presentation states suppress the card without blocking normal use', () => {
  assert.equal(canShowQuickStart({stageReady:true}), true);
  for (const state of [
    {hidden:true}, {fullscreen:true}, {fpv:true}, {selected:true}, {stageReady:false}, {specialView:true}
  ]) assert.equal(canShowQuickStart({stageReady:true,...state}), false);
});
