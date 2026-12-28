// Window reaches own this limiter only until another action takes over.
import {createWristContinuity} from './wrist_continuity.js';
export function createArmContinuity(root) {
  return createWristContinuity(root);
}
