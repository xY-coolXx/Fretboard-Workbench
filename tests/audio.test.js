import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createGuitarSynth } from '../js/audio.js';

// audio.js defers all Web Audio API access until pluckNote() is called,
// so these tests run cleanly in Node without any DOM or AudioContext mock.

describe('audio — createGuitarSynth', () => {
  it('returns the expected API surface', () => {
    const synth = createGuitarSynth();
    assert.equal(typeof synth.pluckNote, 'function');
    assert.equal(typeof synth.releaseHeld, 'function');
    assert.equal(typeof synth.heldCount, 'function');
  });

  it('heldCount starts at zero', () => {
    const synth = createGuitarSynth();
    assert.equal(synth.heldCount(), 0);
  });

  it('releaseHeld returns 0 and is safe before any note is played', () => {
    const synth = createGuitarSynth();
    // audioCtx is null at this point; releaseHeld must not throw
    assert.equal(synth.releaseHeld(), 0);
  });

  it('heldCount remains 0 after a no-op release', () => {
    const synth = createGuitarSynth();
    synth.releaseHeld();
    assert.equal(synth.heldCount(), 0);
  });

  it('each createGuitarSynth call produces an independent instance', () => {
    const a = createGuitarSynth();
    const b = createGuitarSynth();
    assert.equal(a.heldCount(), 0);
    assert.equal(b.heldCount(), 0);
    // Instances share no closure state
    assert.notEqual(a, b);
  });
});
