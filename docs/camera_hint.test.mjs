import test from 'node:test';
import assert from 'node:assert/strict';
import {whereText,createCameraHint,otherRoomLabel} from './camera_hint.js';

test('room zero and room one both appear by name in the actual hint resolver',()=>{
  const rooms=['客廳','廚房','臥室'],roomAt=x=>rooms[x];
  for(const index of [0,1]){
    const owner={x:2,y:0},dog={id:'狗-1',x:index,y:0};
    assert.equal(whereText([dog],d=>otherRoomLabel(roomAt,owner,d)),'瑪吉在'+rooms[index]);
    assert.equal(otherRoomLabel(roomAt,dog,dog),'');
  }
});

test('the hint names each missing dog and her room, 瑪吉 first',()=>{
  const dogs=[{id:'狗-2'},{id:'狗-1'}];
  assert.equal(whereText(dogs,d=>d.id==='狗-1'?'廚房':'臥室'),'瑪吉在廚房　莎拉在臥室');
  assert.equal(whereText(dogs,()=>''),'');
  assert.equal(whereText([],()=>'廚房'),'');
});

test('恢復自動 shows only after the viewer turns the view, and hands it back',()=>{
  const made=[];
  const doc={createElement(){const e={style:{},hidden:false,textContent:'',children:[],setAttribute(){},append(...c){this.children.push(...c);}};made.push(e);return e;}};
  let back=0;
  const hint=createCameraHint({append(){}},()=>back++,doc), [box,note,button]=made;
  assert.equal(box.hidden,true);
  hint.show('瑪吉在廚房',false);
  assert.deepEqual([box.hidden,note.hidden,button.hidden,note.textContent],[false,false,true,'瑪吉在廚房']);
  hint.show('',true);
  assert.deepEqual([box.hidden,note.hidden,button.hidden],[false,true,false]);
  button.onclick();assert.equal(back,1);
  hint.hide();assert.equal(box.hidden,true);
});
