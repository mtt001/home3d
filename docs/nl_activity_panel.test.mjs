import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activities,PET_INDOORS} from './activity_panel.js';
import {parse,scenes} from './nl_grammar.js';
import {understand} from './companion.js';

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('every activity button sends words the typed command already understands',()=>{
  for(const a of activities){
    assert.ok(a.zh&&a.en&&a.icon,a.key);
    if(a.key==='crouch')continue;   // no spoken command; it presses the HUD's own 蹲下
    for(const text of [a.text,a.off].filter(Boolean)){
      assert.ok(parse(text).steps,text+' '+parse(text).error);
      assert.ok(understand(text).steps,text);
    }
    for(const scene of a.scenes||[])assert.ok([...scenes,'tv','brew','coffee','balcony','feed'].includes(scene),scene);
  }
  assert.equal(parse('找球球').steps[0].dog,2,'both dogs unless one is named');
  assert.ok(!JSON.stringify(activities).includes('麻吉'));
});
test('the panel reuses the command path and does not acknowledge a tap twice',()=>{
  assert.match(source('nl_command.js'),/installActivities\(ctx,dock,text=>\{[\s\S]*?runPlan\(steps,ctx\)/);
  assert.ok(source('command_feedback.js').includes('[data-act]'));
  assert.ok(source('nl_actions.js').includes(PET_INDOORS));
  assert.ok(source('owner_life.js').includes('.activities [data-act]'),'a tap must not cancel the scene before it is read');
  assert.ok(source('index.html').includes('href="./activity_panel.js"'));
});
