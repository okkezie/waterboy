# Waterboy

A small lightweight CLI tool written in JavaScript to add watermarks to images. Uses Jimp (pure JS image library, no native/system deps) for reliable cross-platform processing.

## Features
- Add text watermark centered in the image
- Configurable opacity (default 25%)
- Automatic dynamic font size based on image dimensions
- Default output: `<original_name>_watermarked.<ext>`
- Pure JS implementation (Jimp dep)
- Comprehensive tests included

## Installation
1. Clone or copy this project.
2. Install dependencies: `npm install`
3. Make the CLI executable: `chmod +x waterboy.js`
4. Optionally link globally: `npm link` (for `waterboy` command)

## Usage
```
waterboy -i <input_image> -t <watermark_text> [-o <output>] [-op <opacity>] [-c <color>] [-f <font>] [-wo <true/false>] [-p <position>]
```

### Options
- `-i, --input`: Path to input image (required, supports jpg, png, etc.)
- `-t, --text`: Watermark text (required)
- `-o, --output`: Output file path (optional, defaults to `<input>_watermarked.<ext>`)
- `-op, --opacity`: Opacity percentage 0-100 (default: 25)
- `-c, --color`: Watermark text color as hex (#rrggbb) or CSS name (default: #ffffff/white)
- `-fs, --font-size`: Font size in points (default: 64; maps to nearest built-in)
- `-fw, --font-weight`: Weight: normal/bold/bolder/boldest (default: normal; maps to BLACK/WHITE variant)
- `-wo, --warn-overwrite`: If true (default), warn and require y/N confirm before overwriting existing output file; false to overwrite silently
- `-p, --position`: Watermark position: centered (default), top-left, top-right, bottom-left, bottom-right, top, bottom, left, right
- `-h, --help`: Show help

### Examples
See `example.js` for more:
```bash
# Basic
./waterboy.js -i image1.jpg -t "Sample Watermark"

# Custom with font options
./waterboy.js -i image2.jpg -t "PROTOTYPE" -op 40 -c "#00ff00" -fs 32 -fw bolder -o output.png

# Run examples/demo
node example.js
```

## Testing
Run comprehensive tests:
```bash
npm test
```
Tests cover:
- Basic functionality
- Custom options
- Error handling
- Output validation
- Help display

All tests use the provided sample images (`image1.jpg`, `image2.jpg`).

## How it Works
- Parses CLI arguments
- Validates input
- Computes dynamic font size based on image width
- Uses Jimp to load image, render centered white text on transparent layer with opacity, composite, and save
- Ensures reliability with error handling and async processing

## Requirements
- Node.js (v14+)

The tool is designed to be easily runnable on any platform (install via npm, pure JS).

## License
MIT