import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
// 出發 in the 散步路線 panel while indoors (iPad, 12/24): the full-screen indoor stage hid 回家, 暫停 and 結束.
function run(sets,sails){
  const src=read('./journey_player.js'),from=src.indexOf('  start.onclick=async()=>{'),to=src.indexOf('  async function depart(){');
  assert.ok(from>0&&to>from);
  const log=[];
  const make=new Function('log','sets','sails',`let data={},starting=false,active=false,whenEnded=null;const start={};
    const leaveIndoors=()=>{log.push('leave');return sets?()=>log.push('back'):null;};
    ${src.slice(from,to)}
    async function depart(){log.push('depart');active=sails;}
    return {go:()=>start.onclick(),end:()=>whenEnded?.()};`);
  return {log,...make(log,sets,sails)};
}
test('the panel start leaves the indoor view before it sets out, and returns at the end',async()=>{
  const w=run(true,true);await w.go();
  assert.deepEqual(w.log,['leave','depart']);
  w.end();assert.deepEqual(w.log,['leave','depart','back']);
});
test('a walk that cannot start goes straight back indoors',async()=>{
  const w=run(true,false);await w.go();assert.deepEqual(w.log,['leave','depart','back']);
});
test('nothing extra when the indoor view was not open',async()=>{
  const w=run(false,true);await w.go();w.end();assert.deepEqual(w.log,['leave','depart']);
});
test('the page passes the indoor view to the walk',()=>{
  assert.match(read('../index.html'),/leaveIndoors:\(\)=>\{if\(!fpv\.active\)return null;fpv\.setActive\(false\);/);
});
