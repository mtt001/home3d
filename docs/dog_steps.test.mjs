import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
test('ordinary paws stay on the floor through each contact at 30 fps',{skip},async()=>{
  process.env.DOG_STEP_SCULPT='1';
  const {measure}=await import('../tools/dog-steps/measure.mjs');
  for(const id of ['狗-1','狗-2'])for(const mode of ['slow','trot','run','curve','pivot','start','stop','step','back']){
    const m=measure(id,mode),label=id+' '+mode;
    assert.ok(m.contacts>0,label+' has contacts');
    assert.ok(m.slide<=(mode==='slow'?.8:1.5),label+' slide '+m.slide);
    assert.ok(m.under<=.4,label+' under '+m.under);
    assert.ok(m.above<=1&&m.hover<=.1,label+' above '+m.above+' for '+m.hover+' s');
    assert.ok(m.ease<=.34,label+' sole correction jumps '+m.ease);
    assert.ok(m.rate<=2,label+' gait changes '+m.rate);
    assert.ok(m.maxStill<=.4,label+' walking in place '+m.maxStill);
    if(mode==='slow')for(let i=1;i<m.order.length;i++){
      const sequence=[2,0,3,1];
      assert.equal(m.order[i],sequence[(sequence.indexOf(m.order[i-1])+1)%4],label+' footfall order');
    }
  }
});
