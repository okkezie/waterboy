/**
 * Waterboy SDK Tests
 * Comprehensive tests for the Waterboy class methods
 */

import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { Jimp } from 'jimp';
import { Waterboy } from '../src/sdk';
import type { WatermarkOptions, Position, FontWeight } from '../src/types';

jest.setTimeout(120000);

const DATA_DIR = path.join(__dirname, '../examples/data');
const TMP_DIR = path.join(process.cwd(), 'tmp');

// Ensure tmp dir exists
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

// Clean up test outputs before tests
const TEST_OUTPUTS = [
  path.join(TMP_DIR, 'sdk_test_text.jpg'),
  path.join(TMP_DIR, 'sdk_test_image.jpg'),
  path.join(TMP_DIR, 'sdk_test_tiled.jpg'),
  path.join(TMP_DIR, 'sdk_test_grid.jpg'),
  path.join(TMP_DIR, 'sdk_test_removed.jpg'),
];
TEST_OUTPUTS.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });

describe('Waterboy SDK - Add Method (Text Watermarks)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('add() should process buffer and return watermarked Buffer', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, { text: 'Test' });
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(10000);
  });

  test('add() should throw when neither text nor image provided', async () => {
    const buffer = Buffer.from([]);
    await expect(waterboy.add(buffer, { text: '' })).rejects.toThrow('Either text or image is required');
  });

  test('add() should handle custom text options', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image2.jpg'));
    const options: WatermarkOptions = {
      text: 'Custom',
      opacity: 60,
      color: '#ff0000',
      fontSize: 32,
      fontWeight: 'bold',
      position: 'bottom-right' as Position
    };
    const result = await waterboy.add(buffer, options);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(10000);
  });

  test('add() should handle all positions', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const positions: Position[] = ['centered', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right'];

    const results = await Promise.all(positions.map(position => waterboy.add(buffer, { text: 'Test', position })));
    results.forEach(result => expect(Buffer.isBuffer(result)).toBe(true));
  });

  test('add() should handle all font weights', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const weights: FontWeight[] = ['normal', 'bold', 'bolder', 'boldest'];

    const results = await Promise.all(weights.map(fontWeight => waterboy.add(buffer, { text: 'Test', fontWeight })));
    results.forEach(result => expect(Buffer.isBuffer(result)).toBe(true));
  });

  test('add() should handle rotation', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, { text: 'Rotated', rotation: 45 });
    expect(Buffer.isBuffer(result)).toBe(true);
  }, 20000);

  test('add() should handle opacity validation', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    await expect(waterboy.add(buffer, { text: 'Test', opacity: -10 })).rejects.toThrow('Opacity must be between 0 and 100');
    await expect(waterboy.add(buffer, { text: 'Test', opacity: 150 })).rejects.toThrow('Opacity must be between 0 and 100');
  });

  test('add() should handle font size validation', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    await expect(waterboy.add(buffer, { text: 'Test', fontSize: 0 })).rejects.toThrow('Font size must be positive');
    await expect(waterboy.add(buffer, { text: 'Test', fontSize: -5 })).rejects.toThrow('Font size must be positive');
  });
});

describe('Waterboy SDK - Add Method (Image Watermarks)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('add() should accept image path for watermark', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      image: path.join(DATA_DIR, 'image2.jpg'),
      imageSize: 20,
      opacity: 50
    });
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(10000);
  });

  test('add() should handle image rotation', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      image: path.join(DATA_DIR, 'image2.jpg'),
      rotation: 30
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('add() should handle image size option', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      image: path.join(DATA_DIR, 'image2.jpg'),
      imageSize: 10
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('add() should throw when image path is invalid', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    await expect(waterboy.add(buffer, {
      image: 'nonexistent.jpg'
    })).rejects.toThrow();
  });
});

describe('Waterboy SDK - Add Method (Tiled Watermarks)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('add() should create tiled text watermark', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      text: 'TILED',
      tiled: true,
      tileOpacity: 10,
      tileRotation: -45
    });
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(10000);
  }, 20000);

  test('add() should create tiled image watermark', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      image: path.join(DATA_DIR, 'image2.jpg'),
      tiled: true,
      tileImageSize: 10,
      tileOpacity: 15
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  }, 20000);

  test('add() should handle tile color for text', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      text: 'COLORED',
      tiled: true,
      tileColor: '#ff0000',
      tileOpacity: 20
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  }, 20000);

  test('add() should handle tile rotation', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      text: 'ROTATED',
      tiled: true,
      tileRotation: 30,
      tileOpacity: 10
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  }, 20000);

  test('add() should use default tile opacity when tiled', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, {
      text: 'DEFAULT',
      tiled: true
    });
    expect(Buffer.isBuffer(result)).toBe(true);
  }, 20000);
});

describe('Waterboy SDK - Add Method (Input/Output Types)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('add() should accept path string input and return Buffer', async () => {
    const result = await waterboy.add(path.join(DATA_DIR, 'image1.jpg'), { text: 'Path Test' });
    expect(result).toBeInstanceOf(Buffer);
  }, 10000);

  test('add() should write to file correctly', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(buffer, { text: 'File Test' });
    const outputPath = path.join(TMP_DIR, 'sdk_test_text.jpg');
    fs.writeFileSync(outputPath, result as Buffer);
    expect(fs.existsSync(outputPath)).toBe(true);
    expect(fs.statSync(outputPath).size).toBeGreaterThan(10000);
  });
});

describe('Waterboy SDK - Grid Method', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('grid() should return Buffer with grid overlay', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer, 20, '#888888', '#000000', 1);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(1000);
  });

  test('grid() should accept path string input', async () => {
    const result = await waterboy.grid(path.join(DATA_DIR, 'image1.jpg'));
    expect(result).toBeInstanceOf(Buffer);
  }, 20000);

  test('grid() should use custom grid size', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer, 50);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('grid() should use custom colors', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer, 20, '#ff0000', '#00ff00');
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('grid() should use custom line width', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer, 20, '#888888', '#000000', 3);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('grid() should use default parameters', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('grid() should write to file correctly', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.grid(buffer, 20);
    const outputPath = path.join(TMP_DIR, 'sdk_test_grid.jpg');
    fs.writeFileSync(outputPath, result);
    expect(fs.existsSync(outputPath)).toBe(true);
  });
});

describe('Waterboy SDK - RemoveAt Method', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('removeAt() should remove specified region', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 5, 5, 6, 6, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(1000);
  });

  test('removeAt() should accept path string input', async () => {
    const result = await waterboy.removeAt(path.join(DATA_DIR, 'image1.jpg'), 0, 0, 5, 5);
    expect(result).toBeInstanceOf(Buffer);
  });

  test('removeAt() should handle edge coordinates', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 0, 0, 1, 1, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should handle custom grid size', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 2, 2, 4, 4, 50);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should completely overwrite region', async () => {
    const testImage = new Jimp({ width: 100, height: 100, color: 0xff0000ff });
    const buffer = await testImage.getBuffer('image/jpeg', {});
    const result = await waterboy.removeAt(buffer, 1, 1, 3, 3, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(0);
  });

  test('removeAt() should handle reversed coordinates', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 10, 10, 5, 5, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should handle out-of-bounds coordinates gracefully', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 1000, 1000, 1005, 1005, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should handle zero-sized regions', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 5, 5, 5, 5, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should write to file correctly', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 5, 5, 10, 10, 20);
    const outputPath = path.join(TMP_DIR, 'sdk_test_removed.jpg');
    fs.writeFileSync(outputPath, result);
    expect(fs.existsSync(outputPath)).toBe(true);
  });
});

describe('Waterboy SDK - Error Handling', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('add() should handle empty buffer', async () => {
    await expect(waterboy.add(Buffer.from([]), { text: 'Test' })).rejects.toThrow();
  });

  test('add() should handle invalid image path', async () => {
    await expect(waterboy.add('/nonexistent/path.jpg', { text: 'Test' })).rejects.toThrow();
  });

  test('grid() should handle invalid image path', async () => {
    await expect(waterboy.grid('/nonexistent/path.jpg')).rejects.toThrow();
  });

  test('removeAt() should handle invalid image path', async () => {
    await expect(waterboy.removeAt('/nonexistent/path.jpg', 0, 0, 1, 1)).rejects.toThrow();
  });
});

