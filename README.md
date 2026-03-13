# Waterboy

A modular TypeScript SDK and CLI for **adding** and **removing** text watermarks from images. Built on Jimp (pure JS, no native deps) for reliable cross-platform use. Includes batch processing, improved UX, strict typing, and full test coverage.

## Features

### Adding Watermarks
- **SDK**: `Waterboy` class with `add(buffer: Buffer, options: WatermarkOptions)` for programmatic use (returns watermarked Buffer).
- **CLI**: `waterboy add ...` with single-file + batch via `--dir`.
- Configurable text, opacity (0-100, default 25), color (hex/name), font size/weight, position (9 options incl. centered).
- Dynamic font mapping from Jimp's Open Sans variants.
- Shadow effect + opacity/compositing for visibility.

### Removing Watermarks (Text Removal)
- **Detection**: `detectText()` method uses edge detection (Sobel gradients) + sliding-block density analysis to find text-like regions, returning `BoundingBox[]`.
- **Restoration (Inpainting)**: Custom `inpaintRegions()` using `Jimp.scan()` to fill detected regions via border-averaging (samples non-fill pixels in a radius, averages RGB).
- **SDK**: `remove(buffer, options: RemovalOptions)` — supports `dryRun` to return bounding boxes without modification.
- **CLI**: `waterboy remove <path>` with `--debug` flag to export binary mask PNG of detected regions.
- Batch mode (`--dir`) and single-file supported; outputs `*_removed` files.

### General
- Batch processing of image dirs; ora spinners + chalk colored UX; full TS types/JSDoc.
- Images in `examples/data/`; outputs preserved in same dir.
- Thorough tests covering SDK/CLI/batch/errors/validation for both add and remove.

## Project Structure
- `/src`: TS source (sdk.ts, cli.ts, types.ts, utils.ts)
- `/dist`: Compiled JS (after `npm run build`)
- `/examples`: Usage scripts + `/data` (all sample images: *.jpg, *.png)
- `/tests`: Comprehensive tests (SDK unit + CLI integration)
- `/node_modules`, package.json, tsconfig.json

## Installation
1. Clone/copy project.
2. `npm install` (installs Jimp + commander/ora/chalk + TS devDeps).
3. `npm run build` (compiles TS to dist).
4. `npm link` (optional, for global `waterboy` CLI).
5. Images are in `examples/data/`.

---

## Quick Start (SDK)

```javascript
const fs = require('fs');
const { Waterboy } = require('./dist/sdk');
const waterboy = new Waterboy();

// === ADDING A WATERMARK ===
const buffer = fs.readFileSync('examples/data/image1.jpg');
const watermarked = await waterboy.add(buffer, {
  text: 'Confidential',
  opacity: 50,
  color: '#00ff00',
  fontSize: 48,
  position: 'bottom-right'
});
fs.writeFileSync('output.jpg', watermarked);

// === REMOVING TEXT (Watermark Removal) ===
const watermarkedBuffer = fs.readFileSync('output.jpg');

// Dry-run: detect text regions without modifying
const detection = await waterboy.remove(watermarkedBuffer, { dryRun: true });
console.log('Detected regions:', detection.boundingBoxes);
// => [{ x: 100, y: 200, width: 150, height: 40 }, ...]

// Actual removal: inpaint detected regions
const cleaned = await waterboy.remove(watermarkedBuffer);
fs.writeFileSync('cleaned.jpg', cleaned);

// With debug mask (exports binary PNG of detected areas)
const cleanedWithDebug = await waterboy.remove(watermarkedBuffer, {
  debugMaskPath: 'debug_mask.png'
});
fs.writeFileSync('cleaned2.jpg', cleanedWithDebug);

// === DETECT WITH BORDER BOXES ===
// Get image with colored boxes drawn around detected text regions
const boxedImage = await waterboy.detectAndDrawBoxes(
  watermarkedBuffer,
  '#ff0000',  // Red boxes
  4           // 4px line width
);
fs.writeFileSync('detected_boxes.jpg', boxedImage);
```

### SDK Methods

| Method | Signature | Description |
|--------|-----------|-------------|
| `add()` | `add(source: ImageSource, options?: WatermarkOptions): Promise<Buffer \| Readable>` | Adds text watermark. Supports Buffer/path/stream input; returns Buffer or stream. |
| `detectText()` | `detectText(buffer: Buffer): Promise<BoundingBox[]>` | Returns bounding boxes of text-like regions via edge detection. |
| `detectAndDrawBoxes()` | `detectAndDrawBoxes(source, boxColor?, lineWidth?): Promise<Buffer>` | Detects text and returns image with colored border boxes drawn (default: green). |
| `remove()` | `remove(source: ImageSource, options?: RemovalOptions): Promise<RemoveResult>` | Removes detected text via inpainting. `dryRun: true` returns `{ boundingBoxes }`. |

### Types

```typescript
interface WatermarkOptions {
  text: string;           // Required
  opacity?: number;       // 0-100, default 25
  color?: string;         // Hex or name, default #ffffff
  fontSize?: number;      // Default 64
  fontWeight?: FontWeight;// normal|bold|bolder|boldest
  position?: Position;    // centered|top-left|...|right
  returnStream?: boolean; // Return Readable instead of Buffer
}

interface RemovalOptions {
  dryRun?: boolean;         // Return boxes only, no modification
  debugMaskPath?: string;   // Write binary mask PNG to this path
}

interface BoundingBox {
  x: number; y: number; width: number; height: number;
}

type RemoveResult = Buffer | { boundingBoxes: BoundingBox[] };
```

---

## Usage (CLI)

Top-level help (`npx waterboy -h`) shows commands.

```
npx waterboy add -i <input> -t <text> [-o <output>] [--dir <dir>] [--concurrency <n>] [options]
npx waterboy remove <path> [-o <output>] [--dir <dir>] [--debug] [--debug-mask <file>] [options]
npx waterboy detect <path>   # Dry-run detection preview
```

### Add Command Options (`waterboy add --help`)
- `-i, --input <file>`: Single input image (jpg/png/etc.)
- `-t, --text <text>`: Watermark text (required)
- `-o, --output <file>`: Output path (default: `<input>_watermarked.<ext>`)
- `--dir <directory>`: Batch mode — process all images in dir (outputs *_watermarked)
- `--concurrency <number>`: Batch concurrency limit (default: 3)
- `-op, --opacity <0-100>`: Default 25
- `-c, --color <hex>`: Default #ffffff
- `-fs, --font-size <num>`: Default 64 (maps to Jimp sizes)
- `-fw, --font-weight <normal|bold|...>`: Default normal
- `-wo, --warn-overwrite <true|false>`: Default true (skip interactive in batch)
- `-p, --position <centered|top-left|...>`: Default centered
- `-h, --help`: Full docs

### Remove Command Options (`waterboy remove --help`)
- `<path>`: Input image file (positional) or use `-i`
- `-i, --input <file>`: Single input image
- `-o, --output <file>`: Output path (default: `<input>_removed.<ext>`)
- `--dir <directory>`: Batch mode — process all images in dir (outputs *_removed)
- `--debug`: Export binary mask PNG of detected text regions (`<input>_mask.png`)
- `--debug-mask <file>`: Explicit path for debug mask output
- `-wo, --warn-overwrite <true|false>`: Default true
- `--concurrency <number>`: Batch concurrency (default: 3)

### Detect Command
Detects text regions and outputs an image with colored border boxes drawn around them:
```
npx waterboy detect examples/data/image1_watermarked.jpg
# Output: image1_watermarked_detected.jpg with green boxes around detected text
```

**Detect Options:**
- `-o, --output <file>`: Output image path (default: `<input>_detected.<ext>`)
- `-c, --color <color>`: Border box color (hex, default: `#00ff00` green)
- `-w, --line-width <number>`: Border line width in pixels (default: 3)
- `-wo, --warn-overwrite <true|false>`: Default true

**Examples:**
```bash
# Default green boxes
npx waterboy detect image.jpg

# Red boxes with thicker borders
npx waterboy detect image.jpg -c '#ff0000' -w 5

# Custom output path
npx waterboy detect image.jpg -o output.jpg -c '#00ffff' -w 2
```

### Examples

```bash
# Add watermark
npx waterboy add -i examples/data/image1.jpg -t "Confidential" -o out.jpg

# Batch add
npx waterboy add --dir examples/data -t "Batch" -op 30 -wo false

# Remove watermark (single file)
npx waterboy remove examples/data/image1_watermarked.jpg -o cleaned.jpg

# Remove with debug mask
npx waterboy remove examples/data/image1_watermarked.jpg --debug

# Batch remove
npx waterboy remove --dir examples/data -wo false

# Dry-run detection
npx waterboy detect examples/data/image1_watermarked.jpg
```

---

## How it Works

### Adding
- Loads buffer, maps font/position, renders shadowed text on transparent layer, applies color/opacity, composites, returns Buffer.

### Removing
- **Detection**: Sobel gradient computes edge magnitude per pixel; sliding-block (16px) counts dense-edge regions; BFS clusters into components; boxes are merged if overlapping/adjacent.
- **Inpainting**: `Jimp.scan()` iterates pixels; for each in detected region, samples non-fill neighbors within radius=8, averages RGB. Dilates mask by 1px for smoother edges. Fallback expands radius if no border samples found.

---

## Testing
```bash
npm test
```
- **Thorough coverage** in `/tests/sdk.test.ts`: SDK methods (add/remove/detect), CLI single/batch, custom options, positions, errors, output validation, help.
- Uses sample images from `examples/data/`.
- Run post-`npm run build`; all impls tested (SDK core + CLI UX + batch + remove feature).

---

## Documentation
- **SDK**: JSDoc on `Waterboy` + `WatermarkOptions`/`RemovalOptions` (strict TS interface).
- **CLI**: Commander auto-help + inline docs.
- Build/test scripts in package.json.

## Requirements
- Node.js >=18
- `npm run build` for TS/CLI

## License
MIT