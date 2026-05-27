export const NOTES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const NOTES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
export const ACCIDENTALS = new Set(['C♯', 'D♯', 'F♯', 'G♯', 'A♯', 'D♭', 'E♭', 'G♭', 'A♭', 'B♭']);

export const INTERVAL_LABELS = {
  0: 'R',
  1: '♭2',
  2: '2',
  3: '♭3',
  4: '3',
  5: '4',
  6: '♯4/♭5',
  7: '5',
  8: '♭6',
  9: '6',
  10: '♭7',
  11: '7',
};

export function pc(midi) {
  return ((midi % 12) + 12) % 12;
}

export function noteName(midiOrPc, accidental = 'sharp') {
  const idx = pc(midiOrPc);
  return accidental === 'flat' ? NOTES_FLAT[idx] : NOTES_SHARP[idx];
}

export function intervalFrom(root, midi) {
  return pc(midi - root);
}

export function chordToneSet(notes) {
  return [...new Set(notes.map((n) => pc(n)))];
}

export function samePitchClass(a, b) {
  return pc(a) === pc(b);
}

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
