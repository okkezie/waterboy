#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const readline = require('readline');
const { Jimp, measureText, measureTextHeight } = require('jimp');
const { loadFont } = require('jimp');
const fonts = require('jimp/fonts');

const args = process.argv.slice(2);
let input, text, output, opacity = 25, color = '#ffffff', fontSize = 64, fontWeight = 'normal', warnOverwrite = true, position = 'centered';

const knownFlags = ['--input', '-i', '--text', '-t', '--output', '-o', '--opacity', '-op', '--color', '-c', '--font-size', '-fs', '--font-weight', '-fw', '--warn-overwrite', '-wo', '--position', '-p', '--help', '-h'];

const errors = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (!knownFlags.includes(arg) && arg.startsWith('-')) {
    errors.push(`Error: Unknown option ${arg}. Use -h for help.`);
  }
  if (arg === '--input' || arg === '-i') {
    input = args[++i];
  } else if (arg === '--text' || arg === '-t') {
    text = args[++i];
  } else if (arg === '--output' || arg === '-o') {
    output = args[++i];
  } else if (arg === '--opacity' || arg === '-op') {
    opacity = parseFloat(args[++i]);
  } else if (arg === '--color' || arg === '-c') {
    color = args[++i];
  } else if (arg === '--font-size' || arg === '-fs') {
    fontSize = parseInt(args[++i]);
  } else if (arg === '--font-weight' || arg === '-fw') {
    fontWeight = args[++i].toLowerCase();
  } else if (arg === '--warn-overwrite' || arg === '-wo') {
    warnOverwrite = args[++i].toLowerCase() !== 'false';
  } else if (arg === '--position' || arg === '-p') {
    position = args[++i].toLowerCase();
  } else if (arg === '--help' || arg === '-h') {
    console.log(`
Usage: waterboy -i <input> -t <text> [-o <output>] [-op <opacity>] [-c <color>] [-fs <size>] [-fw <weight>]

Options:
  -i, --input     Input image file (required)
  -t, --text      Watermark text (required)
  -o, --output    Output image file (default: <input>_watermarked.<ext>)
  -op, --opacity  Opacity of watermark (0-100, default: 25)
  -c, --color     Text color (hex e.g. #ff0000 or name, default: #ffffff)
  -fs, --font-size  Font size in points (default: 64; maps to available Jimp sizes)
  -fw, --font-weight  Weight: normal, bold, bolder, boldest (default: normal; maps to BLACK/WHITE variant)
  -wo, --warn-overwrite  Warn/confirm before overwrite if output exists (true/false, default: true)
  -p, --position  Watermark position: centered (default), top-left, top-right, bottom-left, bottom-right, top (top-center), bottom (bottom-center), left (left-middle), right (right-middle)
  -h, --help      Show this help
`);
    process.exit(0);
  }
}

// Continue collecting errors for required/invalid (unknown already collected in loop)

// Validate required
if (!input) errors.push('Error: --input is required. Use -h for help.');
if (!text) errors.push('Error: --text is required. Use -h for help.');

// Validate input file
if (input && !fs.existsSync(input)) {
  errors.push(`Error: Input file ${input} does not exist.`);
}

// Validate all options
if (isNaN(opacity) || opacity < 0 || opacity > 100) {
  errors.push('Error: Opacity must be a number between 0 and 100.');
}
if (isNaN(fontSize) || fontSize <= 0) {
  errors.push('Error: Font size must be a positive number.');
}
const validPositions = ['centered', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right'];
if (!validPositions.includes(position)) {
  errors.push(`Error: Invalid position "${position}". Valid: ${validPositions.join(', ')}.`);
}
const validWeights = ['normal', 'bold', 'bolder', 'boldest'];
if (!validWeights.includes(fontWeight)) {
  errors.push(`Error: Invalid font-weight "${fontWeight}". Valid: ${validWeights.join(', ')}.`);
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const ext = path.extname(input);
const defaultOutput = path.join(path.dirname(input), path.basename(input, ext) + '_watermarked' + ext);
output = output || defaultOutput;

// Check for overwrite if warn enabled
if (warnOverwrite && fs.existsSync(output)) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(`Output file ${output} exists. Overwrite? (y/N): `, (answer) => {
    rl.close();
    if (answer.toLowerCase() !== 'y') {
      console.error('Overwrite cancelled. Use -o for new filename or -wo false to skip confirm.');
      process.exit(1);
    }
    // Proceed if yes
    runWatermark();
  });
} else {
  runWatermark();
}

function runWatermark() {
  (async () => {
    try {
      const image = await Jimp.read(input);
      const width = image.bitmap.width;
      const height = image.bitmap.height;
      // Map params to closest built-in Jimp bitmap font (Open Sans only)
      let sizeKey = '64';
      if (fontSize <= 12) sizeKey = '16';
      else if (fontSize <= 24) sizeKey = '32';
      else if (fontSize <= 48) sizeKey = '32';
      else if (fontSize >= 100) sizeKey = '128';
      // Bold/weight -> BLACK variant
      const variant = fontWeight.includes('bold') ? 'BLACK' : 'WHITE';
      const fontKey = `SANS_${sizeKey}_${variant}`;
      let fontPath = fonts[fontKey] || fonts.SANS_64_BLACK;
      if (!fonts[fontKey]) console.warn(`Warning: Mapped font ${fontKey} not exact, using default.`);
      const font = await loadFont(fontPath);
      // Calculate text size
      const textWidth = measureText(font, text);
      const textHeight = measureTextHeight(font, text, width);
      // Position logic (padding 20px from edges for non-center)
      const pad = 20;
      let x, y;
      switch (position) {
        case 'top-left':
          x = pad; y = pad;
          break;
        case 'top-right':
          x = width - textWidth - pad; y = pad;
          break;
        case 'bottom-left':
          x = pad; y = height - textHeight - pad;
          break;
        case 'bottom-right':
          x = width - textWidth - pad; y = height - textHeight - pad;
          break;
        case 'top':
          x = (width - textWidth) / 2; y = pad;
          break;
        case 'bottom':
          x = (width - textWidth) / 2; y = height - textHeight - pad;
          break;
        case 'left':
          x = pad; y = (height - textHeight) / 2;
          break;
        case 'right':
          x = width - textWidth - pad; y = (height - textHeight) / 2;
          break;
        case 'centered':
        default:
          x = (width - textWidth) / 2; y = (height - textHeight) / 2;
      }
      x = Math.max(0, Math.min(x, width - textWidth));
      y = Math.max(0, Math.min(y, height - textHeight));
      // Create transparent layer for watermark (with shadow for visibility)
      const watermark = new Jimp({ width, height, color: 0x00000000 });
      // Shadow: black offset print
      watermark.print({ font, x: x + 2, y: y + 2, text });
      // Main text
      watermark.print({ font, x, y, text });
      // Set custom color by scanning (preserve alpha)
      const hex = color.startsWith('#') ? color : '#' + color;
      const targetColor = Jimp.cssColorToHex ? Jimp.cssColorToHex(hex) : parseInt(hex.replace('#', ''), 16);
      watermark.scan(0, 0, width, height, (x, y, idx) => {
        const a = watermark.bitmap.data[idx + 3];
        if (a > 0) {
          watermark.bitmap.data[idx] = (targetColor >> 16) & 255;
          watermark.bitmap.data[idx + 1] = (targetColor >> 8) & 255;
          watermark.bitmap.data[idx + 2] = targetColor & 255;
        }
      });
      // Set opacity
      watermark.opacity(opacity / 100);
      // Composite onto original
      image.composite(watermark, 0, 0);
      await image.write(output);
      console.log(`Watermark added successfully: ${output}`);
    } catch (error) {
      console.error('Error adding watermark:', error.message);
      process.exit(1);
    }
  })();
}
