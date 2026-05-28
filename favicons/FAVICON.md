# Favicon — Fretboard Workbench

Double-dot 12th-fret inlay over a string grid. The dot color (`#e0584f`)
matches the root/selected note state in the app.

## Files
- `favicon.svg` — primary, scalable (full grid + frets). Modern browsers use this.
- `favicon-32.png` — fallback, full grid.
- `favicon-16.png` — hand-tuned: frets dropped, 3 strings, thinner strokes so the
  two inlay dots stay legible at tab size.
- `favicon-180.png` — apple-touch-icon (home-screen).

## Add to index.html `<head>`
```html
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="favicon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="favicon-180.png">
```

The SVG-first order lets capable browsers use the crisp vector and scale it for
any DPI; the PNGs cover Safari/older engines. The 16px PNG is intentionally a
*different* drawing, not a shrink of the SVG — small rasters need fewer elements.

## Regenerating PNGs
```bash
pip install cairosvg
python3 -c "import cairosvg; \
cairosvg.svg2png(url='favicon.svg', write_to='favicon-32.png', output_width=32, output_height=32); \
cairosvg.svg2png(url='favicon.svg', write_to='favicon-180.png', output_width=180, output_height=180); \
cairosvg.svg2png(url='favicon-16-src.svg', write_to='favicon-16.png', output_width=16, output_height=16)"
```
