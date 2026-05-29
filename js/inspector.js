// Inspector rendering layer.
//
// Pure(ish) view helpers that turn a chord `analysis` (from chords.js) into HTML
// strings for the inspector panel. These functions do not touch app state or the
// DOM directly — they take whatever they need as arguments and return markup, so
// they can be unit-tested in isolation and reused by both the side panel and any
// future compact/embedded view. Orchestration (which tab is active, event wiring,
// reading live app state) stays in app.js.

import { availableTensions, modalSuggestions, voiceLeadingFromPrevious } from './chords.js';
import { INTERVAL_LABELS, intervalFrom, noteName, pc } from './music.js';
import { compatibleScales } from './scales.js';

export function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

export function renderInspectorCard(kicker, main, sub = '') {
  return `<div class="detail-card"><div class="detail-kicker">${kicker}</div><div class="detail-main">${main}</div>${sub ? `<div class="detail-sub">${sub}</div>` : ''}</div>`;
}

export function renderChordName(chordName) {
  return escapeHtml(chordName).replaceAll('(no3)', '<span class="chord-token-no3">(no3)</span>');
}

export function intervalColorClass(interval, analysis) {
  if (interval === 0) return 'int-root';
  if (interval === 7) return 'int-fifth';
  if (interval === 10 || interval === 11) return 'int-seventh';
  if (interval === 3) return analysis && analysis.intervals.includes(3) ? 'int-third' : 'int-altered';
  if (interval === 4) return analysis && analysis.intervals.includes(4) ? 'int-third' : 'int-altered';
  if (interval === 1 || interval === 6 || interval === 8) return 'int-altered';
  return 'int-tension';
}

export function renderRootInterpretationControl(analysis, { accidental, rootOverride }) {
  const pcs = analysis.pcs.slice().sort((a, b) => a - b);
  const options = ['<option value="auto">Auto-detect root</option>']
    .concat(pcs.map((pitch) => `<option value="${pitch}" ${rootOverride === pitch ? 'selected' : ''}>${noteName(pitch, accidental)} as root</option>`))
    .join('');
  const sub =
    rootOverride === null
      ? 'Change this when your selected voicing is an inversion, slash chord, or upper-structure shape. It re-labels the harmony without moving any notes.'
      : `Interpreting the selected notes as ${noteName(rootOverride, accidental)}-rooted.`;
  return `<div class="detail-card"><div class="detail-kicker">Root interpretation</div><select class="select-input root-select" id="rootInterpretSelect" aria-label="Root interpretation">${options}</select><div class="detail-sub">${sub}</div></div>`;
}

export function renderScaleWorlds(analysis, { accidental }) {
  const fits = compatibleScales(analysis);
  if (!fits.length) return renderInspectorCard('Compatible harmonic worlds', 'No strong fit', 'Try a broader chromatic or custom collection.');
  const rows = fits
    .map((fit) => {
      const colors = fit.missing.length ? fit.missing.map((interval) => INTERVAL_LABELS[interval]).join(' ') : 'complete chord-tone fit';
      return `<div class="scale-world-row"><span>${noteName(fit.root, accidental)} ${fit.scale.label}</span><small>${fit.scale.group} · ${colors}</small></div>`;
    })
    .join('');
  return `<div class="detail-card"><div class="detail-kicker">Compatible harmonic worlds</div><div class="scale-world-list">${rows}</div></div>`;
}

export function renderRegisterDensityCard(analysis) {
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

export function renderColorMapLegend() {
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

export function renderChordTab(analysis, { accidental, rootOverride, warnings }) {
  let content = '';
  content += renderRootInterpretationControl(analysis, { accidental, rootOverride });
  content += renderInspectorCard('Intervals', `<strong>${analysis.selectedIntervals}</strong>`, 'Selected-note functions relative to the interpreted root.');
  content += renderRegisterDensityCard(analysis);
  content += renderColorMapLegend();
  if (warnings.length) content += renderInspectorCard('Register note', warnings.join('<br>'));
  return content;
}

export function renderTensionsTab(analysis) {
  const tensions = availableTensions(analysis);
  let content = '';
  content += renderInspectorCard('Stable', tensions.stable.join(' · ') || 'Context-dependent');
  content += renderInspectorCard('Color', tensions.color.join(' · ') || 'None obvious');
  content += renderInspectorCard('Avoid / handle carefully', tensions.avoid.join('<br>') || 'No strong avoid tones flagged');
  // Altered tensions are opt-in reinterpretations (only populated for plain, unaltered
  // dominants) — present them distinctly so the inspector separates "what this chord
  // supports" from "where you could take it."
  if (tensions.altered && tensions.altered.length) {
    content += renderInspectorCard('Altered (reinterpret as alt dominant)', tensions.altered.join(' · '), 'Available if you treat this V7 as an altered dominant — implies a tension the chord has not yet committed to.');
  }
  return content;
}

export function renderMotionTab(analysis, { accidental, previous }) {
  const voiceLeading = voiceLeadingFromPrevious(analysis, previous, accidental);
  let content = '';
  content += modalSuggestions(analysis, accidental).map((suggestion) => renderInspectorCard('Adjacency', suggestion.title, suggestion.sub)).join('');
  if (voiceLeading) content += renderInspectorCard(`From ${voiceLeading.previous}`, `Common: ${voiceLeading.common.join(' · ') || 'none'}`, voiceLeading.moves.join('<br>'));
  else content += renderInspectorCard('Voice leading', 'Save one chord, then select the next chord to see common tones and nearest motion.');
  return content;
}

export function renderInspectorEmpty() {
  return `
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
}

export function renderInspectorTabs(activeTab) {
  const tabs = ['chord', 'scales', 'tensions', 'motion'];
  return tabs.map((tab) => `<button class="tab-btn ${activeTab === tab ? 'active' : ''}" type="button" data-tab="${tab}" aria-pressed="${activeTab === tab}">${tab}</button>`).join('');
}

export function renderInspectorShell(analysis, { warnings, tabHtml, content }) {
  return `<div class="inspector-title"><div class="inspector-chord">${renderChordName(analysis.chordName)}</div>${warnings.length ? `<div class="inspector-badge" title="${warnings.join(' ')}">density</div>` : ''}</div><div class="inspector-tabs">${tabHtml}</div><div class="detail-list">${content}</div>`;
}

// Builds the full inner HTML for the inspector given the active tab and live context.
// Returns a string; app.js handles innerHTML assignment and event wiring.
export function renderInspectorBody(analysis, { activeTab, accidental, rootOverride, warnings, previous }) {
  if (activeTab === 'chord') return renderChordTab(analysis, { accidental, rootOverride, warnings });
  if (activeTab === 'scales') return renderScaleWorlds(analysis, { accidental });
  if (activeTab === 'tensions') return renderTensionsTab(analysis);
  if (activeTab === 'motion') return renderMotionTab(analysis, { accidental, previous });
  return '';
}

export function renderVoicingResults(state, { compact = false } = {}) {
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

  return state.guitarResults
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
