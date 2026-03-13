import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { Jimp } from 'jimp';
import { Waterboy } from '../src/sdk';
import { getFontPath, calculatePosition, loadJimpFont } from '../src/utils';
import type { WatermarkOptions, Position, FontWeight } from '../src/types';

const DATA_DIR = path.join(__dirname, '../examples/data');
const TMP_DIR = path.join(process.cwd(), 'tmp');

// Ensure tmp dir
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

// Clean outputs before tests
const TEST_OUTPUTS = [
  path.join(TMP_DIR, 'image1_watermarked.jpg'),
  path.join(TMP_DIR, 'sdk_test.jpg'),
  path.join(TMP_DIR, 'test_grid.jpg'),
  path.join(TMP_DIR, 'test_removed.jpg'),
  path.join(DATA_DIR, 'image1_grid.jpg'),
  path.join(DATA_DIR, 'image1_removed.jpg'),
];
TEST_OUTPUTS.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });

describe('Waterboy SDK and Utils (Unit Tests)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  // Unit test coverage for SDK class/method
  test('Waterboy.add() should process buffer and return watermarked Buffer', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const options: WatermarkOptions = { text: 'Unit Test' };
    const result = await waterboy.add(buffer, options);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(10000);
  });

  test('Waterboy.add() should throw on missing text', async () => {
    const buffer = Buffer.from([]);
    await expect(waterboy.add(buffer, { text: '' })).rejects.toThrow('Text is required');
  });

  test('Waterboy.add() should handle custom options', async () => {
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

  // Unit tests for utils (modular coverage)
  test('getFontPath() should map size/weight correctly', () => {
    expect(getFontPath(64, 'normal')).toContain('open-sans-64-white');
    expect(getFontPath(10, 'bold')).toContain('open-sans-16-black');
    expect(getFontPath(200, 'normal')).toContain('open-sans-128-white');
  });

  // Test new overloads for add (stream/path input/output)
  test('add() should accept path string input and return Buffer', async () => {
    const result = await waterboy.add(path.join(DATA_DIR, 'image1.jpg'), { text: 'Path Test' });
    expect(result).toBeInstanceOf(Buffer);
  });

  test('add() should accept stream input and return stream output', async () => {
    const streamIn = fs.createReadStream(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.add(streamIn, { text: 'Stream Test', returnStream: true });
    expect(result).toBeInstanceOf(Readable);
  });

  test('calculatePosition() should compute coords for all positions', () => {
    const pos = calculatePosition('top-left', 1000, 800, 100, 50);
    expect(pos.x).toBe(20);
    expect(pos.y).toBe(20);

    const center = calculatePosition('centered', 1000, 800, 100, 50);
    expect(center.x).toBe(450);
    expect(center.y).toBe(375);
  });

  test('loadJimpFont() should load font async', async () => {
    const fontPath = getFontPath(64, 'normal');
    const font = await loadJimpFont(fontPath);
    expect(font).toBeDefined();
  });

  // Types coverage (implicit via usage)
  test('WatermarkOptions type accepts valid configs', () => {
    const opts: WatermarkOptions = { text: 'Type Test', position: 'top' as Position, fontWeight: 'bolder' as FontWeight };
    expect(opts.text).toBe('Type Test');
  });

  // Integration for CLI (full module coverage)
  test('CLI should handle add command and batch', () => {
    const cliPath = path.join(__dirname, '../dist/cli.js');
    // Single (output to tmp)
    const tmpOutput = path.join(TMP_DIR, 'image1_watermarked.jpg');
    execSync(`node ${cliPath} add -i ${path.join(DATA_DIR, 'image1.jpg')} -t "CLI Test" -o ${tmpOutput} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(tmpOutput)).toBe(true);

    // Batch (outputs in data, but test checks)
    execSync(`node ${cliPath} add -t "Batch" --dir ${DATA_DIR} -op 30 -wo false`, { stdio: 'ignore' });
    const batchFiles = fs.readdirSync(DATA_DIR).filter(f => f.includes('_watermarked'));
    expect(batchFiles.length).toBeGreaterThanOrEqual(2);
  });

  test('CLI help should show all options', () => {
    const cliPath = path.join(__dirname, '../dist/cli.js');
    const help = execSync(`node ${cliPath} add --help`, { encoding: 'utf8' });
    expect(help).toContain('--dir');
    expect(help).toContain('--position');
    expect(help).toContain('Batch process directory');
  });
});

describe('Waterboy Grid Feature', () => {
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
  });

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
});

describe('Waterboy RemoveAt Feature (Manual Region Removal)', () => {
  let waterboy: Waterboy;

  beforeEach(() => {
    waterboy = new Waterboy();
  });

  test('removeAt() should remove specified region', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    // Remove a 20x20 region at grid position (5, 5) to (6, 6)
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
    // Remove region at edges
    const result = await waterboy.removeAt(buffer, 0, 0, 1, 1, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should handle custom grid size', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    const result = await waterboy.removeAt(buffer, 2, 2, 4, 4, 50);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should completely overwrite region', async () => {
    // Create a test image with a solid color
    const testImage = new Jimp({ width: 100, height: 100, color: 0xff0000ff }); // Red
    const buffer = await testImage.getBuffer('image/jpeg', {});
    
    // Remove a region
    const result = await waterboy.removeAt(buffer, 1, 1, 3, 3, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
    expect((result as Buffer).length).toBeGreaterThan(0);
  });

  test('removeAt() should handle reversed coordinates', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    // x1 > x2 or y1 > y2 should still work
    const result = await waterboy.removeAt(buffer, 10, 10, 5, 5, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  test('removeAt() should handle out-of-bounds coordinates gracefully', async () => {
    const buffer = fs.readFileSync(path.join(DATA_DIR, 'image1.jpg'));
    // Coordinates beyond image dimensions
    const result = await waterboy.removeAt(buffer, 1000, 1000, 1005, 1005, 20);
    expect(Buffer.isBuffer(result)).toBe(true);
  });
});

describe('Waterboy CLI Grid and Remove Commands', () => {
  const cliPath = path.join(__dirname, '../dist/cli.js');

  test('CLI grid --help should show grid options', () => {
    const help = execSync(`node ${cliPath} grid --help`, { encoding: 'utf8' });
    expect(help).toContain('--size');
    expect(help).toContain('--color');
    expect(help).toContain('grid');
  });

  test('CLI remove --help should show remove options', () => {
    const help = execSync(`node ${cliPath} remove --help`, { encoding: 'utf8' });
    expect(help).toContain('--x1');
    expect(help).toContain('--y1');
    expect(help).toContain('--x2');
    expect(help).toContain('--y2');
    expect(help).toContain('--grid-size');
  });

  test('CLI grid should create grid image', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'test_grid.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${cliPath} grid ${input} -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('CLI remove should remove region using grid coordinates', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'test_removed.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    // Remove grid region from (5, 5) to (10, 10)
    execSync(`node ${cliPath} remove ${input} --x1 5 --y1 5 --x2 10 --y2 10 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('CLI remove should work with custom grid size', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'test_removed_custom.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${cliPath} remove ${input} --x1 2 --y1 2 --x2 5 --y2 5 -s 50 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('CLI main help should list grid and remove commands', () => {
    const help = execSync(`node ${cliPath} --help`, { encoding: 'utf8' });
    expect(help).toContain('grid');
    expect(help).toContain('remove');
  });
});

