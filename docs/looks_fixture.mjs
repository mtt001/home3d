// Loaded GLB and baked clothing, in the torso's bind coordinate frame.
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {attachAvatarOutfit} from './avatar_outfit.js';
export async function looksFixture(){
 const url=pathToFileURL(process.env.THREE_MODULE), T=await import(url.href);
 const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url));
 const b=await readFile(new URL('./assets/avatar.glb',import.meta.url));
 const g=await new Promise((a,e)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',a,e));
 const root=new T.Group(),bones={};root.add(g.scene);
 g.scene.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o});
 attachAvatarOutfit({THREE:T,normalized:root,bones,home:true});
 root.updateMatrixWorld(true);
 const torso=bones.torso, mesh=root.getObjectByName('outfit-baked');
 const point=i=>torso.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i,new T.Vector3())));
 const part=n=>mesh.userData.parts.find(p=>p.name==='outfit-'+n);
 const joint=n=>torso.worldToLocal((bones[n]??bones[n.replace('.', '')]).getWorldPosition(new T.Vector3()));
 return {T,root,bones,torso,mesh,point,part,joint};
}
