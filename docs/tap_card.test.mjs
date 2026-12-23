import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardActions,placeCard,covers,MAX_CARD} from './tap_card.js';
import {PREF_KEYS,FOLD_KEY,readFolded,saveFolded,forgetPrefs} from './menu_prefs.js';
import {furnitureActions} from './home_menu.js';
import {installGestures} from './indoor_gestures.js';

test('every card has one to five choices',()=>{
  const things=[{owner:true,name:'主人'},{category:'dog',name:'瑪吉'},{category:'tv',name:'電視'},{category:'window',name:'窗'},
    ...['沙發床','客廳桌','冰箱（法式對開）','咖啡櫃','書桌（凸窗）','白色U形圍網＋雙琺瑯碗','高櫃'].map(name=>({name,category:'x'}))];
  for(const item of things){
    const n=cardActions(item,{furniture:furnitureActions(item.name)}).length;
    assert.ok(n>=1&&n<=MAX_CARD,item.name+' '+n);
  }
  assert.deepEqual(furnitureActions('白色U形圍網＋雙琺瑯碗'),['meal']);
  assert.deepEqual(cardActions({name:'冰箱'},{furniture:['fridge']}).map(c=>c[2]),['fridge','drink',undefined]);
  assert.equal(cardActions({category:'tv'},{tvOn:true})[1][0],'關電視');
});
test('the card stays inside the picture and never over his face',()=>{
  const area={left:0,top:70,right:1376,bottom:930},size={width:316,height:260};
  for(const x of [5,200,690,1200,1370])for(const y of [80,300,520,900]){
    const face={left:x-40,top:y-50,right:x+40,bottom:y+50};
    const box=placeCard({x,y},size,area,face);
    assert.ok(box.left>=0&&box.right<=1376&&box.top>=70&&box.bottom<=930,JSON.stringify(box));
    assert.ok(!covers(box,face),x+','+y);
  }
  // A tap on his legs with the face above: beside the finger is still clear.
  assert.ok(!covers(placeCard({x:690,y:600},size,area,{left:640,top:200,right:740,bottom:300}),{left:640,top:200,right:740,bottom:300}));
});
test('恢復預設 forgets camera distance, quality, volume and folding, nothing else',()=>{
  const keep=['home3d.camera.places','home3d.outfit','home3d.furniture','home3d.menu.dog'];
  const data=new Map([...PREF_KEYS,...keep].map(k=>[k,'1']));
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
  assert.ok(readFolded(storage));saveFolded(false,storage);assert.equal(data.get(FOLD_KEY),'0');
  forgetPrefs(storage);
  assert.deepEqual([...data.keys()],keep);assert.ok(!readFolded(storage));
});
test('the touch that wakes a dimmed screen never walks him; the next one does',()=>{
  const saved={window:globalThis.window,document:globalThis.document,PointerEvent:globalThis.PointerEvent};
  const win=new EventTarget();globalThis.window=win;
  globalThis.document={createElement:()=>({setAttribute(){}}),querySelector:()=>null};
  globalThis.PointerEvent=class extends Event{constructor(t,{bubbles,...o}){super(t,{bubbles});Object.assign(this,o);}};
  const canvas=new EventTarget(),cancelled=[];
  canvas.addEventListener('pointercancel',e=>cancelled.push(e.pointerId));
  canvas.setPointerCapture=()=>{};
  canvas.parentElement={classList:{contains:c=>c==='grouped'},querySelector:()=>({append(){}}),homeTap(){}};
  try{
    installGestures(canvas,{pick:()=>undefined,move(){},select(){},active:()=>true,tap:()=>false});
    const fire=(type,woke)=>{
      const e=Object.assign(new Event(type,{cancelable:true}),{clientX:1,clientY:1,pointerId:1,pointerType:'touch',button:0,isPrimary:true,homeWoke:woke});
      Object.defineProperty(e,'target',{value:canvas});win.dispatchEvent(e);
    };
    fire('pointerdown',true);fire('pointerup');assert.deepEqual(cancelled,[1]);
    fire('pointerdown',false);fire('pointerup');assert.deepEqual(cancelled,[1]);
  }finally{Object.assign(globalThis,saved);}
});
test('恢復預設 also brings back the full departure after 略過',()=>{
  const data=new Map([['home3d.journey.leaveSkipped','1']]);
  forgetPrefs({removeItem:k=>data.delete(k)});
  assert.equal(data.size,0);
});
test('on a narrow phone the workout panel is wide enough for its tabs and 選單, none behind a sideways slide',()=>{
  const css=readFileSync(new URL('./home_menu.css',import.meta.url),'utf8');
  const narrow=css.slice(css.indexOf('@media(max-width:540px) and (orientation:portrait)'));
  const rule=narrow.match(/#stage\[data-six\] \.fpv-hud \.workout-panel\{[^}]*\}/)[0];
  const width=+rule.match(/[;{]width:(\d+)px/)?.[1], most=rule.match(/max-width:([^;!}]+)/)[1];
  assert.ok(width>=252,'健身 拉筋 超慢跑 舒緩 選單 take 236 px, plus the panel edge: '+width);
  assert.equal(most,'calc(100% - 12px)');
});
