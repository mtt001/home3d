import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('indoor activity keeps its reload target visible without changing the page header',()=>{
  const css=read('./ui_polish.css');
  const indoor=read('./indoor_ui.css');
  const reload=css.match(/#stage\[data-six\] #stageReload\s*\{([^}]+)\}/)?.[1]||'';
  assert.match(reload,/display:\s*grid/);
  assert.match(reload,/min-width:\s*48px/);
  assert.match(reload,/min-height:\s*48px/);
  assert.match(reload,/pointer-events:\s*auto/);
  assert.match(indoor,/#stageReload\),/,'immersive fading leaves the action visible');
  assert.match(css,/#stage:is\(:fullscreen,\.fs,\[data-headerless\]\) #stageReload \{ display:grid; \}/,
    'the existing headerless behavior remains available');
});

test('reload clicks are consumed once and leave room beside indoor transport controls',()=>{
  const js=read('./site_reload.js');
  const css=read('./home_menu.css');
  assert.match(js,/if \(reloadLatest\.started\) return/);
  assert.match(js,/event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*reloadLatest\(\);/);
  assert.match(css,/#stage \.six \.transport\{right:0;margin-right:64px\}/);
});

import {runInNewContext} from 'node:vm';

test('two quick activity taps reload once, preserving device mode and using the live revision',async()=>{
  let click, target, prevented=0, stopped=0;
  const navigations=[];
  const stage={append(button){target=button}};
  const document={
    getElementById:id=>id==='stage'?stage:null,
    createElement:()=>({setAttribute(){},classList:{add(){}},addEventListener(type,fn){if(type==='click')click=fn}}),
    addEventListener(){}
  };
  runInNewContext(read('./site_reload.js'),{
    document,window:{},URL,setInterval(){},performance:{getEntriesByType:()=>[]},
    location:{href:'https://example.org/?device=ipad13&v=old',replace:href=>navigations.push(href)},
    fetch:async()=>({ok:true,json:async()=>({sha:'abcdef1234567'})})
  });
  assert.equal(target.id,'stageReload');
  const event={preventDefault(){prevented++},stopPropagation(){stopped++}};
  click(event);click(event);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([prevented,stopped],[2,2]);
  assert.deepEqual(navigations,['https://example.org/?device=ipad13&v=abcdef1']);
});
test('the reload button leaves the corner to the first-use guide',()=>{
  const css=readFileSync(new URL('./ui_polish.css',import.meta.url),'utf8');
  assert.match(css,/#stage\[data-six\]:has\(\.quick-start:not\(\[hidden\]\)\) #stageReload \{ display:none; \}/);
});
