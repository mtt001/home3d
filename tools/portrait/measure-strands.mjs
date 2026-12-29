// Inspect the whole-strand distribution and possible scalp sector boundaries.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {unpackLevels} from '../../docs/portrait_lod.js';
const T=await import(process.env.THREE_MODULE);
const ab=n=>Uint8Array.from(gunzipSync(readFileSync('docs/assets/'+n))).buffer;
const g=decodePortrait(T,ab('owner-v7-b1.bin'),unpackLevels(ab('owner-v7-b1-levels.bin')),true);
const p=g.attributes.position,ix=g.index.array;
const {scalpSector}=await import('../../docs/portrait_lod.js');
for(const level of ['near','room','light','tiny']){
  const [start,n]=g.userData.levels[level],bins=Array(16).fill(0);
  for(const [a,b] of g.userData.levels.strandRanges)if(a>=start&&b<=start+n)bins[scalpSector(p,ix,a,b)]++;
  console.log(level,n/3,bins);
}
