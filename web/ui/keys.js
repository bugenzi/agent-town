const PLAIN = {
  ' ': 'playpause', ArrowLeft: 'pan-left', ArrowRight: 'pan-right', ArrowUp: 'pan-up', ArrowDown: 'pan-down',
  '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out', _: 'zoom-out', l: 'live', L: 'live',
};

export function keyAction({ key, metaKey = false, ctrlKey = false, altKey = false, inInput = false, onControl = false }) {
  if (key === 'Escape') return 'close';
  if ((metaKey || ctrlKey) && key.toLowerCase() === 'f') return 'search';
  if (metaKey || ctrlKey || altKey || inInput) return null;
  // A focused button already acts on space.
  if (onControl && key === ' ') return null;
  return PLAIN[key] ?? null;
}
