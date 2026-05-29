import { createGuitarSynth } from './audio.js';
import {
  analyzeChord as analyzeChordModel,
  mudWarnings,
} from './chords.js';
import { ACCIDENTALS, INTERVAL_LABELS, chordToneSet, intervalFrom, noteName, pc, samePitchClass } from './music.js';
import { SCALE_GROUPS, SCALE_TYPES, scaleContains as scaleContainsModel, scaleIntervalLabel } from './scales.js';
import {
  currentPresetName,
  fretMidi,
  MAX_DETUNE,
  MIN_DETUNE,
  openMidi,
  PRESETS,
  STANDARD,
  stringOpenLabel,
} from './tunings.js';
import { findGuitarVoicings, parsePitchCollection } from './voicings.js';
import {
  escapeHtml,
  renderInspectorBody,
  renderInspectorEmpty,
  renderInspectorShell,
  renderInspectorTabs,
  renderVoicingResults as renderVoicingResultsView,
} from './inspector.js';

const MARKERS = { 3: 'single', 5: 'single', 7: 'single', 9: 'single', 12: 'double', 15: 'single', 17: 'single', 19: 'single', 21: 'single', 24: 'double' };
const THICKNESSES = ['3px', '2.5px', '2px', '1.5px', '1.2px', '1px'];
const AUDITION_DELAYS = { slow: 2200, medium: 1500, fast: 950 };

const synth = createGuitarSynth();

const state = {
  detune: [0, 0, 0, 0, 0, 0],
  frets: 12,
  accidental: 'sharp',
  chordMode: false,
  chordNotes: new Map(),
  scaleEnabled: false,
  scaleRoot: 0,
  scaleTypeIndex: 0,
  holdEnabled: false,
  progression: [],
  sketches: [],
  activeSketchId: null,
  sketchName: 'Untitled Sketch',
  auditionRate: 'medium',
  auditionIndex: null,
  auditionTimer: null,
  activeSideTab: 'inspector',
  activeInspectorTab: 'chord',
  focusedMemoryIndex: null,
  chordRootOverride: null,
  guitarInput: '',
  guitarResults: [],
  guitarMessage: '',
};

const els = {
  presetRow: document.getElementById('presetRow'),
  stringControls: document.getElementById('stringControls'),
  btnSharp: document.getElementById('btn-sharp'),
  btnFlat: document.getElementById('btn-flat'),
  resetAll: document.getElementById('resetAllBtn'),
  mainGuitarPitchInput: document.getElementById('mainGuitarPitchInput'),
  mainUseCurrentChord: document.getElementById('mainUseCurrentChordBtn'),
  mainFindVoicings: document.getElementById('mainFindVoicingsBtn'),
  mainClearVoicings: document.getElementById('mainClearVoicingsBtn'),
  mainVoicingResults: document.getElementById('mainVoicingResults'),
  scaleRoot: document.getElementById('scaleRoot'),
  scaleType: document.getElementById('scaleType'),
  scaleToggle: document.getElementById('scaleToggle'),
  scaleReadout: document.getElementById('scaleReadout'),
  chordBar: document.getElementById('chordBar'),
  chordModeCheck: document.getElementById('chordModeCheck'),
  chordInfo: document.getElementById('chordInfo'),
  playChord: document.getElementById('playChordBtn'),
  hold: document.getElementById('holdBtn'),
  releaseAll: document.getElementById('releaseAllBtn'),
  saveChord: document.getElementById('saveChordBtn'),
  clearChord: document.getElementById('clearChordBtn'),
  fretboard: document.getElementById('fretboard'),
  memoryLane: document.getElementById('memoryLane'),
  inspector: document.getElementById('inspector'),
  voicingPanel: document.getElementById('voicingPanel'),
  sideInspectorTab: document.getElementById('sideInspectorTab'),
  sideVoicingsTab: document.getElementById('sideVoicingsTab'),
  fretCountSelect: document.getElementById('fretCountSelect'),
};

function chordEntries() {
  return [...state.chordNotes.entries()].map(([strIdx, value]) => ({ strIdx, ...value }));
}

function selectedPitchClassCount() {
  return chordToneSet([...state.chordNotes.values()].map((value) => value.midi)).length;
}

function analyzeChord() {
  return analyzeChordModel(chordEntries(), {
    accidental: state.accidental,
    rootOverride: state.chordRootOverride,
  });
}

function releaseHeld() {
  synth.releaseHeld();
  updateChordUI();
}

function flashChip(chip) {
  if (!chip) return;
  chip.classList.add('playing');
  setTimeout(() => chip.classList.remove('playing'), 300);
}

function validateRootOverride() {
  if (state.chordRootOverride === null) return;
  const pcs = chordToneSet([...state.chordNotes.values()].map((v) => v.midi));
  if (!pcs.includes(state.chordRootOverride)) state.chordRootOverride = null;
}

function setChordRootOverride(value) {
  state.chordRootOverride = value === 'auto' ? null : parseInt(value, 10);
  validateRootOverride();
  render();
}

function clearChord({ rerender = false } = {}) {
  state.chordNotes.forEach(({ chip }) => {
    if (chip) chip.classList.remove('selected');
  });
  state.chordNotes.clear();
  state.chordRootOverride = null;
  synth.releaseHeld();
  if (rerender) render();
  else updateChordUI();
}

function playChord() {
  if (state.chordNotes.size === 0) return;
  if (state.holdEnabled) synth.releaseHeld();
  const sorted = [...state.chordNotes.entries()].sort((a, b) => a[0] - b[0]);
  sorted.forEach(([, { midi, chip }], i) => {
    synth.pluckNote(midi, { delayMs: i * 18, hold: state.holdEnabled });
    setTimeout(() => flashChip(chip), i * 18);
  });
  updateChordUI();
}

function cloneProgression(progression) {
  return progression.map((chord) => ({
    ...chord,
    positions: (chord.positions || []).map((position) => ({ ...position })),
    detuneSnapshot: chord.detuneSnapshot ? [...chord.detuneSnapshot] : null,
  }));
}

function sanitizeSketchName(name) {
  const trimmed = String(name || '').trim();
  return trimmed || 'Untitled Sketch';
}

function nextSketchName() {
  return `Sketch ${state.sketches.length + 1}`;
}

function handleChipClick(strIdx, midi, chip) {
  if (state.chordMode) {
    if (state.chordNotes.has(strIdx) && state.chordNotes.get(strIdx).midi === midi) {
      chip.classList.remove('selected');
      state.chordNotes.delete(strIdx);
    } else {
      if (state.chordNotes.has(strIdx)) state.chordNotes.get(strIdx).chip.classList.remove('selected');
      state.chordNotes.set(strIdx, { midi, chip });
      chip.classList.add('selected');
      synth.pluckNote(midi);
      flashChip(chip);
    }
    validateRootOverride();
    updateChordUI();
    return;
  }

  if (state.holdEnabled) synth.releaseHeld();
  synth.pluckNote(midi);
  flashChip(chip);
  updateChordUI();
}

function currentScale() {
  return {
    enabled: state.scaleEnabled,
    root: state.scaleRoot,
    typeIndex: state.scaleTypeIndex,
  };
}

function scaleContains(midi) {
  return scaleContainsModel(midi, currentScale());
}

function render() {
  buildPresetButtons();
  buildStringControls();
  updateScaleControls();
  buildFretboard();
  updateReadout();
  updateChordUI();
  updateMainVoicingTool();
  updateSidePanel();
  renderMemoryLane();
  saveState();
}

function buildPresetButtons() {
  els.presetRow.innerHTML = '';
  const active = currentPresetName(state.detune);
  PRESETS.forEach((preset) => {
    const btn = document.createElement('button');
    btn.className = `preset-btn${preset.label === active ? ' active' : ''}`;
    btn.type = 'button';
    btn.textContent = preset.label;
    btn.setAttribute('aria-pressed', String(preset.label === active));
    btn.addEventListener('click', () => applyPreset(preset));
    els.presetRow.appendChild(btn);
  });
}

function buildStringControls() {
  els.stringControls.innerHTML = '';
  for (let i = 0; i < 6; i += 1) {
    const { current, detuned } = stringOpenLabel(state.detune, i, state.accidental);
    const div = document.createElement('div');
    div.className = `string-ctrl${detuned ? ' detuned' : ''}`;

    const label = document.createElement('div');
    label.className = 'ctrl-string-label';
    label.textContent = STANDARD[i].name;

    const note = document.createElement('div');
    note.className = `ctrl-note${detuned ? ' detuned' : ''}`;
    note.textContent = current;

    const semitoneControls = document.createElement('div');
    semitoneControls.className = 'ctrl-semitones';

    const down = document.createElement('button');
    down.className = 'ctrl-btn';
    down.type = 'button';
    down.textContent = '−';
    down.disabled = state.detune[i] <= MIN_DETUNE;
    down.setAttribute('aria-label', `Tune ${STANDARD[i].name} down one semitone`);
    down.addEventListener('click', () => changeDetune(i, -1));

    const value = document.createElement('div');
    value.className = `ctrl-val${detuned ? ' detuned' : ''}`;
    value.textContent = state.detune[i] > 0 ? `+${state.detune[i]}` : `${state.detune[i]}`;

    const up = document.createElement('button');
    up.className = 'ctrl-btn';
    up.type = 'button';
    up.textContent = '+';
    up.disabled = state.detune[i] >= MAX_DETUNE;
    up.setAttribute('aria-label', `Tune ${STANDARD[i].name} up one semitone`);
    up.addEventListener('click', () => changeDetune(i, 1));

    semitoneControls.append(down, value, up);
    div.append(label, note, semitoneControls);
    els.stringControls.appendChild(div);
  }
}

function buildScaleTypeOptions() {
  if (els.scaleType.children.length !== 0) return;
  let scaleIndex = 0;
  SCALE_GROUPS.forEach((group) => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    group.scales.forEach((scale) => {
      const opt = document.createElement('option');
      opt.value = scaleIndex;
      opt.textContent = scale.label;
      optgroup.appendChild(opt);
      scaleIndex += 1;
    });
    els.scaleType.appendChild(optgroup);
  });
}

function buildScaleRootOptions() {
  els.scaleRoot.innerHTML = '';
  for (let i = 0; i < 12; i += 1) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = noteName(i, state.accidental);
    els.scaleRoot.appendChild(opt);
  }
}

function updateScaleControls() {
  buildScaleTypeOptions();
  buildScaleRootOptions();
  // re-assign after buildScaleRootOptions clears the list
  els.scaleRoot.value = state.scaleRoot;
  els.scaleType.value = state.scaleTypeIndex;
}

function buildFretboard() {
  els.fretboard.innerHTML = '';
  els.fretboard.style.setProperty('--fret-count', state.frets);
  const analysis = analyzeChord();

  appendCell(els.fretboard, 'fret-num-cell', '');
  appendCell(els.fretboard, 'fret-num-cell', 'open');
  for (let f = 1; f <= state.frets; f += 1) appendCell(els.fretboard, `fret-num-cell${MARKERS[f] ? ' marker' : ''}`, f);

  appendCell(els.fretboard, '', '');
  appendCell(els.fretboard, 'marker-cell', '');
  for (let f = 1; f <= state.frets; f += 1) {
    const cell = appendCell(els.fretboard, 'marker-cell', '');
    if (MARKERS[f]) {
      const dot = document.createElement('div');
      dot.className = `dot${MARKERS[f] === 'double' ? ' double' : ''}`;
      cell.appendChild(dot);
    }
  }

  for (let si = 5; si >= 0; si -= 1) {
    const openMidiVal = openMidi(state.detune, si);
    const openNote = noteName(openMidiVal, state.accidental);
    const detuned = state.detune[si] !== 0;
    const thickness = THICKNESSES[si];

    const lblCell = appendCell(els.fretboard, 'string-label-cell', '');
    const lbl = document.createElement('span');
    lbl.className = detuned ? 'detuned' : '';
    lbl.textContent = openNote;
    lblCell.appendChild(lbl);

    const nutCell = appendCell(els.fretboard, 'nut-cell', '');
    nutCell.style.setProperty('--string-thickness', thickness);

    const stringLine = document.createElement('div');
    stringLine.className = 'nut-string-line';
    const nutBar = document.createElement('div');
    nutBar.className = 'nut-bar';
    const openChip = createNoteChip(si, openMidiVal, openMidiVal, analysis);
    nutCell.append(stringLine, nutBar, openChip);

    for (let f = 1; f <= state.frets; f += 1) {
      const midi = fretMidi(state.detune, si, f);
      const cell = appendCell(els.fretboard, 'fret-cell', '');
      cell.style.setProperty('--string-thickness', thickness);
      cell.appendChild(createNoteChip(si, midi, openMidiVal, analysis));
    }
  }

  appendCell(els.fretboard, '', '');
  appendCell(els.fretboard, 'fret-label-cell', '');
  for (let f = 1; f <= state.frets; f += 1) appendCell(els.fretboard, 'fret-label-cell', f);
}

function createNoteChip(strIdx, midi, openMidiVal, analysis) {
  const note = noteName(midi, state.accidental);
  const isSelected = state.chordNotes.has(strIdx) && state.chordNotes.get(strIdx).midi === midi;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = chipClass(midi, openMidiVal, isSelected, analysis);
  chip.textContent = note;
  chip.title = selectedNoteTitle(note, midi, analysis);
  chip.setAttribute('aria-label', `${note} on string ${STANDARD[strIdx].name}${isSelected ? ', selected' : ''}`);
  chip.setAttribute('aria-pressed', String(isSelected));
  if (isSelected) state.chordNotes.get(strIdx).chip = chip;
  chip.addEventListener('click', () => handleChipClick(strIdx, midi, chip));
  return chip;
}

function chipClass(midi, openMidiVal, isSelected, analysis) {
  const note = noteName(midi, state.accidental);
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

  if (isSelected) {
    cls += ' selected';
    if (analysis) {
      const interval = intervalFrom(analysis.root, midi);
      cls += ` ${intervalColorClass(interval, analysis)}`;
      if (interval === 0) cls += ' interpreted-root';
    }
  }

  return cls;
}

function selectedNoteTitle(note, midi, analysis) {
  const parts = [note];
  if (analysis && chordToneSet(analysis.midis).includes(pc(midi))) {
    parts.push(`${INTERVAL_LABELS[intervalFrom(analysis.root, midi)]} of ${noteName(analysis.root, state.accidental)}`);
  }
  if (state.scaleEnabled) parts.push(`${scaleIntervalLabel(state.scaleRoot, midi)} in selected scale`);
  return parts.join(' // ');
}

function appendCell(parent, className, textContent) {
  const cell = document.createElement('div');
  if (className) cell.className = className;
  if (textContent !== '') cell.textContent = textContent;
  parent.appendChild(cell);
  return cell;
}

function intervalColorClass(interval, analysis) {
  if (interval === 0) return 'int-root';
  if (interval === 7) return 'int-fifth';
  if (interval === 10 || interval === 11) return 'int-seventh';
  if (interval === 3) return analysis && analysis.intervals.includes(3) ? 'int-third' : 'int-altered';
  if (interval === 4) return analysis && analysis.intervals.includes(4) ? 'int-third' : 'int-altered';
  if (interval === 1 || interval === 6 || interval === 8) return 'int-altered';
  return 'int-tension';
}

function updateInspector() {
  const analysis = analyzeChord();
  if (!analysis) {
    els.inspector.innerHTML = renderInspectorEmpty();
    return;
  }

  if (state.activeInspectorTab === 'guitar') state.activeInspectorTab = 'chord';
  const warnings = mudWarnings(analysis);
  const tabHtml = renderInspectorTabs(state.activeInspectorTab);
  const content = renderInspectorBody(analysis, {
    activeTab: state.activeInspectorTab,
    accidental: state.accidental,
    rootOverride: state.chordRootOverride,
    warnings,
    previous: state.progression[state.progression.length - 1] || null,
  });

  els.inspector.innerHTML = renderInspectorShell(analysis, { warnings, tabHtml, content });
  els.inspector.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeInspectorTab = btn.dataset.tab;
      updateInspector();
    });
  });
  const rootSelect = document.getElementById('rootInterpretSelect');
  if (rootSelect) rootSelect.addEventListener('change', (e) => setChordRootOverride(e.target.value));
}

function currentChordPitchText() {
  const analysis = analyzeChord();
  if (!analysis) return '';
  return analysis.pcs.map((pitch) => noteName(pitch, state.accidental)).join(' ');
}

function renderVoicingResults({ compact = false } = {}) {
  return renderVoicingResultsView(state, { compact });
}

function renderGuitarTool() {
  const initial = state.guitarInput || currentChordPitchText();
  const resultHtml = renderVoicingResults();
  return `
      <div class="guitar-tool">
        <div class="guitar-input-row">
          <input class="guitar-input" id="guitarPitchInput" value="${escapeHtml(initial)}" placeholder="C E G B F#" aria-label="Pitch collection">
        </div>
        <div class="guitar-input-row">
          <button class="guitar-mini-btn" type="button" id="useCurrentChordBtn">Use current</button>
          <button class="guitar-mini-btn" type="button" id="findVoicingsBtn">Find voicings</button>
        </div>
        ${resultHtml}
      </div>`;
}

function wireGuitarTool() {
  const input = document.getElementById('guitarPitchInput');
  const findBtn = document.getElementById('findVoicingsBtn');
  const useBtn = document.getElementById('useCurrentChordBtn');
  if (input) {
    input.addEventListener('input', () => {
      state.guitarInput = input.value;
      state.guitarResults = [];
      state.guitarMessage = '';
      syncGuitarInputFields();
      updateMainVoicingTool();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runVoicingSearch(input);
      }
    });
  }
  if (findBtn) findBtn.addEventListener('click', () => runVoicingSearch(input));
  if (useBtn) {
    useBtn.addEventListener('click', () => {
      state.guitarInput = currentChordPitchText();
      state.guitarResults = [];
      state.guitarMessage = '';
      syncGuitarInputFields();
      updateMainVoicingTool();
      updateInspector();
    });
  }
  wireVoicingLoadButtons(els.inspector);
}

function syncGuitarInputFields() {
  if (els.mainGuitarPitchInput && els.mainGuitarPitchInput.value !== state.guitarInput) {
    els.mainGuitarPitchInput.value = state.guitarInput;
  }
  const inspectorInput = document.getElementById('guitarPitchInput');
  if (inspectorInput && inspectorInput.value !== state.guitarInput) inspectorInput.value = state.guitarInput;
}

function updateMainVoicingTool() {
  syncGuitarInputFields();
  if (els.mainFindVoicings) els.mainFindVoicings.classList.toggle('ready', state.guitarInput.trim().length > 0);
  if (els.mainUseCurrentChord) els.mainUseCurrentChord.classList.toggle('ready', selectedPitchClassCount() >= 3);
  if (els.mainVoicingResults) {
    els.mainVoicingResults.innerHTML = renderVoicingResults({ compact: true });
    wireVoicingLoadButtons(els.mainVoicingResults);
  }
}

function updateSidePanel() {
  const showVoicings = state.activeSideTab === 'voicings';
  els.inspector.hidden = showVoicings;
  els.voicingPanel.hidden = !showVoicings;
  els.sideInspectorTab.classList.toggle('active', !showVoicings);
  els.sideVoicingsTab.classList.toggle('active', showVoicings);
  els.sideInspectorTab.setAttribute('aria-selected', String(!showVoicings));
  els.sideVoicingsTab.setAttribute('aria-selected', String(showVoicings));
}

function wireVoicingLoadButtons(root) {
  if (!root) return;
  root.querySelectorAll('.load-voicing').forEach((btn) => btn.addEventListener('click', () => loadVoicing(parseInt(btn.dataset.index, 10))));
}

function runVoicingSearch(input = null) {
  state.guitarInput = input ? input.value : state.guitarInput;
  const parsed = parsePitchCollection(state.guitarInput, state.accidental);
  state.guitarMessage = '';
  if (parsed.tokens.length > 0 && parsed.pcs.length === 0) {
    state.guitarResults = [];
    state.guitarMessage = "Couldn't parse any notes. Try C E G, F# A C#, or Bb D F.";
  } else {
    state.guitarResults = findGuitarVoicings(parsed.pcs, {
      detune: state.detune,
      accidental: state.accidental,
      fretCount: state.frets,
    });
  }
  updateMainVoicingTool();
  updateInspector();
}

function clearVoicingFinder() {
  state.guitarInput = '';
  state.guitarResults = [];
  state.guitarMessage = '';
  updateMainVoicingTool();
  updateInspector();
  if (els.mainGuitarPitchInput) els.mainGuitarPitchInput.focus();
}

function loadVoicing(index) {
  const voicing = state.guitarResults[index];
  if (!voicing) return;
  synth.releaseHeld();
  state.chordMode = true;
  els.chordModeCheck.checked = true;
  state.chordNotes.clear();
  state.chordRootOverride = null;
  state.focusedMemoryIndex = null;
  voicing.midis.forEach((midi, si) => {
    if (midi !== null) state.chordNotes.set(si, { midi, chip: null });
  });
  validateRootOverride();
  state.activeInspectorTab = 'chord';
  state.activeSideTab = 'inspector';
  render();
  playChord();
}

function saveCurrentChord() {
  const analysis = analyzeChord();
  if (!analysis) return;
  const positions = [...state.chordNotes.entries()].map(([strIdx, value]) => ({
    strIdx,
    fret: value.midi - openMidi(state.detune, strIdx),
    midi: value.midi,
  }));
  state.progression.push({ ...analysis, positions, detuneSnapshot: [...state.detune], rootOverride: state.chordRootOverride, id: Date.now() });
  state.focusedMemoryIndex = state.progression.length - 1;
  if (!state.activeSketchId && state.sketchName === 'Untitled Sketch') state.sketchName = nextSketchName();
  renderMemoryLane();
  updateInspector();
}

function loadMemoryChord(index) {
  const saved = state.progression[index];
  if (!saved) return false;
  synth.releaseHeld();
  state.focusedMemoryIndex = index;
  state.chordMode = true;
  els.chordModeCheck.checked = true;
  if (saved.detuneSnapshot) state.detune = [...saved.detuneSnapshot];
  state.chordNotes.clear();
  saved.positions.forEach((position) => {
    const midi = openMidi(state.detune, position.strIdx) + position.fret;
    state.chordNotes.set(position.strIdx, { midi, chip: null });
  });
  state.chordRootOverride = saved.rootOverride ?? null;
  state.activeInspectorTab = 'chord';
  state.activeSideTab = 'inspector';
  render();
  return true;
}

function recallMemoryChord(index) {
  stopAudition({ rerender: false, release: true });
  if (loadMemoryChord(index)) playChord();
}

function stopAudition({ rerender = true, release = true } = {}) {
  if (state.auditionTimer) clearTimeout(state.auditionTimer);
  state.auditionTimer = null;
  state.auditionIndex = null;
  if (release) synth.releaseHeld();
  if (rerender) {
    renderMemoryLane();
    updateChordUI();
  }
}

function playAuditionStep(index = 0) {
  if (index >= state.progression.length) {
    stopAudition({ release: false });
    return;
  }
  state.auditionIndex = index;
  if (loadMemoryChord(index)) playChord();
  state.auditionTimer = setTimeout(() => playAuditionStep(index + 1), AUDITION_DELAYS[state.auditionRate] || AUDITION_DELAYS.medium);
}

function startAudition() {
  if (state.progression.length === 0) return;
  stopAudition({ rerender: false, release: true });
  playAuditionStep(0);
}

function saveSketch() {
  const name = sanitizeSketchName(state.sketchName);
  let sketch = state.sketches.find((item) => item.id === state.activeSketchId);
  if (!sketch) {
    sketch = { id: Date.now(), name, progression: [], updatedAt: Date.now() };
    state.sketches.push(sketch);
    state.activeSketchId = sketch.id;
  }
  sketch.name = name;
  sketch.progression = cloneProgression(state.progression);
  sketch.updatedAt = Date.now();
  renderMemoryLane();
  saveState();
}

function loadSketch(id) {
  const sketch = state.sketches.find((item) => item.id === id);
  if (!sketch) return;
  stopAudition({ rerender: false, release: true });
  state.activeSketchId = sketch.id;
  state.sketchName = sketch.name;
  state.progression = cloneProgression(sketch.progression || []);
  state.focusedMemoryIndex = null;
  clearChord({ rerender: true });
}

function newSketch() {
  stopAudition({ rerender: false, release: true });
  state.activeSketchId = null;
  state.sketchName = nextSketchName();
  state.progression = [];
  state.focusedMemoryIndex = null;
  clearChord({ rerender: true });
}

function deleteActiveSketch() {
  if (state.activeSketchId === null) return;
  state.sketches = state.sketches.filter((item) => item.id !== state.activeSketchId);
  state.activeSketchId = null;
  renderMemoryLane();
  saveState();
}

function deleteMemoryChord(index) {
  if (state.auditionIndex !== null) stopAudition({ rerender: false, release: true });
  state.progression.splice(index, 1);
  if (state.focusedMemoryIndex === index) state.focusedMemoryIndex = null;
  else if (state.focusedMemoryIndex !== null && state.focusedMemoryIndex > index) state.focusedMemoryIndex -= 1;
  renderMemoryLane();
  updateInspector();
}

function currentPositions() {
  return [...state.chordNotes.entries()].map(([strIdx, value]) => ({
    strIdx,
    fret: value.midi - openMidi(state.detune, strIdx),
    midi: value.midi,
  }));
}

function tabBlockFromPositions(title, positions, tuningSnapshot = null) {
  const posByString = new Map((positions || []).map((position) => [position.strIdx, position.fret]));
  const names = ['E', 'A', 'D', 'G', 'B', 'e'];
  const lineFor = (si) => {
    const val = posByString.has(si) ? String(posByString.get(si)) : 'x';
    const pad = val.length === 1 ? `-${val}--` : `-${val}-`;
    return `${names[si]}|-${pad}`;
  };
  const lines = [];
  if (title) lines.push(title);
  if (tuningSnapshot && !tuningSnapshot.every((value) => value === 0)) {
    const tuning = tuningSnapshot.map((offset, i) => noteName(STANDARD[i].midi + offset, state.accidental)).join(' ');
    lines.push(`Tuning: ${tuning}`);
  }
  for (let si = 5; si >= 0; si -= 1) lines.push(lineFor(si));
  return lines.join('\n');
}

function currentTabText() {
  const analysis = analyzeChord();
  if (!analysis) return '';
  return tabBlockFromPositions(analysis.chordName, currentPositions(), state.detune);
}

function progressionTabText() {
  const names = ['E', 'A', 'D', 'G', 'B', 'e'];
  const columns = state.progression.map((ch) => {
    const posByString = new Map((ch.positions || []).map((position) => [position.strIdx, position.fret]));
    const tuningNote =
      ch.detuneSnapshot && !ch.detuneSnapshot.every((value) => value === 0)
        ? ` [${ch.detuneSnapshot.map((offset, stringIdx) => noteName(STANDARD[stringIdx].midi + offset, state.accidental)).join(' ')}]`
        : '';
    const label = `${ch.chordName}${tuningNote}`;
    const frets = names.map((_, stringIdx) => {
      const value = posByString.has(stringIdx) ? String(posByString.get(stringIdx)) : 'x';
      return `-${value}-`;
    });
    const width = Math.max(label.length, ...frets.map((fret) => fret.length), 4);
    return {
      label: label.padEnd(width, ' '),
      frets: frets.map((fret) => fret.padEnd(width, '-')),
    };
  });

  const titleLine = `   ${columns.map((column) => column.label).join(' ')}`;
  const stringLines = [];
  for (let si = 5; si >= 0; si -= 1) {
    stringLines.push(`${names[si]}|-${columns.map((column) => column.frets[si]).join('-')}-|`);
  }
  return [titleLine, ...stringLines].join('\n');
}

function showExportText(text, id = 'progressionExport') {
  if (!text) return;
  const existing = document.getElementById(id);
  if (existing) existing.remove();
  const ta = document.createElement('textarea');
  ta.id = id;
  ta.className = 'export-output';
  ta.value = text;
  ta.readOnly = false;
  els.memoryLane.appendChild(ta);
  ta.focus();
  ta.select();
  try {
    if (navigator.clipboard) navigator.clipboard.writeText(text);
  } catch (e) {
    // Clipboard is best-effort; the selected textarea remains available.
  }
}

function exportCurrentTab() {
  showExportText(currentTabText(), 'currentTabExport');
}

function exportProgressionTabs() {
  showExportText(progressionTabText(), 'progressionTabExport');
}

function progressionExportText() {
  return state.progression
    .map((ch, i) => {
      const rootNote = ch.rootOverride !== null && ch.rootOverride !== undefined ? ` [root: ${noteName(ch.rootOverride, state.accidental)}]` : '';
      const pos = ch.positions
        ? ch.positions
            .slice()
            .sort((a, b) => a.strIdx - b.strIdx)
            .map((p) => `${STANDARD[p.strIdx].name}:${p.fret}`)
            .join(' ')
        : '';
      return `${i + 1}. ${ch.chordName}${rootNote}${pos ? ` // ${pos}` : ''}`;
    })
    .join('\n');
}

function exportProgression() {
  showExportText(progressionExportText(), 'progressionExport');
}

function renderMemoryLane() {
  const sketchOptions = state.sketches
    .map((sketch) => `<option value="${sketch.id}" ${sketch.id === state.activeSketchId ? 'selected' : ''}>${escapeHtml(sketch.name)}</option>`)
    .join('');
  let html = `
    <div class="memory-main-row">
      <div class="memory-title">Progression</div>
      <div class="memory-chips">`;
  if (state.progression.length === 0) {
    html += '<div class="memory-empty">Save chords here as a harmonic scratchpad.</div>';
  } else {
    html += state.progression
      .map(
        (ch, i) => `
        <span class="memory-chip-wrap">
          <button class="memory-chip ${state.focusedMemoryIndex === i ? 'active' : ''} ${state.auditionIndex === i ? 'playing' : ''}" type="button" data-index="${i}" title="Recall saved voicing">${i + 1}. ${ch.chordName}</button>
          <button class="memory-delete" type="button" data-delete-index="${i}" title="Delete saved chord" aria-label="Delete ${ch.chordName}">×</button>
        </span>`,
      )
      .join('');
  }
  html += '</div>';
  if (state.progression.length !== 0) {
    html += `
      <div class="memory-actions">
        <button class="play-chord-btn" type="button" id="auditionBtn">${state.auditionIndex === null ? 'Play Progression' : 'Restart'}</button>
        <button class="clear-chord-btn" type="button" id="stopAuditionBtn" ${state.auditionIndex === null ? 'disabled' : ''}>Stop</button>
        <select class="memory-select compact" id="auditionRateSelect" aria-label="Progression playback speed">
          <option value="slow" ${state.auditionRate === 'slow' ? 'selected' : ''}>Slow</option>
          <option value="medium" ${state.auditionRate === 'medium' ? 'selected' : ''}>Medium</option>
          <option value="fast" ${state.auditionRate === 'fast' ? 'selected' : ''}>Fast</option>
        </select>
        <button class="clear-chord-btn" type="button" id="exportMemoryBtn">Export</button>
        <button class="clear-chord-btn" type="button" id="exportTabsBtn">Export Tabs</button>
        <button class="clear-chord-btn" type="button" id="clearMemoryBtn">Clear Lane</button>
      </div>`;
  }
  html += `
    </div>
    <div class="memory-sketchbar">
      <input class="memory-name-input" id="sketchNameInput" value="${escapeHtml(state.sketchName)}" aria-label="Sketch name">
      <select class="memory-select" id="sketchSelect" aria-label="Saved sketches" ${state.sketches.length ? '' : 'disabled'}>
        <option value="">Saved sketches</option>
        ${sketchOptions}
      </select>
      <button class="clear-chord-btn" type="button" id="newSketchBtn">New</button>
      <button class="play-chord-btn" type="button" id="saveSketchBtn">Save Sketch</button>
      <button class="clear-chord-btn" type="button" id="deleteSketchBtn" ${state.activeSketchId === null ? 'disabled' : ''}>Delete</button>
    </div>`;
  els.memoryLane.innerHTML = html;
  const sketchNameInput = document.getElementById('sketchNameInput');
  if (sketchNameInput) sketchNameInput.addEventListener('input', () => { state.sketchName = sketchNameInput.value; });
  const sketchSelect = document.getElementById('sketchSelect');
  if (sketchSelect) {
    sketchSelect.addEventListener('change', (e) => {
      const id = parseInt(e.target.value, 10);
      if (!Number.isNaN(id)) loadSketch(id);
    });
  }
  const newSketchBtn = document.getElementById('newSketchBtn');
  if (newSketchBtn) newSketchBtn.addEventListener('click', newSketch);
  const saveSketchBtn = document.getElementById('saveSketchBtn');
  if (saveSketchBtn) saveSketchBtn.addEventListener('click', saveSketch);
  const deleteSketchBtn = document.getElementById('deleteSketchBtn');
  if (deleteSketchBtn) deleteSketchBtn.addEventListener('click', deleteActiveSketch);
  els.memoryLane.querySelectorAll('.memory-chip').forEach((btn) => btn.addEventListener('click', () => recallMemoryChord(parseInt(btn.dataset.index, 10))));
  els.memoryLane.querySelectorAll('.memory-delete').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteMemoryChord(parseInt(btn.dataset.deleteIndex, 10));
    }),
  );
  const clearBtn = document.getElementById('clearMemoryBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      stopAudition({ rerender: false, release: true });
      state.progression = [];
      state.focusedMemoryIndex = null;
      renderMemoryLane();
      updateInspector();
    });
  }
  const exportBtn = document.getElementById('exportMemoryBtn');
  if (exportBtn) exportBtn.addEventListener('click', exportProgression);
  const exportTabsBtn = document.getElementById('exportTabsBtn');
  if (exportTabsBtn) exportTabsBtn.addEventListener('click', exportProgressionTabs);
  const auditionBtn = document.getElementById('auditionBtn');
  if (auditionBtn) auditionBtn.addEventListener('click', startAudition);
  const stopAuditionBtn = document.getElementById('stopAuditionBtn');
  if (stopAuditionBtn) stopAuditionBtn.addEventListener('click', () => stopAudition());
  const auditionRateSelect = document.getElementById('auditionRateSelect');
  if (auditionRateSelect) {
    auditionRateSelect.addEventListener('change', (e) => {
      state.auditionRate = e.target.value;
      saveState();
    });
  }
  saveState();
}

function updateChordUI() {
  const count = state.chordNotes.size;
  els.chordBar.classList.toggle('active', state.chordMode);
  els.hold.classList.toggle('active', state.holdEnabled);
  els.hold.textContent = state.holdEnabled ? 'Hold On' : 'Hold Off';
  els.hold.setAttribute('aria-pressed', String(state.holdEnabled));
  els.releaseAll.disabled = synth.heldCount() === 0;
  els.chordModeCheck.checked = state.chordMode;

  if (!state.chordMode) {
    els.chordInfo.textContent = 'Click any note to play it';
    els.chordInfo.classList.remove('has-notes');
    els.playChord.disabled = true;
    els.clearChord.disabled = true;
    els.saveChord.disabled = true;
    updateMainVoicingTool();
    updateInspector();
    return;
  }

  if (count === 0) {
    els.chordInfo.textContent = 'Select notes to build a chord';
    els.chordInfo.classList.remove('has-notes');
  } else {
    const analysis = analyzeChord();
    els.chordInfo.innerHTML = `<span class="chord-name">${analysis.chordName}</span><span class="intervals">${analysis.selectedIntervals}</span>`;
    els.chordInfo.classList.add('has-notes');
  }

  els.playChord.disabled = count === 0;
  els.clearChord.disabled = count === 0;
  els.saveChord.disabled = count === 0;
  updateMainVoicingTool();
  updateInspector();
}

function updateReadout() {
  els.btnSharp.classList.toggle('active', state.accidental === 'sharp');
  els.btnFlat.classList.toggle('active', state.accidental === 'flat');
  els.btnSharp.setAttribute('aria-pressed', String(state.accidental === 'sharp'));
  els.btnFlat.setAttribute('aria-pressed', String(state.accidental === 'flat'));
  els.scaleToggle.classList.toggle('active', state.scaleEnabled);
  els.scaleToggle.textContent = state.scaleEnabled ? 'Scale On' : 'Scale Off';
  els.scaleToggle.setAttribute('aria-pressed', String(state.scaleEnabled));
  els.scaleReadout.textContent = state.scaleEnabled ? `${noteName(state.scaleRoot, state.accidental)} ${SCALE_TYPES[state.scaleTypeIndex].label}` : '';
  els.fretCountSelect.value = state.frets;
}

function setAccidental(mode) {
  state.accidental = mode;
  render();
}

function applyPreset(preset) {
  state.detune = [...preset.offsets];
  clearChord({ rerender: true });
}

function changeDetune(strIdx, delta) {
  const newVal = state.detune[strIdx] + delta;
  if (newVal < MIN_DETUNE || newVal > MAX_DETUNE) return;
  state.detune[strIdx] = newVal;
  clearChord({ rerender: true });
}

function resetAll() {
  state.detune = [...PRESETS[0].offsets];
  clearChord({ rerender: true });
}

function toggleChordMode() {
  state.chordMode = !state.chordMode;
  if (!state.chordMode) clearChord();
  updateChordUI();
}

function toggleHold() {
  state.holdEnabled = !state.holdEnabled;
  if (!state.holdEnabled) synth.releaseHeld();
  updateChordUI();
}

function wireStaticControls() {
  els.btnSharp.addEventListener('click', () => setAccidental('sharp'));
  els.btnFlat.addEventListener('click', () => setAccidental('flat'));
  els.resetAll.addEventListener('click', resetAll);
  els.sideInspectorTab.addEventListener('click', () => {
    state.activeSideTab = 'inspector';
    updateSidePanel();
  });
  els.sideVoicingsTab.addEventListener('click', () => {
    state.activeSideTab = 'voicings';
    updateSidePanel();
    updateMainVoicingTool();
  });
  if (els.mainGuitarPitchInput) {
    els.mainGuitarPitchInput.addEventListener('input', () => {
      state.guitarInput = els.mainGuitarPitchInput.value;
      state.guitarResults = [];
      state.guitarMessage = '';
      syncGuitarInputFields();
      updateMainVoicingTool();
    });
    els.mainGuitarPitchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runVoicingSearch(els.mainGuitarPitchInput);
      }
    });
  }
  if (els.mainFindVoicings) els.mainFindVoicings.addEventListener('click', () => runVoicingSearch(els.mainGuitarPitchInput));
  if (els.mainClearVoicings) els.mainClearVoicings.addEventListener('click', clearVoicingFinder);
  if (els.mainUseCurrentChord) {
    els.mainUseCurrentChord.addEventListener('click', () => {
      state.guitarInput = currentChordPitchText();
      state.guitarResults = [];
      state.guitarMessage = '';
      updateMainVoicingTool();
      updateInspector();
    });
  }
  els.chordModeCheck.addEventListener('change', function onChange() {
    state.chordMode = this.checked;
    if (!state.chordMode) clearChord();
    updateChordUI();
  });
  els.playChord.addEventListener('click', playChord);
  els.clearChord.addEventListener('click', () => clearChord({ rerender: true }));
  els.hold.addEventListener('click', toggleHold);
  els.releaseAll.addEventListener('click', releaseHeld);
  els.saveChord.addEventListener('click', saveCurrentChord);

  els.scaleRoot.addEventListener('change', (e) => {
    state.scaleRoot = parseInt(e.target.value, 10);
    render();
  });
  els.scaleType.addEventListener('change', (e) => {
    state.scaleTypeIndex = parseInt(e.target.value, 10);
    render();
  });
  els.scaleToggle.addEventListener('click', () => {
    state.scaleEnabled = !state.scaleEnabled;
    render();
  });

  els.fretCountSelect.addEventListener('change', (e) => {
    state.frets = parseInt(e.target.value, 10);
    render();
  });

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      playChord();
    }
    if (e.key.toLowerCase() === 'c') toggleChordMode();
    if (e.key.toLowerCase() === 'h') toggleHold();
    if (e.key.toLowerCase() === 's') setAccidental('sharp');
    if (e.key.toLowerCase() === 'f') setAccidental('flat');
    if (e.key.toLowerCase() === 'm') saveCurrentChord();
    if (e.key.toLowerCase() === 'r') releaseHeld();
    if (e.key === 'Escape') clearChord({ rerender: true });
  });
}

const STORAGE_KEY = 'fretboard-workbench-v1';

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      detune: state.detune,
      frets: state.frets,
      accidental: state.accidental,
      scaleEnabled: state.scaleEnabled,
      scaleRoot: state.scaleRoot,
      scaleTypeIndex: state.scaleTypeIndex,
      progression: state.progression,
      sketches: state.sketches,
      activeSketchId: state.activeSketchId,
      sketchName: state.sketchName,
      auditionRate: state.auditionRate,
    }));
  } catch (e) {
    // Storage unavailable (private browsing, quota exceeded) — fail silently.
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (Array.isArray(saved.detune) && saved.detune.length === 6) state.detune = saved.detune;
    if ([12, 15, 22, 24].includes(saved.frets)) state.frets = saved.frets;
    if (saved.accidental === 'sharp' || saved.accidental === 'flat') state.accidental = saved.accidental;
    if (typeof saved.scaleEnabled === 'boolean') state.scaleEnabled = saved.scaleEnabled;
    if (typeof saved.scaleRoot === 'number') state.scaleRoot = saved.scaleRoot;
    if (typeof saved.scaleTypeIndex === 'number') state.scaleTypeIndex = saved.scaleTypeIndex;
    if (Array.isArray(saved.progression)) state.progression = cloneProgression(saved.progression);
    if (Array.isArray(saved.sketches)) {
      state.sketches = saved.sketches
        .filter((sketch) => sketch && typeof sketch.name === 'string' && Array.isArray(sketch.progression))
        .map((sketch) => ({
          id: typeof sketch.id === 'number' ? sketch.id : Date.now() + Math.random(),
          name: sanitizeSketchName(sketch.name),
          progression: cloneProgression(sketch.progression),
          updatedAt: typeof sketch.updatedAt === 'number' ? sketch.updatedAt : 0,
        }));
    }
    if (typeof saved.activeSketchId === 'number' && state.sketches.some((sketch) => sketch.id === saved.activeSketchId)) state.activeSketchId = saved.activeSketchId;
    if (typeof saved.sketchName === 'string') state.sketchName = sanitizeSketchName(saved.sketchName);
    if (saved.auditionRate in AUDITION_DELAYS) state.auditionRate = saved.auditionRate;
  } catch (e) {
    // Corrupt or incompatible storage — start fresh.
  }
}

loadState();
wireStaticControls();
render();
updateSidePanel();
