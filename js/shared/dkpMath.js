export function calculateDkp(t4, t5, deads, modifiers) {
  return Math.round(t4 * modifiers.t4 + t5 * modifiers.t5 + deads * modifiers.deads);
}
