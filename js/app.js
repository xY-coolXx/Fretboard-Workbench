const STANDARD = [
    { name: 'E2', midi: 40 },
    { name: 'A2', midi: 45 },
    { name: 'D3', midi: 50 },
    { name: 'G3', midi: 55 },
    { name: 'B3', midi: 59 },
    { name: 'e4', midi: 64 },
  ];

  const PRESETS = [
    { label: 'Standard', offsets: [0, 0, 0, 0, 0, 0] },
    { label: 'Drop D', offsets: [-2, 0, 0, 0, 0, 0] },
    { label: 'D Standard', offsets: [-2, -2, -2, -2, -2, -2] },
    { label: 'Drop C', offsets: [-4, -2, -2, -2, -2, -2] },
    { label: 'C Standard', offsets: [-4, -4, -4, -4, -4, -4] },
    { label: 'Drop B', offsets: [-5, -3, -3, -3, -3, -3] },
    { label: 'Open D', offsets: [-2, 0, 0, -1, -3, -2] },
    { label: 'Open G', offsets: [-2, 0, 0, 0, -3, -2] },
  ];

  const NOTES_SHARP = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const NOTES_FLAT  = ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
  const ACCIDENTALS = new Set(['C♯','D♯','F♯','G♯','A♯','D♭','E♭','G♭','A♭','B♭']);
  const FRETS = 12;
  const MARKERS = { 3:'single', 5:'single', 7:'single', 9:'single', 12:'double' };
  const THICKNESSES = ['3px','2.5px','2px','1.5px','1.2px','1px'];
  const MIN_DETUNE = -12;
  const MAX_DETUNE = 12;

  const SCALE_GROUPS = [
    {
      label: 'Major scale modes',
      scales: [
        { label: 'Ionian / Major', intervals: [0,2,4,5,7,9,11] },
        { label: 'Dorian', intervals: [0,2,3,5,7,9,10] },
        { label: 'Phrygian', intervals: [0,1,3,5,7,8,10] },
        { label: 'Lydian', intervals: [0,2,4,6,7,9,11] },
        { label: 'Mixolydian', intervals: [0,2,4,5,7,9,10] },
        { label: 'Aeolian / Natural Minor', intervals: [0,2,3,5,7,8,10] },
        { label: 'Locrian', intervals: [0,1,3,5,6,8,10] },
      ]
    },
    {
      label: 'Melodic minor modes',
      scales: [
        { label: 'Melodic Minor', intervals: [0,2,3,5,7,9,11] },
        { label: 'Dorian ♭2 / Phrygian ♮6', intervals: [0,1,3,5,7,9,10] },
        { label: 'Lydian Augmented', intervals: [0,2,4,6,8,9,11] },
        { label: 'Lydian Dominant', intervals: [0,2,4,6,7,9,10] },
        { label: 'Mixolydian ♭6', intervals: [0,2,4,5,7,8,10] },
        { label: 'Locrian ♮2', intervals: [0,2,3,5,6,8,10] },
        { label: 'Altered / Super Locrian', intervals: [0,1,3,4,6,8,10] },
      ]
    },
    {
      label: 'Harmonic minor modes',
      scales: [
        { label: 'Harmonic Minor', intervals: [0,2,3,5,7,8,11] },
        { label: 'Locrian ♮6', intervals: [0,1,3,5,6,9,10] },
        { label: 'Ionian Augmented', intervals: [0,2,4,5,8,9,11] },
        { label: 'Dorian ♯4', intervals: [0,2,3,6,7,9,10] },
        { label: 'Phrygian Dominant', intervals: [0,1,4,5,7,8,10] },
        { label: 'Lydian ♯2', intervals: [0,3,4,6,7,9,11] },
        { label: 'Ultralocrian / Super Locrian ♭♭7', intervals: [0,1,3,4,6,8,9] },
      ]
    },
    {
      label: 'Symmetric & pentatonic',
      scales: [
        { label: 'Major Pentatonic', intervals: [0,2,4,7,9] },
        { label: 'Minor Pentatonic', intervals: [0,3,5,7,10] },
        { label: 'Blues', intervals: [0,3,5,6,7,10] },
        { label: 'Whole Tone', intervals: [0,2,4,6,8,10] },
        { label: 'Chromatic', intervals: [0,1,2,3,4,5,6,7,8,9,10,11] },
      ]
    },
  ];

  const SCALE_TYPES = SCALE_GROUPS.flatMap(group =>
    group.scales.map(scale => ({ ...scale, group: group.label }))
  );

  const INTERVAL_LABELS = {
    0:'R', 1:'♭2', 2:'2', 3:'♭3', 4:'3', 5:'4', 6:'♯4/♭5',
    7:'5', 8:'♭6', 9:'6', 10:'♭7', 11:'7'
  };

  let detune = [0,0,0,0,0,0];
  let accidental = 'sharp';
  let chordMode = false;
  let chordNotes = new Map();
  let scaleEnabled = false;
  let scaleRoot = 0;
  let scaleTypeIndex = 0;
  let holdEnabled = false;
  let heldNodes = [];
  let progression = [];
  let activeInspectorTab = 'chord';
  let focusedMemoryIndex = null;
  let chordRootOverride = null;
  let guitarInput = '';
  let guitarResults = [];
  let audioCtx = null;

  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function releaseHeld() {
    const ctx = audioCtx;
    if (!ctx) return;
    heldNodes.forEach(({ gain, sources }) => {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0.001, ctx.currentTime, 0.08);
        sources.forEach(src => { try { src.stop(ctx.currentTime + 0.35); } catch(e) {} });
      } catch(e) {}
    });
    heldNodes = [];
    const releaseAllBtn = document.getElementById('releaseAllBtn');
    if (releaseAllBtn) releaseAllBtn.disabled = true;
  }

  function pluckNote(midi, delayMs = 0, forceHold = false) {
    const ctx = getAudioCtx();
    const freq = midiToHz(midi);
    const startTime = ctx.currentTime + delayMs / 1000;
    const shouldHold = holdEnabled || forceHold;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.45, startTime + 0.005);
    if (shouldHold) {
      gain.gain.exponentialRampToValueAtTime(0.12, startTime + 1.2);
    } else {
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 2.2);
    }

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
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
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
    osc2.connect(osc2Gain); osc2Gain.connect(gain);
    osc3.connect(osc3Gain); osc3Gain.connect(gain);
    noise.connect(noiseBp); noiseBp.connect(noiseGain); noiseGain.connect(masterGain);
    gain.connect(lp); lp.connect(shelf); shelf.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    noise.start(startTime); noise.stop(startTime + 0.1);

    if (shouldHold) {
      heldNodes.push({ gain, sources: [osc1, osc2, osc3] });
    } else {
      osc1.stop(startTime + 2.5);
      osc2.stop(startTime + 2.5);
      osc3.stop(startTime + 2.5);
    }
  }

  function flashChip(chip) {
    if (!chip) return;
    chip.classList.add('playing');
    setTimeout(() => chip.classList.remove('playing'), 300);
  }

  function pc(midi) { return ((midi % 12) + 12) % 12; }
  function noteName(midiOrPc) {
    const idx = pc(midiOrPc);
    return accidental === 'flat' ? NOTES_FLAT[idx] : NOTES_SHARP[idx];
  }
  function openMidi(strIdx) { return STANDARD[strIdx].midi + detune[strIdx]; }
  function fretMidi(strIdx, fret) { return openMidi(strIdx) + fret; }
  function shortStandardName(strIdx) { return STANDARD[strIdx].name.replace(/\d/, ''); }
  function samePitchClass(a, b) { return pc(a) === pc(b); }

  function stringOpenLabel(strIdx) {
    const detuned = detune[strIdx] !== 0;
    return { standard: shortStandardName(strIdx), current: noteName(openMidi(strIdx)), detuned };
  }

  function currentPresetName() {
    const match = PRESETS.find(p => p.offsets.every((v, i) => v === detune[i]));
    return match ? match.label : 'Custom';
  }

  function tuningReadout() {
    return detune.map((_, i) => noteName(openMidi(i))).join(' ');
  }

  function intervalFrom(root, midi) { return pc(midi - root); }

  function chordToneSet(notes) {
    return [...new Set(notes.map(n => pc(n)))];
  }

  function containsAll(set, arr) { return arr.every(x => set.includes(x)); }
  function setEq(a, b) { return a.length === b.length && containsAll(a, b); }

  function chordQualityFromIntervals(intervals) {
    const set = intervals.slice().sort((a,b)=>a-b);
    const has = x => set.includes(x);

    const templates = [
      { ints:[0,4,7,11,6], q:'maj7[#11]' },
      { ints:[0,4,7,10,6], q:'7[#11]' },
      { ints:[0,4,8,10], q:'7[#5]' },
      { ints:[0,4,6,10], q:'7[♭5]' },
      { ints:[0,3,7,10,2], q:'m9' },
      { ints:[0,4,7,11,2], q:'maj9' },
      { ints:[0,4,7,10,2], q:'9' },
      { ints:[0,3,7,10], q:'m7' },
      { ints:[0,3,6,10], q:'m7♭5' },
      { ints:[0,4,7,11], q:'maj7' },
      { ints:[0,4,7,10], q:'7' },
      { ints:[0,3,7,11], q:'mMaj7' },
      { ints:[0,3,7], q:'m' },
      { ints:[0,4,7], q:'' },
      { ints:[0,3,6], q:'dim' },
      { ints:[0,4,8], q:'aug' },
      { ints:[0,5,7], q:'sus4' },
      { ints:[0,2,7], q:'sus2' },
      { ints:[0,7], q:'5' },
    ];

    const exact = templates.find(t => setEq(set, t.ints));
    if (exact) return exact.q;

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
    return quality;
  }

  function validateRootOverride() {
    if (chordRootOverride === null) return;
    const pcs = chordToneSet([...chordNotes.values()].map(v => v.midi));
    if (!pcs.includes(chordRootOverride)) chordRootOverride = null;
  }

  function setChordRootOverride(value) {
    chordRootOverride = value === 'auto' ? null : parseInt(value, 10);
    validateRootOverride();
    render();
  }

  function analyzeChord() {
    if (chordNotes.size === 0) return null;
    const sortedByString = [...chordNotes.entries()].sort((a,b) => a[0]-b[0]);
    const midis = sortedByString.map(([,v]) => v.midi).sort((a,b)=>a-b);
    const bassPc = pc(midis[0]);
    const pcs = chordToneSet(midis);

    let best = null;
    if (chordRootOverride !== null && pcs.includes(chordRootOverride)) {
      const intervals = pcs.map(n => intervalFrom(chordRootOverride, n)).sort((a,b)=>a-b);
      const quality = chordQualityFromIntervals(intervals);
      best = { root: chordRootOverride, intervals, quality, score: 999 };
    } else {
      pcs.forEach(root => {
        const intervals = pcs.map(n => intervalFrom(root, n)).sort((a,b)=>a-b);
        const quality = chordQualityFromIntervals(intervals);
        const score = scoreChordQuality(quality, intervals, root === bassPc);
        if (!best || score > best.score) best = { root, intervals, quality, score };
      });
    }

    const rootName = noteName(best.root);
    const bassName = noteName(bassPc);
    const slash = best.root !== bassPc ? `/${bassName}` : '';
    const chordName = `${rootName}${best.quality}${slash}`;
    const selectedIntervals = midis.map(m => INTERVAL_LABELS[intervalFrom(best.root, m)]).join(' ');
    return { chordName, selectedIntervals, root: best.root, bass: bassPc, intervals: best.intervals, midis, pcs, quality: best.quality };
  }

  function scoreChordQuality(quality, intervals, rootIsBass) {
    let score = rootIsBass ? 12 : 0;
    if (quality && !quality.includes('(no3)')) score += 8;
    if (intervals.includes(3) || intervals.includes(4)) score += 5;
    if (intervals.includes(7)) score += 4;
    if (quality.includes('maj7') || quality.includes('m7') || quality.includes('7')) score += 3;
    if (quality.includes('[')) score += 1;
    return score;
  }

  function updateChordUI() {
    const bar = document.getElementById('chordBar');
    const info = document.getElementById('chordInfo');
    const playBtn = document.getElementById('playChordBtn');
    const clearBtn = document.getElementById('clearChordBtn');
    const exportTabBtn = document.getElementById('exportCurrentTabBtn');
    const holdBtn = document.getElementById('holdBtn');
    const releaseAllBtn = document.getElementById('releaseAllBtn');
    const saveBtn = document.getElementById('saveChordBtn');

    const count = chordNotes.size;
    bar.classList.toggle('active', chordMode);
    holdBtn.classList.toggle('active', holdEnabled);
    holdBtn.textContent = holdEnabled ? 'Hold On' : 'Hold Off';
    if (releaseAllBtn) releaseAllBtn.disabled = heldNodes.length === 0;

    if (!chordMode) {
      info.textContent = 'Click any note to play it';
      info.classList.remove('has-notes');
      playBtn.disabled = true;
      clearBtn.disabled = true;
      saveBtn.disabled = true;
      updateInspector();
      return;
    }

    if (count === 0) {
      info.textContent = 'Select notes to build a chord';
      info.classList.remove('has-notes');
    } else {
      const analysis = analyzeChord();
      info.innerHTML = `<span class="chord-name">${analysis.chordName}</span><span class="intervals">${analysis.selectedIntervals}</span>`;
      info.classList.add('has-notes');
    }
    playBtn.disabled = count === 0;
    clearBtn.disabled = count === 0;
    if (exportTabBtn) exportTabBtn.disabled = count === 0;
    saveBtn.disabled = count === 0;
    updateInspector();
  }

  function clearChord() {
    chordNotes.forEach(({ chip }) => { if (chip) chip.classList.remove('selected'); });
    chordNotes.clear();
    chordRootOverride = null;
    releaseHeld();
    updateChordUI();
  }

  function playChord() {
    if (chordNotes.size === 0) return;
    if (holdEnabled) releaseHeld();
    const sorted = [...chordNotes.entries()].sort((a,b) => a[0]-b[0]);
    sorted.forEach(([strIdx, { midi, chip }], i) => {
      pluckNote(midi, i * 18, holdEnabled);
      setTimeout(() => flashChip(chip), i * 18);
    });
  }

  function handleChipClick(strIdx, midi, chip) {
    if (chordMode) {
      if (chordNotes.has(strIdx) && chordNotes.get(strIdx).midi === midi) {
        chip.classList.remove('selected');
        chordNotes.delete(strIdx);
      } else {
        if (chordNotes.has(strIdx)) chordNotes.get(strIdx).chip.classList.remove('selected');
        chordNotes.set(strIdx, { midi, chip });
        chip.classList.add('selected');
        pluckNote(midi);
        flashChip(chip);
      }
      validateRootOverride();
      updateChordUI();
    } else {
      if (holdEnabled) releaseHeld();
      pluckNote(midi);
      flashChip(chip);
    }
  }

  function scaleContains(midi) {
    if (!scaleEnabled) return { active:false, root:false, tone:false };
    const rel = pc(midi - scaleRoot);
    const tone = SCALE_TYPES[scaleTypeIndex].intervals.includes(rel);
    return { active:true, root: pc(midi) === scaleRoot, tone };
  }

  function render() {
    buildPresetButtons();
    buildControls();
    buildScaleControls();
    buildFretboard();
    updateReadout();
    updateChordUI();
    renderMemoryLane();
  }

  function buildPresetButtons() {
    const row = document.getElementById('presetRow');
    row.innerHTML = '';
    const active = currentPresetName();
    PRESETS.forEach(preset => {
      const btn = document.createElement('button');
      btn.className = 'preset-btn' + (preset.label === active ? ' active' : '');
      btn.textContent = preset.label;
      btn.addEventListener('click', () => applyPreset(preset));
      row.appendChild(btn);
    });
  }

  function buildControls() {
    const container = document.getElementById('stringControls');
    container.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const { current, detuned } = stringOpenLabel(i);
      const div = document.createElement('div');
      div.className = 'string-ctrl' + (detuned ? ' detuned' : '');

      const label = document.createElement('div');
      label.className = 'ctrl-string-label';
      label.textContent = STANDARD[i].name;

      const note = document.createElement('div');
      note.className = 'ctrl-note' + (detuned ? ' detuned' : '');
      note.textContent = current;

      const semitoneControls = document.createElement('div');
      semitoneControls.className = 'ctrl-semitones';

      const down = document.createElement('button');
      down.className = 'ctrl-btn';
      down.textContent = '−';
      down.disabled = detune[i] <= MIN_DETUNE;
      down.addEventListener('click', () => changeDetune(i, -1));

      const value = document.createElement('div');
      value.className = 'ctrl-val' + (detuned ? ' detuned' : '');
      value.textContent = detune[i] > 0 ? `+${detune[i]}` : `${detune[i]}`;

      const up = document.createElement('button');
      up.className = 'ctrl-btn';
      up.textContent = '+';
      up.disabled = detune[i] >= MAX_DETUNE;
      up.addEventListener('click', () => changeDetune(i, 1));

      semitoneControls.append(down, value, up);
      div.append(label, note, semitoneControls);
      container.appendChild(div);
    }
  }

  function buildScaleControls() {
    const rootSelect = document.getElementById('scaleRoot');
    const typeSelect = document.getElementById('scaleType');
    if (rootSelect.children.length === 0) {
      NOTES_SHARP.forEach((n, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = n;
        rootSelect.appendChild(opt);
      });
      let scaleIndex = 0;
      SCALE_GROUPS.forEach(group => {
        const optgroup = document.createElement('optgroup');
        optgroup.label = group.label;
        group.scales.forEach(scale => {
          const opt = document.createElement('option');
          opt.value = scaleIndex;
          opt.textContent = scale.label;
          optgroup.appendChild(opt);
          scaleIndex += 1;
        });
        typeSelect.appendChild(optgroup);
      });
    }
    rootSelect.value = scaleRoot;
    typeSelect.value = scaleTypeIndex;
  }

  function buildFretboard() {
    const board = document.getElementById('fretboard');
    board.innerHTML = '';

    appendCell(board, 'fret-num-cell', '');
    appendCell(board, 'fret-num-cell', 'open');
    for (let f = 1; f <= FRETS; f++) appendCell(board, 'fret-num-cell' + (MARKERS[f] ? ' marker' : ''), f);

    appendCell(board, '', '');
    appendCell(board, 'marker-cell', '');
    for (let f = 1; f <= FRETS; f++) {
      const cell = appendCell(board, 'marker-cell', '');
      if (MARKERS[f]) {
        const dot = document.createElement('div');
        dot.className = 'dot' + (MARKERS[f] === 'double' ? ' double' : '');
        cell.appendChild(dot);
      }
    }

    for (let si = 5; si >= 0; si--) {
      const openMidiVal = openMidi(si);
      const openNote = noteName(openMidiVal);
      const detuned = detune[si] !== 0;
      const thickness = THICKNESSES[si];

      const lblCell = appendCell(board, 'string-label-cell', '');
      const lbl = document.createElement('span');
      lbl.className = detuned ? 'detuned' : '';
      lbl.textContent = openNote;
      lblCell.appendChild(lbl);

      const nutCell = appendCell(board, 'nut-cell', '');
      nutCell.style.setProperty('--string-thickness', thickness);

      const stringLine = document.createElement('div');
      stringLine.className = 'nut-string-line';
      const nutBar = document.createElement('div');
      nutBar.className = 'nut-bar';
      const openChip = document.createElement('div');
      const openSelected = chordNotes.has(si) && chordNotes.get(si).midi === openMidiVal;
      openChip.className = chipClass(openMidiVal, openMidiVal, openSelected);
      if (openSelected) chordNotes.get(si).chip = openChip;
      openChip.textContent = openNote;
      openChip.title = selectedNoteTitle(openNote, openMidiVal);
      openChip.addEventListener('click', () => handleChipClick(si, openMidiVal, openChip));
      nutCell.append(stringLine, nutBar, openChip);

      for (let f = 1; f <= FRETS; f++) {
        const midi = fretMidi(si, f);
        const note = noteName(midi);
        const isSelected = chordNotes.has(si) && chordNotes.get(si).midi === midi;
        const cell = appendCell(board, 'fret-cell', '');
        cell.style.setProperty('--string-thickness', thickness);

        const chip = document.createElement('div');
        chip.className = chipClass(midi, openMidiVal, isSelected);
        if (isSelected) chordNotes.get(si).chip = chip;
        chip.textContent = note;
        chip.title = selectedNoteTitle(note, midi);
        chip.addEventListener('click', () => handleChipClick(si, midi, chip));
        cell.appendChild(chip);
      }
    }

    appendCell(board, '', '');
    appendCell(board, 'fret-label-cell', '');
    for (let f = 1; f <= FRETS; f++) appendCell(board, 'fret-label-cell', f);
  }

  function chipClass(midi, openMidiVal, isSelected) {
    const note = noteName(midi);
    const isAccidental = ACCIDENTALS.has(note);
    const isOpenStringRepeat = samePitchClass(midi, openMidiVal);
    const scale = scaleContains(midi);
    let cls = 'note-chip';
    if (scale.active) {
      if (scale.root) cls += ' scale-root';
      else if (scale.tone) cls += ' scale-tone';
      else cls += ' out-of-scale';
    } else {
      cls += isOpenStringRepeat ? ' open-repeat' : isAccidental ? ' accidental' : '';
    }
    if (!scale.active && isOpenStringRepeat) cls += ' open-repeat';
    if (isSelected) {
      cls += ' selected';
      const analysis = analyzeChord();
      if (analysis) {
        const interval = intervalFrom(analysis.root, midi);
        cls += ' ' + intervalColorClass(interval);
        if (interval === 0) cls += ' interpreted-root';
      }
    }
    return cls;
  }

  function scaleIntervalLabel(midi) {
    const rel = intervalFrom(scaleRoot, midi);
    return INTERVAL_LABELS[rel] || '';
  }

  function selectedNoteTitle(note, midi) {
    const parts = [note];
    const analysis = analyzeChord();
    if (analysis && chordToneSet(analysis.midis).includes(pc(midi))) {
      parts.push(INTERVAL_LABELS[intervalFrom(analysis.root, midi)] + ' of ' + noteName(analysis.root));
    }
    if (scaleEnabled) parts.push(scaleIntervalLabel(midi) + ' in selected scale');
    return parts.join(' // ');
  }

  function appendCell(parent, className, textContent) {
    const cell = document.createElement('div');
    if (className) cell.className = className;
    if (textContent !== '') cell.textContent = textContent;
    parent.appendChild(cell);
    return cell;
  }


  function intervalColorClass(interval) {
    if (interval === 0) return 'int-root';
    if (interval === 3 || interval === 4) return 'int-third';
    if (interval === 7) return 'int-fifth';
    if (interval === 10 || interval === 11) return 'int-seventh';
    if (interval === 1 || interval === 6 || interval === 8) return 'int-altered';
    return 'int-tension';
  }

  function mudWarnings(analysis) {
    if (!analysis) return [];
    const warnings = [];
    const low = analysis.midis.filter(m => m < 52);
    for (let i = 0; i < low.length; i++) {
      for (let j = i + 1; j < low.length; j++) {
        const d = Math.abs(low[j] - low[i]);
        if (d <= 2) warnings.push('Low cluster: notes within a whole step below E3 may blur in dense mixes.');
      }
    }
    if (low.length >= 4) warnings.push('Dense low register: four or more chord tones below E3. Consider thinning or spreading.');
    return [...new Set(warnings)];
  }

  function compatibleScales(analysis) {
    if (!analysis) return [];
    const results = [];
    for (let root = 0; root < 12; root++) {
      SCALE_TYPES.forEach(scale => {
        const scalePcs = scale.intervals.map(i => pc(root + i));
        const contains = analysis.pcs.every(p => scalePcs.includes(p));
        if (!contains) return;
        let score = 0;
        if (root === analysis.root) score += 8;
        if (scale.label.includes('Lydian') && analysis.intervals.includes(6)) score += 5;
        if (scale.label.includes('Altered') && analysis.quality.includes('7') && (analysis.intervals.includes(1) || analysis.intervals.includes(3) || analysis.intervals.includes(6) || analysis.intervals.includes(8))) score += 5;
        if (scale.group.includes('Major') && (analysis.quality.includes('maj') || analysis.quality === '')) score += 2;
        if (scale.group.includes('Melodic') && (analysis.quality.includes('7') || analysis.intervals.includes(6) || analysis.intervals.includes(8))) score += 3;
        if (scale.group.includes('Harmonic') && (scale.label.includes('Phrygian Dominant') || analysis.quality.includes('dim'))) score += 2;
        const missing = scale.intervals.filter(i => !analysis.intervals.includes(i));
        results.push({ root, scale, score, missing });
      });
    }
    return results.sort((a,b)=>b.score-a.score).slice(0,6);
  }

  function availableTensions(analysis) {
    if (!analysis) return { stable:[], color:[], avoid:[] };
    const ints = analysis.intervals;
    const has = x => ints.includes(x);
    const stable = [];
    const color = [];
    const avoid = [];
    if (!has(1)) stable.push('9'); else color.push('♭9');
    if (has(4) && has(11)) { color.push('♯11'); avoid.push('natural 11 over maj3 unless intentionally suspended'); }
    else if (has(3)) stable.push('11');
    else if (has(4)) color.push('♯11');
    if (has(10) && has(4)) { stable.push('13'); color.push('♭13', '♯9'); }
    else if (has(11) || has(3) || has(4)) stable.push('13');
    if (analysis.quality.includes('7') && !analysis.quality.includes('maj7')) color.push('♭9', '♯9', '♯11', '♭13');
    return { stable:[...new Set(stable)], color:[...new Set(color)], avoid:[...new Set(avoid)] };
  }

  function modalSuggestions(analysis) {
    if (!analysis) return [];
    const r = noteName(analysis.root);
    const mediants = [pc(analysis.root + 3), pc(analysis.root + 4), pc(analysis.root + 8), pc(analysis.root + 9)].map(noteName);
    return [
      { title: `${r} parallel minor / major`, sub: 'Borrow color by keeping the root but changing modal brightness.' },
      { title: `${r} Lydian ↔ ${r} Ionian`, sub: 'Useful for floating #11 color versus grounded major stability.' },
      { title: `Chromatic mediants: ${mediants.join(', ')}`, sub: 'Strong cinematic/prog pivots with common-tone potential.' },
      { title: `Dominant reinterpretation`, sub: `Treat ${r} as V, ♭II, or tritone-related color depending on the bass target.` },
    ];
  }

  function voiceLeadingFromPrevious(analysis) {
    if (!analysis || progression.length === 0) return null;
    const prev = progression[progression.length - 1];
    const prevMidis = prev.midis.slice().sort((a,b)=>a-b);
    const currMidis = analysis.midis.slice().sort((a,b)=>a-b);
    const common = [...new Set(prevMidis.map(pc).filter(p => currMidis.map(pc).includes(p)))].map(noteName);
    const moves = prevMidis.map(pm => {
      let best = currMidis[0], bestD = 999;
      currMidis.forEach(cm => {
        const d = cm - pm;
        if (Math.abs(d) < Math.abs(bestD)) { bestD = d; best = cm; }
      });
      return `${noteName(pm)} → ${noteName(best)} (${bestD > 0 ? '+' : ''}${bestD})`;
    }).slice(0,6);
    return { previous: prev.chordName, common, moves };
  }



  function parsePitchCollection(text) {
    const NOTE_TO_PC = {
      c:0, 'c#':1, db:1, d:2, 'd#':3, eb:3, e:4, fb:4, 'e#':5, f:5, 'f#':6, gb:6, g:7, 'g#':8, ab:8, a:9, 'a#':10, bb:10, b:11, cb:11, 'b#':0
    };
    const cleaned = text.replace(/[♯]/g, '#').replace(/[♭]/g, 'b');
    const tokens = cleaned.split(/[\s,;|]+/).map(t => t.trim()).filter(Boolean);
    const pcs = [];
    const labels = [];
    tokens.forEach(token => {
      const m = token.match(/^([A-Ga-g])([#b]?)(-?\d+)?$/);
      if (!m) return;
      const key = (m[1] + (m[2] || '')).toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NOTE_TO_PC, key)) {
        const val = NOTE_TO_PC[key];
        if (!pcs.includes(val)) pcs.push(val);
        labels.push(noteName(val));
      }
    });
    return { pcs, labels };
  }

  function positionsForPcOnString(strIdx, targetPcs) {
    const positions = [{ fret:-1, midi:null, pc:null }];
    for (let fret = 0; fret <= FRETS; fret++) {
      const midi = fretMidi(strIdx, fret);
      if (targetPcs.includes(pc(midi))) positions.push({ fret, midi, pc:pc(midi) });
    }
    return positions;
  }

  function findGuitarVoicings(targetPcs) {
    if (targetPcs.length === 0) return [];
    const perString = STANDARD.map((_, si) => positionsForPcOnString(si, targetPcs));
    const results = [];
    const current = [];

    function rec(si) {
      if (si === 6) {
        const sounding = current.filter(p => p.fret >= 0);
        if (sounding.length < Math.min(3, targetPcs.length) || sounding.length > 6) return;
        const covered = [...new Set(sounding.map(p => p.pc))];
        if (!targetPcs.every(p => covered.includes(p))) return;
        const fretted = sounding.filter(p => p.fret > 0).map(p => p.fret);
        const minFret = fretted.length ? Math.min(...fretted) : 0;
        const maxFret = fretted.length ? Math.max(...fretted) : 0;
        const span = fretted.length ? maxFret - minFret : 0;
        if (span > 4) return;

        const mutedInside = current.some((p, idx) => p.fret < 0 && idx > 0 && idx < 5 && current.slice(idx+1).some(q => q.fret >= 0));
        const openCount = sounding.filter(p => p.fret === 0).length;
        const duplicateCount = sounding.length - covered.length;
        const avgFret = fretted.length ? fretted.reduce((a,b)=>a+b,0) / fretted.length : 0;
        let score = 100;
        score -= span * 9;
        score -= avgFret * 1.5;
        score += openCount * 3;
        score -= duplicateCount * 2;
        if (mutedInside) score -= 9;
        if (sounding.length >= 4) score += 4;

        const frets = current.map(p => p.fret);
        const tab = frets.map(f => f < 0 ? 'x' : f === 0 ? '0' : String(f)).join(' ');
        const midis = current.map(p => p.midi);
        const notes = sounding.map(p => noteName(p.midi)).join(' ');
        results.push({ frets, tab, midis, sounding, minFret, maxFret, span, score, notes });
        return;
      }
      perString[si].forEach(pos => { current[si] = pos; rec(si + 1); });
    }

    rec(0);
    const seen = new Set();
    return results
      .sort((a,b) => b.score - a.score)
      .filter(v => { const key = v.tab; if (seen.has(key)) return false; seen.add(key); return true; })
      .slice(0, 10);
  }

  function currentChordPitchText() {
    const analysis = analyzeChord();
    if (!analysis) return '';
    return analysis.pcs.map(noteName).join(' ');
  }

  function renderGuitarTool(analysis) {
    const initial = guitarInput || currentChordPitchText();
    const resultHtml = guitarResults.length
      ? guitarResults.map((v, i) => `
        <div class="voicing-card">
          <div class="voicing-top">
            <div class="voicing-name">Voicing ${i + 1}</div>
            <button class="guitar-mini-btn load-voicing" data-index="${i}">Load</button>
          </div>
          <div class="voicing-tab">${v.tab}</div>
          <div class="voicing-meta">E A D G B e · span ${v.span} fret${v.span===1?'':'s'} · notes ${v.notes}</div>
        </div>`).join('')
      : renderInspectorCard('Voicing finder', 'Enter notes, then find playable shapes.', 'Use note names like C E G B F# or Db F Ab C. Octaves are optional and ignored for now.');
    return `
      <div class="guitar-tool">
        <div class="guitar-input-row">
          <input class="guitar-input" id="guitarPitchInput" value="${escapeHtml(initial)}" placeholder="C E G B F#">
        </div>
        <div class="guitar-input-row">
          <button class="guitar-mini-btn" id="useCurrentChordBtn">Use current</button>
          <button class="guitar-mini-btn" id="findVoicingsBtn">Find voicings</button>
        </div>
        ${resultHtml}
      </div>`;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[ch]));
  }

  function wireGuitarTool() {
    const input = document.getElementById('guitarPitchInput');
    const findBtn = document.getElementById('findVoicingsBtn');
    const useBtn = document.getElementById('useCurrentChordBtn');
    if (input) {
      input.addEventListener('input', () => { guitarInput = input.value; });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runVoicingSearch(); } });
    }
    if (findBtn) findBtn.addEventListener('click', runVoicingSearch);
    if (useBtn) useBtn.addEventListener('click', () => { guitarInput = currentChordPitchText(); guitarResults = []; updateInspector(); });
    document.querySelectorAll('.load-voicing').forEach(btn => btn.addEventListener('click', () => loadVoicing(parseInt(btn.dataset.index, 10))));
  }

  function runVoicingSearch() {
    const input = document.getElementById('guitarPitchInput');
    guitarInput = input ? input.value : guitarInput;
    const parsed = parsePitchCollection(guitarInput);
    guitarResults = findGuitarVoicings(parsed.pcs);
    updateInspector();
  }

  function loadVoicing(index) {
    const voicing = guitarResults[index];
    if (!voicing) return;
    releaseHeld();
    chordMode = true;
    const chordModeCheck = document.getElementById('chordModeCheck');
    if (chordModeCheck) chordModeCheck.checked = true;
    chordNotes.clear();
    chordRootOverride = null;
    focusedMemoryIndex = null;
    voicing.midis.forEach((midi, si) => {
      if (midi !== null) chordNotes.set(si, { midi, chip:null });
    });
    validateRootOverride();
    activeInspectorTab = 'chord';
    render();
    updateChordUI();
    playChord();
  }



  function renderRootInterpretationControl(analysis) {
    const pcs = analysis.pcs.slice().sort((a,b)=>a-b);
    const options = ['<option value="auto">Auto-detect root</option>']
      .concat(pcs.map(p => `<option value="${p}" ${chordRootOverride===p?'selected':''}>${noteName(p)} as root</option>`))
      .join('');
    const sub = chordRootOverride === null
      ? 'Change this when your selected voicing is an inversion, slash chord, or upper-structure shape. It re-labels the harmony without moving any notes.'
      : `Interpreting the selected notes as ${noteName(chordRootOverride)}-rooted.`;
    return `<div class="detail-card"><div class="detail-kicker">Root interpretation</div><select class="select-input root-select" id="rootInterpretSelect">${options}</select><div class="detail-sub">${sub}</div></div>`;
  }

  function renderScaleWorlds(analysis) {
    const fits = compatibleScales(analysis);
    if (!fits.length) return renderInspectorCard('Compatible harmonic worlds', 'No strong fit', 'Try a broader chromatic or custom collection.');
    const rows = fits.map(f => `<div class="scale-world-row"><span>${noteName(f.root)} ${f.scale.label}</span><small>${f.scale.group}${f.missing.length ? ` · colors: ${f.missing.map(i=>INTERVAL_LABELS[i]).join(' ')}` : ''}</small></div>`).join('');
    return `<div class="detail-card"><div class="detail-kicker">Compatible harmonic worlds</div><div class="scale-world-list">${rows}</div></div>`;
  }

  function renderInspectorCard(kicker, main, sub='') {
    return `<div class="detail-card"><div class="detail-kicker">${kicker}</div><div class="detail-main">${main}</div>${sub ? `<div class="detail-sub">${sub}</div>` : ''}</div>`;
  }

  function updateInspector() {
    const el = document.getElementById('inspector');
    const analysis = analyzeChord();
    if (!el) return;
    if (!analysis) {
      el.innerHTML = `<div class="inspector-empty">Select a chord to inspect intervals, related harmonic worlds, available tensions, motion, and register density.</div>`;
      return;
    }
    const warnings = mudWarnings(analysis);
    const tabs = ['chord','scales','tensions','motion','guitar'];
    const tabHtml = tabs.map(t => `<button class="tab-btn ${activeInspectorTab===t?'active':''}" data-tab="${t}">${t}</button>`).join('');
    let content = '';
    if (activeInspectorTab === 'chord') {
      content += renderRootInterpretationControl(analysis);
      content += renderInspectorCard('Intervals', `<strong>${analysis.selectedIntervals}</strong>`, 'Selected-note functions relative to the interpreted root.');
      content += renderInspectorCard('Color map', 'Selected notes stay green. The small underline shows function: root amber · 3rds blue · 5ths neutral · 7ths green · tensions violet · altered tones red.');
      if (warnings.length) content += renderInspectorCard('Register note', warnings.join('<br>'));
    }
    if (activeInspectorTab === 'scales') {
      content = renderScaleWorlds(analysis);
    }
    if (activeInspectorTab === 'tensions') {
      const t = availableTensions(analysis);
      content += renderInspectorCard('Stable', t.stable.join(' · ') || 'Context-dependent');
      content += renderInspectorCard('Color / altered', t.color.join(' · ') || 'None obvious');
      content += renderInspectorCard('Avoid / handle carefully', t.avoid.join('<br>') || 'No strong avoid tones flagged');
    }
    if (activeInspectorTab === 'motion') {
      const vl = voiceLeadingFromPrevious(analysis);
      content += modalSuggestions(analysis).map(s => renderInspectorCard('Adjacency', s.title, s.sub)).join('');
      if (vl) content += renderInspectorCard(`From ${vl.previous}`, `Common: ${vl.common.join(' · ') || 'none'}`, vl.moves.join('<br>'));
      else content += renderInspectorCard('Voice leading', 'Save one chord, then select the next chord to see common tones and nearest motion.');
    }
    if (activeInspectorTab === 'guitar') {
      content += renderGuitarTool(analysis);
    }
    el.innerHTML = `<div class="inspector-title"><div class="inspector-chord">${analysis.chordName}</div>${warnings.length ? `<div class="inspector-badge" title="${warnings.join(' ')}">density</div>` : ''}</div><div class="inspector-tabs">${tabHtml}</div><div class="detail-list">${content}</div>`;
    el.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => { activeInspectorTab = btn.dataset.tab; updateInspector(); }));
    const rootSelect = document.getElementById('rootInterpretSelect');
    if (rootSelect) rootSelect.addEventListener('change', e => setChordRootOverride(e.target.value));
    if (activeInspectorTab === 'guitar') wireGuitarTool();
  }

  function saveCurrentChord() {
    const analysis = analyzeChord();
    if (!analysis) return;
    const positions = [...chordNotes.entries()].map(([strIdx, v]) => ({
      strIdx,
      fret: v.midi - openMidi(strIdx),
      midi: v.midi
    }));
    progression.push({ ...analysis, positions, detuneSnapshot:[...detune], rootOverride: chordRootOverride, id: Date.now() });
    focusedMemoryIndex = progression.length - 1;
    renderMemoryLane();
    updateInspector();
  }

  function recallMemoryChord(index) {
    const saved = progression[index];
    if (!saved) return;
    releaseHeld();
    focusedMemoryIndex = index;
    chordMode = true;
    document.getElementById('chordModeCheck').checked = true;
    if (saved.detuneSnapshot) detune = [...saved.detuneSnapshot];
    chordNotes.clear();
    saved.positions.forEach(pos => {
      const midi = openMidi(pos.strIdx) + pos.fret;
      chordNotes.set(pos.strIdx, { midi, chip:null });
    });
    chordRootOverride = saved.rootOverride ?? null;
    activeInspectorTab = 'chord';
    render();
    playChord();
  }

  function deleteMemoryChord(index) {
    progression.splice(index, 1);
    if (focusedMemoryIndex === index) focusedMemoryIndex = null;
    else if (focusedMemoryIndex !== null && focusedMemoryIndex > index) focusedMemoryIndex--;
    renderMemoryLane();
    updateInspector();
  }

  function currentPositions() {
    return [...chordNotes.entries()].map(([strIdx, v]) => ({
      strIdx,
      fret: v.midi - openMidi(strIdx),
      midi: v.midi
    }));
  }

  function tabBlockFromPositions(title, positions, tuningSnapshot=null) {
    const posByString = new Map((positions || []).map(p => [p.strIdx, p.fret]));
    const names = ['E','A','D','G','B','e'];
    const lineFor = (si) => {
      const val = posByString.has(si) ? String(posByString.get(si)) : 'x';
      const pad = val.length === 1 ? `-${val}--` : `-${val}-`;
      return `${names[si]}|-${pad}`;
    };
    const lines = [];
    if (title) lines.push(title);
    if (tuningSnapshot && !tuningSnapshot.every(v => v === 0)) {
      const tuning = tuningSnapshot.map((off, i) => noteName(STANDARD[i].midi + off)).join(' ');
      lines.push(`Tuning: ${tuning}`);
    }
    for (let si = 5; si >= 0; si--) lines.push(lineFor(si));
    return lines.join('\n');
  }

  function currentTabText() {
    const analysis = analyzeChord();
    if (!analysis) return '';
    return tabBlockFromPositions(analysis.chordName, currentPositions(), detune);
  }

  function progressionTabText() {
    return progression.map((ch, i) => tabBlockFromPositions(`${i+1}. ${ch.chordName}`, ch.positions || [], ch.detuneSnapshot || null)).join('\n\n');
  }

  function showExportText(text, id='progressionExport') {
    const lane = document.getElementById('memoryLane');
    if (!lane || !text) return;
    const existing = document.getElementById(id);
    if (existing) existing.remove();
    const ta = document.createElement('textarea');
    ta.id = id;
    ta.className = 'export-output';
    ta.value = text;
    ta.readOnly = false;
    lane.appendChild(ta);
    ta.focus();
    ta.select();
    try { navigator.clipboard && navigator.clipboard.writeText(text); } catch(e) {}
  }

  function exportCurrentTab() {
    showExportText(currentTabText(), 'currentTabExport');
  }

  function exportProgressionTabs() {
    showExportText(progressionTabText(), 'progressionTabExport');
  }

  function progressionExportText() {
    return progression.map((ch, i) => {
      const rootNote = ch.rootOverride !== null && ch.rootOverride !== undefined ? ` [root: ${noteName(ch.rootOverride)}]` : '';
      const pos = ch.positions ? ch.positions
        .slice()
        .sort((a,b)=>a.strIdx-b.strIdx)
        .map(p => `${STANDARD[p.strIdx].name}:${p.fret}`)
        .join(' ') : '';
      return `${i+1}. ${ch.chordName}${rootNote}${pos ? ` // ${pos}` : ''}`;
    }).join('\n');
  }

  function exportProgression() {
    showExportText(progressionExportText(), 'progressionExport');
  }

  function renderMemoryLane() {
    const lane = document.getElementById('memoryLane');
    if (!lane) return;
    let html = `<div class="memory-title">Progression</div>`;
    if (progression.length === 0) {
      html += `<div class="memory-empty">Save chords here as a harmonic scratchpad.</div>`;
    } else {
      html += progression.map((ch, i) => `
        <span class="memory-chip-wrap">
          <button class="memory-chip ${focusedMemoryIndex===i?'active':''}" data-index="${i}" title="Recall saved voicing">${i+1}. ${ch.chordName}</button>
          <button class="memory-delete" data-delete-index="${i}" title="Delete saved chord">×</button>
        </span>`).join('');
      html += `<span class="memory-actions"><button class="clear-chord-btn" id="exportMemoryBtn">Export</button><button class="clear-chord-btn" id="exportTabsBtn">Export Tabs</button><button class="clear-chord-btn" id="clearMemoryBtn">Clear Lane</button></span>`;
    }
    lane.innerHTML = html;
    lane.querySelectorAll('.memory-chip').forEach(btn => btn.addEventListener('click', () => recallMemoryChord(parseInt(btn.dataset.index,10))));
    lane.querySelectorAll('.memory-delete').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteMemoryChord(parseInt(btn.dataset.deleteIndex,10));
    }));
    const clearBtn = document.getElementById('clearMemoryBtn');
    if (clearBtn) clearBtn.addEventListener('click', () => { progression = []; focusedMemoryIndex = null; renderMemoryLane(); updateInspector(); });
    const exportBtn = document.getElementById('exportMemoryBtn');
    if (exportBtn) exportBtn.addEventListener('click', exportProgression);
    const exportTabsBtn = document.getElementById('exportTabsBtn');
    if (exportTabsBtn) exportTabsBtn.addEventListener('click', exportProgressionTabs);
  }

  function updateReadout() {
    document.getElementById('tuningReadout').textContent = `${currentPresetName()} // ${tuningReadout()}`;
    const leg = document.getElementById('legend-acc');
    if (leg) leg.textContent = accidental === 'flat' ? 'B♭' : 'A♯';
    document.getElementById('btn-sharp').classList.toggle('active', accidental === 'sharp');
    document.getElementById('btn-flat').classList.toggle('active', accidental === 'flat');
    const scaleToggle = document.getElementById('scaleToggle');
    scaleToggle.classList.toggle('active', scaleEnabled);
    scaleToggle.textContent = scaleEnabled ? 'Scale On' : 'Scale Off';
    document.getElementById('scaleReadout').textContent = scaleEnabled ? `${noteName(scaleRoot)} ${SCALE_TYPES[scaleTypeIndex].label}` : '';
  }

  function setAccidental(mode) { accidental = mode; render(); }

  function applyPreset(preset) {
    detune = [...preset.offsets];
    clearChord();
    render();
  }

  function changeDetune(strIdx, delta) {
    const newVal = detune[strIdx] + delta;
    if (newVal < MIN_DETUNE || newVal > MAX_DETUNE) return;
    detune[strIdx] = newVal;
    clearChord();
    render();
  }

  function resetAll() {
    detune = [...PRESETS[0].offsets];
    clearChord();
    render();
  }

  function toggleChordMode() {
    chordMode = !chordMode;
    document.getElementById('chordModeCheck').checked = chordMode;
    if (!chordMode) clearChord();
    updateChordUI();
  }

  function toggleHold() {
    holdEnabled = !holdEnabled;
    if (!holdEnabled) releaseHeld();
    updateChordUI();
  }

  document.getElementById('btn-sharp').addEventListener('click', () => setAccidental('sharp'));
  document.getElementById('btn-flat').addEventListener('click', () => setAccidental('flat'));

  document.getElementById('chordModeCheck').addEventListener('change', function() {
    chordMode = this.checked;
    if (!chordMode) clearChord();
    updateChordUI();
  });

  document.getElementById('playChordBtn').addEventListener('click', playChord);
  document.getElementById('clearChordBtn').addEventListener('click', clearChord);
  document.getElementById('exportCurrentTabBtn').addEventListener('click', exportCurrentTab);
  document.getElementById('holdBtn').addEventListener('click', toggleHold);
  document.getElementById('releaseAllBtn').addEventListener('click', releaseHeld);
  document.getElementById('saveChordBtn').addEventListener('click', saveCurrentChord);

  document.getElementById('scaleRoot').addEventListener('change', e => {
    scaleRoot = parseInt(e.target.value, 10);
    render();
  });
  document.getElementById('scaleType').addEventListener('change', e => {
    scaleTypeIndex = parseInt(e.target.value, 10);
    render();
  });
  document.getElementById('scaleToggle').addEventListener('click', () => {
    scaleEnabled = !scaleEnabled;
    render();
  });

  document.addEventListener('keydown', e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') { e.preventDefault(); playChord(); }
    if (e.key.toLowerCase() === 'c') toggleChordMode();
    if (e.key.toLowerCase() === 'h') toggleHold();
    if (e.key.toLowerCase() === 's') setAccidental('sharp');
    if (e.key.toLowerCase() === 'f') setAccidental('flat');
    if (e.key.toLowerCase() === 'm') saveCurrentChord();
    if (e.key.toLowerCase() === 'r') releaseHeld();
    if (e.key === 'Escape') clearChord();
  });

  render();
