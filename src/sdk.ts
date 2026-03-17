import { Jimp, measureText, measureTextHeight, cssColorToHex } from 'jimp';
import { Readable } from 'stream';
import fs from 'fs';
import path from 'path';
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
   * Adds a text or image watermark. Accepts Buffer/path/stream input; returns Buffer/stream.
   * Supports single and tiled watermarks.
   * @param source - Image source (Buffer, path, or Readable)
   * @param options - Watermark options
   * @returns Promise<Buffer | Readable>
   */
  async add(source: ImageSource, options: WatermarkOptions = {} as WatermarkOptions): Promise<Buffer | Readable> {
    const {
      text,
      opacity = 50,
      color = '#ffffff',
      fontSize = 64,
      fontWeight = 'normal',
      position = 'centered',
      returnStream = false,
      image,
      imageSize = 40,
      rotation = 0,
      tiled = false,
      tileRotation = -45,
      tileOpacity = 10,
      tileColor,
      tileImageSize = 10
    } = options;

    // Validate: must have either text or image
    if (!text && !image) {
      throw new Error('Either text or image is required');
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

    const imageSource = await Jimp.read(buffer);
    const width = imageSource.bitmap.width;
    const height = imageSource.bitmap.height;

    // Create watermark layer
    let watermarkLayer: any;

    if (image) {
      // Image watermark
      watermarkLayer = await this.createImageWatermark(imageSource, image, {
        imageSize: tiled ? tileImageSize : imageSize,
        rotation: tiled ? tileRotation : rotation,
        opacity: tiled ? tileOpacity : opacity,
        tiled
      });
    } else {
      // Text watermark
      watermarkLayer = await this.createTextWatermark(imageSource, text!, {
        opacity: tiled ? tileOpacity : opacity,
        color: tiled ? (tileColor || color) : color,
        fontSize,
        fontWeight,
        position,
        rotation: tiled ? tileRotation : rotation,
        tiled
      });
    }

    imageSource.composite(watermarkLayer, 0, 0);

    const outBuffer = await imageSource.getBuffer('image/jpeg', {});

    // Return stream or buffer per option
    if (returnStream) {
      return Readable.from(outBuffer);
    }
    return outBuffer;
  }

  /**
   * Creates a text watermark layer.
   */
  private async createTextWatermark(
    sourceImage: any,
    text: string,
    options: {
      opacity: number;
      color: string;
      fontSize: number;
      fontWeight: string;
      position: string;
      rotation: number;
      tiled: boolean;
    }
  ): Promise<any> {
    const width = sourceImage.bitmap.width;
    const height = sourceImage.bitmap.height;

    const fontPath = getFontPath(options.fontSize, options.fontWeight as any);
    const font = await loadJimpFont(fontPath);

    const textWidth = measureText(font, text);
    const textHeight = measureTextHeight(font, text, width);

    if (options.tiled) {
      // Create tiled text watermark
      const tileLayer = new Jimp({ width, height, color: 0x00000000 });
      
      // Create a single tile with the text
      const tileSize = Math.max(textWidth, textHeight) * 2;
      const tile = new Jimp({ width: tileSize, height: tileSize, color: 0x00000000 });
      
      const tileX = (tileSize - textWidth) / 2;
      const tileY = (tileSize - textHeight) / 2;
      
      // Draw text with shadow
      tile.print({ font, x: tileX + 2, y: tileY + 2, text });
      tile.print({ font, x: tileX, y: tileY, text });
      
      // Apply color
      const hex = options.color.startsWith('#') ? options.color : '#' + options.color;
      const targetColor = cssColorToHex ? cssColorToHex(hex) : parseInt(hex.replace('#', ''), 16);
      tile.scan(0, 0, tileSize, tileSize, (x, y, idx) => {
        const a = tile.bitmap.data[idx + 3];
        if (a > 0) {
          tile.bitmap.data[idx] = (targetColor >> 16) & 255;
          tile.bitmap.data[idx + 1] = (targetColor >> 8) & 255;
          tile.bitmap.data[idx + 2] = targetColor & 255;
        }
      });
      
      tile.opacity(options.opacity / 100);
      
      // Rotate the tile if needed
      if (options.rotation !== 0) {
        tile.rotate({ deg: options.rotation, mode: false });
      }
      
      // Tile across the image
      const rotatedTileSize = options.rotation !== 0 ? tileSize * 1.5 : tileSize;
      const spacing = rotatedTileSize * 0.7;
      
      for (let y = -rotatedTileSize; y < height + rotatedTileSize; y += spacing) {
        for (let x = -rotatedTileSize; x < width + rotatedTileSize; x += spacing) {
          tileLayer.composite(tile, x, y);
        }
      }
      
      return tileLayer;
    } else {
      // Single text watermark
      const watermark = new Jimp({ width, height, color: 0x00000000 });
      
      const { x, y } = calculatePosition(options.position as any, width, height, textWidth, textHeight);
      
      // Draw text with shadow
      watermark.print({ font, x: x + 2, y: y + 2, text });
      watermark.print({ font, x, y, text });
      
      // Apply color
      const hex = options.color.startsWith('#') ? options.color : '#' + options.color;
      const targetColor = cssColorToHex ? cssColorToHex(hex) : parseInt(hex.replace('#', ''), 16);
      watermark.scan(0, 0, width, height, (xCoord, yCoord, idx) => {
        const a = watermark.bitmap.data[idx + 3];
        if (a > 0) {
          watermark.bitmap.data[idx] = (targetColor >> 16) & 255;
          watermark.bitmap.data[idx + 1] = (targetColor >> 8) & 255;
          watermark.bitmap.data[idx + 2] = targetColor & 255;
        }
      });
      
      watermark.opacity(options.opacity / 100);
      
      // Rotate if needed
      if (options.rotation !== 0) {
        // For rotation, we need to rotate around center
        const rotated = new Jimp({ width, height, color: 0x00000000 });
        const tempWatermark = watermark.clone();
        tempWatermark.rotate({ deg: options.rotation, mode: false });
        
        // Center the rotated watermark
        const offsetX = (width - tempWatermark.bitmap.width) / 2;
        const offsetY = (height - tempWatermark.bitmap.height) / 2;
        rotated.composite(tempWatermark, offsetX, offsetY);
        return rotated;
      }
      
      return watermark;
    }
  }

  /**
   * Creates an image watermark layer.
   */
  private async createImageWatermark(
    sourceImage: any,
    imagePath: string,
    options: {
      imageSize: number;
      rotation: number;
      opacity: number;
      tiled: boolean;
    }
  ): Promise<any> {
    const width = sourceImage.bitmap.width;
    const height = sourceImage.bitmap.height;

    // Load watermark image
    const watermarkImage = await Jimp.read(imagePath);
    
    // Calculate size as percentage of source width
    const targetWidth = Math.floor(width * (options.imageSize / 100));
    const aspectRatio = watermarkImage.bitmap.height / watermarkImage.bitmap.width;
    const targetHeight = Math.floor(targetWidth * aspectRatio);
    
    // Resize watermark
    watermarkImage.resize({ w: targetWidth, h: targetHeight });
    
    // Apply opacity
    watermarkImage.opacity(options.opacity / 100);
    
    // Apply rotation
    if (options.rotation !== 0) {
      watermarkImage.rotate({ deg: options.rotation, mode: false });
    }
    
    if (options.tiled) {
      // Create tiled image watermark
      const tileLayer = new Jimp({ width, height, color: 0x00000000 });
      
      const tileWidth = watermarkImage.bitmap.width;
      const tileHeight = watermarkImage.bitmap.height;
      const spacingX = tileWidth * 1.5;
      const spacingY = tileHeight * 1.5;
      
      for (let y = -tileHeight; y < height + tileHeight; y += spacingY) {
        for (let x = -tileWidth; x < width + tileWidth; x += spacingX) {
          tileLayer.composite(watermarkImage, x, y);
        }
      }
      
      return tileLayer;
    } else {
      // Single image watermark - center it
      const watermark = new Jimp({ width, height, color: 0x00000000 });
      const offsetX = (width - watermarkImage.bitmap.width) / 2;
      const offsetY = (height - watermarkImage.bitmap.height) / 2;
      watermark.composite(watermarkImage, offsetX, offsetY);
      return watermark;
    }
  }

  /**
   * Completely fills the specified regions with a background color or gradient to hide watermark text.
   * Samples a wide border around the box to find dominant colors and detect gradients.
   * @param image - Jimp image to modify in-place
   * @param boxes - Bounding boxes to fill
   */
  private inpaintRegions(image: any, boxes: BoundingBox[]): void {
    const width = image.bitmap.width;
    const height = image.bitmap.height;
    const data = image.bitmap.data;

    // Border width for sampling background (wider = more robust background detection)
    const borderWidth = 15;
    const quantize = (v: number) => Math.round(v / 8) * 8;
    const colorDistance = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) =>
      Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
    const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
    const lerpColor = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }, t: number) => ({
      r: lerp(a.r, b.r, t),
      g: lerp(a.g, b.g, t),
      b: lerp(a.b, b.b, t)
    });

    type SampleResult = {
      count: number;
      mean: { r: number; g: number; b: number };
      dominant: { r: number; g: number; b: number };
      dominance: number;
    };

    const sampleRegion = (
      xStart: number,
      yStart: number,
      xEnd: number,
      yEnd: number,
      global: { count: number; r: number; g: number; b: number; counts: Map<string, number> }
    ): SampleResult => {
      if (xEnd < xStart || yEnd < yStart) {
        return { count: 0, mean: { r: 0, g: 0, b: 0 }, dominant: { r: 0, g: 0, b: 0 }, dominance: 0 };
      }

      const stepX = Math.max(1, Math.floor((xEnd - xStart + 1) / 20));
      const stepY = Math.max(1, Math.floor((yEnd - yStart + 1) / 20));
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      const localCounts = new Map<string, number>();

      for (let y = yStart; y <= yEnd; y += stepY) {
        for (let x = xStart; x <= xEnd; x += stepX) {
          const i = (y * width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          sumR += r;
          sumG += g;
          sumB += b;
          count += 1;
          global.r += r;
          global.g += g;
          global.b += b;
          global.count += 1;
          const key = `${quantize(r)},${quantize(g)},${quantize(b)}`;
          global.counts.set(key, (global.counts.get(key) || 0) + 1);
          localCounts.set(key, (localCounts.get(key) || 0) + 1);
        }
      }

      if (count === 0) {
        return { count: 0, mean: { r: 0, g: 0, b: 0 }, dominant: { r: 0, g: 0, b: 0 }, dominance: 0 };
      }

      let dominant = { r: 0, g: 0, b: 0 };
      let bestCount = 0;
      for (const [key, value] of localCounts) {
        if (value > bestCount) {
          bestCount = value;
          const [r, g, b] = key.split(',').map(v => parseInt(v, 10));
          dominant = { r, g, b };
        }
      }

      const mean = {
        r: Math.round(sumR / count),
        g: Math.round(sumG / count),
        b: Math.round(sumB / count)
      };

      return {
        count,
        mean,
        dominant: bestCount > 0 ? dominant : mean,
        dominance: bestCount > 0 ? bestCount / count : 0
      };
    };

    for (const box of boxes) {
      // Box bounds (clamped to image)
      const bx1 = Math.max(0, box.x);
      const by1 = Math.max(0, box.y);
      const bx2 = Math.min(width - 1, box.x + box.width - 1);
      const by2 = Math.min(height - 1, box.y + box.height - 1);

      const global = { count: 0, r: 0, g: 0, b: 0, counts: new Map<string, number>() };

      const top = sampleRegion(bx1, Math.max(0, by1 - borderWidth), bx2, by1 - 1, global);
      const bottom = sampleRegion(bx1, by2 + 1, bx2, Math.min(height - 1, by2 + borderWidth), global);
      const left = sampleRegion(Math.max(0, bx1 - borderWidth), by1, bx1 - 1, by2, global);
      const right = sampleRegion(bx2 + 1, by1, Math.min(width - 1, bx2 + borderWidth), by2, global);

      const topLeft = sampleRegion(
        Math.max(0, bx1 - borderWidth),
        Math.max(0, by1 - borderWidth),
        bx1 - 1,
        by1 - 1,
        global
      );
      const topRight = sampleRegion(
        bx2 + 1,
        Math.max(0, by1 - borderWidth),
        Math.min(width - 1, bx2 + borderWidth),
        by1 - 1,
        global
      );
      const bottomLeft = sampleRegion(
        Math.max(0, bx1 - borderWidth),
        by2 + 1,
        bx1 - 1,
        Math.min(height - 1, by2 + borderWidth),
        global
      );
      const bottomRight = sampleRegion(
        bx2 + 1,
        by2 + 1,
        Math.min(width - 1, bx2 + borderWidth),
        Math.min(height - 1, by2 + borderWidth),
        global
      );

      const fallbackCenterX = Math.min(width - 1, Math.max(0, Math.round((bx1 + bx2) / 2)));
      const fallbackCenterY = Math.min(height - 1, Math.max(0, Math.round((by1 + by2) / 2)));
      const fallbackIdx = (fallbackCenterY * width + fallbackCenterX) * 4;
      const centerFallback = {
        r: data[fallbackIdx],
        g: data[fallbackIdx + 1],
        b: data[fallbackIdx + 2]
      };

      let globalMean = centerFallback;
      let globalDominant = centerFallback;
      let globalDominance = 0;

      if (global.count > 0) {
        globalMean = {
          r: Math.round(global.r / global.count),
          g: Math.round(global.g / global.count),
          b: Math.round(global.b / global.count)
        };
      }

      if (global.counts.size > 0) {
        let bestKey = '';
        let bestCount = 0;
        for (const [key, count] of global.counts) {
          if (count > bestCount) {
            bestCount = count;
            bestKey = key;
          }
        }
        const [r, g, b] = bestKey.split(',').map(v => parseInt(v, 10));
        globalDominant = { r, g, b };
        globalDominance = global.count > 0 ? bestCount / global.count : 0;
      }

      const dominantColor = global.count > 0 ? (globalDominance >= 0.55 ? globalDominant : globalMean) : centerFallback;

      const resolveSampleColor = (sample: SampleResult) => {
        if (sample.count === 0) {
          return dominantColor;
        }
        if (sample.dominance >= 0.55) {
          return sample.dominant;
        }
        return sample.mean;
      };

      const resolveCornerColor = (sample: SampleResult, fallback: { r: number; g: number; b: number }) =>
        sample.count > 0 ? (sample.dominance >= 0.55 ? sample.dominant : sample.mean) : fallback;

      const topColor = resolveSampleColor(top);
      const bottomColor = resolveSampleColor(bottom);
      const leftColor = resolveSampleColor(left);
      const rightColor = resolveSampleColor(right);

      const blend = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) => ({
        r: Math.round((a.r + b.r) / 2),
        g: Math.round((a.g + b.g) / 2),
        b: Math.round((a.b + b.b) / 2)
      });

      const topLeftColor = resolveCornerColor(topLeft, blend(topColor, leftColor));
      const topRightColor = resolveCornerColor(topRight, blend(topColor, rightColor));
      const bottomLeftColor = resolveCornerColor(bottomLeft, blend(bottomColor, leftColor));
      const bottomRightColor = resolveCornerColor(bottomRight, blend(bottomColor, rightColor));

      const gradientThreshold = 30;
      const verticalDiff = colorDistance(topColor, bottomColor);
      const horizontalDiff = colorDistance(leftColor, rightColor);
      const useVertical = verticalDiff > gradientThreshold;
      const useHorizontal = horizontalDiff > gradientThreshold;
      const useDiagonal =
        colorDistance(topLeftColor, bottomRightColor) > gradientThreshold ||
        colorDistance(topRightColor, bottomLeftColor) > gradientThreshold;

      for (let y = by1; y <= by2; y++) {
        const yT = by2 === by1 ? 0 : (y - by1) / (by2 - by1);
        for (let x = bx1; x <= bx2; x++) {
          const xT = bx2 === bx1 ? 0 : (x - bx1) / (bx2 - bx1);
          let fillColor = dominantColor;

          if ((useVertical && useHorizontal) || useDiagonal) {
            const topBlend = lerpColor(topLeftColor, topRightColor, xT);
            const bottomBlend = lerpColor(bottomLeftColor, bottomRightColor, xT);
            fillColor = lerpColor(topBlend, bottomBlend, yT);
          } else if (useVertical) {
            fillColor = lerpColor(topColor, bottomColor, yT);
          } else if (useHorizontal) {
            fillColor = lerpColor(leftColor, rightColor, xT);
          }

          const idx = (y * width + x) * 4;
          data[idx] = fillColor.r;
          data[idx + 1] = fillColor.g;
          data[idx + 2] = fillColor.b;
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

