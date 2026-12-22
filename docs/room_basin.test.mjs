import test from 'node:test';
import assert from 'node:assert/strict';
import {basin} from './room_weave.js';

test('the sink keeps its bowl and drain at every detail level', () => {
  const material = {}, shader = {uniforms:{}, vertexShader:'#include <begin_vertex>', fragmentShader:'#include <opaque_fragment>'};
  basin(material);
  material.onBeforeCompile(shader);
  const glsl = shader.fragmentShader;
  const bowl = glsl.match(/vec3 bowl=([^;]+);/)?.[1];
  assert.ok(bowl?.includes('inset') && bowl.includes('drain') && !bowl.includes('steelPower'),
    'the recess and drain must not depend on the detail level, or the sink turns into a flat lid');
  const [, low] = glsl.match(/outgoingLight=mix\(([^,]+),.*steelPower\);/) || [];
  assert.equal(low, 'bowl', 'with no detail the face still shows the bowl');
});
