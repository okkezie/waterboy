/**
 * Waterboy CLI Tests
 * Comprehensive tests for CLI commands
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.join(__dirname, '../examples/data');
const TMP_DIR = path.join(process.cwd(), 'tmp');
const CLI_PATH = path.join(__dirname, '../dist/cli.js');

jest.setTimeout(60000);

beforeAll(() => {
  execSync('npm run build', { stdio: 'ignore' });
});

// Ensure tmp dir exists
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

// Clean up test outputs
const TEST_OUTPUTS = [
  path.join(TMP_DIR, 'cli_test_text.jpg'),
  path.join(TMP_DIR, 'cli_test_image.jpg'),
  path.join(TMP_DIR, 'cli_test_tiled.jpg'),
  path.join(TMP_DIR, 'cli_test_grid.jpg'),
  path.join(TMP_DIR, 'cli_test_removed.jpg'),
];
TEST_OUTPUTS.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });

describe('Waterboy CLI - Main Help', () => {
  test('should show main help with all commands', () => {
    const help = execSync(`node ${CLI_PATH} --help`, { encoding: 'utf8' });
    expect(help).toContain('add');
    expect(help).toContain('grid');
    expect(help).toContain('remove');
    expect(help).toContain('waterboy');
  });

  test('should show version', () => {
    const version = execSync(`node ${CLI_PATH} --version`, { encoding: 'utf8' });
    expect(version).toMatch(/\d+\.\d+\.\d+/);
  });
});

describe('Waterboy CLI - Add Command', () => {
  test('should show add command help', () => {
    const help = execSync(`node ${CLI_PATH} add --help`, { encoding: 'utf8' });
    expect(help).toContain('--input');
    expect(help).toContain('--text');
    expect(help).toContain('--image');
    expect(help).toContain('--tiled');
    expect(help).toContain('--dir');
    expect(help).toContain('Batch process directory');
  });

  test('should add text watermark to single file', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_text.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "CLI Test" -o ${output} -wo false`, { stdio: 'inherit' });
    expect(fs.existsSync(output)).toBe(true);
    expect(fs.statSync(output).size).toBeGreaterThan(10000);
  });

  test('should add image watermark to single file', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_image.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -m ${path.join(DATA_DIR, 'image2.jpg')} -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should add tiled text watermark', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_tiled.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "TILED" -tl -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle opacity option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_opacity.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "Opacity" -op 75 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle color option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_color.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "Color" -c "#ff0000" -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle position option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_position.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "Position" -p "top-right" -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle font size option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_fontsize.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "FontSize" -fs 32 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle rotation option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_rotation.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "Rotated" -r 45 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should require text or image', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_error.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    try {
      execSync(`node ${CLI_PATH} add -i ${input} -o ${output} -wo false`, { stdio: 'pipe' });
      fail('Should have thrown an error');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });

  test('should require input or dir', () => {
    try {
      execSync(`node ${CLI_PATH} add -t "Test" -wo false`, { stdio: 'pipe' });
      fail('Should have thrown an error');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });
});

describe('Waterboy CLI - Batch Mode', () => {
  test('should batch process directory', () => {
    // Clean up any existing watermarked files in data dir
    const files = fs.readdirSync(DATA_DIR);
    files.filter(f => f.includes('_watermarked')).forEach(f => {
      try { fs.unlinkSync(path.join(DATA_DIR, f)); } catch {}
    });

    execSync(`node ${CLI_PATH} add -t "Batch" --dir ${DATA_DIR} -op 30 -wo false`, { stdio: 'ignore' });
    
    const watermarkedFiles = fs.readdirSync(DATA_DIR).filter(f => f.includes('_watermarked'));
    expect(watermarkedFiles.length).toBeGreaterThanOrEqual(2);
  });

  test('should handle batch with image watermark', () => {
    // Clean up
    const files = fs.readdirSync(DATA_DIR);
    files.filter(f => f.includes('_watermarked')).forEach(f => {
      try { fs.unlinkSync(path.join(DATA_DIR, f)); } catch {}
    });

    execSync(`node ${CLI_PATH} add -m ${path.join(DATA_DIR, 'image2.jpg')} --dir ${DATA_DIR} -wo false`, { stdio: 'ignore' });
    
    const watermarkedFiles = fs.readdirSync(DATA_DIR).filter(f => f.includes('_watermarked'));
    expect(watermarkedFiles.length).toBeGreaterThanOrEqual(1);
  });

  test('should handle batch concurrency option', () => {
    // Clean up
    const files = fs.readdirSync(DATA_DIR);
    files.filter(f => f.includes('_watermarked')).forEach(f => {
      try { fs.unlinkSync(path.join(DATA_DIR, f)); } catch {}
    });

    execSync(`node ${CLI_PATH} add -t "Concurrent" --dir ${DATA_DIR} --concurrency 5 -wo false`, { stdio: 'ignore' });
    
    const watermarkedFiles = fs.readdirSync(DATA_DIR).filter(f => f.includes('_watermarked'));
    expect(watermarkedFiles.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Waterboy CLI - Grid Command', () => {
  test('should show grid command help', () => {
    const help = execSync(`node ${CLI_PATH} grid --help`, { encoding: 'utf8' });
    expect(help).toContain('--size');
    expect(help).toContain('--color');
    expect(help).toContain('--label-color');
    expect(help).toContain('--line-width');
    expect(help).toContain('grid');
  });

  test('should create grid image', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_grid.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} grid ${input} -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
    expect(fs.statSync(output).size).toBeGreaterThan(1000);
  });

  test('should handle custom grid size', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_grid_custom.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} grid ${input} -o ${output} -s 50 -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle custom colors', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_grid_colors.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} grid ${input} -o ${output} -c "#ff0000" -l "#00ff00" -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle line width option', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_grid_width.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} grid ${input} -o ${output} -w 3 -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should fail on nonexistent input', () => {
    try {
      execSync(`node ${CLI_PATH} grid /nonexistent.jpg -wo false`, { stdio: 'pipe' });
      fail('Should have thrown');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });
});

describe('Waterboy CLI - Remove Command', () => {
  test('should show remove command help', () => {
    const help = execSync(`node ${CLI_PATH} remove --help`, { encoding: 'utf8' });
    expect(help).toContain('--x1');
    expect(help).toContain('--y1');
    expect(help).toContain('--x2');
    expect(help).toContain('--y2');
    expect(help).toContain('--grid-size');
    expect(help).toContain('remove');
  });

  test('should remove region using grid coordinates', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_removed.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} remove ${input} --x1 5 --y1 5 --x2 10 --y2 10 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should work with custom grid size', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_removed_custom.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} remove ${input} --x1 2 --y1 2 --x2 5 --y2 5 -s 50 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should require all coordinate options', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    try {
      execSync(`node ${CLI_PATH} remove ${input} --x1 0 --y1 0 --x2 5 -wo false`, { stdio: 'pipe' });
      fail('Should have thrown');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });

  test('should fail on nonexistent input', () => {
    try {
      execSync(`node ${CLI_PATH} remove /nonexistent.jpg --x1 0 --y1 0 --x2 5 --y2 5 -wo false`, { stdio: 'pipe' });
      fail('Should have thrown');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });
});

describe('Waterboy CLI - Tiled Options', () => {
  test('should handle tiled with tile rotation', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_tile_rot.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "TILE" -tl -tr 30 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle tiled with tile opacity', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_tile_op.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "TILE" -tl -to 20 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle tiled with tile color', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_tile_color.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -t "TILE" -tl -tc "#00ff00" -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });

  test('should handle tiled image watermark', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    const output = path.join(TMP_DIR, 'cli_test_tile_image.jpg');
    if (fs.existsSync(output)) fs.unlinkSync(output);

    execSync(`node ${CLI_PATH} add -i ${input} -m ${path.join(DATA_DIR, 'image2.jpg')} -tl -ti 8 -o ${output} -wo false`, { stdio: 'ignore' });
    expect(fs.existsSync(output)).toBe(true);
  });
});

describe('Waterboy CLI - Error Handling', () => {
  test('should handle invalid input file', () => {
    try {
      execSync(`node ${CLI_PATH} add -i /nonexistent.jpg -t "Test" -wo false`, { stdio: 'pipe' });
      fail('Should have thrown');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });

  test('should handle invalid image watermark path', () => {
    const input = path.join(DATA_DIR, 'image1.jpg');
    try {
      execSync(`node ${CLI_PATH} add -i ${input} -m /nonexistent.png -wo false`, { stdio: 'pipe' });
      fail('Should have thrown');
    } catch (error: any) {
      expect(error.status).toBe(1);
    }
  });
});
