# Waterboy

A modular TypeScript SDK and CLI for **adding** watermarks (text and image) to images and **removing** regions from images. Built on Jimp (pure JS, no native deps) for reliable cross-platform use. Includes batch processing, improved UX, strict typing, and full test coverage.

## Features

### Adding Watermarks
- **Text watermarking**: Add text with configurable opacity (default 50%), color, font size/weight, position (9 options), and rotation.
- **Image watermarking**: Use a PNG or JPEG image as watermark with configurable size (default 40% of source width), opacity, and rotation.
- **Tiled watermarks**: Enable tiled mode for repeated text or image patterns across the entire image with independent opacity/rotation settings.
- **SDK**: `Waterboy` class with `add()` method supporting Buffer, file path, or stream input; returns Buffer or Readable stream.
- **CLI**: `waterboy add` with single-file and batch (`--dir`) processing modes.

### Grid Overlay
- **SDK**: `grid()` method draws numbered grid overlay for position identification.
- **CLI**: `waterboy grid` command with configurable grid size, colors, and line width.
- Grid coordinates start at 0 from bottom-left for use with the remove command.

### Region Removal
- **SDK**: `removeAt()` method removes a rectangular region using grid coordinates, filling with sampled background color.
- **CLI**: `waterboy remove` command with `--x1`, `--y1`, `--x2`, `--y2` grid coordinates.
- Uses inpainting to sample border pixels and fill regions with dominant background color.

### General
- Batch processing of image directories with configurable concurrency.
- ora spinners + chalk colored CLI UX.
- Full TypeScript types and JSDoc documentation.
- Comprehensive test coverage.

## Project Structure
- `/src`: TypeScript source (sdk.ts, cli.ts, types.ts, utils.ts)
- `/dist`: Compiled JavaScript (after `npm run build`)
- `/examples`: Usage scripts and `/data` (sample images: *.jpg, *.png)
- `/tests`: Comprehensive tests split by module (sdk.test.ts, cli.test.ts, utils.test.ts)
- package.json, tsconfig.json, jest.config.js

## Installation

```bash
# Clone or copy project
npm install
npm run build
```

Optional: `npm link` for global `waterboy` CLI access.

---

## Quick Start (SDK)

```javascript
const fs = require('fs');
const { Waterboy } = require('./dist/sdk');
const waterboy = new Waterboy();

const buffer = fs.readFileSync('examples/data/image1.jpg');

// === TEXT WATERMARK ===
const textWatermarked = await waterboy.add(buffer, {
  text: 'Confidential',
  opacity: 50,
  color: '#ff0000',
  fontSize: 48,
  fontWeight: 'bold',
  position: 'center',
  rotation: 0
});
fs.writeFileSync('output_text.jpg', textWatermarked);

// === IMAGE WATERMARK ===
const imageWatermarked = await waterboy.add(buffer, {
  image: 'examples/data/image2.jpg',
  imageSize: 40,
  opacity: 50,
  rotation: 15
});
fs.writeFileSync('output_image.jpg', imageWatermarked);

// === TILED TEXT WATERMARK ===
const tiledText = await waterboy.add(buffer, {
  text: 'WATERMARK',
  tiled: true,
  tileOpacity: 10,
  tileRotation: -45,
  tileColor: '#ffffff'
});
fs.writeFileSync('output_tiled_text.jpg', tiledText);

// === TILED IMAGE WATERMARK ===
const tiledImage = await waterboy.add(buffer, {
  image: 'examples/data/image2.jpg',
  tiled: true,
  tileImageSize: 10,
  tileOpacity: 10,
  tileRotation: -45
});
fs.writeFileSync('output_tiled_image.jpg', tiledImage);

// === GRID OVERLAY ===
const gridImage = await waterboy.grid(buffer, 20, '#888888', '#000000', 1);
fs.writeFileSync('output_grid.jpg', gridImage);

// === REMOVE REGION (using grid coordinates) ===
const removed = await waterboy.removeAt(buffer, 5, 5, 10, 10, 20);
fs.writeFileSync('output_removed.jpg', removed);
```

### SDK Methods

| Method | Signature | Description |
|--------|-----------|-------------|
| `add()` | `add(source, options?): Promise<Buffer \| Readable>` | Add text or image watermark (single or tiled). Supports Buffer/path/stream input. |
| `grid()` | `grid(source, gridSize?, gridColor?, labelColor?, lineWidth?): Promise<Buffer>` | Draw numbered grid overlay for position identification. |
| `removeAt()` | `removeAt(source, x1, y1, x2, y2, gridSize?): Promise<Buffer>` | Remove rectangular region using grid coordinates, fill with background color. |

### Types

```typescript
type Position = 'centered' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom' | 'left' | 'right';

type FontWeight = 'normal' | 'bold' | 'bolder' | 'boldest';

type ImageSource = Buffer | string | Readable;

interface WatermarkOptions {
  // Text watermark (one of text or image required)
  text?: string;            // Watermark text
  
  // Image watermark (one of text or image required)
  image?: string;           // Path to watermark image (PNG/JPEG)
  imageSize?: number;       // Size as % of source width, default 40
  
  // Common options
  opacity?: number;         // 0-100, default 50
  color?: string;           // Hex or name, default #ffffff
  fontSize?: number;        // Default 64
  fontWeight?: FontWeight;  // Default 'normal'
  position?: Position;      // Default 'centered'
  rotation?: number;        // Degrees, default 0
  returnStream?: boolean;   // Return Readable instead of Buffer
  
  // Tiled mode options
  tiled?: boolean;          // Enable tiled mode, default false
  tileRotation?: number;    // Degrees, default -45
  tileOpacity?: number;     // 0-100, default 10
  tileColor?: string;       // Color for tiled text (defaults to color)
  tileImageSize?: number;   // Size as % of source width, default 10
}

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
```

---

## Usage (CLI)

```bash
# Add watermark (text or image)
npx waterboy add -i <input> -t <text> | -m <image> [options]

# Draw grid overlay
npx waterboy grid <input> [options]

# Remove region using grid coordinates
npx waterboy remove <input> --x1 X --y1 Y --x2 X --y2 Y [options]
```

### Add Command (`waterboy add --help`)

**Input/Output:**
- `-i, --input <file>`: Input image file
- `-o, --output <file>`: Output path (default: `<input>_watermarked.<ext>`)
- `--dir <directory>`: Batch mode - process all images in directory
- `--concurrency <n>`: Batch concurrency (default: 3)
- `-wo, --warn-overwrite <bool>`: Warn before overwrite (default: true)

**Watermark Content:**
- `-t, --text <text>`: Text watermark (required unless using `--image`)
- `-m, --image <file>`: Image watermark path (PNG/JPEG)

**Text Styling:**
- `-c, --color <hex>`: Text color (default: #ffffff)
- `-fs, --font-size <num>`: Font size (default: 64)
- `-fw, --font-weight <weight>`: Font weight (default: normal)
- `-p, --position <pos>`: Position (default: centered)

**Image Sizing:**
- `-ms, --image-size <percent>`: Image size as % of source width (default: 40)

**Rotation:**
- `-r, --rotation <degrees>`: Rotation angle (default: 0)

**Tiled Mode:**
- `-tl, --tiled`: Enable tiled watermark mode
- `-tr, --tile-rotation <degrees>`: Tile rotation (default: -45)
- `-to, --tile-opacity <percent>`: Tile opacity (default: 10)
- `-tc, --tile-color <hex>`: Tile text color
- `-ti, --tile-image-size <percent>`: Tile image size (default: 10)

**Opacity:**
- `-op, --opacity <percent>`: Overall opacity (default: 50)

### Grid Command (`waterboy grid --help`)
- `<input>`: Input image file (positional argument)
- `-o, --output <file>`: Output path (default: `<input>_grid.<ext>`)
- `-s, --size <number>`: Grid square size in pixels (default: 20)
- `-c, --color <hex>`: Grid line color (default: #888888)
- `-l, --label-color <hex>`: Label color (default: #000000)
- `-w, --line-width <number>`: Line width (default: 1)
- `-wo, --warn-overwrite <bool>`: Warn before overwrite

### Remove Command (`waterboy remove --help`)
- `<input>`: Input image file (positional argument)
- `--x1 <number>`: Left X grid index (required)
- `--y1 <number>`: Bottom Y grid index (required)
- `--x2 <number>`: Right X grid index (required)
- `--y2 <number>`: Top Y grid index (required)
- `-o, --output <file>`: Output path (default: `<input>_removed.<ext>`)
- `-s, --grid-size <number>`: Grid square size (default: 20)
- `-wo, --warn-overwrite <bool>`: Warn before overwrite

---

## CLI Examples

```bash
# Text watermark
npx waterboy add -i photo.jpg -t "Copyright 2024" -o watermarked.jpg

# Image watermark
npx waterboy add -i photo.jpg -m logo.png -ms 30 -r 15 -o watermarked.jpg

# Tiled text watermark (diagonal pattern)
npx waterboy add -i photo.jpg -t "CONFIDENTIAL" -tl -tr -45 -to 10 -o tiled.jpg

# Tiled image watermark
npx waterboy add -i photo.jpg -m stamp.png -tl -ti 8 -to 15 -o tiled.jpg

# Batch processing
npx waterboy add --dir ./images -t "Watermark" -op 40 -wo false

# Grid overlay for position identification
npx waterboy grid photo.jpg -o photo_grid.jpg -s 20

# Remove region using grid coordinates (from grid overlay)
npx waterboy remove photo.jpg --x1 5 --y1 5 --x2 10 --y2 10 -o cleaned.jpg

# Remove with custom grid size
npx waterboy remove photo.jpg --x1 2 --y1 2 --x2 5 --y2 5 -s 50 -o cleaned.jpg
```

---

## How It Works

### Adding Watermarks
1. Load source image from Buffer, path, or stream
2. Create transparent watermark layer
3. For text: render with shadow using Jimp fonts, apply color and opacity
4. For image: resize to percentage of source width, apply opacity
5. Apply rotation if specified
6. For tiled: repeat watermark across entire image with spacing
7. Composite watermark layer onto source image
8. Return as Buffer or Readable stream

### Grid Overlay
1. Draw vertical and horizontal lines at specified grid size
2. Render grid index numbers at axes using 5x7 pixel font
3. Return image with grid overlay

### Region Removal
1. Convert grid coordinates to pixel coordinates
2. Sample background color from border around region
3. Use mode (most common) color for solid fill
4. Overwrite region pixels with sampled background color

---

## Testing

```bash
npm test
```

Test files are organized by module:
- `tests/sdk.test.ts` - Waterboy SDK class tests
- `tests/cli.test.ts` - CLI command tests
- `tests/utils.test.ts` - Utility function tests

Coverage includes:
- SDK: add() with text/image/tiled, grid(), removeAt(), error cases
- CLI: all commands, options, batch mode, help output
- Utils: getFontPath(), calculatePosition(), loadJimpFont()

---

## Requirements
- Node.js >= 18
- `npm run build` to compile TypeScript

## License
MIT