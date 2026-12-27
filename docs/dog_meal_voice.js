import { action } from './life_story.js';

// The feed animation and the dogs share the 14-second serving cycle. The
// second pour has landed before the eating pose begins at 10.9 seconds.
export function mealVoicePhase(owner, dog) {
  if (!owner || !dog || dog.id !== '狗-1' || dog.visible === false || dog.interrupted ||
      !['sit', 'stand', 'idle'].includes(dog.state) || dog.speed > 0 ||
      (owner.weight ?? 1) < .99) return null;
  if (![owner.x, owner.y, dog.x, dog.y, dog.heading].every(Number.isFinite)) return null;
  const dx = owner.x - dog.x, dy = owner.y - dog.y, distance = Math.hypot(dx, dy);
  const watching = distance < 180 && dx * Math.cos(dog.heading) + dy * Math.sin(dog.heading) > distance * .35;
  if (owner.id === 'bowls' && watching) return 'preparing';
  if (owner.id === 'feed' && Number.isFinite(owner.t) && dog.mealWaiting) {
    // Carried from the counter it is one serving, not a cycle.
    const {t} = owner.serve ? owner : action('feed', owner.t);
    if (t < 10.9) return 'preparing';
    return 'waiting';
  }
  return owner.id === 'eat' && watching ? 'waiting' : null;
}

export function createMealVoice(emit) {
  let phase = null, elapsed = 0, lastSound = -Infinity, count = 0, absent = 0;
  const gaps = [8, 15, 25];
  return (dt, owner, dog) => {
    elapsed += Math.max(0, dt);
    const current = mealVoicePhase(owner, dog);
    if (current !== phase) {
      phase = current;
      emit({kind:'stop'});
    }
    if (!phase) {
      absent += Math.max(0, dt);
      if (absent >= 60) count = 0;
      return;
    }
    absent = 0;
    if (count >= 4 || elapsed - lastSound < (count ? gaps[count-1] : 8)) return;
    emit({kind: count === 3 ? 'hungry' : 'whine', double:false});
    count++;
    lastSound = elapsed;
  };
}
