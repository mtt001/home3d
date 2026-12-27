import {shoeSlope} from './shoe_slope.js';
import {fetchFocus} from './fetch_focus.js';
import {pickupPose,throwPose,throwingHand} from './fetch_throw.js';
import {createAvatar} from '../avatar_rig.js';
import {outfitChoice} from '../outfit_choice.js';

// Evaluate the shared rig in centimetres before mounting it in the metre scene.
// Its grounding and bone transforms depend on an unscaled coordinate frame.
export function createWalkAvatar({THREE, scene, fallback, createRig = createAvatar}) {
  const root = new THREE.Group();
  const rigScene = new THREE.Group();
  const avatar = createRig({THREE, scene:rigScene, home:false});
  root.scale.setScalar(.01);
  scene.add(root);
  root.add(avatar.root);
  let ready = false, failed = false, loading = null, palms = null, feet = null;
  const fallbackRoot = new THREE.Group();
  fallbackRoot.scale.setScalar(100);
  fallbackRoot.add(fallback);
  root.add(fallbackRoot);
  function load() {
    if (!loading) loading = avatar.load().then(() => {
      palms = {};
      avatar.root.traverse(node => {
        if (node.isBone) palms[node.name.toLowerCase()] = node;
      });
      if (palms.footl && palms.footr) feet = [palms.footl, palms.footr];
      ready = true;
    }).catch(() => { failed = true; });
    return loading;
  }
  let standingHeight=null,slope=null;
  let hand=null,ballHand=null,focus=null,transfer=null;
  function watchFetch(beat,dogs,ball,dt,curb){
    if(!ready||!root.visible||!palms.head||!palms.neck)return;
    if((beat||curb)&&!focus)focus=fetchFocus(THREE,palms.head,palms.neck);
    focus?.update(beat,dogs,ball,dt,curb);
  }
  function update({position, direction, walking, visible, dt, walkDistance, playback, beat, pavement, heel=0, snap=false}) {
    slope?.restore();
    focus?.restore();
    hand?.restore();
    ballHand=transfer=null;
    if (visible && !loading) load();
    root.position.copy(position);
    root.visible = visible;
    const yaw = Math.atan2(-direction.x, -direction.z);
    fallbackRoot.visible = !ready;
    if (!ready) {
      fallback.rotation.y = yaw;
      fallback.userData.pose(walking ? performance.now() * .005 : 0);
      if (!visible) return null;
      fallback.updateMatrixWorld(true);
      return [-.26,.26].map(x => fallback.localToWorld(new THREE.Vector3(x,.94,0)));
    }
    // The shared rig computes foot grounding using world-space centimetres.
    rigScene.add(avatar.root);
    // The shared grounding pass offsets the normalized model after a
    // kneel. Never feed that offset back into the next leg solve.
    if(standingHeight){
      standingHeight.node.position.y=standingHeight.y;
      if(!beat?.pickup)standingHeight=null;
    }else if(beat?.pickup&&feet){
      let node=feet[0];
      while(node.parent&&node.parent!==avatar.root)node=node.parent;
      if(node.parent===avatar.root)standingHeight={node,y:node.position.y};
    }
    const play=beat?.pickup?pickupPose(THREE,beat):throwPose(THREE,beat);
    avatar.setOutfit?.(outfitChoice.wanted({outdoors:true}),true);
    avatar.update({play,x:0,z:0,yaw:-yaw-(beat?.pickup?.bend||0),walking,walkDistance,playback,holdLeash:true,visible,dt});
    root.add(avatar.root);
    root.updateMatrixWorld(true);
    if (!visible || !palms?.palml || !palms?.palmr) return null;
    if(feet&&pavement){
      if(heel>0)slope??=shoeSlope(THREE,feet,[palms.lowerlegl,palms.lowerlegr]);
      slope?.update(root,pavement,heel,dt,snap);
    }
    const hands=[palms.palml,palms.palmr].map(bone =>
      bone.localToWorld(new THREE.Vector3(0,.18,0)));
    if(play){
      const side=beat.pickup?1:beat.round;
      const palm=side?palms.palmr:palms.palml;
      hand??=throwingHand(THREE);
      ballHand=hand.cup(palm,palms,beat,play.reaches[0]);
      transfer={side,weight:play.reaches[0].weight};
      // Slip the handle back to the wrist while the fingers cup the ball.
      hands[side].lerp(palm.getWorldPosition(new THREE.Vector3()),play.reaches[0].weight);
    }
    return hands;
  }
  return {root, update, watchFetch,
    get palms(){return palms?.palml&&palms.palmr?[palms.palml,palms.palmr]:null;},
    get transfer(){return transfer;},
    get ballHand(){return ballHand;}, get feet() { return feet; }, get failed() { return failed; }};
}
