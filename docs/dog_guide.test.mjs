import test from 'node:test';
import assert from 'node:assert/strict';
import {keepButtons} from './dog_guide.js';

test('the dog guide keeps its buttons and listeners from one redraw to the next',()=>{
  let made=0,listeners=0,moved=0;const picked=[];
  const create=()=>{made++;return {textContent:'',addEventListener(t,f){listeners++;this.click=f;}};};
  const box={children:[],replaceChildren(...list){moved++;this.children=list;}},cache=new Map();
  const draw=entries=>keepButtons(box,cache,entries,k=>picked.push(k),create);
  for(let i=0;i<5;i++)draw([['a','瑪吉'],['b','莎拉']]);
  assert.deepEqual([made,listeners,moved],[2,2,1]);
  box.children[1].click();assert.deepEqual(picked,['b']);
  draw([['b','莎拉']]);assert.equal(box.children.length,1);
  draw([['a','瑪吉'],['b','莎拉']]);assert.equal(made,2);
});
