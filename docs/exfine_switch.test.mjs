import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS} from './avatar_exercise.js';
test('uncoached yoga can stop outside the floor passage',()=>{
  for(const id of ['yoMountain','yoFold','yoHalf','yoWarrior','yoTree','yoFloor']){
    const ex=createExercise({routine:FITNESS});
    ex.start(); assert.equal(ex.goTo('yoga-set'),true); assert.equal(ex.goTo(id),true);
    for(let i=0;i<240;i++)ex.update(1/60);
    assert.doesNotThrow(()=>{
      ex.stop();
      for(let i=0;i<600;i++)ex.update(1/60);
    },id);
    assert.equal(ex.running,false,id);
  }
});
