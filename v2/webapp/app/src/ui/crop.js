// @ts-check
// Choosing the square of a picture that becomes the portrait.
import { h, button, replace } from './dom.js';
import { ART_SIDE, fileProblem, packPixels, toBase64 } from '../core/portrait.js';

export const MAX_ZOOM = 8;
const VIEW = 256;

/**
 * The source square for a picture of w by h. zoom 1 is the largest square; the centre is kept
 * where the square stays inside the picture.
 */
export function cropSquare(/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ zoom, cx = w / 2, cy = h / 2) {
  const side = Math.min(w, h) / Math.min(MAX_ZOOM, Math.max(1, zoom));
  const clamp = (/** @type {number} */ v, /** @type {number} */ max) => Math.min(max - side / 2, Math.max(side / 2, v));
  const x = clamp(cx, w);
  const y = clamp(cy, h);
  return { x: x - side / 2, y: y - side / 2, side, cx: x, cy: y };
}

/**
 * A square frame to drag and zoom a picture in. done(base64 pixels) on save, done(null) on cancel.
 * @param {File} file @param {(pixels:string|null)=>void} done
 */
export async function cropper(file, done) {
  const problem = fileProblem(file);
  if (problem) throw Object.assign(new Error(problem), { name: 'PictureError' });
  const picture = await createImageBitmap(file);
  let zoom = 1;
  let square = cropSquare(picture.width, picture.height, zoom);
  const canvas = h('canvas', {
    width: VIEW, height: VIEW, class: 'crop', tabindex: 0, role: 'img',
    'aria-label': 'The square that will be kept. Drag it, or use the arrow keys.',
  });
  const paint = (/** @type {any} */ ctx, /** @type {number} */ size) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, square.x, square.y, square.side, square.side, 0, 0, size, size);
  };
  const move = (/** @type {number} */ cx, /** @type {number} */ cy) => {
    square = cropSquare(picture.width, picture.height, zoom, cx, cy);
    paint(canvas.getContext('2d'), VIEW);
  };
  let from = null;
  canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', () => { from = null; });
  canvas.addEventListener('pointercancel', () => { from = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!from) return;
    const scale = square.side / (canvas.clientWidth || VIEW);
    move(square.cx - (e.clientX - from[0]) * scale, square.cy - (e.clientY - from[1]) * scale);
    from = [e.clientX, e.clientY];
  });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(square.cx + (step[0] * square.side) / 20, square.cy + (step[1] * square.side) / 20);
  });
  const slider = h('input', {
    type: 'range', min: 1, max: MAX_ZOOM, step: 0.05, value: 1, 'aria-label': 'Zoom',
    oninput: () => { zoom = Number(slider.value); move(square.cx, square.cy); },
  });
  const node = h('div', { class: 'cropper' });
  const close = (/** @type {string|null} */ pixels) => { picture.close(); node.remove(); done(pixels); };
  replace(node, canvas, slider, h('div', { class: 'row' },
    button('Save portrait', () => {
      const small = h('canvas', { width: ART_SIDE, height: ART_SIDE }).getContext('2d', { willReadFrequently: true });
      paint(small, ART_SIDE);
      close(toBase64(packPixels(small.getImageData(0, 0, ART_SIDE, ART_SIDE).data)));
    }, { class: 'primary' }),
    button('Cancel', () => close(null))));
  move(square.cx, square.cy);
  return node;
}
