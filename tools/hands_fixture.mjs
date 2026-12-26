// Mount the sculpted hands on the Node test avatar: the shipped GLB without its two pictures.
import {readFileSync} from 'node:fs';
export async function sculptedHands(T,root){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const file=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url)), n=file.readUInt32LE(12);
  const doc=JSON.parse(file.subarray(20,20+n));
  delete doc.images;delete doc.textures;doc.materials=[{}];
  let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const words=(...a)=>{const b=Buffer.alloc(4*a.length);a.forEach((v,i)=>b.writeUInt32LE(v,4*i));return b};
  const glb=Buffer.concat([words(0x46546c67,2,20+json.length+file.length-20-n,json.length,0x4e4f534a),json,file.subarray(20+n)]);
  const gltf=await new Promise((done,fail)=>new GLTFLoader().parse(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'',done,fail));
  const {mountHands}=await import('../docs/owner_hands.js');
  return mountHands(T,root,gltf);
}
