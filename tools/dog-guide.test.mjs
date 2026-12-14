import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../docs/dog_guide.js',import.meta.url),'utf8');
const {createDogGuide}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const brainSource=await readFile(new URL('../docs/dog_brain.js',import.meta.url),'utf8');
const {makeDogBrain}=await import(`data:text/javascript;base64,${Buffer.from(brainSource).toString('base64')}`);
class Element{constructor(){this.children=[];this.listeners={};this.attributes={};this.hidden=false;this.textContent='';}set innerHTML(_){this.nodes=new Map(['.dogs','.rooms','[data-status]','.cancel','.toggle','.guide-body'].map(k=>[k,new Element()]));}querySelector(k){return this.nodes.get(k);}setAttribute(k,v){this.attributes[k]=v;}addEventListener(k,f){this.listeners[k]=f;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}click(){this.listeners.click?.({});}}
globalThis.document={createElement:()=>new Element()};
const host=new Element(),dog={id:'dog-1',name:'瑪吉',category:'dog',x:400,y:100},room={name:'客廳',points:[[900,900],[1100,900],[1100,1100],[900,1100]]};
let player={x:120,y:100};const brain={poses:[{id:dog.id,x:400,y:100,heading:0}],paused:[],routes:[],progress:[],pauseDog(id){this.paused.push(id);},resumeDog(id){this.paused.push(`resume:${id}`);},setGuideRoute(id,route){this.routes.push({id,route});},setGuideProgress(id,p){this.progress.push({id,p});}};
let callbacks=[],cancelled=0;
const guide=createDogGuide({host,model:{rooms:[room]},nav:{free:()=>true},getPlayer:()=>player,getFurniture:()=>[dog],getDogBrain:()=>brain,
  planGuide:()=>[{x:250,y:100},{x:500,y:100}],findMapPath:(_n,a,b)=>[a,b],onRoute:(r,_n,hold)=>callbacks.push({r,hold}),onCancel:()=>cancelled++});
guide.setActive(true);const ui=host.children[0];ui.querySelector('.dogs').children[0].click();ui.querySelector('.rooms').children[0].click();
assert.equal(guide.update(player,.1),'positioning');assert.deepEqual(callbacks.at(-1),{r:[{x:120,y:100},{x:250,y:100},{x:500,y:100}],hold:true},'full route is visible in radar while the person waits');
brain.poses[0].x=240;assert.equal(guide.update(player,.1),'leading');assert.equal(callbacks.at(-1).r.length,3,'install complete route once after dog joins');
assert.equal(guide.update(player,.1),'leading');assert.equal(callbacks.length,2,'do not reinstall the route each frame');
guide.cancel();assert.equal(guide.update(player,.1),null);assert.ok(cancelled);assert.equal(brain.paused.at(-1),`resume:${dog.id}`);

const model=JSON.parse(await readFile(new URL('../docs/model.json',import.meta.url),'utf8'));
const realDog=model.furniture.find(x=>x.id==='狗-1');realDog.x=100;realDog.y=100;
const realBrain=makeDogBrain(model,model.furniture),target=realBrain.findRoomGoal(realDog.id,model.rooms.find(r=>/客廳/.test(r.name)).points);
assert.ok(target,'the real model provides a walkable room goal');
realBrain.pauseDog(realDog.id);const route=realBrain.findDogPath(realDog.id,target);assert.ok(route.length>1,'dog-grid path connects to the room goal');
assert.equal(realBrain.setGuideRoute(realDog.id,route,route.reduce((n,p,i)=>i?n+Math.hypot(p.x-route[i-1].x,p.y-route[i-1].y):n,0)),true);
let reached=false;for(let i=0;i<900;i++){realBrain.update(.1);const p=realBrain.poses.find(x=>x.id===realDog.id);if(Math.hypot(p.x-target.x,p.y-target.y)<3){reached=true;break;}}
assert.ok(reached,'real dog model follows an installed obstacle-aware route');
console.log('dog guide: fixed route contract, cancellation and real-model dog-grid route PASS');
