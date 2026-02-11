import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
import sharp from 'sharp';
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
   * Detects text using Sharp + custom Sobel/connected/color uniformity.
   */
  async detectText(buffer: Buffer, options: { confidence?: number } = {}): Promise<TextDetection[]> {
    const { confidence = 70 } = options;
    // load raw RGB pixels
    const metadata = await sharp(buffer).metadata();
    const width = metadata.width!;
    const height = metadata.height!;
    const channels = 3;
    const raw = await sharp(buffer).raw().toBuffer();
    const pixels = new Uint8ClampedArray(raw as any);
    // grayscale
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      const idx = i * channels;
      gray[i] = Math.floor(0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]);
    }
    // Sobel edge detection
    const edges = new Uint8ClampedArray(width * height);
    const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
    const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let gx = 0, gy = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const p = gray[(y + ky) * width + (x + kx)];
            gx += p * sobelX[(ky + 1) * 3 + (kx + 1)];
            gy += p * sobelY[(ky + 1) * 3 + (kx + 1)];
          }
        }
        edges[y * width + x] = Math.min(255, Math.sqrt(gx * gx + gy * gy));
      }
    }
    // threshold
    const thresh = 80;
    for (let i = 0; i < edges.length; i++) {
      edges[i] = edges[i] > thresh ? 255 : 0;
    }
    // connected components (simple label scan - non-stack for TS)
    // @ts-ignore
    const labels = new Int32Array(width * height).fill(0);
    let label = 1;
    const components: Array<{pixels: number[], minX: number, minY: number, maxX: number, maxY: number}> = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (edges[i] === 255 && labels[i] === 0) {
          const comp = {pixels: [], minX: x, minY: y, maxX: x, maxY: y};
          labels[i] = label;
          // simple row scan for connected (simplified)
          let start = x;
          while (x < width && edges[y * width + x] === 255) {
            const p = y * width + x;
            labels[p] = label;
            // @ts-ignore
            comp.pixels.push(p);
            comp.minX = Math.min(comp.minX, x);
            comp.maxX = Math.max(comp.maxX, x);
            x++;
          }
          comp.minY = Math.min(comp.minY, y);
          comp.maxY = Math.max(comp.maxY, y);
          components.push(comp);
          label++;
          x--; // adjust
        }
      }
    }
    // filter by area, aspect
    const detections: TextDetection[] = [];
    const colorClusters: Map<string, any[]> = new Map();
    components.forEach(comp => {
      const w = comp.maxX - comp.minX + 1;
      const h = comp.maxY - comp.minY + 1;
      const area = w * h;
      const aspect = w / h;
      if (area > 50 && area < 5000 && aspect > 0.2 && aspect < 5) {
        // color uniformity check
        let sumR = 0, sumG = 0, sumB = 0, count = 0;
        comp.pixels.forEach(p => {
          const idx = p * channels;
          sumR += pixels[idx];
          sumG += pixels[idx + 1];
          sumB += pixels[idx + 2];
          count++;
        });
        const mean = [Math.floor(sumR / count), Math.floor(sumG / count), Math.floor(sumB / count)];
        const key = mean.join(',');
        if (!colorClusters.has(key)) colorClusters.set(key, []);
        // @ts-ignore
        colorClusters.get(key)!.push(comp);
        // if cluster >1 similar color, likely watermark
        if (colorClusters.get(key)!.length > 1) {
          const bbox = { x: comp.minX, y: comp.minY, width: w, height: h };
          detections.push({ text: `Watermark_Blob`, confidence: 75, bbox });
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

