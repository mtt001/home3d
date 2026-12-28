import test from 'node:test';
import assert from 'node:assert/strict';
import {pressButton,dispatch} from './nl_actions.js';
import {understand} from './companion.js';
test('open window after stop reaches the window even while its button is disabled',()=>{
 const calls=[],stage={homeWindow:w=>calls.push(w),querySelector:()=>({disabled:true})};
 const fpv={active:true,stopOwner:()=>calls.push('stop')};
 dispatch(understand('停止').steps[0],{fpv,stage,allowed:()=>true});
 let done=false;pressButton(understand('開窗').steps[0],{fpv,stage},{done(){done=true},fail(){assert.fail('refused')}});
 assert.deepEqual(calls,['stop',true]);assert.ok(done);
});
test('stop closes the window even after the look ticket has completed',()=>{
 const calls=[],stage={homeStopWindow:()=>calls.push('close')};
 dispatch(understand('停止').steps[0],{stage,fpv:{stopOwner:()=>calls.push('stop')}});
 assert.deepEqual(calls,['stop','close']);
});
