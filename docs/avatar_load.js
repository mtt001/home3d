// One-time mesh and clip preparation. Requested alongside the hands,
// outside the first frame's static module graph.
import { attachAvatarOutfit } from './avatar_outfit.js';

export async function dressAvatar(THREE,root,gltf,bones,home,face,sculpt,body,mount){
  const model=gltf.scene;
  // Evaluate the idle animation before measuring skinned vertices.
  const poseMixer = new THREE.AnimationMixer(model);
  const idleClip = gltf.animations?.find((clip) => /idle|stand|breath|rest/i.test(clip.name));
  if (idleClip) {
    poseMixer.clipAction(idleClip).play();
    poseMixer.update(3.3);
    model.updateMatrixWorld(true);
  }
  const bounds = new THREE.Box3().setFromObject(model, true);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);
  if (!(size.y > 0)) throw new Error('Avatar model has no measurable height');

  // Put the feet on the origin and scale adult height to 170 cm.
  const normalized = new THREE.Group();
  const avatarScale = 170 / size.y;
  normalized.position.set(-center.x * avatarScale, -bounds.min.y * avatarScale, -center.z * avatarScale);
  normalized.scale.setScalar(avatarScale);
  // glTF character assets face +Z; align the rig's zero yaw to -Z.
  normalized.rotation.y = Math.PI;
  normalized.add(model);

  model.traverse((node) => {
    if (node.isBone) bones[node.name.toLowerCase()] = node;
  });

  let portrait = attachAvatarOutfit({ THREE, normalized, bones, home, cmPerUnit: avatarScale });
  const portraitAsset=await face;
  if(portraitAsset){
    const [mod,geometry]=portraitAsset;
    portrait=mod.mountPortrait(THREE,normalized,geometry,portrait);
  }
  // The former hands stay in view until the sculpted pair is ready.
  // They are far smaller than the portrait and normally here already; a slow line does not hold him up.
  let sculptedHands,fitClothing;
  const handsReady=sculpt?.then(asset=>{if(asset){sculptedHands=asset[0].mountHands(THREE,normalized,asset[1]);mount(sculptedHands)}})
    .catch(error=>console.warn('Sculpted hands unavailable',error));
  let ready;
  if(handsReady){
    let timer;
    ready=await Promise.race([Promise.all([handsReady,body]),
      new Promise(done=>{timer=setTimeout(done,2500)})]);
    clearTimeout(timer);
  }
  // Do not expose an unfinished material to a toon toggle while
  // the portrait, hands or wardrobe are still on the network.
  root.add(normalized);
  if(ready?.[1]&&sculptedHands&&portraitAsset){
    const [mod,bytes]=ready[1];
    try{
      fitClothing=await mod.fitReal(THREE,root,portraitAsset?.[1].userData.levels.far,bytes);
    }catch(error){console.warn('Using standard figure',error)}
  }
  return {normalized,avatarScale,portrait,fitClothing};
}

export function makeActions(THREE,gltf,actions){
  const model=gltf.scene;
  if (gltf.animations?.length) {
    const mixer = new THREE.AnimationMixer(model);
    const named = gltf.animations.map((clip) => [clip.name.toLowerCase(), mixer.clipAction(clip)]);
    actions.idle = named.find(([name]) => /idle|stand|breath|rest/.test(name))?.[1];
    actions.walk = named.find(([name]) => /walk|locomotion/.test(name))?.[1];
    actions.run = named.find(([name]) => /run/.test(name))?.[1];
    actions.sit = named.find(([name]) => /mansitting|sit|seat/.test(name))?.[1];
    actions.crouch = named.find(([name]) => /crouch|squat/.test(name))?.[1];
    if (actions.sit) { actions.sit.setLoop(THREE.LoopOnce, 1); actions.sit.clampWhenFinished = true; }
    return mixer;
  }
}
