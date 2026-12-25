// Every colour of the town. Materials are ramps from light to dark: [shine, light, base, shade, deep].

export const INK = '#2a2d45';
export const SHADOW = '#2a2d4538';

export const RAMP = {
  white: ['#ffffff', '#fbfbff', '#eef0f7', '#ccd3e3', '#a4aec8'],
  steel: ['#dfe7f0', '#b9c6d6', '#94a5ba', '#6f8199', '#51607a'],
  slate: ['#7d88a0', '#636d87', '#4c546f', '#3b4159', '#2f3349'],
  wood: ['#ffe1ad', '#f8cb8d', '#eab273', '#cc8a55', '#9f6242'],
  walnut: ['#d99a72', '#bf7d58', '#a26449', '#7f4a3c', '#5e3633'],
  coral: ['#ffd3bb', '#fbb597', '#f0967c', '#d3705f', '#a94f50'],
  orange: ['#ffc07a', '#ff9f4c', '#f47d2f', '#d15b26', '#9c4128'],
  red: ['#ff9a92', '#f56e6a', '#e04a4f', '#b53546', '#85293f'],
  pink: ['#ffc4dc', '#ff94bd', '#f8689f', '#d44485', '#9d3069'],
  purple: ['#dcb8ff', '#b98af4', '#9562de', '#7046b8', '#50348b'],
  indigo: ['#bfc6ff', '#939df0', '#6d76d8', '#5055b2', '#3a3d86'],
  blue: ['#a4dcff', '#5fb6f5', '#3390e0', '#256cb8', '#214f8b'],
  sky: ['#e6fbff', '#b5efff', '#7fdcf7', '#4fb8e2', '#378fc2'],
  teal: ['#b6f3e3', '#7fdfca', '#4cc1ad', '#339788', '#27726f'],
  leaf: ['#a5ef7c', '#75d966', '#4cb862', '#33935c', '#256d55'],
  pine: ['#7cc97e', '#56ad72', '#3b8d68', '#2c6f5d', '#235550'],
  yellow: ['#fff0a3', '#ffdc62', '#f7bd3b', '#d9912f', '#a5662c'],
  stone: ['#e2e6ee', '#c3cad8', '#a0a9bd', '#7c869f', '#5d667f'],
  clay: ['#ffb27d', '#f58d55', '#dd6b3f', '#b34d38', '#823836'],
  blossom: ['#ffe3ef', '#ffbcd6', '#fb92bb', '#e0699f', '#ad4b82'],
  autumn: ['#ffe48f', '#ffc64f', '#f5a136', '#da7a30', '#a9562f'],
};

// Wall faces. `cap` is the lit top edge seen from above, `trim` the line where the wall meets the floor.
export const WALLS = {
  purple: { cap: '#a5a7de', face: '#7576b4', low: '#6869a4', trim: '#4b4c80' },
  green: { cap: '#97c9ab', face: '#5f9a83', low: '#548b77', trim: '#3a6660' },
  slate: { cap: '#a3b4b9', face: '#697b80', low: '#5e6f75', trim: '#434f5b' },
  teal: { cap: '#a0d6d9', face: '#5f9ea8', low: '#54909b', trim: '#3a6876' },
  blue: { cap: '#aecbf0', face: '#6d93c8', low: '#6185b9', trim: '#435f90' },
  cream: { cap: '#ffffff', face: '#d9e0e9', low: '#ccd4e0', trim: '#97a4ba' },
  orange: { cap: '#ffc79a', face: '#e08c5e', low: '#d17d52', trim: '#96543f' },
  pink: { cap: '#f6c3dc', face: '#c983a8', low: '#ba749a', trim: '#835072' },
};

export const GROUND_COLORS = {
  grass: '#d2edd4', plank: '#f1e2d4', carpetSlate: '#94a4a9', carpetBlue: '#8590d4', carpetStripe: '#8793d8',
  tileLight: '#efedf8', carpetGreen: '#6b9f98', woodDark: '#cd9b78', path: '#e9dfcf', water: '#5cc3e6',
};
