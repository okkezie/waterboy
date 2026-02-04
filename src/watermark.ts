import type { WatermarkConfig } from './types';

import * as fs from 'fs';

export class WatermarkService {
  private config: WatermarkConfig;

  constructor(config: WatermarkConfig) {
    this.config = config;
  }

  async addWatermark(): Promise<void> {
    const { input, text, output, opacity, color, fontSize, fontWeight, position } = this.config;
    // Dynamic for CJS libs
    const jpegMod = await import('jpeg-js');
    const pngMod = await import('pngjs');
    const jpeg = jpegMod.default || jpegMod;
    const PNG = pngMod.PNG || pngMod;
    try {
      const image = this.loadImage(input!, jpeg, PNG);
      const width: number = image.width;
      const height: number = image.height;
      // Arial-like sans font size
      let fontScale = Math.floor(fontSize / 16) || 4;
      // Support multi-line text
      const lines = text!.split('\n');
      const lineHeight = fontScale * 12;
      const textHeight = lines.length * lineHeight;
      // Calc max line width for position
      let maxLineWidth = 0;
      for (const line of lines) {
        maxLineWidth = Math.max(maxLineWidth, line.length * fontScale * 8);
      }
      // Position logic
      const pad: number = 20;
      let x: number, y: number;
      switch (position) {
        case 'top-left':
          x = pad; y = pad;
          break;
        case 'top-right':
          x = width - maxLineWidth - pad; y = pad;
          break;
        case 'bottom-left':
          x = pad; y = height - textHeight - pad;
          break;
        case 'bottom-right':
          x = width - maxLineWidth - pad; y = height - textHeight - pad;
          break;
        case 'top':
          x = (width - maxLineWidth) / 2; y = pad;
          break;
        case 'bottom':
          x = (width - maxLineWidth) / 2; y = height - textHeight - pad;
          break;
        case 'left':
          x = pad; y = (height - textHeight) / 2;
          break;
        case 'right':
          x = width - maxLineWidth - pad; y = (height - textHeight) / 2;
          break;
        case 'centered':
        default:
          x = (width - maxLineWidth) / 2; y = (height - textHeight) / 2;
      }
      x = Math.max(0, Math.min(x, width - maxLineWidth));
      y = Math.max(0, Math.min(y, height - textHeight));
      // Create layer with multi-line
      const watermark = this.createWatermarkLayer(width, height, lines, x, y, maxLineWidth, textHeight, color, fontScale);
      // Opacity
      this.applyOpacity(watermark, opacity / 100);
      // Composite
      this.composite(image, watermark);
      // Save
      this.saveImage(image, output!, PNG, jpeg);
      console.log(`Watermark added successfully: ${output}`);
    } catch (error: any) {
      console.error('Error adding watermark:', error.message);
      process.exit(1);
    }
  }

  private loadImage(filePath: string, jpeg: any, PNG: any): any {
    const data = fs.readFileSync(filePath);
    const ext = filePath.toLowerCase().endsWith('.png') ? '.png' : '.jpg';
    if (ext === '.jpg') {
      const decoded = jpeg.decode(data, { useTArray: true });
      return {
        data: Buffer.from(decoded.data),
        width: decoded.width,
        height: decoded.height
      };
    } else {
      const png = PNG.sync.read(data);
      return {
        data: png.data,
        width: png.width,
        height: png.height
      };
    }
  }

  private createWatermarkLayer(width: number, height: number, lines: string[], tx: number, ty: number, tw: number, th: number, color: string, scale: number): any {
    const layer = {
      data: Buffer.alloc(width * height * 4, 0),
      width,
      height
    };
    // Parse color
    let r = 255, g = 255, b = 255;
    const hex = color.startsWith('#') ? color : '#' + color;
    if (hex.length >= 7) {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
    // Arial-like 5x7 bitmap (sans-serif)
    const font5x7: { [key: string]: number[] } = {
      'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
      'B': [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
      'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
      'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
      'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
      'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
      'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
      'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
      'I': [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
      'J': [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
      'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
      'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
      'M': [0b10001, 0b11011, 0b10101, 0b10001, 0b10001, 0b10001, 0b10001],
      'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
      'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
      'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
      'Q': [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
      'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
      'S': [0b01110, 0b10001, 0b10000, 0b01110, 0b00001, 0b10001, 0b01110],
      'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
      'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
      'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
      'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
      'X': [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
      'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
      'Z': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
      '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
      '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
      '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
      '3': [0b01110, 0b10001, 0b00001, 0b00110, 0b00001, 0b10001, 0b01110],
      '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
      '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
      '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
      '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b10000],
      '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
      '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b10001, 0b01110],
      ' ': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000],
    };
    // Draw multi-line
    let cy = ty;
    for (const line of lines) {
      let cx = tx;
      const upperLine = line.toUpperCase();
      for (let ci = 0; ci < upperLine.length; ci++) {
        const ch = upperLine[ci];
        const pattern = font5x7[ch] || font5x7[' '];
        for (let dy = 0; dy < 7; dy++) {
          const row = pattern[dy] || 0;
          for (let dx = 0; dx < 5; dx++) {
            if ((row & (1 << (4 - dx))) !== 0) {
              for (let sy = 0; sy < scale; sy++) {
                for (let sx = 0; sx < scale; sx++) {
                  const lx = cx + dx * scale + sx;
                  const ly = cy + dy * scale + sy;
                  if (lx < 0 || lx >= width || ly < 0 || ly >= height) continue;
                  const idx = (ly * width + lx) * 4;
                  layer.data[idx] = r;
                  layer.data[idx + 1] = g;
                  layer.data[idx + 2] = b;
                  layer.data[idx + 3] = 200;
                }
              }
            }
          }
        }
        cx += 6 * scale;
      }
      cy += 12 * scale; // line spacing
    }
    return layer;
  }

  private applyOpacity(image: any, op: number): void {
    for (let i = 3; i < image.data.length; i += 4) {
      image.data[i] = Math.floor(image.data[i] * Math.max(0, Math.min(1, op)));
    }
  }

  private composite(base: any, overlay: any): void {
    for (let i = 0; i < base.data.length; i += 4) {
      const oa = overlay.data[i + 3] / 255;
      if (oa > 0) {
        base.data[i] = Math.floor(base.data[i] * (1 - oa) + overlay.data[i] * oa);
        base.data[i + 1] = Math.floor(base.data[i + 1] * (1 - oa) + overlay.data[i + 1] * oa);
        base.data[i + 2] = Math.floor(base.data[i + 2] * (1 - oa) + overlay.data[i + 2] * oa);
      }
    }
  }

  private saveImage(image: any, filePath: string, PNG: any, jpeg: any): void {
    const ext = filePath.toLowerCase().endsWith('.png') ? '.png' : '.jpg';
    if (ext === '.png') {
      const png = new PNG({ width: image.width, height: image.height });
      png.data = image.data;
      const buffer = PNG.sync.write(png);
      fs.writeFileSync(filePath, buffer);
    } else {
      const encoded = jpeg.encode({ data: new Uint8Array(image.data), width: image.width, height: image.height }, 80);
      fs.writeFileSync(filePath, encoded.data);
    }
  }
}
