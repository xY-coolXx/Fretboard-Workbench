import { noteName } from './music.js';

export const STANDARD = [
  { name: 'E2', midi: 40 },
  { name: 'A2', midi: 45 },
  { name: 'D3', midi: 50 },
  { name: 'G3', midi: 55 },
  { name: 'B3', midi: 59 },
  { name: 'e4', midi: 64 },
];

export const PRESETS = [
  { label: 'Standard', offsets: [0, 0, 0, 0, 0, 0] },
  { label: 'Drop D', offsets: [-2, 0, 0, 0, 0, 0] },
  { label: 'D Standard', offsets: [-2, -2, -2, -2, -2, -2] },
  { label: 'Drop C', offsets: [-4, -2, -2, -2, -2, -2] },
  { label: 'C Standard', offsets: [-4, -4, -4, -4, -4, -4] },
  { label: 'Drop B', offsets: [-5, -3, -3, -3, -3, -3] },
  { label: 'Open D', offsets: [-2, 0, 0, -1, -3, -2] },
  { label: 'Open G', offsets: [-2, 0, 0, 0, -3, -2] },
];

export const MIN_DETUNE = -12;
export const MAX_DETUNE = 12;

export function openMidi(detune, strIdx) {
  return STANDARD[strIdx].midi + detune[strIdx];
}

export function fretMidi(detune, strIdx, fret) {
  return openMidi(detune, strIdx) + fret;
}

export function shortStandardName(strIdx) {
  return STANDARD[strIdx].name.replace(/\d/, '');
}

export function stringOpenLabel(detune, strIdx, accidental) {
  const detuned = detune[strIdx] !== 0;
  return {
    standard: shortStandardName(strIdx),
    current: noteName(openMidi(detune, strIdx), accidental),
    detuned,
  };
}

export function currentPresetName(detune) {
  const match = PRESETS.find((preset) => preset.offsets.every((offset, i) => offset === detune[i]));
  return match ? match.label : 'Custom';
}

export function tuningReadout(detune, accidental) {
  return detune.map((_, i) => noteName(openMidi(detune, i), accidental)).join(' ');
}
