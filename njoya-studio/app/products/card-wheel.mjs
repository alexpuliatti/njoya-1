// A trackpad flick can keep sending smaller wheel events for over a second.
// Let a sustained wheel turn repeat, but ignore the momentum of a single flick.
export function createCardWheel() {
  let distance = 0;
  let peak = 0;
  let previous = -Infinity;
  let lastTurn = -Infinity;

  return ({ deltaMode, deltaX, deltaY, timeStamp }) => {
    const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    if (!delta) return 0;

    if (timeStamp - previous > 150 || distance * delta < 0) {
      distance = 0;
      peak = 0;
      lastTurn = -Infinity;
    }
    previous = timeStamp;
    peak = Math.max(peak, Math.abs(delta));
    // Line and page wheel units already represent discrete steps.
    distance += deltaMode === 0 ? delta : Math.sign(delta) * 20;
    if (
      Math.abs(distance) < 20 ||
      timeStamp - lastTurn < 320 ||
      (lastTurn !== -Infinity && Math.abs(delta) < peak * 0.65)
    )
      return 0;

    lastTurn = timeStamp;

    return Math.sign(distance);
  };
}
