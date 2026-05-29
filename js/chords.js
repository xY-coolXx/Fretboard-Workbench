import { chordToneSet, intervalFrom, noteName, pc, INTERVAL_LABELS } from './music.js';

export const CHORD_TEMPLATES = [
  { intervals: [0, 4, 7, 11, 6], quality: 'maj7[♯11]' },
  { intervals: [0, 4, 7, 10, 6], quality: '7[♯11]' },
  { intervals: [0, 4, 8, 10], quality: '7[♯5]' },
  { intervals: [0, 4, 6, 10], quality: '7[♭5]' },
  { intervals: [0, 3, 7, 10, 2], quality: 'm9' },
  { intervals: [0, 4, 7, 11, 2], quality: 'maj9' },
  { intervals: [0, 4, 7, 10, 2], quality: '9' },
  { intervals: [0, 3, 7, 10], quality: 'm7' },
  { intervals: [0, 3, 6, 10], quality: 'm7♭5' },
  { intervals: [0, 4, 7, 11], quality: 'maj7' },
  { intervals: [0, 4, 7, 10], quality: '7' },
  { intervals: [0, 3, 7, 11], quality: 'mMaj7' },
  { intervals: [0, 3, 7], quality: 'm' },
  { intervals: [0, 4, 7], quality: '' },
  { intervals: [0, 3, 6], quality: 'dim' },
  { intervals: [0, 4, 8], quality: 'aug' },
  { intervals: [0, 5, 7], quality: 'sus4' },
  { intervals: [0, 2, 7], quality: 'sus2' },
  { intervals: [0, 5, 10], quality: '7sus4(no5)' },
  { intervals: [0, 2, 10], quality: '7sus2(no5)' },
  { intervals: [0, 5], quality: 'sus4(no5)' },
  { intervals: [0, 2], quality: 'sus2(no5)' },
  { intervals: [0, 7], quality: '5' },
];

function containsAll(set, arr) {
  return arr.every((x) => set.includes(x));
}

function setEq(a, b) {
  return a.length === b.length && containsAll(a, b);
}

function normalizeAmbiguousSuspensionQuality(quality, intervals) {
  const has = (x) => intervals.includes(x);
  const hasThird = has(3) || has(4);
  const hasFifth = has(6) || has(7) || has(8);
  if (hasThird || hasFifth) return quality;
  if (has(5) && quality.includes('[11]')) return quality.replace('(no3)', 'sus4(no5)').replace('[11]', '');
  if (has(2) && quality.includes('[9]')) return quality.replace('(no3)', 'sus2(no5)').replace('[9]', '');
  return quality;
}

export function chordQualityFromIntervals(intervals) {
  const set = intervals.slice().sort((a, b) => a - b);
  const has = (x) => set.includes(x);
  const exact = CHORD_TEMPLATES.find((template) => setEq(set, template.intervals));
  if (exact) return exact.quality;

  const hasThird = has(3) || has(4);
  const hasFifth = has(6) || has(7) || has(8);
  if (!hasThird && !hasFifth && has(5)) {
    if (has(10)) return '7sus4(no5)';
    if (has(11)) return 'maj7sus4(no5)';
    return 'sus4(no5)';
  }
  if (!hasThird && !hasFifth && has(2)) {
    if (has(10)) return '7sus2(no5)';
    if (has(11)) return 'maj7sus2(no5)';
    return 'sus2(no5)';
  }

  let quality = '';
  if (has(4) && has(7)) quality = '';
  else if (has(3) && has(7)) quality = 'm';
  else if (has(3) && has(6)) quality = 'dim';
  else if (has(4) && has(8)) quality = 'aug';
  else if (has(5) && has(7)) quality = 'sus4';
  else if (has(2) && has(7)) quality = 'sus2';
  else if (has(7)) quality = '5';
  else quality = '(no3)';

  if (has(11)) quality += 'maj7';
  else if (has(10)) quality += '7';
  else if (has(9)) quality += '6';

  const extensions = [];
  if (has(1)) extensions.push('♭9');
  if (has(2) && !quality.includes('sus2')) extensions.push('9');
  if (has(5) && !quality.includes('sus4')) extensions.push('11');
  if (has(6) && !(has(3) && has(6) && quality.includes('dim'))) extensions.push('♯11');
  if (has(8) && !quality.includes('aug')) extensions.push('♭13');
  if (extensions.length) quality += `[${extensions.join(', ')}]`;
  return normalizeAmbiguousSuspensionQuality(quality, set);
}

export function scoreChordQuality(quality, intervals, rootIsBass) {
  let score = rootIsBass ? 12 : 0;
  const hasThird = intervals.includes(3) || intervals.includes(4);
  const hasFifth = intervals.includes(6) || intervals.includes(7) || intervals.includes(8);
  const hasSeventh = intervals.includes(10) || intervals.includes(11);
  const hasExtension = intervals.some((interval) => [1, 2, 5, 9].includes(interval));
  if (quality && hasThird && !quality.includes('(no3)')) score += 8;
  if (hasThird) score += 5;
  if (hasFifth) score += 4;
  if (hasSeventh) score += 3;
  if (hasExtension) score += 1;
  return score;
}

export function analyzeChord(chordEntries, { accidental = 'sharp', rootOverride = null } = {}) {
  if (!chordEntries || chordEntries.length === 0) return null;

  const sortedByString = chordEntries.slice().sort((a, b) => a.strIdx - b.strIdx);
  const midis = sortedByString.map((entry) => entry.midi).sort((a, b) => a - b);
  const bassPc = pc(midis[0]);
  const pcs = chordToneSet(midis);

  let best = null;
  if (rootOverride !== null && pcs.includes(rootOverride)) {
    const intervals = pcs.map((pitch) => intervalFrom(rootOverride, pitch)).sort((a, b) => a - b);
    const quality = chordQualityFromIntervals(intervals);
    best = { root: rootOverride, intervals, quality, score: 999 };
  } else {
    pcs.forEach((root) => {
      const intervals = pcs.map((pitch) => intervalFrom(root, pitch)).sort((a, b) => a - b);
      const quality = chordQualityFromIntervals(intervals);
      const score = scoreChordQuality(quality, intervals, root === bassPc);
      if (!best || score > best.score) best = { root, intervals, quality, score };
    });
  }

  const rootName = noteName(best.root, accidental);
  const bassName = noteName(bassPc, accidental);
  const slash = best.root !== bassPc ? `/${bassName}` : '';
  const quality = normalizeAmbiguousSuspensionQuality(best.quality, best.intervals);
  const chordName = `${rootName}${quality}${slash}`;
  const selectedIntervals = midis.map((midi) => INTERVAL_LABELS[intervalFrom(best.root, midi)]).join(' ');
  return { chordName, selectedIntervals, root: best.root, bass: bassPc, intervals: best.intervals, midis, pcs, quality };
}

export function mudWarnings(analysis) {
  if (!analysis) return [];
  const LOW_REGISTER_LIMIT_MIDI = 52; // E3
  const warnings = [];
  const low = analysis.midis.filter((midi) => midi < LOW_REGISTER_LIMIT_MIDI);
  let hasLowCluster = false;
  for (let i = 0; i < low.length; i += 1) {
    for (let j = i + 1; j < low.length; j += 1) {
      const distance = Math.abs(low[j] - low[i]);
      if (distance <= 2) hasLowCluster = true;
    }
  }
  if (hasLowCluster) warnings.push('Low cluster: notes within a whole step below E3 may blur in dense mixes.');
  if (low.length >= 4) warnings.push('Dense low register: four or more chord tones below E3. Consider thinning or spreading.');
  return warnings;
}

export function availableTensions(analysis) {
  if (!analysis) return { stable: [], color: [], avoid: [], altered: [] };
  const ints = analysis.intervals;
  const has = (x) => ints.includes(x);
  const stable = [];
  const color = [];
  const avoid = [];
  const altered = [];

  if (!has(1)) stable.push('9');
  else color.push('♭9');

  if (has(4) && has(11)) {
    color.push('♯11');
    avoid.push('natural 11 over maj3 unless intentionally suspended');
  } else if (has(3)) stable.push('11');
  else if (has(4)) color.push('♯11');

  const isDominant = has(10) && has(4);
  if (isDominant) {
    stable.push('13');
  } else if (has(11) || has(3) || has(4)) stable.push('13');

  // Altered dominant tensions (♭9/♯9/♯11/♭13) belong to a dominant chord, but only
  // suggesting them blanket-style on every plain V7 is misleading — over a clean,
  // unaltered C7 they imply a harmonic choice the chord hasn't actually made yet.
  // Treat them as already-available color only when the chord shows real evidence
  // of an altered context (an alteration is already sounding). Otherwise expose them
  // separately as an opt-in reinterpretation, so the inspector distinguishes
  // "this is what your chord supports" from "here's where you could take it."
  if (isDominant) {
    const ALTERATIONS = [1, 3, 6, 8]; // ♭9, ♯9, ♯11/♭5, ♭13/♯5
    const hasAlteration = ALTERATIONS.some((interval) => has(interval));
    if (hasAlteration) {
      color.push('♭9', '♯9', '♯11', '♭13');
    } else {
      altered.push('♭9', '♯9', '♯11', '♭13');
    }
  }

  return {
    stable: [...new Set(stable)],
    color: [...new Set(color)],
    avoid: [...new Set(avoid)],
    altered: [...new Set(altered)],
  };
}

export function modalSuggestions(analysis, accidental = 'sharp') {
  if (!analysis) return [];
  const root = noteName(analysis.root, accidental);
  const mediants = [pc(analysis.root + 3), pc(analysis.root + 4), pc(analysis.root + 8), pc(analysis.root + 9)].map((pitch) => noteName(pitch, accidental));
  return [
    { title: `${root} parallel minor / major`, sub: 'Borrow color by keeping the root but changing modal brightness.' },
    { title: `${root} Lydian ↔ ${root} Ionian`, sub: 'Useful for floating #11 color versus grounded major stability.' },
    { title: `Chromatic mediants: ${mediants.join(', ')}`, sub: 'Strong cinematic/prog pivots with common-tone potential.' },
    { title: 'Dominant reinterpretation', sub: `Treat ${root} as V, ♭II, or tritone-related color depending on the bass target.` },
  ];
}

export function voiceLeadingFromPrevious(analysis, previousAnalysis, accidental = 'sharp') {
  if (!analysis || !previousAnalysis) return null;
  const prevMidis = previousAnalysis.midis.slice().sort((a, b) => a - b);
  const currMidis = analysis.midis.slice().sort((a, b) => a - b);
  const currPcs = currMidis.map(pc);
  const common = [...new Set(prevMidis.map(pc).filter((pitch) => currPcs.includes(pitch)))].map((pitch) => noteName(pitch, accidental));
  const moves = prevMidis
    .map((prevMidi) => {
      let best = currMidis[0];
      let bestD = 999;
      currMidis.forEach((currMidi) => {
        const distance = currMidi - prevMidi;
        if (Math.abs(distance) < Math.abs(bestD)) {
          bestD = distance;
          best = currMidi;
        }
      });
      return `${noteName(prevMidi, accidental)} → ${noteName(best, accidental)} (${bestD > 0 ? '+' : ''}${bestD})`;
    })
    .slice(0, 6);
  return { previous: previousAnalysis.chordName, common, moves };
}
