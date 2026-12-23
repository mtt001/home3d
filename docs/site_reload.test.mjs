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
