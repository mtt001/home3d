// Comparison-only loader. Keep the original hand visible until attachment succeeds.
export async function attach(T,outfit,parts){
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const gltf=await new GLTFLoader().loadAsync(new URL('./assets/blender-hand.glb',import.meta.url).href);
 let source;gltf.scene.traverse(o=>{if(o.isSkinnedMesh)source=o});
 if(!source)throw Error('Missing hand skin');
 const sk=outfit.skeleton, pi=sk.bones.findIndex(b=>b.name==='PalmR');
 if(pi<0)throw Error('Missing palm');
 // A joint the live rig does not have (the end of the thumb) becomes a child of Thumb1R.
 const bones=[...sk.bones],inverses=[...sk.boneInverses],palmBind=sk.boneInverses[pi].clone().invert();
 const map=source.skeleton.bones.map((b,i)=>{const j=bones.findIndex(x=>x.name===b.name);if(j>=0||b.name!=='Thumb2R')return j;
  const p=bones.findIndex(x=>x.name==='Thumb1R'),n=new T.Bone(),bind=palmBind.clone().multiply(source.skeleton.boneInverses[i].clone().invert());
  n.name=b.name;inverses[p].clone().multiply(bind).decompose(n.position,n.quaternion,n.scale);bones[p].add(n);bones.push(n);inverses.push(bind.invert());return bones.length-1});
 if(map.some(i=>i<0))throw Error('Unknown joint');
 const geo=source.geometry.clone();
 const from=sk.boneInverses[pi].clone().multiply(outfit.bindMatrix).invert();
 geo.applyMatrix4(from);
 const indices=geo.attributes.skinIndex;
 for(let i=0;i<indices.count;i++)for(let k=0;k<4;k++)indices.setComponent(i,k,map[indices.getComponent(i,k)]);
 const mat=source.material.clone();
 const skin=new T.SkinnedMesh(geo,mat);skin.name='blender-hand-right';
 skin.frustumCulled=false;outfit.parent.add(skin);skin.bind(new T.Skeleton(bones,inverses),outfit.bindMatrix);
 const hide=parts.filter(p=>/^outfit-(smooth-hand-r|hand-fingers-r|thumb-r|finger-r-|nail-r-)/.test(p.name));
 const old=outfit.geometry.index.array,keep=new Uint8Array(old.length);keep.fill(1);
 for(const p of hide)keep.fill(0,p.indexStart,p.indexStart+p.indexCount);
 const next=Array.from(old).filter((_,i)=>keep[i]);
 const prefix=new Uint32Array(keep.length+1);
 for(let i=0;i<keep.length;i++)prefix[i+1]=prefix[i]+keep[i];
 const updated=parts.map(p=>({...p,indexStart:prefix[p.indexStart],indexCount:prefix[p.indexStart+p.indexCount]-prefix[p.indexStart]}));
 outfit.geometry.setIndex(next);outfit.userData.parts=updated;
 skin.material.color.set(0xffffff);

 return skin;
}
