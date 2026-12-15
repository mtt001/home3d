import test from 'node:test';
import assert from 'node:assert/strict';
import {captureJourneyFog} from './journey_environment.js';
function color(n){return {n,clone(){return color(this.n);},copy(c){this.n=c.n;}};}
test('journey restores existing fog settings after the sky period changes',()=>{
 const fog={color:color(12),near:10,far:100},scene={fog};
 const restore=captureJourneyFog(scene);
 fog.color.n=42;fog.near=30;restore();
 assert.equal(scene.fog,fog);assert.equal(fog.color.n,12);assert.equal(fog.near,10);
});
test('fog restoration leaves a replacement owned by another layer alone',()=>{
 const scene={fog:{color:color(1)}},restore=captureJourneyFog(scene);
 const replacement={color:color(2)};scene.fog=replacement;restore();assert.equal(scene.fog,replacement);
 const empty={fog:null},restoreEmpty=captureJourneyFog(empty);
 empty.fog={color:color(3)};restoreEmpty();assert.equal(empty.fog.color.n,3);
});
test('journey player parses before browser initialization',async()=>{
 const {execFileSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 execFileSync(process.execPath,['--check',fileURLToPath(new URL('./journey_player.js',import.meta.url))]);
});
