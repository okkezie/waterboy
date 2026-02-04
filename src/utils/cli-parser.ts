import type { CliOptions } from '../types.ts';
import * as fsMod from 'fs';
import * as pathMod from 'path';

const knownFlags = ['--input', '-i', '--text', '-t', '--output', '-o', '--opacity', '-op', '--color', '-c', '--font-size', '-fs', '--font-weight', '-fw', '--warn-overwrite', '-wo', '--position', '-p', '--help', '-h'];

const validPositions = ['centered', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right'];
const validWeights = ['normal', 'bold', 'bolder', 'boldest'];

export function parseArgs(args: string[]): CliOptions {
  let input: string | undefined;
  let text: string | undefined;
  let output: string | undefined;
  let opacity = 25;
  let color = '#ffffff';
  let fontSize = 64;
  let fontWeight = 'normal';
  let warnOverwrite = true;
  let position = 'centered';

  const errors: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg: string = args[i];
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

  // Validate required
  if (!input) errors.push('Error: --input is required. Use -h for help.');
  if (!text) errors.push('Error: --text is required. Use -h for help.');

  // Validate input file
  if (input && !fsMod.existsSync(input)) {
    errors.push(`Error: Input file ${input} does not exist.`);
  }

  // Validate all options
  if (isNaN(opacity) || opacity < 0 || opacity > 100) {
    errors.push('Error: Opacity must be a number between 0 and 100.');
  }
  if (isNaN(fontSize) || fontSize <= 0) {
    errors.push('Error: Font size must be a positive number.');
  }
  if (!validPositions.includes(position)) {
    errors.push(`Error: Invalid position "${position}". Valid: ${validPositions.join(', ')}.`);
  }
  if (!validWeights.includes(fontWeight)) {
    errors.push(`Error: Invalid font-weight "${fontWeight}". Valid: ${validWeights.join(', ')}.`);
  }

  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  return {
    input,
    text,
    output,
    opacity,
    color,
    fontSize,
    fontWeight,
    warnOverwrite,
    position
  };
}

export function getDefaultOutput(input: string): string {
  const ext = pathMod.extname(input);
  return pathMod.join(pathMod.dirname(input), pathMod.basename(input, ext) + '_watermarked' + ext);
}
