import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { currentPresetName, fretMidi, openMidi, PRESETS, STANDARD, stringOpenLabel, tuningReadout } from '../js/tunings.js';

const FLAT = [0, 0, 0, 0, 0, 0];
const DROP_D = [-2, 0, 0, 0, 0, 0];

describe('tunings — openMidi / fretMidi', () => {
  it('returns standard MIDI values with no detune', () => {
    STANDARD.forEach((string, i) => {
      assert.equal(openMidi(FLAT, i), string.midi);
    });
  });

  it('applies per-string detune offset', () => {
    assert.equal(openMidi(DROP_D, 0), STANDARD[0].midi - 2); // low E → D
    assert.equal(openMidi(DROP_D, 1), STANDARD[1].midi);     // A unchanged
  });

  it('fretMidi adds fret count on top of open MIDI', () => {
    assert.equal(fretMidi(FLAT, 0, 0), 40);  // open low E
    assert.equal(fretMidi(FLAT, 0, 5), 45);  // 5th fret = A
    assert.equal(fretMidi(FLAT, 0, 12), 52); // octave
  });

  it('fretMidi respects detune offset', () => {
    assert.equal(fretMidi(DROP_D, 0, 0), 38); // open D in Drop D
    assert.equal(fretMidi(DROP_D, 0, 2), 40); // 2nd fret = E
  });
});

describe('tunings — stringOpenLabel', () => {
  it('marks string as not detuned under standard tuning', () => {
    const label = stringOpenLabel(FLAT, 0, 'sharp');
    assert.equal(label.standard, 'E');
    assert.equal(label.current, 'E');
    assert.equal(label.detuned, false);
  });

  it('marks string as detuned and shows current pitch', () => {
    const label = stringOpenLabel(DROP_D, 0, 'sharp');
    assert.equal(label.standard, 'E');
    assert.equal(label.current, 'D');
    assert.equal(label.detuned, true);
  });

  it('respects flat accidental preference', () => {
    // D Standard: all strings down 2 semitones
    const dStd = [-2, -2, -2, -2, -2, -2];
    const label = stringOpenLabel(dStd, 3, 'flat'); // G string → F
    assert.equal(label.current, 'F');
  });
});

describe('tunings — currentPresetName', () => {
  it('identifies all named presets', () => {
    for (const preset of PRESETS) {
      assert.equal(currentPresetName(preset.offsets), preset.label);
    }
  });

  it('returns "Custom" for unrecognized offsets', () => {
    assert.equal(currentPresetName([1, 0, 0, 0, 0, 0]), 'Custom');
    assert.equal(currentPresetName([-1, -1, -1, -1, -1, -1]), 'Custom');
  });
});

describe('tunings — tuningReadout', () => {
  it('produces note names for each string in standard tuning', () => {
    assert.equal(tuningReadout(FLAT, 'sharp'), 'E A D G B E');
  });

  it('reflects detune in the readout', () => {
    const readout = tuningReadout(DROP_D, 'sharp');
    assert.ok(readout.startsWith('D '), `expected D on low string, got: ${readout}`);
    assert.equal(readout, 'D A D G B E');
  });
});
