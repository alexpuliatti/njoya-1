// Interpolate between actual snap points. On phones the last step can be
// shorter than a card, and in a loop the next step after the last is zero.
export function archivePosition(snaps, progress, loop) {
  if (snaps.length < 2) return 0;
  const p = loop
    ? progress - Math.floor(progress)
    : Math.max(0, Math.min(1, progress));
  const next = snaps.findIndex((snap) => snap > p);
  if (next === 0) return 0;
  if (next === -1 && !loop) return snaps.length - 1;

  const left = (next === -1 ? snaps.length : next) - 1;
  const right = snaps[left + 1] ?? 1;

  return left + (p - snaps[left]) / (right - snaps[left]);
}
