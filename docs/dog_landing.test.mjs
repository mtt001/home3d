import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
for(const hz of [30,60])for(const id of ['狗-1','狗-2'])for(const kind of ['sofa','bed','chair']){
  test(`${id} ${kind} absorbs the landing at ${hz} Hz`,{skip:!modulePath&&'no Three.js'},async()=>{
    const {landing}=await import('../tools/dog-landing/measure.mjs');
    const r=landing(id,kind,hz),say=JSON.stringify(r);
    assert.ok(r.contacts.every(Number.isFinite),say);
    assert.ok(r.lag>=.06&&r.lag<=.20,'fore then hind '+say);
    assert.ok(r.dip>=2&&r.dip<=4.5&&r.recover!==null&&r.recover<=.35,'chest yields and recovers '+say);
    assert.ok(r.low>=-1&&r.slide<=1.5,'floor and planted pads '+say);
    assert.ok(r.bodyStep<=180/hz&&r.pitchStep<=12/hz,'continuous body '+say);
  });
}
