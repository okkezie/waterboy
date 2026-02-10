# Waterboy

A modular TypeScript SDK and CLI for adding customizable text watermarks to images. Built on Jimp (pure JS, no native deps) for reliable cross-platform use. Now includes batch processing, improved UX, strict typing, and full test coverage.

## Features
- **SDK**: `Waterboy` class with `add(buffer: Buffer, options: WatermarkOptions)` for programmatic use (returns watermarked Buffer).
- **CLI**: Overhauled with Commander.js (`waterboy add ...`), supports single-file + batch via `--dir`.
- Configurable text, opacity (0-100, default 25), color (hex/name), font size/weight, position (9 options incl. centered).
- Dynamic font mapping from Jimp's Open Sans variants.
- Shadow effect + opacity/compositing for visibility.
- **New**: Batch processing of image dirs; ora spinners + chalk colored UX; full TS types/JSDoc.
- Images now in `examples/data/`; outputs preserved in same dir.
- Thorough tests covering SDK/CLI/batch/errors/validation.

## Project Structure
- `/src`: TS source (sdk.ts, cli.ts)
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

## Usage (CLI)
Top-level help (`npx waterboy -h`) shows commands; use `npx waterboy add --help` for full options (as documented).

```
npx waterboy add -i <input> -t <text> [-o <output>] [--dir <dir>] [--concurrency <n>] [options]
```

### Options (shown via `waterboy add --help`)
- `-i, --input <file>`: Single input image (jpg/png/etc.)
- `-t, --text <text>`: Watermark text (required)
- `-o, --output <file>`: Output path (default: `<input>_watermarked.<ext>`)
- `--dir <directory>`: **New batch mode** - process all images in dir (outputs *_watermarked in same dir)
- `--concurrency <number>`: Batch concurrency limit (default: 3)
- `-op, --opacity <0-100>`: Default 25
- `-c, --color <hex>`: Default #ffffff
- `-fs, --font-size <num>`: Default 64 (maps to Jimp sizes)
- `-fw, --font-weight <normal|bold|...>`: Default normal
- `-wo, --warn-overwrite <true|false>`: Default true (skip interactive in batch)
- `-p, --position <centered|top-left|...>`: Default centered
- `-h, --help`: Full docs

### SDK Usage
See `examples/basic.js`:
```js
const { Waterboy } = require('./dist/sdk');
const waterboy = new Waterboy();
const buffer = fs.readFileSync('examples/data/image1.jpg');
const watermarked = await waterboy.add(buffer, { text: 'Confidential', opacity: 50, position: 'bottom-right' });
fs.writeFileSync('output.jpg', watermarked);
```
Full JSDoc/types in `src/sdk.ts` (incl. overloads for streams/paths).

### Examples
See `examples/example.js` (run: `node examples/example.js`) for CLI/SDK demos, incl. batch.

## Testing
```bash
npm test
```
- **Thorough coverage** in `/tests/test-waterboy.js`: SDK methods, CLI single/batch, custom options, positions, errors, output validation (size + Jimp checks), help.
- Uses sample images from `examples/data/`.
- Run post-`npm run build`; all impls tested (SDK core + CLI UX + new batch feature).

## Documentation
- **SDK**: JSDoc on `Waterboy` + `WatermarkOptions` (strict TS interface).
- **CLI**: Commander auto-help + inline docs.
- **New features** (batch, UX, TS): Covered in README + code comments (minimal).
- Build/test scripts in package.json.

## How it Works
- SDK: Loads buffer, maps font/position, renders shadowed text on transparent layer, applies color/opacity, composites, returns Buffer.
- CLI: Parses via Commander, uses SDK, ora/chalk for progress/colors, handles batch dir scan.
- Validation + error handling throughout.

## Requirements
- Node.js >=18
- `npm run build` for TS/CLI

## License
MIT