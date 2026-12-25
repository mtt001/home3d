// Meal sounds follow the simulation. No timers survive a change of activity.
export function mealVoicePhase(owner, dog) {
  if (!owner || !dog || dog.id !== '狗-1' || dog.visible === false || dog.busy ||
      dog.state === 'eat' || dog.interrupted) return null;
  if ((owner.weight ?? 1) < .99) return null;
  if (owner.id === 'bowls' || owner.id === 'feed' && Number.isFinite(owner.t) && owner.t % 14 < 10.9)
    return 'hungry';
  const waiting = ['sit', 'stand', 'idle'].includes(dog.state) && !dog.speed;
  if (!waiting) return null;
  if (owner.id === 'feed' && owner.t % 14 >= 10.9 &&
      Math.hypot(owner.x - dog.x, owner.y - dog.y) < 180) return 'whine';
  if (owner.id !== 'eat' || !Number.isFinite(owner.x + owner.y + dog.x + dog.y + dog.heading)) return null;
  const dx = owner.x - dog.x, dy = owner.y - dog.y, distance = Math.hypot(dx, dy);
  return distance < 180 && (dx * Math.cos(dog.heading) + dy * Math.sin(dog.heading)) > distance * .35 ? 'whine' : null;
}

export function createMealVoice(emit) {
  let phase = null, elapsed = 0, next = 0, count = 0;
  return (dt, owner, dog) => {
    const current = mealVoicePhase(owner, dog);
    if (current !== phase) {
      phase = current; elapsed = 0; next = 0; count = 0;
      emit({kind: 'stop'});
    }
    if (!phase) return;
    elapsed += Math.max(0, dt);
    if (elapsed >= next) {
      emit({kind: phase, double: phase === 'hungry' && count++ % 3 === 2});
      next = elapsed + (phase === 'whine' ? 8 : 2.8);
    }
  };
}
