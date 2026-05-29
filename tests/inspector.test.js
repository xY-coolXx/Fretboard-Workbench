import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeChord } from '../js/chords.js';
import {
  escapeHtml,
  intervalColorClass,
  renderColorMapLegend,
  renderChordName,
  renderInspectorCard,
  renderInspectorEmpty,
  renderInspectorShell,
  renderInspectorTabs,
  renderRegisterDensityCard,
  renderRootInterpretationControl,
  renderScaleWorlds,
  renderVoicingResults,
} from '../js/inspector.js';

// Minimal C major analysis used across several tests.
const cMajor = analyzeChord(
  [
    { strIdx: 1, midi: 48 }, // C
    { strIdx: 2, midi: 52 }, // E
    { strIdx: 3, midi: 55 }, // G
  ],
  { accidental: 'sharp' },
);

describe('inspector — escapeHtml', () => {
  it('escapes all five special characters', () => {
    assert.equal(escapeHtml('<b>'), '&lt;b&gt;');
    assert.equal(escapeHtml('a & b'), 'a &amp; b');
    assert.equal(escapeHtml('"quoted"'), '&quot;quoted&quot;');
    assert.equal(escapeHtml("it's"), 'it&#39;s');
  });

  it('leaves plain text unchanged', () => {
    assert.equal(escapeHtml('hello world'), 'hello world');
  });

  it('coerces non-string input via String()', () => {
    assert.equal(escapeHtml(42), '42');
  });
});

describe('inspector — renderInspectorCard', () => {
  it('includes kicker and main in output', () => {
    const html = renderInspectorCard('Intervals', 'R 3 5');
    assert.ok(html.includes('Intervals'));
    assert.ok(html.includes('R 3 5'));
  });

  it('omits the sub element when not provided', () => {
    const html = renderInspectorCard('Kicker', 'Main');
    assert.ok(!html.includes('detail-sub'));
  });

  it('includes the sub element when provided', () => {
    const html = renderInspectorCard('Kicker', 'Main', 'Sub text here');
    assert.ok(html.includes('Sub text here'));
    assert.ok(html.includes('detail-sub'));
  });
});

describe('inspector — renderChordName', () => {
  it('keeps no3 lowercase in the display token', () => {
    const html = renderChordName('C(no3)[♭13]');

    assert.ok(html.includes('<span class="chord-token-no3">(no3)</span>'));
    assert.ok(!html.includes('NO3'));
  });

  it('escapes chord name text before adding display spans', () => {
    const html = renderChordName('<C>(no3)');

    assert.ok(html.includes('&lt;C&gt;'));
    assert.ok(html.includes('<span class="chord-token-no3">(no3)</span>'));
  });
});

describe('inspector — intervalColorClass', () => {
  it('root is always int-root', () => {
    assert.equal(intervalColorClass(0, null), 'int-root');
    assert.equal(intervalColorClass(0, cMajor), 'int-root');
  });

  it('perfect fifth is int-fifth', () => {
    assert.equal(intervalColorClass(7, null), 'int-fifth');
  });

  it('minor and major sevenths are int-seventh', () => {
    assert.equal(intervalColorClass(10, null), 'int-seventh');
    assert.equal(intervalColorClass(11, null), 'int-seventh');
  });

  it('minor third is int-third when the chord has a minor third', () => {
    const minorAnalysis = analyzeChord(
      [{ strIdx: 0, midi: 48 }, { strIdx: 1, midi: 51 }, { strIdx: 2, midi: 55 }],
      { accidental: 'sharp' },
    );
    assert.equal(intervalColorClass(3, minorAnalysis), 'int-third');
  });

  it('major third is int-third when the chord has a major third', () => {
    assert.equal(intervalColorClass(4, cMajor), 'int-third');
  });

  it('tritone and other chromatic intervals are int-altered', () => {
    assert.equal(intervalColorClass(1, null), 'int-altered');
    assert.equal(intervalColorClass(6, null), 'int-altered');
    assert.equal(intervalColorClass(8, null), 'int-altered');
  });

  it('remaining diatonic intervals are int-tension', () => {
    assert.equal(intervalColorClass(2, null), 'int-tension');
    assert.equal(intervalColorClass(5, null), 'int-tension');
    assert.equal(intervalColorClass(9, null), 'int-tension');
  });
});

describe('inspector — renderInspectorTabs', () => {
  it('marks only the active tab', () => {
    const html = renderInspectorTabs('scales');
    assert.ok(html.includes('data-tab="scales"'));
    // The active tab should carry aria-pressed="true"
    const trueCount = (html.match(/aria-pressed="true"/g) || []).length;
    assert.equal(trueCount, 1);
    assert.ok(html.includes('data-tab="scales" aria-pressed="true"'));
  });

  it('renders all four tab buttons', () => {
    const html = renderInspectorTabs('chord');
    for (const tab of ['chord', 'scales', 'tensions', 'motion']) {
      assert.ok(html.includes(`data-tab="${tab}"`), `missing tab: ${tab}`);
    }
  });
});

describe('inspector — renderInspectorEmpty', () => {
  it('contains the prompt text', () => {
    const html = renderInspectorEmpty();
    assert.ok(html.includes('Select a chord to inspect'));
  });

  it('lists all four analysis categories', () => {
    const html = renderInspectorEmpty();
    for (const item of ['Intervals', 'Harmonic worlds', 'Available tensions', 'Motion']) {
      assert.ok(html.includes(item), `missing category: ${item}`);
    }
  });
});

describe('inspector — renderColorMapLegend', () => {
  it('includes all six color classes', () => {
    const html = renderColorMapLegend();
    for (const cls of ['int-root', 'int-third', 'int-fifth', 'int-seventh', 'int-tension', 'int-altered']) {
      assert.ok(html.includes(cls), `missing class: ${cls}`);
    }
  });
});

describe('inspector — renderRegisterDensityCard', () => {
  it('labels a wide open triad as Open', () => {
    // Span > 12, fewer than 4 notes
    const html = renderRegisterDensityCard({ midis: [40, 55, 64] }); // span 24, 3 notes
    assert.ok(html.includes('Open'));
  });

  it('labels a tight cluster as Dense (span ≤ 7)', () => {
    const html = renderRegisterDensityCard({ midis: [48, 50, 52, 55] }); // span 7, 4 notes — Dense via span
    assert.ok(html.includes('Dense'));
  });

  it('labels five or more notes as Dense regardless of span', () => {
    const html = renderRegisterDensityCard({ midis: [40, 45, 50, 55, 60, 64] }); // 6 notes
    assert.ok(html.includes('Dense'));
  });

  it('labels four-note chords with moderate span as Medium', () => {
    // 4 notes, span 12 — Medium via note count
    const html = renderRegisterDensityCard({ midis: [40, 45, 50, 52] }); // span 12, 4 notes
    assert.ok(html.includes('Medium'));
  });

  it('includes note count and span in the sub text', () => {
    const html = renderRegisterDensityCard({ midis: [48, 52, 55] });
    assert.ok(html.includes('3 notes'));
    assert.ok(html.includes('7 semitone span'));
  });

  it('uses singular "note" for a single-note selection', () => {
    const html = renderRegisterDensityCard({ midis: [48] });
    assert.ok(html.includes('1 note ·'));
    assert.ok(!html.includes('1 notes'));
  });
});

describe('inspector — renderRootInterpretationControl', () => {
  it('includes Auto-detect option', () => {
    const html = renderRootInterpretationControl(cMajor, { accidental: 'sharp', rootOverride: null });
    assert.ok(html.includes('Auto-detect root'));
  });

  it('includes an option for each pitch class in the chord', () => {
    const html = renderRootInterpretationControl(cMajor, { accidental: 'sharp', rootOverride: null });
    for (const name of ['C as root', 'E as root', 'G as root']) {
      assert.ok(html.includes(name), `missing option: ${name}`);
    }
  });

  it('marks the active rootOverride as selected', () => {
    const html = renderRootInterpretationControl(cMajor, { accidental: 'sharp', rootOverride: 0 });
    assert.ok(html.includes('value="0" selected'));
  });

  it('shows override description text when rootOverride is set', () => {
    const html = renderRootInterpretationControl(cMajor, { accidental: 'sharp', rootOverride: 4 });
    assert.ok(html.includes('Interpreting'));
  });
});

describe('inspector — renderScaleWorlds', () => {
  it('includes C Ionian / Major for a C major triad', () => {
    const html = renderScaleWorlds(cMajor, { accidental: 'sharp' });
    assert.ok(html.includes('C'));
    assert.ok(html.includes('Ionian'));
  });

  it('returns scale-world markup for a chromatic collection', () => {
    // C C# D# F# still has candidate worlds in the current scale library; this
    // smoke test keeps renderScaleWorlds from crashing on thornier collections.
    const cluster = analyzeChord(
      [
        { strIdx: 0, midi: 48 },
        { strIdx: 1, midi: 49 },
        { strIdx: 2, midi: 51 },
        { strIdx: 3, midi: 54 },
      ],
      { accidental: 'sharp' },
    );
    const html = renderScaleWorlds(cluster, { accidental: 'sharp' });
    assert.equal(typeof html, 'string');
    assert.ok(html.includes('Compatible harmonic worlds'));
  });
});

describe('inspector — renderInspectorShell', () => {
  it('renders chord name in the title', () => {
    const html = renderInspectorShell(cMajor, { warnings: [], tabHtml: '', content: 'body' });
    assert.ok(html.includes('C'));
    assert.ok(html.includes('body'));
  });

  it('shows density badge when warnings are present', () => {
    const html = renderInspectorShell(cMajor, { warnings: ['muddy bass'], tabHtml: '', content: '' });
    assert.ok(html.includes('inspector-badge'));
  });

  it('omits density badge when there are no warnings', () => {
    const html = renderInspectorShell(cMajor, { warnings: [], tabHtml: '', content: '' });
    assert.ok(!html.includes('inspector-badge'));
  });
});

describe('inspector — renderVoicingResults', () => {
  it('shows message when guitarMessage is set', () => {
    const html = renderVoicingResults({ guitarMessage: 'No results found', guitarInput: '', guitarResults: [] });
    assert.ok(html.includes('No results found'));
  });

  it('escapes HTML in guitarMessage', () => {
    const html = renderVoicingResults({ guitarMessage: '<b>bad</b>', guitarInput: '', guitarResults: [] });
    assert.ok(!html.includes('<b>'));
    assert.ok(html.includes('&lt;b&gt;'));
  });

  it('shows default card when input is empty and no results', () => {
    const html = renderVoicingResults({ guitarMessage: '', guitarInput: '', guitarResults: [] });
    assert.ok(html.includes('Enter notes'));
  });

  it('renders a card per voicing with Load button', () => {
    const results = [
      { tab: 'x32010', span: 3, notes: 'C E G' },
      { tab: 'x32033', span: 3, notes: 'C E G' },
    ];
    const html = renderVoicingResults({ guitarMessage: '', guitarInput: 'C E G', guitarResults: results });
    assert.ok(html.includes('Voicing 1'));
    assert.ok(html.includes('Voicing 2'));
    assert.ok((html.match(/load-voicing/g) || []).length === 2);
  });

  it('uses singular "fret" when span is 1', () => {
    const results = [{ tab: 'x02010', span: 1, notes: 'C E G' }];
    const html = renderVoicingResults({ guitarMessage: '', guitarInput: 'C E G', guitarResults: results });
    assert.ok(html.includes('span 1 fret ·'));
    assert.ok(!html.includes('span 1 frets'));
  });

  it('compact mode returns a plain div for message, not a card', () => {
    const html = renderVoicingResults({ guitarMessage: 'oops', guitarInput: '', guitarResults: [] }, { compact: true });
    assert.ok(html.includes('voicing-empty'));
    assert.ok(!html.includes('detail-card'));
  });
});
