// The walk camera keeps the owner and dogs in view: stairwell cutaway, way out below the stairs, timeline scrubbing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stairCutNear,CUT_MARGIN} from './journey_stairs.js';
import {createJourneyTransition} from './journey_transition.js';
import {followFocus,fadeObstruction} from './walk_fade.js';

test('the cutaway ends just in front of the nearest of owner and dogs',()=>{
  const camera=[0,100,0],target=[500,100,0];
  const near=stairCutNear(camera,target,[[500,0,0],[420,70,0],[470,70,0]]);
  assert.equal(near,420-CUT_MARGIN);
  assert.equal(stairCutNear(camera,target,[[60,0,0]]),10,'a party beside the lens leaves the near plane alone');
  assert.equal(stairCutNear(camera,camera,[[500,0,0]],10),10);
});

test('wrapped materials keep their own program key and can cut a section',()=>{
  const material={onBeforeCompile(){},customProgramCacheKey(){return 'tiles';}};
  fadeObstruction(material);
  assert.equal(material.customProgramCacheKey(),'tiles|walkfade');
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'void main() {\n}'};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/if\(-walkView\.z<walkCut\)discard;/);
  followFocus({x:0,y:0,z:0},100,250);
  assert.equal(shader.uniforms.walkCut.value,250);
  followFocus(null);
  assert.equal(shader.uniforms.walkCut.value,0,'off with the focus');
});

test('the lobby walls blend their see-through aperture; no screen-door hatch on them',()=>{
  const material={onBeforeCompile(){}};
  fadeObstruction(material,{smooth:true});
  assert.equal(material.transparent,true);
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'void main() {\n#include <opaque_fragment>\n}'};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/#ifdef OPAQUE[\s\S]*discard;\s*#else\s*walkKeep\*=1\.-\.82\*fade;/,'dithers only if it is opaque again');
  assert.match(shader.fragmentShader,/#include <opaque_fragment>\n\s*gl_FragColor\.a\*=walkKeep;/);
  const player=fs.readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(player,/fadeObstruction\(o\.material,\{smooth,clear:!floor\}\)/);
  assert.match(player,/if\(soft\(o\)\)wrap\(o,true\)/);
});

test('the player cuts on the stairs and on the way out, and restores the near plane',()=>{
  const player=fs.readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(player,/const near=onStairs\|\|atDoor\?stairCutNear\(/);
  assert.match(player,/leaving\?stairCutNear\(eased\.camera,eased\.target,partyPositions,0\):0/);
  assert.match(player,/camera\.near=baseNear;/);
});

test('a far scrub cuts to the party instead of flying the lens across the neighbourhood',()=>{
  const view=x=>({camera:[x-330,175,0],target:[x,95,0]});
  const t=createJourneyTransition();
  t.update(view(0),{segment:0,region:'outdoor',dt:.1});
  const far=t.update(view(20000),{segment:0,region:'outdoor',dt:.1,seek:true});
  assert.deepEqual(far.camera,view(20000).camera);
  const next=t.update(view(20000),{segment:0,region:'outdoor',dt:.1});
  assert.deepEqual(next.camera,view(20000).camera,'and stays there');
});

test('coming home the door wall is cut and the rails at the foot of the stairs soften; shaders are prepared early',()=>{
  const player=fs.readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(player,/const atDoor=[^;]*s\.homeward&&y===0&&\(s\.type==='entry-open'/);
  assert.match(player,/const byStairs=onStairs\|\|[^;]*s\.homeward&&y<-900/);
  assert.match(player,/if\(!stairSoft&&core\)\{[\s\S]{0,1400}renderer\.compileAsync\?\.\(shell,camera,scene\)/);
});
