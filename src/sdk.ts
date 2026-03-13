import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
import { WatermarkOptions, ImageSource, BoundingBox } from './types';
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

  /**
   * Completely fills the specified regions with solid background color to hide watermark text.
   * Samples a wide border around the box to find the dominant background color.
   * @param image - Jimp image to modify in-place
   * @param boxes - Bounding boxes to fill
   */
  private inpaintRegions(image: any, boxes: BoundingBox[]): void {
    const width = image.bitmap.width;
    const height = image.bitmap.height;
    const data = image.bitmap.data;

    // Border width for sampling background (wider = more robust background detection)
    const borderWidth = 15;

    for (const box of boxes) {
      // Box bounds (clamped to image)
      const bx1 = Math.max(0, box.x);
      const by1 = Math.max(0, box.y);
      const bx2 = Math.min(width - 1, box.x + box.width - 1);
      const by2 = Math.min(height - 1, box.y + box.height - 1);

      // Sample background from a border around the box
      const samples: { r: number; g: number; b: number }[] = [];

      // Sample from area above the box
      const sampleTopY = Math.max(0, by1 - borderWidth);
      for (let x = bx1; x <= bx2; x += Math.max(1, Math.floor((bx2 - bx1) / 30))) {
        for (let y = sampleTopY; y < by1; y++) {
          const i = (y * width + x) * 4;
          samples.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      // Sample from area below the box
      const sampleBottomY = Math.min(height - 1, by2 + borderWidth);
      for (let x = bx1; x <= bx2; x += Math.max(1, Math.floor((bx2 - bx1) / 30))) {
        for (let y = by2 + 1; y <= sampleBottomY; y++) {
          const i = (y * width + x) * 4;
          samples.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      // Sample from area left of the box
      const sampleLeftX = Math.max(0, bx1 - borderWidth);
      for (let y = by1; y <= by2; y += Math.max(1, Math.floor((by2 - by1) / 30))) {
        for (let x = sampleLeftX; x < bx1; x++) {
          const i = (y * width + x) * 4;
          samples.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      // Sample from area right of the box
      const sampleRightX = Math.min(width - 1, bx2 + borderWidth);
      for (let y = by1; y <= by2; y += Math.max(1, Math.floor((by2 - by1) / 30))) {
        for (let x = bx2 + 1; x <= sampleRightX; x++) {
          const i = (y * width + x) * 4;
          samples.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      // Fallback: if no border samples, sample corners of the image
      if (samples.length === 0) {
        const cornerSamples = [
          { x: 0, y: 0 },
          { x: width - 1, y: 0 },
          { x: 0, y: height - 1 },
          { x: width - 1, y: height - 1 },
        ];
        for (const { x, y } of cornerSamples) {
          const i = (y * width + x) * 4;
          samples.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      // Compute background color using mode (most common) for solid fill
      // This ensures we pick the actual background, not a watermark color
      const quantize = (v: number) => Math.round(v / 8) * 8; // Quantize to reduce noise
      const colorCounts = new Map<string, number>();
      for (const s of samples) {
        const key = `${quantize(s.r)},${quantize(s.g)},${quantize(s.b)}`;
        colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
      }

      let bestKey = '';
      let bestCount = 0;
      for (const [key, count] of colorCounts) {
        if (count > bestCount) {
          bestCount = count;
          bestKey = key;
        }
      }

      const [bgR, bgG, bgB] = bestKey.split(',').map(v => parseInt(v, 10));

      // Completely overwrite the entire box with solid background color
      // No blending - full replacement to ensure watermark is completely hidden
      for (let y = by1; y <= by2; y++) {
        for (let x = bx1; x <= bx2; x++) {
          const idx = (y * width + x) * 4;
          data[idx] = bgR;
          data[idx + 1] = bgG;
          data[idx + 2] = bgB;
        }
      }
    }
  }

  /**
   * Draws a grid overlay on an image with numbered axes.
   * Grid squares are 20px each. Numbering starts at 0 from bottom-left.
   * @param source - Image source (Buffer, path, or Readable)
   * @param gridSize - Size of each grid square in pixels (default: 20)
   * @param gridColor - Color for grid lines (hex, default: '#888888' gray)
   * @param labelColor - Color for axis labels (hex, default: '#000000' black)
   * @param lineWidth - Width of grid lines in pixels (default: 1)
   * @returns Promise<Buffer> - Image with grid overlay
   */
  async grid(
    source: ImageSource,
    gridSize: number = 20,
    gridColor: string = '#888888',
    labelColor: string = '#000000',
    lineWidth: number = 1
  ): Promise<Buffer> {
    // Normalize source to Buffer
    let buffer: Buffer;
    if (Buffer.isBuffer(source)) {
      buffer = source;
    } else if (typeof source === 'string') {
      buffer = await fs.promises.readFile(source);
    } else {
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

    // Parse colors
    const parseHex = (hex: string) => {
      const h = hex.startsWith('#') ? hex : '#' + hex;
      const c = cssColorToHex ? cssColorToHex(h) : parseInt(h.replace('#', ''), 16);
      return { r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 };
    };
    const gridC = parseHex(gridColor);
    const labelC = parseHex(labelColor);

    // Draw vertical grid lines
    for (let x = 0; x <= width; x += gridSize) {
      for (let y = 0; y < height; y++) {
        for (let lw = 0; lw < lineWidth; lw++) {
          const px = x + lw;
          if (px < width) {
            const idx = (y * width + px) * 4;
            image.bitmap.data[idx] = gridC.r;
            image.bitmap.data[idx + 1] = gridC.g;
            image.bitmap.data[idx + 2] = gridC.b;
          }
        }
      }
    }

    // Draw horizontal grid lines
    for (let y = 0; y <= height; y += gridSize) {
      for (let x = 0; x < width; x++) {
        for (let lw = 0; lw < lineWidth; lw++) {
          const py = y + lw;
          if (py < height) {
            const idx = (py * width + x) * 4;
            image.bitmap.data[idx] = gridC.r;
            image.bitmap.data[idx + 1] = gridC.g;
            image.bitmap.data[idx + 2] = gridC.b;
          }
        }
      }
    }

    // Draw axis labels
    // X-axis labels at bottom (starting at 0 from left)
    // Y-axis labels at left (starting at 0 from bottom)
    const labelFontSize = Math.max(12, Math.min(gridSize - 2, 16));
    const labelPad = 2;

    // Draw X-axis numbers at bottom
    const numXLabels = Math.floor(width / gridSize) + 1;
    for (let i = 0; i < numXLabels; i++) {
      const label = String(i * gridSize);
      const xPos = i * gridSize + labelPad;
      const yPos = height - labelFontSize - labelPad;

      if (xPos + label.length * 6 < width) {
        // Simple text rendering using Jimp (small font)
        const labelImage = new Jimp({ width: label.length * 8, height: labelFontSize + 4, color: 0x00000000 });
        // Draw label as simple text using scan
        // For simplicity, we'll skip complex font rendering and just draw a small indicator
        // Actually, let's use Jimp's print for labels
      }
    }

    // For proper text labels, we'll use a simple approach: draw small filled rectangles
    // with number patterns. But for simplicity, let's use Jimp's font system if available
    // or skip labels and just draw tick marks with numbers via a simple approach.

    // Better approach: Create a label layer and composite
    // For now, let's skip complex text and just ensure grid lines work
    // We'll add simple number rendering using a minimal font approach

    // Draw simple numeric labels using 5x7 pixel font simulation
    const drawDigit = (img: any, digit: number, x: number, y: number, color: { r: number; g: number; b: number }) => {
      // 5x7 digit patterns (each row is 5 bits)
      const digits: number[][] = [
        [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110], // 0
        [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110], // 1
        [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111], // 2
        [0b01110, 0b10001, 0b00001, 0b00110, 0b00001, 0b10001, 0b01110], // 3
        [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010], // 4
        [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110], // 5
        [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110], // 6
        [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000], // 7
        [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110], // 8
        [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100], // 9
      ];
      const pattern = digits[digit] || digits[0];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if ((pattern[row] >> (4 - col)) & 1) {
            const px = x + col;
            const py = y + row;
            if (px < width && py < height) {
              const idx = (py * width + px) * 4;
              img.bitmap.data[idx] = color.r;
              img.bitmap.data[idx + 1] = color.g;
              img.bitmap.data[idx + 2] = color.b;
            }
          }
        }
      }
    };

    const drawNumber = (img: any, num: number, x: number, y: number, color: { r: number; g: number; b: number }) => {
      const str = String(num);
      let offsetX = 0;
      for (const char of str) {
        const digit = parseInt(char, 10);
        if (!isNaN(digit)) {
          drawDigit(img, digit, x + offsetX, y, color);
          offsetX += 7; // 5 pixel width + 2 pixel spacing
        }
      }
    };

    // Draw X-axis labels (bottom, starting at 0 from left, incrementing by 1)
    const labelY = height - 10;
    for (let i = 0; i < numXLabels && i * gridSize + 20 < width; i++) {
      const labelX = i * gridSize + 2;
      if (labelX + 20 < width && labelY + 8 < height) {
        drawNumber(image, i, labelX, labelY, labelC); // Show grid index (0, 1, 2...)
      }
    }

    // Draw Y-axis labels (left, starting at 0 from bottom, incrementing by 1)
    const numYLabels = Math.floor(height / gridSize) + 1;
    const labelX = 2;
    for (let i = 0; i < numYLabels && i * gridSize + 10 < height; i++) {
      const labelYPos = height - (i * gridSize) - 10;
      if (labelYPos > 0 && labelYPos + 8 < height) {
        drawNumber(image, i, labelX, labelYPos, labelC); // Show grid index (0, 1, 2...)
      }
    }

    const outBuffer = await image.getBuffer('image/jpeg', {});
    return outBuffer;
  }

  /**
   * Removes a specific rectangular region using the provided grid coordinates.
   * Grid coordinates are multiplied by gridSize to get pixel coordinates.
   * @param source - Image source (Buffer, path, or Readable)
   * @param x1 - Left X grid coordinate (0 at left)
   * @param y1 - Bottom Y grid coordinate (0 at bottom)
   * @param x2 - Right X grid coordinate (0 at left)
   * @param y2 - Top Y grid coordinate (0 at bottom)
   * @param gridSize - Size of each grid square in pixels (default: 20)
   * @returns Promise<Buffer> - Image with region removed
   */
  async removeAt(
    source: ImageSource,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    gridSize: number = 20
  ): Promise<Buffer> {
    // Normalize source to Buffer
    let buffer: Buffer;
    if (Buffer.isBuffer(source)) {
      buffer = source;
    } else if (typeof source === 'string') {
      buffer = await fs.promises.readFile(source);
    } else {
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

    // Convert grid coordinates to pixel coordinates
    // Grid x=0 is at left, so multiply by gridSize
    const pixelX1 = x1 * gridSize;
    const pixelX2 = (x2 + 1) * gridSize; // +1 to include the full grid cell

    // Grid y=0 is at bottom, so convert to image coords (0 at top)
    const pixelY1 = height - ((y2 + 1) * gridSize); // Top of region
    const pixelY2 = height - (y1 * gridSize);       // Bottom of region

    // Clamp to image bounds
    const bx1 = Math.max(0, Math.min(pixelX1, width - 1));
    const by1 = Math.max(0, Math.min(pixelY1, height - 1));
    const bx2 = Math.max(0, Math.min(pixelX2, width - 1));
    const by2 = Math.max(0, Math.min(pixelY2, height - 1));

    // Create a single box for inpainting
    const box: BoundingBox = {
      x: Math.min(bx1, bx2),
      y: Math.min(by1, by2),
      width: Math.abs(bx2 - bx1),
      height: Math.abs(by2 - by1),
    };

    // Skip if box is too small
    if (box.width < 1 || box.height < 1) {
      return await image.getBuffer('image/jpeg', {});
    }

    // Use inpaintRegions for this single box
    this.inpaintRegions(image, [box]);

    const outBuffer = await image.getBuffer('image/jpeg', {});
    return outBuffer;
  }
}

