import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fadeObstruction,sectionFocus,followFocus,PARTY_OUTLINES} from './walk_fade.js';

const compile=options=>{
  const material={onBeforeCompile(){},customProgramCacheKey:()=>''};fadeObstruction(material,options);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <project_vertex>',
    fragmentShader:'#include <common>\nvoid main() {\n#include <opaque_fragment>\n}'};
  material.onBeforeCompile(shader);
  return {shader,key:material.customProgramCacheKey()};
};

test('section views: building in front of him or a dog is faded, floors and stairs are not',()=>{
  const wall=compile(),floor=compile({clear:false});
  assert.match(wall.shader.fragmentShader,/walkKeep=min\(walkClear\(walkA/);
  assert.match(floor.shader.fragmentShader,/float walkKeep=1\.;/);
  assert.notEqual(wall.key,floor.key);
  assert.equal(PARTY_OUTLINES.length,3);
  sectionFocus([[10,0,20],[30,5,40],[50,5,60]]);
  assert.deepEqual(wall.shader.uniforms.walkA.value,[10,120,20,48]);
  assert.deepEqual(wall.shader.uniforms.walkC.value,[50,41,60,45]);
  followFocus(null);
  assert.equal(wall.shader.uniforms.walkA.value[3],0);
});

test('1F: his feet keep the ground reach across gate, yard and lobby, so the hips never jump at a hand-over',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/onTreads=outdoor\|\|!!groundAt&&s\.position\[1\]<-900&&\['gate','management','courtyard','indoor-walk'\]\.includes\(s\.type\)/);
  assert.match(src,/stairAt:[^\n]*onTreads\?footing\.tread:null/);
});

test('section views: the player switches the outlines on, and every wall of the building takes part',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/sectionFocus\(section\?partyPositions/);
  assert.match(src,/shell\.traverse\(o=>wrap\(o,false\)\)/);
});

test('section views: floors and stairs under each member are drawn even in front of the cut',()=>{
  const floor=compile({clear:false}),wall=compile();
  assert.match(floor.shader.vertexShader,/if\(walkA\.w>0\.\)\{if\(gl_Position/);
  assert.match(floor.shader.fragmentShader,/-walkView\.z<walkNear&&!walkStep\)discard/);
  assert.match(floor.shader.fragmentShader,/walkUnder\(walkA,walkUp\.x\)\|\|walkUnder\(walkB,walkUp\.y\)\|\|walkUnder\(walkC,walkUp\.z\)/);
  assert.doesNotMatch(wall.shader.vertexShader,/walkNear/);
});
