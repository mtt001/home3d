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
    const {t} = action('feed', owner.t);
    if (t < 10.9) return 'preparing';
    return 'waiting';
  }
  return owner.id === 'eat' && watching ? 'waiting' : null;
}

export function createMealVoice(emit) {
  let phase = null, elapsed = 0, lastSound = -Infinity, sounded = false, count = 0;
  return (dt, owner, dog) => {
    elapsed += Math.max(0, dt);
    const current = mealVoicePhase(owner, dog);
    if (current !== phase) {
      phase = current;
      sounded = false;
      emit({kind:'stop'});
    }
    if (!phase || elapsed - lastSound < 8) return;
    // A new bout begins softly. Only continued preparation permits a bark.
    const kind = phase === 'preparing' && sounded ? 'hungry' : 'whine';
    emit({kind, double: kind === 'hungry' && count++ % 3 === 2});
    sounded = true;
    lastSound = elapsed;
  };
}
