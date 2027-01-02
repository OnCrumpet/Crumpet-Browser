// Crumpet Browser's colours, for what is drawn from code. Its own screens have the
// same ones as --names in chrome/chrome.html. Both copies, and Android's, are written by
// Crumpet's shared design script; docs/DESIGN.md section 11 says how to change one.
// crumpet-design:begin 1 5cbbe165e003ab02
// Written by brand/design.py in OnCrumpet/.github. Change it there, not here.
export const COLOUR = {
  bg: '#0b0e13',
  surface: '#141920',
  raised: '#1d242e',
  raised2: '#283140',
  line: '#2b3441',
  text: '#f1f3f6',
  text2: '#b7bfcb',
  text3: '#8d97a6',
  accent: '#5fd0d8',
  accentInk: '#054e54',
  accentDeep: '#066870',
  switchOn: '#09848f',
  switchOff: '#414b5b',
  track: '#3a4554',
  warn: '#f2bd6b',
  danger: '#ff8d85',
  focus: '#f1f3f6',
  focusInk: '#0b0e13',
  focusInk2: '#3b4452',
} as const;
// crumpet-design:end

/** A colour that lets this much of what is under it be seen through, as a stylesheet writes it. */
export const veil = (hex: string, strength: number): string =>
  `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${String(strength).replace(/^0/, '')})`;
