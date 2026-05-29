import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeChord, availableTensions, chordQualityFromIntervals } from '../js/chords.js';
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

  it('treats a bare root and fourth as a suspension, not an 11th extension', () => {
    const analysis = analyzeChord(
      [
        { strIdx: 0, midi: 48 },
        { strIdx: 1, midi: 53 },
      ],
      { accidental: 'sharp' },
    );

    assert.equal(analysis.chordName, 'Csus4(no5)');
    assert.equal(analysis.quality, 'sus4(no5)');
  });

  it('keeps a fourth plus flat seventh in sus territory when no third or fifth is present', () => {
    assert.equal(chordQualityFromIntervals([0, 5, 10]), '7sus4(no5)');
  });

  it('does not let bare fourth collections fall through to bracketed 11 labels', () => {
    assert.equal(chordQualityFromIntervals([0, 5, 9]), 'sus4(no5)');
    assert.equal(chordQualityFromIntervals([0, 5, 11]), 'maj7sus4(no5)');
  });

  it('labels live G and C pitch classes as Gsus4(no5)', () => {
    const analysis = analyzeChord(
      [
        { strIdx: 0, midi: 55 },
        { strIdx: 1, midi: 60 },
      ],
      { accidental: 'sharp' },
    );

    assert.equal(analysis.chordName, 'Gsus4(no5)');
    assert.ok(!analysis.chordName.includes('[11]'));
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

describe('available tensions', () => {
  // C7 = C E G Bb, no alterations present.
  const plainDominant = analyzeChord(
    [
      { strIdx: 0, midi: 48 }, // C
      { strIdx: 1, midi: 52 }, // E
      { strIdx: 2, midi: 55 }, // G
      { strIdx: 3, midi: 58 }, // Bb
    ],
    { accidental: 'sharp' },
  );

  it('does not present altered tensions as available color on a plain dominant', () => {
    const tensions = availableTensions(plainDominant);
    // The old catch-all dumped b9/#9/#11/b13 into `color` for every dominant.
    assert.ok(!tensions.color.includes('♭9'));
    assert.ok(!tensions.color.includes('♯9'));
  });

  it('exposes altered tensions on a plain dominant as a separate opt-in set', () => {
    const tensions = availableTensions(plainDominant);
    assert.deepEqual(tensions.altered, ['♭9', '♯9', '♯11', '♭13']);
  });

  it('treats altered tensions as available color once an alteration is sounding', () => {
    // C7b9 = C E G Bb Db — the b9 makes the altered context real.
    const alteredDominant = analyzeChord(
      [
        { strIdx: 0, midi: 48 }, // C
        { strIdx: 1, midi: 52 }, // E
        { strIdx: 2, midi: 55 }, // G
        { strIdx: 3, midi: 58 }, // Bb
        { strIdx: 4, midi: 61 }, // Db (b9)
      ],
      { accidental: 'sharp' },
    );
    const tensions = availableTensions(alteredDominant);
    assert.ok(tensions.color.includes('♭9'));
    assert.equal(tensions.altered.length, 0);
  });
});

describe('scale matching — lydian scoring', () => {
  it('does not boost Lydian for a half-diminished chord whose tritone is a ♭5', () => {
    // Cm7b5 = C Eb Gb Bb. pc 6 (Gb) is the b5, NOT a #11.
    const halfDim = analyzeChord(
      [
        { strIdx: 0, midi: 48 }, // C
        { strIdx: 1, midi: 51 }, // Eb
        { strIdx: 2, midi: 54 }, // Gb
        { strIdx: 3, midi: 58 }, // Bb
      ],
      { accidental: 'sharp' },
    );
    const fits = compatibleScales(halfDim);
    const topLydian = fits.find((fit) => fit.scale.tags.includes('lydian') && fit.root === halfDim.root);
    // A Lydian rooted on C should not be the chosen interpretation here; if it
    // appears at all it must not carry the spurious +5 ♯11 bonus that outranked
    // the genuinely fitting modes.
    const topScore = fits[0].score;
    assert.ok(!topLydian || topLydian.score < topScore);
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
