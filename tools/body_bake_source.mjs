// Export the shirt in merged bind space, with its original LatheGeometry UVs.
import {load} from './motion_fixture.mjs';
import {writeFileSync} from 'node:fs';
const {avatar}=await load();
const g=avatar.root.getObjectByName('outfit-baked').geometry;
const p=avatar.root.getObjectByName('outfit-baked').userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
const count=p.vertexCount/25;
if(!Number.isInteger(count))throw Error('Unexpected lathe topology');
const positions=Array.from({length:p.vertexCount},(_,i)=>[0,1,2].map(k=>g.attributes.position.getComponent(p.vertexStart+i,k)));
const uv=positions.map((_,i)=>[Math.floor(i/count)/24,(i%count)/(count-1)]);
const faces=Array.from({length:p.indexCount/3},(_,i)=>Array.from(g.index.array.slice(p.indexStart+3*i,p.indexStart+3*i+3),v=>v-p.vertexStart));
const normals=positions.map((_,i)=>[0,1,2].map(k=>g.attributes.normal.getComponent(p.vertexStart+i,k)));
writeFileSync(process.argv[2],JSON.stringify({positions,normals,uv,faces}));
