import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourneyTransport,TRANSPORT_CSS} from './journey_transport.js';

const element=()=>({attributes:{},children:[],hidden:false,textContent:'',
  setAttribute(k,v){this.attributes[k]=String(v);},getAttribute(k){return this.attributes[k]??null;},append(...c){this.children.push(...c);}});
const make=()=>{
  const doc={createElement:element,head:element(),body:element()};
  const back=element(),pause=element(),end=element();
  return {bar:createJourneyTransport(doc,{back,pause,end}),back,pause,end};
};
test('the walk has 回家・暫停・結束 in that order, held like the indoor bar',()=>{
  const {bar,back,pause,end}=make();
  assert.deepEqual(bar.element.children,[back,pause,end]);
  assert.equal(back.textContent,'‹ 回家');
  bar.held(true);assert.equal(pause.textContent,'繼續');assert.equal(pause.getAttribute('aria-pressed'),'true');
  bar.held(false);assert.equal(pause.textContent,'暫停');assert.equal(pause.getAttribute('aria-pressed'),'false');
});
test('top right like indoors, 44 px targets, the floor plan under it',()=>{
  assert.match(TRANSPORT_CSS,/\.journey-transport\{position:fixed;top:[^;]+;right:/);
  assert.match(TRANSPORT_CSS,/min-width:44px;min-height:44px/);
  assert.match(TRANSPORT_CSS,/\.journey-map\{top:calc\([^)]*\)\) \+ 72px\)!important\}|\.journey-map\{top:calc\(.+72px\)!important\}/);
});
test('the menu still reaches 回家 and the player shows and hides the bar',()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
  assert.match(read('../home_menu.js'),/shortcut\('回家','\.journey-back'\)/);
  assert.match(read('./journey_player.js'),/transport\.show\(true\)/);
  assert.match(read('./journey_player.js'),/transport\.show\(false\)/);
});
