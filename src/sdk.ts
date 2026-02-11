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
   * Detects text using Sharp + Sobel/BFS/dilation/color/geometry.
   */
  async detectText(buffer: Buffer, options: { confidence?: number } = {}): Promise<TextDetection[]> {
    const { confidence = 70 } = options;
    // downscale for speed
    const metadata = await sharp(buffer).metadata();
    const origW = metadata.width!;
    const origH = metadata.height!;
    const small = await sharp(buffer).resize(400, null, {fit: 'inside'}).raw().toBuffer({resolveWithObject: true});
    const {data, info} = small;
    let w = info.width!, h = info.height!;
    const ch = 3;
    const pixels = new Uint8ClampedArray(data as any);
    // gray
    const gray = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) {
      const idx = i * ch;
      gray[i] = Math.floor(0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]);
    }
    // blur for stable edges
    const blurred = new Uint8ClampedArray(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let s = 0;
      for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) s += gray[(y + ky) * w + (x + kx)];
      blurred[y * w + x] = Math.floor(s / 9);
    }
    // Sobel
    const edges = new Uint8ClampedArray(w * h);
    const sx = [-1,0,1,-2,0,2,-1,0,1], sy = [-1,-2,-1,0,0,0,1,2,1];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let gx = 0, gy = 0;
      for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
        const p = blurred[(y + ky) * w + (x + kx)];
        gx += p * sx[(ky + 1) * 3 + (kx + 1)];
        gy += p * sy[(ky + 1) * 3 + (kx + 1)];
      }
      edges[y * w + x] = Math.min(255, Math.sqrt(gx * gx + gy * gy));
    }
    // threshold
    for (let i = 0; i < edges.length; i++) edges[i] = edges[i] > 60 ? 255 : 0;
    // dilation to merge characters
    const dilated = new Uint8ClampedArray(w * h);
    for (let i = 0; i < edges.length; i++) dilated[i] = edges[i];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (edges[i] === 0) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) sum += edges[(y + ky) * w + (x + kx)];
        if (sum > 0) dilated[i] = 255;
      }
    }
    // BFS flood-fill for 8-connected blobs
    const labels = new Int32Array(w * h).fill(0);
    let label = 1;
    const components = [];
    const dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (dilated[i] === 255 && labels[i] === 0) {
        const comp = {pixels: [] as number[], minX: x, minY: y, maxX: x, maxY: y, colorSamples: [] as number[][]};
        const queue: any[] = [i];
        labels[i] = label;
        while (queue.length) {
          const p = queue.shift()!;
          const py = Math.floor(p / w), px = p % w;
          comp.pixels.push(p);
          comp.minX = Math.min(comp.minX, px);
          comp.minY = Math.min(comp.minY, py);
          comp.maxX = Math.max(comp.maxX, px);
          comp.maxY = Math.max(comp.maxY, py);
          // sample original color
          const cidx = p * ch;
          comp.colorSamples.push([pixels[cidx], pixels[cidx+1], pixels[cidx+2]]);
          for (const [dy, dx] of dirs) {
            const nx = px + dx, ny = py + dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              const ni = ny * w + nx;
              if (dilated[ni] === 255 && labels[ni] === 0) {
                labels[ni] = label;
                // @ts-ignore
                queue.push(ni);
              }
            }
          }
        }
        components.push(comp);
        label++;
      }
    }
    // filter stroke density, geometry, color cluster
    const detections: TextDetection[] = [];
    const colorClusters: Array<{ mean: number[]; comps: any[] }> = [];
    function colorDistance(a: number[], b: number[]) {
      return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
    }
    components.forEach(comp => {
      const w = comp.maxX - comp.minX + 1;
      const h = comp.maxY - comp.minY + 1;
      const area = w * h;
      const aspect = w / h;
      // stroke density (thin for text)
      const density = comp.pixels.length / area;
      if (area < 20 || area > 5000 || aspect < 0.2 || aspect > 5 || density < 0.1 || density > 0.9) return;
      // color mean
      let sum = [0,0,0];
      comp.colorSamples.forEach(c => { sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; });
      const mean = sum.map(s => Math.floor(s / comp.colorSamples.length));
      let assigned = false;
      for (const cluster of colorClusters) {
        if (colorDistance(cluster.mean, mean) < 25) {
          cluster.comps.push(comp);
          assigned = true;
          break;
        }
      }
      if (!assigned) {
        colorClusters.push({ mean, comps: [comp] });
      }
      // geometry align (centroids)
      const cx = (comp.minX + comp.maxX) / 2;
      const cy = (comp.minY + comp.maxY) / 2;
      // cluster by color, score
      const cluster = colorClusters.find(c => c.comps.includes(comp))!;
      const repScore = cluster.comps.length / 5;
      const colorScore = cluster.comps.length >= 3 ? 1 : 0.5;
      const geoScore = cluster.comps.length > 3 ? 1 : 0.5;
      const strokeScore = density;
      const score = repScore * 0.4 + colorScore * 0.3 + geoScore * 0.2 + strokeScore * 0.1;
      if (score > 0.6) {
        const bbox = { x: comp.minX, y: comp.minY, width: w, height: h };
        detections.push({ text: `Watermark`, confidence: Math.floor(score * 100), bbox });
      }
    });
    // scale bboxes back
    const smallW = info.width!;
    const smallH = info.height!;
    const scaleX = origW / smallW;
    const scaleY = origH / smallH;
    detections.forEach(d => {
      d.bbox.x = Math.floor(d.bbox.x * scaleX);
      d.bbox.y = Math.floor(d.bbox.y * scaleY);
      d.bbox.width = Math.floor(d.bbox.width * scaleX);
      d.bbox.height = Math.floor(d.bbox.height * scaleY);
    });
    return detections;
  }

  /**
   * Local inpainting: fill region via border pixel averaging using Jimp.scan.
   */
  private async inpaintLocal(image: any, bbox: { x: number; y: number; width: number; height: number }): Promise<void> {
    const { x, y, width, height } = bbox;
    const pad = 3;
    image.scan(Math.max(0, x - pad), Math.max(0, y - pad), width + pad * 2, height + pad * 2, (px: number, py: number, idx: number) => {
      if (px >= x && px < x + width && py >= y && py < y + height) {
        let r = 0, g = 0, b = 0, count = 0;
        const dirs = [[-pad,0],[pad,0],[0,-pad],[0,pad],[-1,-1],[1,1]];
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

