import { intervalFrom, pc, INTERVAL_LABELS } from './music.js';

export const SCALE_GROUPS = [
  {
    id: 'major',
    label: 'Major scale modes',
    scales: [
      { label: 'Ionian / Major', intervals: [0, 2, 4, 5, 7, 9, 11] },
      { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
      { label: 'Phrygian', intervals: [0, 1, 3, 5, 7, 8, 10] },
      { label: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11], tags: ['lydian'] },
      { label: 'Mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10] },
      { label: 'Aeolian / Natural Minor', intervals: [0, 2, 3, 5, 7, 8, 10] },
      { label: 'Locrian', intervals: [0, 1, 3, 5, 6, 8, 10] },
    ],
  },
  {
    id: 'melodic-minor',
    label: 'Melodic minor modes',
    scales: [
      { label: 'Melodic Minor', intervals: [0, 2, 3, 5, 7, 9, 11] },
      { label: 'Dorian ♭2 / Phrygian ♮6', intervals: [0, 1, 3, 5, 7, 9, 10] },
      { label: 'Lydian Augmented', intervals: [0, 2, 4, 6, 8, 9, 11], tags: ['lydian'] },
      { label: 'Lydian Dominant', intervals: [0, 2, 4, 6, 7, 9, 10], tags: ['lydian'] },
      { label: 'Mixolydian ♭6', intervals: [0, 2, 4, 5, 7, 8, 10] },
      { label: 'Locrian ♮2', intervals: [0, 2, 3, 5, 6, 8, 10] },
      { label: 'Altered / Super Locrian', intervals: [0, 1, 3, 4, 6, 8, 10], tags: ['altered'] },
    ],
  },
  {
    id: 'harmonic-minor',
    label: 'Harmonic minor modes',
    scales: [
      { label: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11] },
      { label: 'Locrian ♮6', intervals: [0, 1, 3, 5, 6, 9, 10] },
      { label: 'Ionian Augmented', intervals: [0, 2, 4, 5, 8, 9, 11] },
      { label: 'Dorian ♯4', intervals: [0, 2, 3, 6, 7, 9, 10] },
      { label: 'Phrygian Dominant', intervals: [0, 1, 4, 5, 7, 8, 10], tags: ['phrygian-dominant'] },
      { label: 'Lydian ♯2', intervals: [0, 3, 4, 6, 7, 9, 11], tags: ['lydian'] },
      { label: 'Ultralocrian / Super Locrian ♭♭7', intervals: [0, 1, 3, 4, 6, 8, 9] },
    ],
  },
  {
    id: 'symmetric-pentatonic',
    label: 'Symmetric & pentatonic',
    scales: [
      { label: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
      { label: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
      { label: 'Blues', intervals: [0, 3, 5, 6, 7, 10] },
      { label: 'Whole Tone', intervals: [0, 2, 4, 6, 8, 10] },
      { label: 'Chromatic', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    ],
  },
];

export const SCALE_TYPES = SCALE_GROUPS.flatMap((group) =>
  group.scales.map((scale) => ({ ...scale, tags: scale.tags || [], group: group.label, groupId: group.id })),
);

export function scaleContains(midi, { enabled, root, typeIndex }) {
  if (!enabled) return { active: false, root: false, tone: false };
  const rel = pc(midi - root);
  const tone = SCALE_TYPES[typeIndex].intervals.includes(rel);
  return { active: true, root: pc(midi) === root, tone };
}

export function scaleIntervalLabel(root, midi) {
  return INTERVAL_LABELS[intervalFrom(root, midi)] || '';
}

export function compatibleScales(analysis) {
  if (!analysis) return [];
  const results = [];
  for (let root = 0; root < 12; root += 1) {
    SCALE_TYPES.forEach((scale) => {
      const scalePcs = scale.intervals.map((interval) => pc(root + interval));
      const contains = analysis.pcs.every((pitch) => scalePcs.includes(pitch));
      if (!contains) return;

      let score = 0;
      if (root === analysis.root) score += 8;
      // A ♯11 only justifies a Lydian-family bonus when pc 6 is genuinely functioning
      // as a raised 4th over the chord root — i.e. the chord carries a major 3rd, so
      // the tritone reads as ♯11 rather than as the ♭5 of a diminished/altered shape.
      // Crediting any chord that merely contains pc 6 wrongly boosts Lydian over
      // m7♭5 and altered chords whose tritone is structural, not color.
      const chordHasSharpEleven = analysis.intervals.includes(6) && analysis.intervals.includes(4);
      if (scale.tags.includes('lydian') && chordHasSharpEleven && root === analysis.root) score += 5;
      if (
        scale.tags.includes('altered') &&
        analysis.intervals.includes(10) &&
        (analysis.intervals.includes(1) ||
          analysis.intervals.includes(3) ||
          analysis.intervals.includes(6) ||
          analysis.intervals.includes(8))
      ) {
        score += 5;
      }
      if (scale.groupId === 'major' && (analysis.intervals.includes(11) || analysis.quality === '')) score += 2;
      if (scale.groupId === 'melodic-minor' && (analysis.intervals.includes(10) || analysis.intervals.includes(6) || analysis.intervals.includes(8))) score += 3;
      if (scale.groupId === 'harmonic-minor' && (scale.tags.includes('phrygian-dominant') || (analysis.intervals.includes(3) && analysis.intervals.includes(6)))) score += 2;
      const missing = scale.intervals.filter((interval) => !analysis.intervals.includes(interval));
      results.push({ root, scale, score, missing });
    });
  }
  // Top 6 by contextual fit — enough for the inspector without overwhelming it
  return results.sort((a, b) => b.score - a.score).slice(0, 6);
}
