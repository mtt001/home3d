import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const inputSource = await readFile(new URL('../docs/fpv_input.js', import.meta.url), 'utf8');
const { mapMode2Sticks } = await import(`data:text/javascript;base64,${Buffer.from(inputSource).toString('base64')}`);

// Two simultaneous touch IDs drive independent left/right sticks in Mode 2.
const pointers = new Map([[17, 'left'], [29, 'right']]);
const sticks = { left:{x:.6,y:-.4}, right:{x:-.8,y:.7} };
assert.deepEqual(mapMode2Sticks(sticks[pointers.get(17)], sticks[pointers.get(29)]), {
  forward:.7, right:-.8, turn:.6, elevation:-.4
});
assert.deepEqual(mapMode2Sticks(), {forward:0,right:0,turn:0,elevation:0});
console.log('FPV Mode 2 dual-stick checks passed');
