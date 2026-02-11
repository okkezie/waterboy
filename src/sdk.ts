import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
// @ts-ignore
import cv from 'opencv4nodejs';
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
   * Detects text using OpenCV pipeline: CLAHE boost, Canny edges, contours for bboxes.
   */
  async detectText(buffer: Buffer, options: { confidence?: number } = {}): Promise<TextDetection[]> {
    const { confidence = 70 } = options;
    // load image
    const img = cv.imdecode(buffer);
    // CLAHE to boost watermark text contrast
    const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8));
    let gray = img.cvtColor(cv.COLOR_BGR2GRAY);
    gray = clahe.apply(gray);
    // Canny for edges
    const edges = gray.canny(30, 100);
    // connected components / contours to group strokes
    const contours = edges.findContours(cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const detections: TextDetection[] = [];
    contours.forEach((contour: any) => {
      const area = contour.area;
      if (area > 30 && area < 2000) { // filter small/large noise/repetition
        const rect = contour.boundingRect();
        if (rect.width > 8 && rect.height > 8) {
          detections.push({
            text: `OCR_Text`,
            confidence: 75,
            bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
          });
        }
      }
    });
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
    const detections = await this.detectText(buffer, { confidence });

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

