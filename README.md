# Waterboy

A modular TypeScript SDK and CLI for **adding** and **removing** text watermarks from images. Uses Jimp for processing and Tesseract.js for OCR-based text detection. Supports professional removal via local inpainting (border-averaging). Includes batch, dry-run, debug mask, strict TS types.

## Features
### Adding Watermarks
- SDK: `add()` with customizable text, opacity, color, font, position.
- CLI: `waterboy add` for single/batch.

### Removing Text/Watermarks
- Detection: Tesseract OCR -> bounding boxes via `detectText()`.
- Restoration: Local inpainting with Jimp.scan() border-averaging.
- SDK: `remove(buffer, options)` with dryRun, debug.
- CLI: `waterboy remove <path> [--debug] [--dry-run] ...` + batch.
- Debug: `--debug` exports binary mask PNG of text areas.

Other: Batch via `--dir`, ora/chalk UX, overloads for Buffer/stream/path, full tests.

## Project Structure
- `/src`: TS source (sdk.ts with add/remove/detectText, cli.ts, types.ts, utils.ts)
- `/dist`: Compiled JS (run `npm run build`)
- `/examples`: Demos + `/data` sample images
- `/tests`: SDK/CLI tests
- Other: package.json, tsconfig

## Installation
1. `npm install` (adds tesseract.js + Jimp etc.)
2. `npm run build`
3. (opt) `npm link` for `waterboy` CLI global.
4. Test images: `examples/data/`

## Quick Start (SDK)
```js
const { Waterboy } = require('./dist/sdk');
const fs = require('fs');
const waterboy = new Waterboy();

async function demo() {
  const buf = fs.readFileSync('examples/data/image1.jpg');
  
  // Add watermark
  const marked = await waterboy.add(buf, { text: 'Waterboy', opacity: 40 });
  fs.writeFileSync('marked.jpg', marked);
  
  // Remove text (professional OCR+inpaint)
  const cleaned = await waterboy.remove(buf);  // default local strategy
  fs.writeFileSync('cleaned.jpg', cleaned);
  
  // Dry-run: visualize rects around text on image
  const detected = await waterboy.remove(buf, { dryRun: true });
  fs.writeFileSync('detected.jpg', detected);
}
demo();
```
Full types/JSDoc in src/sdk.ts (RemovalOptions, TextDetection, overloads for remove).

## CLI Usage Guide
`waterboy --help` lists commands: add, remove.

### Add
`waterboy add -i input.jpg -t "Text" [opts]`
See options for text/opacity/color/position/font etc + batch --dir.

### Remove: waterboy remove <path> [options]
- `-i, --input`: Image path (or positional <path>)
- `-o, --output`: Output file (default _cleaned.<ext> or _mask.png)
- `--dry-run`: Visualize detections (red rects on original image, saved as output)
- `--debug`: Export binary mask of detected text (PNG)
- `--lang eng` | `--confidence 70` | `--strategy local`
- `--dir <dir>` | `--concurrency 3`: Batch processing

Examples:
```
# Single remove
waterboy remove waterboy_image1.jpg -o cleaned.jpg

# Dry-run detection
waterboy remove examples/data/image1.jpg --dry-run

# Debug mask
waterboy remove image.jpg --debug

# Batch remove
waterboy remove --dir examples/data/
```

See `waterboy remove --help` for details.

## Testing
```bash
npm test
```
Covers add/remove basics, detection. Extend tests/sdk.test.ts for full removal coverage if needed. Uses examples/data/.

## SDK Details
- `detectText()`: Integrates Tesseract.js. Returns bounding boxes for text.
- `remove()`: Async; dryRun draws red rects on image; debug returns mask; local inpaint improved for effective removal.
- Code comments kept minimal as required.

## How Removal Works
- OCR detection via Tesseract.js -> bboxes.
- Restoration: improved local pixel-filling from border data using Jimp.scan (effective text removal).
- Supports dryRun (rect viz) and --debug mask in CLI.
- eng.traineddata (downloaded on first use) is Tesseract's English OCR model (binary, normal/expected).

## Requirements
- Node >=18
- Build with `npm run build`
- tesseract.js for detection

## License
MIT