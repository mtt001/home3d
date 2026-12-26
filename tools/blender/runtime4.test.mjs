import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const b=readFileSync('docs/assets/blender-hand.glb'),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n));
assert.equal(b.readUInt32LE(0),0x46546c67);
assert.equal(g.skins[0].joints.length,67);
assert.equal(g.images.length,2);
assert.ok(g.meshes[0].primitives[0].attributes.WEIGHTS_0!==undefined);
console.log('GLB structure OK',b.length);
