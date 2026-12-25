let draw = null;

export function setPortraitSource(source) {
  draw = source;
}

// The art module may hand out one cached canvas per agent, so every place on screen gets its own copy.
export function portraitFor(agent, size) {
  const canvas = document.createElement('canvas');
  const ratio = window.devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * ratio);
  canvas.setAttribute('aria-hidden', 'true');
  if (agent && draw) {
    const source = draw(agent, canvas.width);
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}
