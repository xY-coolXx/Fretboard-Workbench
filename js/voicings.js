import { noteName, pc } from './music.js';
import { fretMidi, STANDARD } from './tunings.js';

export function parsePitchCollection(text, accidental = 'sharp') {
  const noteToPc = {
    c: 0,
    'c#': 1,
    db: 1,
    d: 2,
    'd#': 3,
    eb: 3,
    e: 4,
    fb: 4,
    'e#': 5,
    f: 5,
    'f#': 6,
    gb: 6,
    g: 7,
    'g#': 8,
    ab: 8,
    a: 9,
    'a#': 10,
    bb: 10,
    b: 11,
    cb: 11,
    'b#': 0,
  };
  const cleaned = text.replace(/[♯]/g, '#').replace(/[♭]/g, 'b');
  const tokens = cleaned.split(/[\s,;|]+/).map((token) => token.trim()).filter(Boolean);
  const pcs = [];
  const labels = [];
  const invalidTokens = [];
  tokens.forEach((token) => {
    const match = token.match(/^([A-Ga-g])([#b]?)(-?\d+)?$/);
    if (!match) {
      invalidTokens.push(token);
      return;
    }
    const key = (match[1] + (match[2] || '')).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(noteToPc, key)) {
      const value = noteToPc[key];
      if (!pcs.includes(value)) pcs.push(value);
      labels.push(noteName(value, accidental));
    } else {
      invalidTokens.push(token);
    }
  });
  return { pcs, labels, tokens, invalidTokens };
}

export function positionsForPcOnString(strIdx, targetPcs, detune, fretCount = 12) {
  const positions = [{ fret: -1, midi: null, pc: null }];
  for (let fret = 0; fret <= fretCount; fret += 1) {
    const midi = fretMidi(detune, strIdx, fret);
    if (targetPcs.includes(pc(midi))) positions.push({ fret, midi, pc: pc(midi) });
  }
  return positions;
}

export function findGuitarVoicings(targetPcs, { detune, accidental = 'sharp', fretCount = 12 } = {}) {
  if (targetPcs.length === 0) return [];
  const perString = STANDARD.map((_, si) => positionsForPcOnString(si, targetPcs, detune, fretCount));
  const results = [];
  const current = [];
  const minRequiredNotes = Math.min(3, targetPcs.length);

  function rec(si, minFret = null, maxFret = null, soundingCount = 0) {
    if (soundingCount + (6 - si) < minRequiredNotes) return;
    if (si === 6) {
      const sounding = current.filter((position) => position.fret >= 0);
      if (sounding.length < minRequiredNotes || sounding.length > 6) return;
      const covered = [...new Set(sounding.map((position) => position.pc))];
      if (!targetPcs.every((pitch) => covered.includes(pitch))) return;

      const fretted = sounding.filter((position) => position.fret > 0).map((position) => position.fret);
      const minFret = fretted.length ? Math.min(...fretted) : 0;
      const maxFret = fretted.length ? Math.max(...fretted) : 0;
      const span = fretted.length ? maxFret - minFret : 0;
      if (span > 4) return;

      const mutedInside = current.some((position, idx) => position.fret < 0 && idx > 0 && idx < 5 && current.slice(idx + 1).some((next) => next.fret >= 0));
      const openCount = sounding.filter((position) => position.fret === 0).length;
      const duplicateCount = sounding.length - covered.length;
      const avgFret = fretted.length ? fretted.reduce((a, b) => a + b, 0) / fretted.length : 0;
      let score = 100;
      score -= span * 9;
      score -= avgFret * 1.5;
      score += openCount * 3;
      score -= duplicateCount * 2;
      if (mutedInside) score -= 9;
      if (sounding.length >= 4) score += 4;

      const frets = current.map((position) => position.fret);
      const tab = frets.map((fret) => (fret < 0 ? 'x' : fret === 0 ? '0' : String(fret))).join(' ');
      const midis = current.map((position) => position.midi);
      const notes = sounding.map((position) => noteName(position.midi, accidental)).join(' ');
      results.push({ frets, tab, midis, sounding, minFret, maxFret, span, score, notes });
      return;
    }
    perString[si].forEach((position) => {
      const nextSoundingCount = soundingCount + (position.fret >= 0 ? 1 : 0);
      let nextMinFret = minFret;
      let nextMaxFret = maxFret;
      if (position.fret > 0) {
        nextMinFret = nextMinFret === null ? position.fret : Math.min(nextMinFret, position.fret);
        nextMaxFret = nextMaxFret === null ? position.fret : Math.max(nextMaxFret, position.fret);
        if (nextMaxFret - nextMinFret > 4) return;
      }
      current[si] = position;
      rec(si + 1, nextMinFret, nextMaxFret, nextSoundingCount);
    });
  }

  rec(0);
  const seen = new Set();
  return results
    .sort((a, b) => b.score - a.score)
    .filter((voicing) => {
      const key = voicing.tab;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 10);
}
