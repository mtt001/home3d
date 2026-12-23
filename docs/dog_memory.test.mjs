import test from 'node:test';
import assert from 'node:assert/strict';
import {createDogMemory} from './dog_memory.js';
import {chooseRememberedCandidate,dailyPeriod,rememberedToy} from './dog_brain.js';

function storage(){
  const data=new Map();
  return {getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key),data};
}

test('keeps toy, resting place and five latest interactions per dog on this device',()=>{
  const local=storage(),memory=createDogMemory(local);
  memory.record('狗-1','丟球',{toy:'球球',at:10});
  memory.record('狗-1','休息',{place:'陽台-15',at:11});
  for(let i=0;i<7;i++)memory.record('狗-2','互動'+i,{at:i+1});
  const reopened=createDogMemory(local);
  assert.deepEqual(reopened.get('狗-1'),{favoriteToy:'球球',favoriteRestingPlace:'陽台-15',latestInteractions:[{action:'休息',toy:null,place:'陽台-15',at:11},{action:'丟球',toy:'球球',place:null,at:10}]});
  assert.equal(reopened.get('狗-2').latestInteractions.length,5);
  assert.equal(reopened.get('狗-2').latestInteractions[0].action,'互動6');
  assert.equal(reopened.get('狗-2').favoriteToy,null);
});

test('recent repeated resting choices visibly bias the next choice',()=>{
  const candidates=[{place:'狗墊'},{place:'沙發床'}];
  assert.equal(chooseRememberedCandidate(candidates,[],()=>.99).place,'沙發床');
  const history=[{place:'狗墊'},{place:'狗墊'},{place:'沙發床'}];
  assert.equal(chooseRememberedCandidate(candidates,history,()=>.5).place,'狗墊');
  let seed=1,mat=0;const roll=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<900;i++)mat+=chooseRememberedCandidate(candidates,history,roll).place==='狗墊';
  assert.ok(mat>630&&mat<870,'a favourite place, but not the only one: '+mat+' of 900');
  assert.equal(chooseRememberedCandidate(candidates,[{place:'沙發床'},{place:'沙發床'}],()=>.01).place,'沙發床');
});

test('recent repeated toy interactions outweigh the last single interaction',()=>{
  assert.equal(rememberedToy([{toy:'球球'},{toy:'藏起的玩具'},{toy:'球球'}],'藏起的玩具'),'球球');
  assert.equal(rememberedToy([{toy:'藏起的玩具'},{toy:'球球'},{toy:'藏起的玩具'}],'球球'),'藏起的玩具');
  assert.equal(rememberedToy([{toy:'球球'},{toy:'藏起的玩具'}],'球球'),'球球');
});

test('dogs stay asleep from 21:00 through 05:59 and wake at 06:00 Taipei time',()=>{
  const at=h=>new Date(`2026-12-24T${String(h).padStart(2,'0')}:15:00+08:00`);
  assert.equal(dailyPeriod(at(20)).phase,'active');
  assert.equal(dailyPeriod(at(21)).phase,'sleep');
  assert.equal(dailyPeriod(at(23)).phase,'sleep');
  assert.equal(dailyPeriod(at(5)).phase,'sleep');
  assert.equal(dailyPeriod(at(6)).phase,'active');
});

test('ignores unknown dogs and clears local memory',()=>{
  const local=storage(),memory=createDogMemory(local);
  assert.equal(memory.record('狗-3','丟球'),false);
  memory.record('狗-2','找玩具',{toy:'藏起的玩具'});
  assert.ok(local.data.has(memory.key));
  memory.clear();
  assert.equal(local.data.has(memory.key),false);
  assert.equal(memory.get('狗-2').favoriteToy,null);
  assert.deepEqual(memory.get('狗-1').latestInteractions,[]);
});

test('tolerates unavailable or malformed local storage',()=>{
  const broken={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}};
  const memory=createDogMemory(broken);
  assert.equal(memory.get('狗-1').favoriteRestingPlace,null);
  assert.equal(memory.record('狗-1','摸摸頭'),true);
  memory.clear();
});

test('the displayed toy matches repeated play, then clear also resets the live store',()=>{
  const local=storage(),m=createDogMemory(local);
  for(const toy of ['球球','球球','藏起的玩具'])m.record('狗-1','玩耍',{toy});
  assert.equal(m.get('狗-1').favoriteToy,'球球');
  assert.equal(createDogMemory(local).get('狗-1').favoriteToy,'球球');
  assert.equal(m.clear(),true);
  assert.equal(m.get('狗-1').favoriteToy,null);
});
