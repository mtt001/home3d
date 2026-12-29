const smooth = t => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

// The pushing hand leads the weight transfer. Only the stepping shoe lifts;
// the other stays on the floor throughout the half stroke.
export function vacuumStep(stride, phase, strength) {
  const push = Math.sin(phase);
  const shift = 11 * (1 + push) * strength;
  stride[0][0] = shift;
  stride[0][1] = 0.5 * Math.sin(Math.PI * (1 + push) / 2) * strength;
  stride[1][0] = 0;
  stride[1][1] = 0;
  return shift;
}

// A phone conversation lasts long enough to change the supporting leg.
export function phoneSupport(t) {
  return 1 - 2 * smooth((t - 10) / 3) + 2 * smooth((t - 21) / 3);
}
