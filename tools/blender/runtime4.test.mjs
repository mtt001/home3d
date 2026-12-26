// The packed hand is complete and its joints match the live rig.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const b=readFileSync(new URL('../../docs/assets/blender-hand.glb',import.meta.url)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n));
assert.equal(b.readUInt32LE(0),0x46546c67);
const names=g.skins[0].joints.map(i=>g.nodes[i].name);
assert.equal(names.length,16);for(const k of ['PalmR','Thumb1R','Thumb2R','fseg-r-0-a','fseg-r-3-c'])assert.ok(names.includes(k),k);
const p=g.meshes[0].primitives[0];assert.ok(g.accessors[p.indices].count/3<=3400);assert.equal(g.images.length,2);
for(const k of ['TANGENT','JOINTS_0','WEIGHTS_0','TEXCOORD_0'])assert.ok(p.attributes[k]!==undefined,k);
console.log('GLB structure OK',b.length);
