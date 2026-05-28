import { midiToHz } from './music.js';

export function createGuitarSynth() {
  let audioCtx = null;
  let heldNodes = [];

  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    // resume() returns a promise; on Safari/iOS the context can still be 'suspended'
    // for a tick after a user gesture, which silently drops the first scheduled note.
    // We fire-and-forget here for the synchronous callers, but pluckNote schedules
    // every note a few ms into the future (see SCHEDULE_LOOKAHEAD) so playback lands
    // after the context has actually started running.
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  // Small lookahead so notes are never scheduled at a currentTime that hasn't begun
  // advancing yet on a just-resumed context.
  const SCHEDULE_LOOKAHEAD = 0.03;

  function releaseHeld() {
    const ctx = audioCtx;
    if (!ctx) return 0;
    const count = heldNodes.length;
    heldNodes.forEach(({ gain, sources }) => {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0.001, ctx.currentTime, 0.08);
        sources.forEach((src) => {
          try {
            src.stop(ctx.currentTime + 0.35);
          } catch (e) {
            // Source may already be stopped; release should remain idempotent.
          }
        });
      } catch (e) {
        // Ignore stale audio nodes during cleanup.
      }
    });
    heldNodes = [];
    return count;
  }

  function pluckNote(midi, { delayMs = 0, hold = false } = {}) {
    const ctx = getAudioCtx();
    const freq = midiToHz(midi);
    const startTime = ctx.currentTime + SCHEDULE_LOOKAHEAD + delayMs / 1000;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.45, startTime + 0.005);
    if (hold) gain.gain.exponentialRampToValueAtTime(0.12, startTime + 1.2);
    else gain.gain.exponentialRampToValueAtTime(0.001, startTime + 2.2);

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.55;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(freq * 8, 8000);
    lp.Q.value = 0.6;

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 4000;
    shelf.gain.value = -6;

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.value = freq;

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.18;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = freq * 3;
    const osc3Gain = ctx.createGain();
    osc3Gain.gain.value = 0.06;

    const bufferSize = ctx.sampleRate * 0.04;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseBp = ctx.createBiquadFilter();
    noiseBp.type = 'bandpass';
    noiseBp.frequency.value = freq;
    noiseBp.Q.value = 8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.25, startTime + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.06);

    osc1.connect(gain);
    osc2.connect(osc2Gain);
    osc2Gain.connect(gain);
    osc3.connect(osc3Gain);
    osc3Gain.connect(gain);
    noise.connect(noiseBp);
    noiseBp.connect(noiseGain);
    noiseGain.connect(masterGain);
    gain.connect(lp);
    lp.connect(shelf);
    shelf.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    noise.start(startTime);
    noise.stop(startTime + 0.1);

    if (hold) heldNodes.push({ gain, sources: [osc1, osc2, osc3] });
    else {
      osc1.stop(startTime + 2.5);
      osc2.stop(startTime + 2.5);
      osc3.stop(startTime + 2.5);
    }
  }

  function heldCount() {
    return heldNodes.length;
  }

  return { pluckNote, releaseHeld, heldCount };
}
