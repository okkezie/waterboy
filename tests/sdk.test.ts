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
  // ... other outputs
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

