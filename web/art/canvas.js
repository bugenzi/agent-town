// The only place that turns pixel buffers into canvases. Nothing here runs at import time,
// so every art module also loads in node.

export function newCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function pixToCanvas(pix) {
  const canvas = newCanvas(pix.w, pix.h);
  canvas.getContext('2d').putImageData(new ImageData(pix.data, pix.w, pix.h), 0, 0);
  return canvas;
}
