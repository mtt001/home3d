import test from 'node:test';
import assert from 'node:assert/strict';

test('lower floor solid selects the street-level exterior shell',async()=>{
  const lowerFloors=await import('../lower_floors.js');
  const check=(overrides={})=>lowerFloors.lowerFloorView?.({
    near:true,tower:false,overview:false,outside:false,interior:false,explicitGlass:false,
    x:-500,y:-900,z:800,targetY:-700,world:true,street:false,
    journeyInterior:false,journeyOutdoor:false,coreFocus:false,...overrides
  })?.solid;
  for(let x=-500;x>=-90000;x-=1000)assert.equal(check({x}),true,`x=${x}`);
  assert.equal(check({street:true,world:false}),true);
  assert.equal(check({journeyOutdoor:true,interior:true}),true);
  for(const view of [
    {overview:true},{coreFocus:true},{interior:true},{explicitGlass:true},
    {y:8000,targetY:0,x:-100,z:755,near:true}
  ])assert.equal(check(view),false,JSON.stringify(view));
  assert.equal(check({interior:true,journeyInterior:true}),false);
  assert.equal(check({explicitGlass:true,journeyOutdoor:true}),true);
});
