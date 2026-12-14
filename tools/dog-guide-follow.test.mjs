import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../docs/dog_guide.js',import.meta.url),'utf8');
const {createDogGuide}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const brainSource=await readFile(new URL('../docs/dog_brain.js',import.meta.url),'utf8');
const {makeDogBrain}=await import(`data:text/javascript;base64,${Buffer.from(brainSource).toString('base64')}`);
class Element{constructor(){this.children=[];this.listeners={};this.attributes={};this.hidden=false;this.textContent='';}set innerHTML(_){this.nodes=new Map(['.dogs','.rooms','[data-status]','.cancel','.toggle','.guide-body'].map(k=>[k,new Element()]));}querySelector(k){return this.nodes.get(k);}setAttribute(k,v){this.attributes[k]=v;}addEventListener(k,f){this.listeners[k]=f;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}click(){this.listeners.click?.({});}}
globalThis.document={createElement:()=>new Element()};
const room={name:'陽台',points:[[0,0],[600,0],[600,600],[0,600]]},model={rooms:[room],walls:[],openings:[]};
const dog={id:'d1',name:'麻吉',category:'dog',x:100,y:300,angle:0},brain=makeDogBrain(model,[dog]),host=new Element();
let player={x:110,y:300},personRoute=[],arrival='',cancelled=0;
const guide=createDogGuide({host,model,nav:{free:()=>true},getPlayer:()=>player,planGuide:()=>[{x:200,y:300},{x:350,y:300},{x:500,y:300}],findMapPath:(_n,a,b)=>[a,b],getFurniture:()=>[dog],getDogBrain:()=>brain,
  onRoute:(r,_n,hold=false)=>{personRoute=r;},onArrive:n=>arrival=n,onCancel:()=>cancelled++});
guide.setActive(true);const ui=host.children[0];ui.querySelector('.dogs').children[0].click();ui.querySelector('.rooms').children[0].click();
assert.equal(guide.isGuiding,true,'isGuiding stays true while the person route is active');
let sawInstalled=false;
for(let i=0;i<1000&&!arrival;i++){
  const state=guide.update(player,.1);brain.update(.1);
  if(personRoute.length){sawInstalled=true;player={x:Math.min(500,player.x+5),y:300};}
  if(state==='arrived')break;
}
assert.ok(sawInstalled,'dog reaches its lead-in point before person route is released');
assert.equal(arrival,'陽台','person completes every waypoint to the route end');
assert.equal(guide.isGuiding,false,'isGuiding clears at arrival so the HUD can return to standby after its arrival notice');
assert.equal(personRoute.at(-1).x,500);
const pose=brain.poses[0];assert.ok(Math.abs(pose.x-462)<4,"dog stops about 38 cm before the destination");
assert.equal(guide.update(player,.1),'arrived');
player={x:110,y:300};ui.querySelector('.rooms').children[0].click();guide.cancel();assert.equal(guide.update(player,.1),null);assert.ok(cancelled>=1);
assert.equal(brain.setGuideRoute('d1',[{x:110,y:300},{x:200,y:300}],90),true,'dog route API supports a fresh guided path');
console.log('dog guide follow: lead-in, shared arc-length movement, endpoint spacing and cancellation PASS');
