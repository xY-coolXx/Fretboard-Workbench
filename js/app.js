import { createGuitarSynth } from './audio.js';
import {
  analyzeChord as analyzeChordModel,
  availableTensions,
  modalSuggestions,
  mudWarnings,
  voiceLeadingFromPrevious,
} from './chords.js';
import { ACCIDENTALS, INTERVAL_LABELS, chordToneSet, intervalFrom, noteName, pc, samePitchClass } from './music.js';
import { compatibleScales, SCALE_GROUPS, SCALE_TYPES, scaleContains as scaleContainsModel, scaleIntervalLabel } from './scales.js';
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

const MARKERS = { 3: 'single', 5: 'single', 7: 'single', 9: 'single', 12: 'double', 15: 'single', 17: 'single', 19: 'single', 21: 'single', 24: 'double' };
const THICKNESSES = ['3px', '2.5px', '2px', '1.5px', '1.2px', '1px'];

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

  if (analysis && analysis.pcs.includes(pc(midi))) {
    const interval = intervalFrom(analysis.root, midi);
    cls += ` ${intervalColorClass(interval, analysis)}`;
    if (isSelected && interval === 0) cls += ' interpreted-root';
  }

  if (isSelected) cls += ' selected';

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

function renderRootInterpretationControl(analysis) {
  const pcs = analysis.pcs.slice().sort((a, b) => a - b);
  const options = ['<option value="auto">Auto-detect root</option>']
    .concat(pcs.map((pitch) => `<option value="${pitch}" ${state.chordRootOverride === pitch ? 'selected' : ''}>${noteName(pitch, state.accidental)} as root</option>`))
    .join('');
  const sub =
    state.chordRootOverride === null
      ? 'Change this when your selected voicing is an inversion, slash chord, or upper-structure shape. It re-labels the harmony without moving any notes.'
      : `Interpreting the selected notes as ${noteName(state.chordRootOverride, state.accidental)}-rooted.`;
  return `<div class="detail-card"><div class="detail-kicker">Root interpretation</div><select class="select-input root-select" id="rootInterpretSelect" aria-label="Root interpretation">${options}</select><div class="detail-sub">${sub}</div></div>`;
}

function renderScaleWorlds(analysis) {
  const fits = compatibleScales(analysis);
  if (!fits.length) return renderInspectorCard('Compatible harmonic worlds', 'No strong fit', 'Try a broader chromatic or custom collection.');
  const rows = fits
    .map((fit) => {
      const colors = fit.missing.length ? fit.missing.map((interval) => INTERVAL_LABELS[interval]).join(' ') : 'complete chord-tone fit';
      return `<div class="scale-world-row"><span>${noteName(fit.root, state.accidental)} ${fit.scale.label}</span><small>${fit.scale.group} · ${colors}</small></div>`;
    })
    .join('');
  return `<div class="detail-card"><div class="detail-kicker">Compatible harmonic worlds</div><div class="scale-world-list">${rows}</div></div>`;
}

function renderInspectorCard(kicker, main, sub = '') {
  return `<div class="detail-card"><div class="detail-kicker">${kicker}</div><div class="detail-main">${main}</div>${sub ? `<div class="detail-sub">${sub}</div>` : ''}</div>`;
}

function renderRegisterDensityCard(analysis) {
  const sounding = analysis.midis.length;
  const minMidi = Math.min(...analysis.midis);
  const maxMidi = Math.max(...analysis.midis);
  const span = maxMidi - minMidi;
  const lowCount = analysis.midis.filter((midi) => midi < 52).length;
  let density = 'Open';
  if (sounding >= 5 || span <= 7) density = 'Dense';
  else if (sounding >= 4 || span <= 12) density = 'Medium';
  const sub = `${sounding} note${sounding === 1 ? '' : 's'} · ${span} semitone span · ${lowCount} below E3`;
  return renderInspectorCard('Register density', density, sub);
}

function renderColorMapLegend() {
  const items = [
    ['R', 'int-root'],
    ['3rd', 'int-third'],
    ['5th', 'int-fifth'],
    ['7th', 'int-seventh'],
    ['Tension', 'int-tension'],
    ['Altered', 'int-altered'],
  ];
  const rows = items
    .map(([label, className]) => `<div class="color-map-item"><span class="color-map-chip ${className}"></span><span>${label}</span></div>`)
    .join('');
  return `<div class="detail-card"><div class="detail-kicker">Color map</div><div class="color-map-legend">${rows}</div></div>`;
}

function updateInspector() {
  const analysis = analyzeChord();
  if (!analysis) {
    els.inspector.innerHTML = `
      <div class="inspector-empty">
        <div class="inspector-empty-title">Select a chord to inspect:</div>
        <div class="inspector-empty-options">
          <span>Intervals</span>
          <span>Harmonic worlds</span>
          <span>Available tensions</span>
          <span>Motion</span>
          <span>Register density</span>
        </div>
      </div>`;
    return;
  }

  if (state.activeInspectorTab === 'guitar') state.activeInspectorTab = 'chord';
  const warnings = mudWarnings(analysis);
  const tabs = ['chord', 'scales', 'tensions', 'motion'];
  const tabHtml = tabs.map((tab) => `<button class="tab-btn ${state.activeInspectorTab === tab ? 'active' : ''}" type="button" data-tab="${tab}" aria-pressed="${state.activeInspectorTab === tab}">${tab}</button>`).join('');
  let content = '';

  if (state.activeInspectorTab === 'chord') {
    content += renderRootInterpretationControl(analysis);
    content += renderInspectorCard('Intervals', `<strong>${analysis.selectedIntervals}</strong>`, 'Selected-note functions relative to the interpreted root.');
    content += renderRegisterDensityCard(analysis);
    content += renderColorMapLegend();
    if (warnings.length) content += renderInspectorCard('Register note', warnings.join('<br>'));
  }

  if (state.activeInspectorTab === 'scales') content = renderScaleWorlds(analysis);

  if (state.activeInspectorTab === 'tensions') {
    const tensions = availableTensions(analysis);
    content += renderInspectorCard('Stable', tensions.stable.join(' · ') || 'Context-dependent');
    content += renderInspectorCard('Color / altered', tensions.color.join(' · ') || 'None obvious');
    content += renderInspectorCard('Avoid / handle carefully', tensions.avoid.join('<br>') || 'No strong avoid tones flagged');
  }

  if (state.activeInspectorTab === 'motion') {
    const previous = state.progression[state.progression.length - 1] || null;
    const voiceLeading = voiceLeadingFromPrevious(analysis, previous, state.accidental);
    content += modalSuggestions(analysis, state.accidental).map((suggestion) => renderInspectorCard('Adjacency', suggestion.title, suggestion.sub)).join('');
    if (voiceLeading) content += renderInspectorCard(`From ${voiceLeading.previous}`, `Common: ${voiceLeading.common.join(' · ') || 'none'}`, voiceLeading.moves.join('<br>'));
    else content += renderInspectorCard('Voice leading', 'Save one chord, then select the next chord to see common tones and nearest motion.');
  }

  els.inspector.innerHTML = `<div class="inspector-title"><div class="inspector-chord">${analysis.chordName}</div>${warnings.length ? `<div class="inspector-badge" title="${warnings.join(' ')}">density</div>` : ''}</div><div class="inspector-tabs">${tabHtml}</div><div class="detail-list">${content}</div>`;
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
  if (state.guitarMessage) {
    return compact
      ? `<div class="voicing-empty">${escapeHtml(state.guitarMessage)}</div>`
      : renderInspectorCard('Voicing finder', escapeHtml(state.guitarMessage), 'Use note names like C E G B F# or Db F Ab C.');
  }

  if (!state.guitarInput && state.guitarResults.length === 0) {
    return compact
      ? '<div class="voicing-empty">Voicings appear here after selecting Find.</div>'
      : renderInspectorCard('Voicing finder', 'Enter notes, then find playable shapes.', 'Use note names like C E G B F# or Db F Ab C. Octaves are optional and ignored for now.');
  }

  if (state.guitarResults.length === 0) {
    return compact
      ? ''
      : renderInspectorCard('Voicing finder', 'Enter notes, then find playable shapes.', 'Use note names like C E G B F# or Db F Ab C. Octaves are optional and ignored for now.');
  }

  const visible = state.guitarResults;
  return visible
    .map(
      (voicing, i) => `
        <div class="voicing-card">
          <div class="voicing-top">
            <div class="voicing-name">Voicing ${i + 1}</div>
            <button class="guitar-mini-btn load-voicing" type="button" data-index="${i}">Load</button>
          </div>
          <div class="voicing-tab">${voicing.tab}</div>
          <div class="voicing-meta">E A D G B e · span ${voicing.span} fret${voicing.span === 1 ? '' : 's'} · notes ${voicing.notes}</div>
        </div>`,
    )
    .join('');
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

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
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
  renderMemoryLane();
  updateInspector();
}

function recallMemoryChord(index) {
  const saved = state.progression[index];
  if (!saved) return;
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
  playChord();
}

function deleteMemoryChord(index) {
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
  let html = '<div class="memory-title">Progression</div>';
  if (state.progression.length === 0) {
    html += '<div class="memory-empty">Save chords here as a harmonic scratchpad.</div>';
  } else {
    html += state.progression
      .map(
        (ch, i) => `
        <span class="memory-chip-wrap">
          <button class="memory-chip ${state.focusedMemoryIndex === i ? 'active' : ''}" type="button" data-index="${i}" title="Recall saved voicing">${i + 1}. ${ch.chordName}</button>
          <button class="memory-delete" type="button" data-delete-index="${i}" title="Delete saved chord" aria-label="Delete ${ch.chordName}">×</button>
        </span>`,
      )
      .join('');
    html += '<span class="memory-actions"><button class="clear-chord-btn" type="button" id="exportMemoryBtn">Export</button><button class="clear-chord-btn" type="button" id="exportTabsBtn">Export Tabs</button><button class="clear-chord-btn" type="button" id="clearMemoryBtn">Clear Lane</button></span>';
  }
  els.memoryLane.innerHTML = html;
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
    if (Array.isArray(saved.progression)) state.progression = saved.progression;
  } catch (e) {
    // Corrupt or incompatible storage — start fresh.
  }
}

loadState();
wireStaticControls();
render();
updateSidePanel();
