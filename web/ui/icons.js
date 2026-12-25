const SVG = 'http://www.w3.org/2000/svg';

const PATHS = {
  logo: 'M3 11l5-4 5 4v8H3z M13 19V9l4-3 4 3v10h-8 M7 19v-4h2v4 M16 11h2 M16 14h2',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14',
  conversations: 'M4 5h12v9H9l-4 3v-3H4z M18 9h2v9h-1v3l-4-3h-5v-1',
  insights: 'M4 20V10 M10 20V4 M16 20v-7 M3 20h18',
  library: 'M5 4h4v16H5z M9 6h4v14H9z M14 6l4-1 3 14-4 1z',
  sessions: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14z M16 16l4 4',
  sidebar: 'M4 5h16v14H4z M10 5v14',
  close: 'M6 6l12 12 M18 6L6 18',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14 M16 5v14',
  prev: 'M18 6l-8 6 8 6z M7 6v12',
  next: 'M6 6l8 6-8 6z M17 6v12',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  follow: 'M20 4L4 11l7 2 2 7z',
  listen: 'M4 15v-3a8 8 0 0116 0v3 M4 14h3v6H4z M17 14h3v6h-3z',
  director: 'M3 7h12v10H3z M15 11l6-3v8l-6-3z',
  watch: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
};

export function icon(name, size = 20) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
