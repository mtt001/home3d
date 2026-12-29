// Regenerate the far index list from the shipped portrait, offline.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {packLevels} from '../../docs/portrait_lod.js';
const T=await import(process.env.THREE_MODULE);
const bytes=Uint8Array.from(gunzipSync(readFileSync('docs/assets/owner-v7-b1.bin'))).buffer;
const g=decodePortrait(T,bytes,undefined,true),list=packLevels(g);
writeFileSync('docs/assets/owner-v7-b1-levels.bin',gzipSync(Buffer.from(list.buffer),{level:9}));
console.log('Saved',list.length/3,'far triangles');
