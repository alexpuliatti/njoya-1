/**
 * Place the uncropped photograph relative to its clipping frame. The image
 * box can be larger than the frame while a card is zoomed on hover.
 * @param {DOMRect} frame
 * @param {DOMRect} image
 * @param {number} aspect
 * @param {number} alignY Vertical object-position as a fraction.
 */
export function projectCrop(frame, image, aspect, alignY) {
  const width = Math.max(image.width, image.height * aspect);
  const height = width / aspect;

  return {
    x: image.left - frame.left + (image.width - width) / 2,
    y: image.top - frame.top + (image.height - height) * alignY,
    width,
    height,
  };
}
