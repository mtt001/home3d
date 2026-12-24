import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyBook,activities,showBook} from './companion_journal.js';
const photo='data:image/jpeg;base64,YWJj';
test('recording starts enabled and highlights stay in the local journal',()=>{
  let saved;
  const storage=()=>({getItem:()=>saved,setItem:(_,v)=>saved=v});
  const book=dailyBook(storage);
  book.record(activities({walking:true}));
  assert.equal(book.read().enabled,true);
  book.record(activities({walking:true}));
  const entry=book.read().entries[0];
  book.highlight(entry);
  assert.equal(JSON.parse(saved).entries[0].highlighted,true);
  assert.equal(dailyBook(storage).read().entries[0].highlighted,true);
});
test('actual activity edges only, not repeated frames or idle dogs',()=>{
  let saved;
  const storage=()=>({getItem:()=>saved,setItem:(_,v)=>saved=v});
  const book=dailyBook(storage);
  assert.equal(book.read().enabled,true);
  const frame=activities({lead:'狗-2',phase:'carry',poses:[{id:'狗-1',sofa:'sleep'},{id:'狗-2',state:'stand'}]});
  for(let i=0;i<10;i++)book.record(frame);
  assert.deepEqual(book.read().entries.map(e=>e.kind),['play','nap']);
  assert.match(book.read().entries[0].text,/莎拉/);
  book.record(activities({walking:true,move:'jog',owner:'sleep'}));
  book.record(activities({move:'jog'}));
  book.record(activities({move:'march'}));
  assert.deepEqual(dailyBook(storage).read().entries.map(e=>e.kind),['play','nap','walk','fitness']);
});
test('only bounded local JPEG thumbnails, pause, clear and midnight rollover',()=>{
  let day=1;
  const b=dailyBook(()=>null,()=>new Date(Date.UTC(2026,11,day,4,3)));
  assert.equal(b.read().enabled,true);
  b.photo('https://invalid/');b.photo('data:image/svg+xml,abc');
  assert.equal(b.read().photos.length,0);
  for(let i=0;i<8;i++)b.photo(photo);
  assert.equal(b.read().photos.length,4);
  b.toggle();b.clear();b.record(activities({walking:true}));b.photo(photo);
  assert.equal(b.read().entries.length,0);
  assert.equal(b.read().photos.length,1,'explicit still capture remains available while text logging is paused');
  b.toggle();b.record(activities({owner:'sleep'}));b.photo(photo);
  assert.equal(b.read().entries[0].time,'12:03');
  day++;assert.equal(b.read().entries.length+b.read().photos.length,0);
  assert.equal(b.read().persistent,false);
});
test('bad storage, quotas and caps do not block interaction',()=>{
  let minute=0;
  const b=dailyBook(()=>({getItem:()=>'{',setItem(){throw Error();}}),()=>new Date(Date.UTC(2026,11,24,4,minute)));
  for(let i=0;i<100;i++){minute+=3;b.record(activities({toy:true}));b.record([]);}
  assert.equal(b.read().entries.length,80);assert.equal(b.read().persistent,false);
});

test('owner activities appear with their actor and are not logged every second',()=>{
  const book=dailyBook(()=>null);
  for(const owner of ['cook','cook','tv'])book.record(activities({owner}));
  assert.deepEqual(book.read().entries.map(e=>e.text),['主人煮飯','主人看電視']);
});

test('after a film with a walk the timeline comes back as a dialog, and can be opened again',()=>{
  let modal=false;
  // As the browser does it: showModal on a dialog left open and non-modal throws.
  const page={open:true,matches:()=>modal,close(){this.open=false;modal=false;},
    showModal(){if(this.open&&!modal)throw new Error('InvalidStateError');this.open=true;modal=true;}};
  showBook(page);assert.equal(page.matches(),true);
  showBook(page);assert.equal(page.open,true);
});
