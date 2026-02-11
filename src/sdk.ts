import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
import { WatermarkOptions, ImageSource } from './types';
import { getFontPath, calculatePosition, loadJimpFont } from './utils';

/**
 * Waterboy SDK for adding text watermarks to images using Jimp.
 * Reuses utils for modularity. Supports overloads for Buffer/stream/path input/output.
 */
export class Waterboy {
  // Overload 1: Buffer in -> Buffer out (default)
  async add(source: Buffer, options?: WatermarkOptions & { returnStream?: false }): Promise<Buffer>;
  // Overload 2: Buffer in -> Stream out
  async add(source: Buffer, options: WatermarkOptions & { returnStream: true }): Promise<Readable>;
  // Overload 3: String/path in -> Buffer out
  async add(source: string, options?: WatermarkOptions & { returnStream?: false }): Promise<Buffer>;
  // Overload 4: Stream in -> Buffer out (other combos via overload resolution)
  async add(source: Readable | string | Buffer, options?: WatermarkOptions): Promise<Buffer | Readable>;

  /**
   * Adds a text watermark. Accepts Buffer/path/stream input; returns Buffer/stream.
   * @param source - Image source (Buffer, path, or Readable)
   * @param options - Watermark options
   * @returns Promise<Buffer | Readable>
   */
  async add(source: ImageSource, options: WatermarkOptions = { text: '' } as WatermarkOptions): Promise<Buffer | Readable> {
    const {
      text,
      opacity = 25,
      color = '#ffffff',
      fontSize = 64,
      fontWeight = 'normal',
      position = 'centered',
      returnStream = false
    } = options;

    if (!text) {
      throw new Error('Text is required');
    }
    if (opacity < 0 || opacity > 100) {
      throw new Error('Opacity must be between 0 and 100');
    }
    if (fontSize <= 0) {
      throw new Error('Font size must be positive');
    }

    // Normalize source to Buffer for Jimp (streams/paths supported)
    let buffer: Buffer;
    if (Buffer.isBuffer(source)) {
      buffer = source;
    } else if (typeof source === 'string') {
      buffer = await fs.promises.readFile(source);
    } else {
      // Stream: consume to buffer
      buffer = await new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        source.on('data', chunk => chunks.push(chunk));
        source.on('end', () => resolve(Buffer.concat(chunks)));
        source.on('error', reject);
      });
    }

    const image = await Jimp.read(buffer);
    const width = image.bitmap.width;
    const height = image.bitmap.height;

    const fontPath = getFontPath(fontSize, fontWeight);
    const font = await loadJimpFont(fontPath);

    const textWidth = measureText(font, text);
    const textHeight = measureTextHeight(font, text, width);

    const { x, y } = calculatePosition(position, width, height, textWidth, textHeight);

    const watermark = new Jimp({ width, height, color: 0x00000000 });
    watermark.print({ font, x: x + 2, y: y + 2, text });
    watermark.print({ font, x, y, text });

    const hex = color.startsWith('#') ? color : '#' + color;
    const targetColor = cssColorToHex ? cssColorToHex(hex) : parseInt(hex.replace('#', ''), 16);
    watermark.scan(0, 0, width, height, (xCoord, yCoord, idx) => {
      const a = watermark.bitmap.data[idx + 3];
      if (a > 0) {
        watermark.bitmap.data[idx] = (targetColor >> 16) & 255;
        watermark.bitmap.data[idx + 1] = (targetColor >> 8) & 255;
        watermark.bitmap.data[idx + 2] = targetColor & 255;
      }
    });

    watermark.opacity(opacity / 100);
    image.composite(watermark, 0, 0);

    const outBuffer = await image.getBuffer('image/jpeg', {});

    // Return stream or buffer per option
    if (returnStream) {
      return Readable.from(outBuffer);
    }
    return outBuffer;
  }
}

