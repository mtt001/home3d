import test from 'node:test';
import assert from 'node:assert/strict';
import {question,answer} from './home_answers.js';

const facts={dogs:[{name:'瑪吉',room:'客廳'},{name:'莎拉',room:'和室'}],walking:false,room:'廚房',doing:'拿牛奶',plan:[],hour:11,
  today:[{time:'07:00',text:'主人拿牛奶'},{time:'09:10',text:'主人看電視'}]};
const say=(text,more)=>answer(question(text),{...facts,...more});

test('where the dogs are, what he does, what comes next, what was done',()=>{
  assert.equal(say('瑪吉在哪裡'),'瑪吉在客廳');
  assert.equal(say('狗狗在哪？'),'瑪吉在客廳，莎拉在和室');
  assert.equal(say('莎拉人呢',{walking:true}),'莎拉跟主人在外面散步');
  assert.equal(say('主人在做什麼'),'主人在廚房・拿牛奶');
  assert.equal(say('爸爸在幹嘛呢',{walking:true}),'主人在外面散步');
  assert.equal(say('等一下要做什麼',{plan:['喝水','看電視']}),'接下來：喝水、看電視');
  assert.match(say('等一下要做什麼'),/^照平常的作息，12:00 準備狗狗午餐/);
  assert.equal(say('今天做了什麼'),'今天：07:00 拿牛奶、09:10 看電視');
  assert.equal(say('今天做了什麼',{today:[]}),'今天還沒有記錄');
});

test('orders and other talk are no questions',()=>{
  for(const text of ['瑪吉過來','今天做什麼運動','看電視','瑪吉在哪裡都可以睡得很香','他在做什麼工作你知道嗎','先喝水再看電視'])
    assert.equal(question(text),null,text);
});
