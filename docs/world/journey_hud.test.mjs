import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUD_HTML,HUD_CSS,HUD_MIN_TOUCH,HELP_HTML,HELP_ITEMS,createJourneyHelp,formatDistance,formatClock,formatReadout,walkedMetres,stageTicks,renderTicks,setText} from './journey_hud.js';
import {journeyHelpSeen,markJourneyHelpSeen} from './journey_preferences.js';

test('distance and time readout formats',()=>{
  assert.equal(formatDistance(0),'0 公尺');
  assert.equal(formatDistance(320.4),'320 公尺');
  assert.equal(formatDistance(1250),'1.25 公里');
  assert.equal(formatClock(155),'2:35');
  assert.equal(formatClock(3755),'1:02:35');
  assert.equal(formatClock(NaN),'0:00');
  assert.equal(formatReadout(320,1250,155),'已走 320 公尺／共 1.25 公里・散步時間 2:35');
  assert.equal(formatReadout(5000,1250,0),'已走 1.25 公里／共 1.25 公里・散步時間 0:00');
});
test('walked distance counts on past the turning point on the way back',()=>{
  assert.equal(walkedMetres({walkDistance:30000,returning:false},1000),300);
  assert.equal(walkedMetres({walkDistance:30000,returning:true,reversed:true},1000),700);
});
const segs=[{label:'客廳出發',start:0},{label:'走樓梯',start:10},{label:'走樓梯',start:20},{label:'庭院',start:50},{label:'庭院出口',start:50.5},{label:'回程',start:80}];
test('stage ticks sit where each stage begins',()=>{
  const ticks=stageTicks(segs,100);
  assert.deepEqual(ticks.map(t=>t.label),['走樓梯','庭院','回程']);
  assert.deepEqual(ticks.map(t=>t.at),[.1,.5,.8]);
  assert.deepEqual(stageTicks([],0),[]);
});
test('ticks are drawn as positioned marks',()=>{
  const made=[];
  const doc={createElement:()=>{const e={style:{},append(c){made.push(c);}};return e;}};
  const box={ownerDocument:doc,replaceChildren(){made.length=0;},append(c){made.push(c);}};
  renderTicks(box,segs,100);
  assert.deepEqual(made.map(e=>e.style.left),['10.00%','50.00%','80.00%']);
  assert.deepEqual(made.map(e=>e.title),['走樓梯','庭院','回程']);
});
test('every control is at least 44 px and the stage name is readable',()=>{
  assert.equal(HUD_MIN_TOUCH,44);
  assert.match(HUD_CSS,/\.journey-hud button,\.journey-hud select\{min-width:44px;min-height:44px/);
  assert.match(HUD_CSS,/\.journey-badge\{min-height:44px;min-width:44px/);
  assert.match(HUD_CSS,/\.journey-hud input\[type=range\]\{[^}]*height:44px/);
  assert.match(HUD_CSS,/\.journey-hud label\{[^}]*min-height:44px/);
  assert.match(HUD_CSS,/-webkit-slider-thumb\{[^}]*width:32px;height:32px/);
  const size=px=>Number(HUD_CSS.match(px)[1]);
  assert.ok(size(/\.journey-stage\{font-size:(\d+)px/)>=16);
  assert.ok(size(/@media\(max-width:600px\)\{[\s\S]*?\.journey-stage\{font-size:(\d+)px/)>=16);
  assert.ok(size(/\.journey-readout\{font-size:(\d+)px/)>=16);
  // every interactive element in the markup is a button, select or the slider, all covered above
  const tags=[...HUD_HTML.matchAll(/<(button|select|input)\b/g)].map(m=>m[1]);
  assert.ok(tags.length>=9);
  assert.equal([...HUD_HTML.matchAll(/<(a|textarea)\b/g)].length,0);
});
test('controls are grouped and the quality badge is outside the control row',()=>{
  const cameraSelect=HUD_HTML.match(/<select aria-label="鏡頭">([\s\S]*?)<\/select>/)?.[1]??'';
  assert.match(cameraSelect,/value="follow"/);assert.match(cameraSelect,/value="first"/);assert.doesNotMatch(cameraSelect,/wide|far|遠景/);
  const row=HUD_HTML.slice(HUD_HTML.indexOf('journey-row'));
  assert.equal([...row.matchAll(/class="journey-group/g)].length,4);
  assert.ok(!row.includes('已降低畫質'));
  assert.match(HUD_HTML,/data-quality[^>]*hidden/);
  assert.match(HUD_HTML,/class="journey-note"[^>]*hidden/);
});
test('the player wires the HUD module',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/hud\.innerHTML=HUD_HTML/);
  assert.match(src,/renderTicks\(ticks,journey\.segments,journey\.total\)/);
  assert.match(src,/setText\(readout,formatReadout\(/);
});
test('home controls under the HUD leave during a walk, and the walk tells its starter when it ends',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  for(const sel of ['#layoutGuard','.home-dock','.restore-ui'])
    assert.ok(src.includes('.journey-active #stage '+sel),sel);
  const stop=src.slice(src.indexOf('function stopJourney'),src.indexOf('const nextTask'));
  assert.match(stop,/controls\.update\(\);previous=null;[\s\S]*whenEnded=null;ended\?\.\(\);/);
  assert.match(src,/if\(active\)whenEnded=onEnd\?\?null;/);
});
test('the HUD has a help button and a 時段 select; the help sheet lists every gesture',()=>{
  const end=HUD_HTML.slice(HUD_HTML.indexOf('journey-end'));
  assert.match(end,/data-help[^>]*aria-label="操作說明"/);
  assert.match(HUD_HTML,/<select aria-label="時段">/);
  assert.doesNotMatch(HUD_HTML,/aria-label="時間"/);
  const text=HELP_ITEMS.map(i=>i.join(' ')).join('\n');
  for(const word of ['拖曳','轉動視角','兩指','＋／－','拉近','⟲','重設視角','點一下畫面','暫停'])assert.ok(text.includes(word),word);
  assert.match(HELP_HTML,/data-help-close/);
  // groups stay on one line at iPad widths and wrap only on narrow screens
  assert.match(HUD_CSS,/\.journey-row\{display:flex;flex-wrap:nowrap/);
  assert.match(HUD_CSS,/@media\(max-width:820px\)\{\s*\.journey-row\{flex-wrap:wrap/);
  assert.match(HUD_CSS,/\.journey-hud \.journey-icon\{width:44px/);
  assert.match(HUD_CSS,/\.journey-help button\{[^}]*min-height:44px/);
});
function fakeDoc(){
  const listeners={};
  const make=()=>{const el={hidden:false,children:[],attrs:{},className:'',set innerHTML(v){this.html=v;},
    setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){(this.ev??={})[t]=f;},
    querySelector(){return this.closeButton??=({onclick:null,focus(){}});}};return el;};
  return {listeners,createElement:make,body:{append(e){this.last=e;}},addEventListener(t,f){listeners[t]=f;}};
}
test('help sheet opens, closes by button, backdrop and Escape, and reports each change once',()=>{
  const doc=fakeDoc(),log=[];
  const help=createJourneyHelp(doc,{onOpen:()=>log.push('open'),onClose:()=>log.push('close')});
  const sheet=doc.body.last;
  assert.equal(sheet.hidden,true);assert.equal(help.isOpen,false);
  help.open();help.open();assert.equal(help.isOpen,true);
  sheet.closeButton.onclick();assert.equal(help.isOpen,false);
  help.toggle();sheet.ev.click({target:sheet});
  help.toggle();doc.listeners.keydown({key:'Escape'});
  help.close();
  assert.deepEqual(log,['open','close','open','close','open','close']);
  assert.equal(sheet.attrs.role,'dialog');
});
test('the player shows the help once on the first walk and pauses while it is open',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/if\(!journeyHelpSeen\(\)\)\{markJourneyHelpSeen\(\);help\.open\(\);\}/);
  assert.match(src,/hud\.querySelector\('\[data-help\]'\)\.onclick=\(\)=>help\.toggle\(\)/);
  assert.match(src,/onOpen:\(\)=>\{helpPaused=!!journey\?\.playing&&!firstHelp;if\(helpPaused\)togglePlayback\(\);\}/);
  // the first walk sets out behind the help and waits for it at the landing
  assert.match(src,/firstHelp&&help\.isOpen&&journey\.playing&&s\.time>=departureEnd\(journey\.segments\)/);
  assert.match(src,/active=false;help\.close\(\);/);
  // the HUD, panels and dialogs take their look from HUD_CSS classes, not inline colours
  assert.doesNotMatch(src,/#e6f0e8/);
});
test('help-seen flag is stored per device and tolerates blocked storage',()=>{
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  assert.equal(journeyHelpSeen(storage),false);
  markJourneyHelpSeen(storage);assert.equal(journeyHelpSeen(storage),true);
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
  assert.equal(journeyHelpSeen(blocked),true);markJourneyHelpSeen(blocked);
});

test('a walk frame with the same words does not rewrite the bar text (a rewrite lays the bar out again)',()=>{
  let writes=0,value='';
  const element={get textContent(){return value;},set textContent(v){writes++;value=v;}};
  for(let i=0;i<60;i++)setText(element,'戶外路線');
  setText(element,'回程');
  assert.equal(writes,2);assert.equal(value,'回程');
  const player=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.doesNotMatch(player,/(?:label|readout)\.textContent=/);
});
