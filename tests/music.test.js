import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeChord, chordQualityFromIntervals } from '../js/chords.js';
import { noteName, pc } from '../js/music.js';
import { compatibleScales, SCALE_TYPES } from '../js/scales.js';
import { findGuitarVoicings, parsePitchCollection } from '../js/voicings.js';

const STANDARD_DETUNE = [0, 0, 0, 0, 0, 0];

describe('music helpers', () => {
  it('normalizes pitch classes and renders accidentals', () => {
    assert.equal(pc(-1), 11);
    assert.equal(noteName(10, 'sharp'), 'A♯');
    assert.equal(noteName(10, 'flat'), 'B♭');
  });
});

describe('chord analysis', () => {
  it('names a basic C major triad', () => {
    const analysis = analyzeChord(
      [
        { strIdx: 1, midi: 48 },
        { strIdx: 2, midi: 52 },
        { strIdx: 3, midi: 55 },
      ],
      { accidental: 'sharp' },
    );

    assert.equal(analysis.chordName, 'C');
    assert.equal(analysis.selectedIntervals, 'R 3 5');
  });

  it('supports explicit root interpretation for inversions', () => {
    const analysis = analyzeChord(
      [
        { strIdx: 1, midi: 52 },
        { strIdx: 2, midi: 55 },
        { strIdx: 3, midi: 60 },
      ],
      { accidental: 'sharp', rootOverride: 0 },
    );

    assert.equal(analysis.chordName, 'C/E');
  });

  it('keeps chord template qualities data-driven', () => {
    assert.equal(chordQualityFromIntervals([0, 3, 6, 10]), 'm7♭5');
    assert.equal(chordQualityFromIntervals([0, 4, 7, 10, 6]), '7[♯11]');
  });
});

describe('scale matching', () => {
  it('keeps scale labels UTF-8 clean', () => {
    const labels = SCALE_TYPES.map((scale) => scale.label).join(' ');

    assert.doesNotMatch(labels, /â|Ã|Â/);
    assert.ok(labels.includes('Dorian ♭2 / Phrygian ♮6'));
    assert.ok(labels.includes('Dorian ♯4'));
  });

  it('finds C major as a compatible harmonic world for C major', () => {
    const analysis = analyzeChord(
      [
        { strIdx: 1, midi: 48 },
        { strIdx: 2, midi: 52 },
        { strIdx: 3, midi: 55 },
      ],
      { accidental: 'sharp' },
    );
    const fits = compatibleScales(analysis);

    assert.ok(fits.some((fit) => fit.root === 0 && fit.scale.label === 'Ionian / Major'));
  });
});

describe('guitar voicing finder', () => {
  it('parses pitch collections with enharmonic spellings', () => {
    const parsed = parsePitchCollection('Db F Ab C');

    assert.deepEqual(parsed.pcs, [1, 5, 8, 0]);
  });

  it('reports unparsed pitch input tokens', () => {
    const parsed = parsePitchCollection('not-a-note ??');

    assert.deepEqual(parsed.pcs, []);
    assert.deepEqual(parsed.invalidTokens, ['not-a-note', '??']);
  });

  it('finds playable voicings for a C major triad', () => {
    const voicings = findGuitarVoicings([0, 4, 7], { detune: STANDARD_DETUNE });

    assert.ok(voicings.length > 0);
    assert.ok(voicings.every((voicing) => voicing.span <= 4));
  });

  it('keeps dense 24-fret searches constrained to playable spans', () => {
    const voicings = findGuitarVoicings([0, 2, 4, 6, 7, 9], { detune: STANDARD_DETUNE, fretCount: 24 });

    assert.ok(voicings.length <= 10);
    assert.ok(voicings.every((voicing) => voicing.span <= 4));
  });
});
