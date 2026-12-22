import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('a walk started while he sleeps is not drawn with the bedroom lights out',()=>{
  const line=html.match(/const roomDark=.*;/)?.[0];
  assert.ok(line);
  const dark=(journeyActive,lightsOut)=>new Function('fpv','companion','dt','homeWorld',line+'return dark;')(
    {lightsOut},null,.016,{world:{context:{journeyActive}}});
  assert.equal(dark(false,.9),.9);
  assert.equal(dark(true,.9),0);
});
