import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const page = readFileSync(new URL('../docs/Home3D-技術文件.html',import.meta.url),'utf8');
test('tutorial links, app preview anchors and standalone close survive regeneration',()=>{
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  const targets = [...page.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
  for(const id of [...targets, '_1','11-roadmap','12-wish-list','13-tech-info','house-now','house-next','docClose','lab','stool-lab','buildVersion']){
    assert.equal(ids.filter(name=>name===id).length,1,id);
  }
  assert.match(page,/home3d-document-escape/);
  assert.match(page,/home3d-build-version/);
  assert.match(page,/方位與窗戶/);
  assert.doesNotMatch(page,/<script[^>]+src=/i);
});

test('seat centre, bottom and gap stay consistent through input and reset',()=>{
  const nodes = {seatHeight:{value:45,addEventListener(_,fn){this.change=fn;}},seatAnswer:{},
    board:{setAttribute(k,v){this[k]=v;}},fitSeat:{}};
  const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  for(const code of scripts) new vm.Script(code);
  vm.runInNewContext(scripts.find(s=>s.includes('fitSeat')),{document:{getElementById:id=>nodes[id]}});
  assert.match(nodes.seatAnswer.textContent,/懸空 2 cm/);
  nodes.seatHeight.value=41;
  nodes.seatHeight.change();
  assert.match(nodes.seatAnswer.textContent,/穿入 2 cm/);
  nodes.fitSeat.onclick();
  assert.match(nodes.seatAnswer.textContent,/剛好接觸/);
  assert.equal(nodes.board.y+16,38);
});
