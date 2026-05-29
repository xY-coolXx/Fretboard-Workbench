import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('loads the fretboard and basic controls', async ({ page }) => {
  await expect(page).toHaveTitle(/Fretboard/);
  await expect(page.locator('h1')).toContainText('FRETBOARD');
  await expect(page.locator('.note-chip')).toHaveCount(78);
  await expect(page.locator('#scaleToggle')).toHaveText('Scale Off');
});

test('can save a chord, audition it, and save it as a named sketch', async ({ page }) => {
  await page.locator('#chordModeCheck').check({ force: true });
  await page.locator('.note-chip').nth(0).click();
  await expect(page.locator('#saveChordBtn')).toBeEnabled();

  await page.locator('#saveChordBtn').click();
  await expect(page.locator('.memory-chip')).toHaveCount(1);

  await page.locator('#auditionBtn').click();
  await expect(page.locator('.memory-chip.playing')).toHaveCount(1);
  await page.locator('#stopAuditionBtn').click();

  await page.locator('#sketchNameInput').fill('Smoke Sketch');
  await page.locator('#saveSketchBtn').click();
  await expect(page.locator('#sketchSelect')).toContainText('Smoke Sketch');

  await page.locator('#sketchSelect').selectOption('');
  await expect(page.locator('.memory-chip')).toHaveCount(0);

  await page.locator('#sketchSelect').selectOption({ label: 'Smoke Sketch' });
  await expect(page.locator('.memory-chip')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('#sketchSelect')).not.toContainText('Smoke Sketch');
  await expect(page.locator('#sketchNameInput')).not.toHaveValue('Smoke Sketch');
});

test('does not restore an unsaved scratch progression after reload', async ({ page }) => {
  await page.locator('#chordModeCheck').check({ force: true });
  await page.locator('.note-chip').nth(0).click();
  await page.locator('#saveChordBtn').click();
  await expect(page.locator('.memory-chip')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('.memory-chip')).toHaveCount(0);
});

test('ignores legacy persisted sketches and clears them from storage', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('fretboard-workbench-v1', JSON.stringify({
      sketches: [{ id: 123, name: 'Private Sketch Name', progression: [] }],
      auditionRate: 'fast',
    }));
  });
  await page.reload();

  await expect(page.locator('#sketchSelect')).not.toContainText('Private Sketch Name');
  await expect(page.locator('#sketchNameInput')).not.toHaveValue('Private Sketch Name');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('fretboard-workbench-v1')));
  expect(stored.sketches).toBeUndefined();
  expect(stored.auditionRate).toBe('fast');
});

test('finds and loads a voicing from the side panel', async ({ page }) => {
  await page.locator('#sideVoicingsTab').click();
  await page.locator('#mainGuitarPitchInput').fill('C E G');
  await page.locator('#mainFindVoicingsBtn').click();

  await expect(page.locator('.voicing-card').first()).toBeVisible();
  await page.locator('.load-voicing').first().click();

  await expect(page.locator('#sideInspectorTab')).toHaveClass(/active/);
  await expect(page.locator('#chordInfo')).toHaveClass(/has-notes/);
  await expect(page.locator('#playChordBtn')).toBeEnabled();
});

test('labels a live G and C selection as a sus4, not a bracketed 11', async ({ page }) => {
  await page.locator('#chordModeCheck').check({ force: true });
  await page.locator('.note-chip[aria-label^="G on string G3"]').first().click();
  await page.locator('.note-chip[aria-label^="C on string B3"]').first().click();

  await expect(page.locator('#chordInfo')).toContainText('Gsus4(no5)');
  await expect(page.locator('.inspector-chord')).toContainText('Gsus4(no5)');
  await expect(page.locator('.inspector-chord')).not.toContainText('[11]');
});
