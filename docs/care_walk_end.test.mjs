import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';

// Home from a walk: only a finished one starts the care, at the door, with the rain it came home in.
test('a finished walk brings him to the door and starts 回家照護; an unfinished one does not',{skip},async()=>{
  const T=await import(modulePath.startsWith('/')?'file://'+modulePath:modulePath);
  const {installCare}=await import('./dog_care.js');
  const saved={add:globalThis.addEventListener,timeout:globalThis.setTimeout};
  let listener,later=[];
  globalThis.addEventListener=(name,run)=>{if(name==='home3d:walk-end')listener=run;};
  globalThis.setTimeout=run=>(later.push(run),0);
  try{
    const placed=[],opened=[];
    const fpv={active:false,openLife(){opened.push(1);this.active=true;},setActive(){},placeOwner:p=>placed.push(p),
      playOwner:{x:905,y:560,yaw:0},playHand:{},setPlayActor(){},stopOwner(){},walkOwner:()=>()=>{}};
    const brain={poses:[],playMove(){},playEnd(){}};
    installCare({T,host:{append(){},dataset:{},querySelector:()=>null},scene:new T.Scene(),groups:new Map(),cx:0,cy:0,
      fpv,play:null,brain:()=>brain});
    const end=detail=>{listener({detail});while(later.length)later.shift()();};
    end({finished:false});
    assert.deepEqual([opened.length,placed.length],[0,0]);
    end({finished:true,wet:true});
    assert.equal(opened.length,1);
    assert.deepEqual(placed,[{x:905,y:560,yaw:-Math.PI/2}]);
  }finally{globalThis.addEventListener=saved.add;globalThis.setTimeout=saved.timeout;}
});
