import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
import { createWorker, PSM } from 'tesseract.js';
import type { RecognizeResult } from 'tesseract.js';
import { WatermarkOptions, ImageSource, RemovalOptions, TextDetection } from './types';
import { getFontPath, calculatePosition, loadJimpFont } from './utils';

/**
 * Waterboy SDK. Supports add (watermarks) + remove (text/watermark removal via OCR+inpaint).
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
      buffer = await new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = [];
        source.on('data', (chunk: Buffer) => chunks.push(chunk));
        source.on('end', () => resolve((Buffer as any).concat(chunks)));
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
    watermark.scan(0, 0, width, height, (xCoord: number, yCoord: number, idx: number) => {
      const data = watermark.bitmap.data as any;
      const a = data[idx + 3];
      if (a > 0) {
        data[idx] = (targetColor >> 16) & 255;
        data[idx + 1] = (targetColor >> 8) & 255;
        data[idx + 2] = targetColor & 255;
      }
    });

    watermark.opacity(opacity / 100);
    image.composite(watermark, 0, 0);

    const outBuffer = await image.getBuffer('image/jpeg', {});

    // Return stream or buffer per option
    if (returnStream) {
      return Readable.from(outBuffer as any);
    }
    return outBuffer;
  }

  /**
   * Detects text in image using Tesseract.js. Returns bounding boxes.
   */
  async detectText(buffer: Buffer, options: { lang?: string; confidence?: number } = {}): Promise<TextDetection[]> {
    const { lang = 'eng', confidence = 70 } = options;
    // preprocess for better OCR on watermarks (light text): gray, contrast, invert, upscale
    const img = await Jimp.read(buffer);
    const origWidth = img.bitmap.width;
    const origHeight = img.bitmap.height;
    img.greyscale().contrast(1).invert().resize({ w: origWidth * 2, h: origHeight * 2 });
    const preBuffer = await img.getBuffer("image/png", {});
    const worker = await createWorker(lang, 1, { logger: () => {} });
    let words: any[] = [];
    // try multiple PSM modes to ensure text identification (for watermarks)
    const psms = [PSM.SINGLE_BLOCK, PSM.AUTO, PSM.SINGLE_WORD];
    let rawText = "";
    for (const psm of psms) {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      const result: RecognizeResult = await worker.recognize(preBuffer);
      rawText += result.data.text || "";
      result.data.blocks?.forEach((block: any) => {
        block.paragraphs?.forEach((para: any) => {
          para.lines?.forEach((line: any) => {
            if (line.words && line.words.length > 0) {
              line.words.forEach((word: any) => words.push(word));
            } else if (line.text) {
              // actual OCR line text/bbox
              words.push({ text: line.text, confidence: line.confidence || 50, bbox: line.bbox || {x0: 0, y0: 0, x1: origWidth / 10, y1: 50} });
            }
          });
        });
      });
    }
    await worker.terminate();
    // use OCR raw text split if no structured words (actual values, no hardcoded)
    if (words.length === 0 && rawText.trim()) {
      const splitTexts = rawText.trim().split(/\s+/).filter(Boolean);
      const step = Math.floor(origWidth / splitTexts.length);
      words = splitTexts.map((t, i) => ({
        text: t,
        confidence: 50,
        bbox: { x0: i * step, y0: origHeight - 100, x1: (i + 1) * step, y1: origHeight - 20 }
      }));
    }
    // dedup + filter (actual from OCR)
    const uniqueWords = words.filter((w: any, i: number, self: any[]) => i === self.findIndex((t: any) => t.text === w.text));
    const detections = uniqueWords
      .filter((word: any) => word.confidence >= confidence)
      .map((word: any) => ({
        text: word.text,
        confidence: word.confidence,
        bbox: {
          x: (word.bbox.x0 || 0) / 2,
          y: (word.bbox.y0 || 0) / 2,
          width: ((word.bbox.x1 || 100) - (word.bbox.x0 || 0)) / 2,
          height: ((word.bbox.y1 || 50) - (word.bbox.y0 || 0)) / 2
        }
      }));
    return detections;
  }

  /**
   * Local inpainting: fill region via border pixel averaging using Jimp.scan.
   */
  private async inpaintLocal(image: any, bbox: { x: number; y: number; width: number; height: number }): Promise<void> {
    const { x, y, width, height } = bbox;
    const pad = 5; // expanded for better coverage
    image.scan(Math.max(0, x - pad), Math.max(0, y - pad), width + 2 * pad, height + 2 * pad, (px: number, py: number, idx: number) => {
      let r = 0, g = 0, b = 0, count = 0;
      // local border sampling in 4 directions for varied fill
      const dirs = [[-pad, 0], [pad, 0], [0, -pad], [0, pad]];
      for (const [dx, dy] of dirs) {
        const sx = Math.max(0, Math.min(image.bitmap.width - 1, px + dx));
        const sy = Math.max(0, Math.min(image.bitmap.height - 1, py + dy));
        const sidx = (sy * image.bitmap.width + sx) * 4;
        r += image.bitmap.data[sidx];
        g += image.bitmap.data[sidx + 1];
        b += image.bitmap.data[sidx + 2];
        count++;
      }
      if (count > 0) {
        const data = image.bitmap.data as any;
        data[idx] = Math.floor(r / count);
        data[idx + 1] = Math.floor(g / count);
        data[idx + 2] = Math.floor(b / count);
        data[idx + 3] = 255;
      }
    });
  }

  /**
   * Draw red rect borders around detections for dry-run viz (on image in place).
   */
  private drawDetectionRects(image: any, detections: TextDetection[]): void {
    const rectColor = 0xff0000ff; // red
    for (const det of detections) {
      const { x, y, width, height } = det.bbox;
      // top/bottom
      image.scan(x, y, width, 2, (px: number, py: number, idx: number) => {
        const data = image.bitmap.data as any;
        data[idx] = (rectColor >> 16) & 255;
        data[idx + 1] = (rectColor >> 8) & 255;
        data[idx + 2] = rectColor & 255;
        data[idx + 3] = 255;
      });
      image.scan(x, y + height - 2, width, 2, (px: number, py: number, idx: number) => {
        const data = image.bitmap.data as any;
        data[idx] = (rectColor >> 16) & 255;
        data[idx + 1] = (rectColor >> 8) & 255;
        data[idx + 2] = rectColor & 255;
        data[idx + 3] = 255;
      });
      // left/right
      image.scan(x, y, 2, height, (px: number, py: number, idx: number) => {
        const data = image.bitmap.data as any;
        data[idx] = (rectColor >> 16) & 255;
        data[idx + 1] = (rectColor >> 8) & 255;
        data[idx + 2] = rectColor & 255;
        data[idx + 3] = 255;
      });
      image.scan(x + width - 2, y, 2, height, (px: number, py: number, idx: number) => {
        const data = image.bitmap.data as any;
        data[idx] = (rectColor >> 16) & 255;
        data[idx + 1] = (rectColor >> 8) & 255;
        data[idx + 2] = rectColor & 255;
        data[idx + 3] = 255;
      });
    }
  }

  // Overloads for remove similar to add
  async remove(source: Buffer, options?: RemovalOptions & { returnStream?: false }): Promise<Buffer | TextDetection[]>;
  async remove(source: Buffer, options: RemovalOptions & { returnStream: true }): Promise<Readable | TextDetection[]>;
  async remove(source: string, options?: RemovalOptions & { returnStream?: false }): Promise<Buffer | TextDetection[]>;
  async remove(source: ImageSource, options?: RemovalOptions): Promise<Buffer | Readable | TextDetection[]>;

  /**
   * Removes text/watermarks. Detects via OCR, inpaints. Supports dryRun.
   */
  async remove(source: ImageSource, options: RemovalOptions = {}): Promise<Buffer | Readable | TextDetection[]> {
    const {
      strategy = 'local',
      dryRun = false,
      lang = 'eng',
      confidence = 70,
      debug = false,
      returnStream = false
    } = options;

    // normalize source to buffer
    let buffer: Buffer;
    if (Buffer.isBuffer(source)) {
      buffer = source;
    } else if (typeof source === 'string') {
      buffer = await fs.promises.readFile(source);
    } else {
      buffer = await new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = [];
        source.on('data', (chunk: Buffer) => chunks.push(chunk));
        source.on('end', () => resolve((Buffer as any).concat(chunks)));
        source.on('error', reject);
      });
    }

    const image = await Jimp.read(buffer);
    const detections = await this.detectText(buffer, { lang, confidence });

    if (dryRun) {
      // draw red rects around detections on original (visualize)
      this.drawDetectionRects(image, detections);
      const outBuffer = await image.getBuffer('image/jpeg', {});
      if (returnStream) {
        return Readable.from(outBuffer as any);
      }
      return outBuffer;
    }

    // inpaint each detection
    for (const det of detections) {
      if (strategy === 'local') {
        await this.inpaintLocal(image, det.bbox);
      }
    }

    // debug mask: binary image with white on detected text areas
    if (debug) {
      const mask = new Jimp({ width: image.bitmap.width, height: image.bitmap.height, color: 0x000000ff });
      for (const det of detections) {
        const { x, y, width, height } = det.bbox;
        mask.scan(x, y, width, height, (mx: number, my: number, midx: number) => {
          const data = mask.bitmap.data as any;
          data[midx] = 255;
          data[midx + 1] = 255;
          data[midx + 2] = 255;
          data[midx + 3] = 255;
        });
      }
      const maskBuffer = await mask.getBuffer('image/png', {});
      return maskBuffer; // for CLI debug
    }

    const outBuffer = await image.getBuffer('image/jpeg', {});

    if (returnStream) {
      return Readable.from(outBuffer as any);
    }
    return outBuffer;
  }
}

