// A request while another of the same activity runs is a new ticket, not the old one shown again.
import test from 'node:test';
import assert from 'node:assert/strict';
import {installCare} from './dog_care.js';
import {installGames,GAMES} from './dog_games.js';

const three=process.env.HOME3D_THREE_MODULE;
const skip=!three&&'Set HOME3D_THREE_MODULE to a Three.js module path';
// Indoors, but the owner is not there yet: every ticket stays running while it waits.
const fpv={active:true,setActive(){},playOwner:null};
const two=(a,b)=>{
  assert.notEqual(a,b,'the second request got the first one\'s ticket');
  assert.equal(a.state,'cancel');assert.equal(b.state,'running');
};

test('照護 and 陪狗玩: another kind or dog replaces the running one; the same one is shown again',{skip},async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-24T02:00:00Z')});   // 10:00 in Taipei
  const T=await import('file://'+three);
  const host={append(){},dataset:{},querySelector:()=>null};
  const care=installCare({T,host,scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv:{...fpv},play:{game:{}},brain:()=>null});
  const first=care.command('groom',0);
  assert.equal(care.command('groom',0),first,'asked twice: one ticket');
  const other=care.command('wipe',1);two(first,other);
  const sara=care.command('wipe',0);two(other,sara);
  const bath=care.command('dry',0),dry=care.command('dry',1);two(bath,dry);
  sara.cancel();dry.cancel();

  const had=globalThis.document;
  const element=()=>({setAttribute(){},style:{},append(){}});
  globalThis.document={createElement:element};
  try{
    const games=installGames({T,host,scene:new T.Scene(),groups:new Map(),cx:0,cy:0,fpv:{...fpv},play:{game:{}},care,brain:()=>null});
    const [a,b]=Object.keys(GAMES);
    const one=games.command(a,0),next=games.command(b,0);two(one,next);
    next.cancel();
  }finally{globalThis.document=had;}
});
