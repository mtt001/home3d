import test from 'node:test';
import assert from 'node:assert/strict';
import {canShowQuickStart, getReplayBlockReason, isQuickStartReady, isQuickStartTarget, STEPS} from './quick_start.js';

test('first-run targeting accepts iPad preview links and variable landscape touch sizes', () => {
  assert.equal(isQuickStartTarget({search:'?device=ipad13'}), true);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:5,orientation:'landscape'}), true);
  assert.equal(isQuickStartTarget({width:1024,height:700,touchPoints:5,orientation:'landscape'}), true);
  assert.equal(isQuickStartTarget({width:1024,height:680,touchPoints:5,orientation:'landscape'}), true);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:0,orientation:'landscape'}), false);
  assert.equal(isQuickStartTarget({width:1376,height:1032,touchPoints:5,orientation:'portrait'}), false);
  assert.equal(isQuickStartTarget({search:'?share=1',width:1376,height:1032,touchPoints:5,orientation:'landscape'}), true);
});

test('the three concise Traditional Chinese steps cover gestures, furniture, and first-person radar', () => {
  assert.equal(STEPS.length, 3);
  assert.match(STEPS[0].text, /拖曳.*兩指.*縮放/);
  assert.match(STEPS[1].text, /微調.*復原/);
  assert.match(STEPS[2].text, /第一人稱.*平面圖.*喚醒/);
  for (const step of STEPS) assert.match(step.icon, /^<svg[\s\S]*<\/svg>$/);
});

test('unsafe presentation states suppress the card without blocking normal use', () => {
  assert.equal(canShowQuickStart({stageReady:true}), true);
  for (const state of [
    {hidden:true}, {fullscreen:true}, {fpv:true}, {selected:true}, {stageReady:false}, {specialView:true}, {walking:true}
  ]) assert.equal(canShowQuickStart({stageReady:true,...state}), false);
});

test('readiness is announced with the document data attribute and replay blocks explain why', () => {
  assert.equal(isQuickStartReady({dataset:{home3dReady:'true'}}), true);
  assert.equal(isQuickStartReady({dataset:{home3dReady:'false'}}), false);
  assert.equal(getReplayBlockReason({ready:false}), '3D 場景載入中，完成後即可重看新手引導。');
  assert.match(getReplayBlockReason({ready:true,selected:true}), /完成或取消家具選取/);
  assert.match(getReplayBlockReason({ready:true,walking:true}), /結束散步/);
  assert.equal(getReplayBlockReason({ready:true}), '');
});
