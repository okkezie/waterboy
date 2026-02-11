import { loadFont } from 'jimp';
// Jimp fonts resolved for CJS/TS
const fonts = require('jimp/fonts');
import { Position, FontWeight } from './types';

/**
 * Maps font size and weight to Jimp font key (for reusability).
 */
export function getFontPath(fontSize: number, fontWeight: FontWeight): string {
  let sizeKey = '64';
  if (fontSize <= 12) sizeKey = '16';
  else if (fontSize <= 24) sizeKey = '32';
  else if (fontSize <= 48) sizeKey = '32';
  else if (fontSize >= 100) sizeKey = '128';

  const variant = fontWeight.includes('bold') ? 'BLACK' : 'WHITE';
  const fontKey = `SANS_${sizeKey}_${variant}`;
  return fonts[fontKey as keyof typeof fonts] || fonts.SANS_64_BLACK;
}

/**
 * Calculates watermark position coordinates (reusable logic).
 */
export function calculatePosition(
  position: Position,
  width: number,
  height: number,
  textWidth: number,
  textHeight: number
): { x: number; y: number } {
  const pad = 20;
  let x: number, y: number;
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
  return { x, y };
}

/**
 * Loads Jimp font (reusable).
 */
export async function loadJimpFont(fontPath: string) {
  return await loadFont(fontPath);
}
