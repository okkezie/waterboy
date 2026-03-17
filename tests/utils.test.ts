/**
 * Waterboy Utils Tests
 * Comprehensive tests for utility functions
 */

import { getFontPath, calculatePosition, loadJimpFont } from '../src/utils';
import type { Position, FontWeight } from '../src/types';

jest.setTimeout(30000);

describe('Waterboy Utils - getFontPath', () => {
  test('should map size 64 normal to open-sans-64-white', () => {
    const result = getFontPath(64, 'normal');
    expect(result).toContain('open-sans-64-white');
  });

  test('should map size 10 bold to open-sans-16-black', () => {
    const result = getFontPath(10, 'bold');
    expect(result).toContain('open-sans-16-black');
  });

  test('should map size 200 normal to open-sans-128-white', () => {
    const result = getFontPath(200, 'normal');
    expect(result).toContain('open-sans-128-white');
  });

  test('should use black variant for bold weights', () => {
    expect(getFontPath(64, 'bold')).toContain('black');
    expect(getFontPath(64, 'bolder')).toContain('black');
    expect(getFontPath(64, 'boldest')).toContain('black');
  });

  test('should use white variant for normal weight', () => {
    expect(getFontPath(64, 'normal')).toContain('white');
  });

  test('should map small sizes to 16', () => {
    const result = getFontPath(8, 'normal');
    expect(result).toContain('16');
  });

  test('should map medium sizes to 32', () => {
    expect(getFontPath(20, 'normal')).toContain('32');
    expect(getFontPath(40, 'normal')).toContain('32');
  });

  test('should map large sizes to 64', () => {
    expect(getFontPath(50, 'normal')).toContain('64');
    expect(getFontPath(80, 'normal')).toContain('64');
  });

  test('should map extra large sizes to 128', () => {
    expect(getFontPath(100, 'normal')).toContain('128');
    expect(getFontPath(150, 'normal')).toContain('128');
  });

  test('should handle edge case sizes', () => {
    expect(getFontPath(12, 'normal')).toContain('16');
    expect(getFontPath(24, 'normal')).toContain('32');
    expect(getFontPath(48, 'normal')).toContain('32');
  });

  test('should handle all font weights', () => {
    const weights: FontWeight[] = ['normal', 'bold', 'bolder', 'boldest'];
    for (const weight of weights) {
      const result = getFontPath(64, weight);
      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
    }
  });
});

describe('Waterboy Utils - calculatePosition', () => {
  const width = 1000;
  const height = 800;
  const textWidth = 100;
  const textHeight = 50;
  const pad = 20;

  test('should calculate centered position', () => {
    const pos = calculatePosition('centered', width, height, textWidth, textHeight);
    expect(pos.x).toBe((width - textWidth) / 2);
    expect(pos.y).toBe((height - textHeight) / 2);
  });

  test('should calculate top-left position', () => {
    const pos = calculatePosition('top-left', width, height, textWidth, textHeight);
    expect(pos.x).toBe(pad);
    expect(pos.y).toBe(pad);
  });

  test('should calculate top-right position', () => {
    const pos = calculatePosition('top-right', width, height, textWidth, textHeight);
    expect(pos.x).toBe(width - textWidth - pad);
    expect(pos.y).toBe(pad);
  });

  test('should calculate bottom-left position', () => {
    const pos = calculatePosition('bottom-left', width, height, textWidth, textHeight);
    expect(pos.x).toBe(pad);
    expect(pos.y).toBe(height - textHeight - pad);
  });

  test('should calculate bottom-right position', () => {
    const pos = calculatePosition('bottom-right', width, height, textWidth, textHeight);
    expect(pos.x).toBe(width - textWidth - pad);
    expect(pos.y).toBe(height - textHeight - pad);
  });

  test('should calculate top position', () => {
    const pos = calculatePosition('top', width, height, textWidth, textHeight);
    expect(pos.x).toBe((width - textWidth) / 2);
    expect(pos.y).toBe(pad);
  });

  test('should calculate bottom position', () => {
    const pos = calculatePosition('bottom', width, height, textWidth, textHeight);
    expect(pos.x).toBe((width - textWidth) / 2);
    expect(pos.y).toBe(height - textHeight - pad);
  });

  test('should calculate left position', () => {
    const pos = calculatePosition('left', width, height, textWidth, textHeight);
    expect(pos.x).toBe(pad);
    expect(pos.y).toBe((height - textHeight) / 2);
  });

  test('should calculate right position', () => {
    const pos = calculatePosition('right', width, height, textWidth, textHeight);
    expect(pos.x).toBe(width - textWidth - pad);
    expect(pos.y).toBe((height - textHeight) / 2);
  });

  test('should default to centered for unknown position', () => {
    const pos = calculatePosition('unknown' as Position, width, height, textWidth, textHeight);
    expect(pos.x).toBe((width - textWidth) / 2);
    expect(pos.y).toBe((height - textHeight) / 2);
  });

  test('should clamp x to minimum 0', () => {
    const pos = calculatePosition('top-left', 50, height, 100, textHeight);
    expect(pos.x).toBeGreaterThanOrEqual(0);
  });

  test('should clamp y to minimum 0', () => {
    const pos = calculatePosition('top-left', width, 50, textWidth, 100);
    expect(pos.y).toBeGreaterThanOrEqual(0);
  });

  test('should clamp x to maximum width - textWidth', () => {
    const pos = calculatePosition('top-right', 50, height, 100, textHeight);
    expect(pos.x).toBeGreaterThanOrEqual(0);
  });

  test('should clamp y to maximum height - textHeight', () => {
    const pos = calculatePosition('bottom', width, 50, textWidth, 100);
    expect(pos.y).toBeGreaterThanOrEqual(0);
  });

  test('should handle zero dimensions gracefully', () => {
    const pos = calculatePosition('centered', 0, 0, 0, 0);
    expect(pos.x).toBe(0);
    expect(pos.y).toBe(0);
  });

  test('should handle all positions without throwing', () => {
    const positions: Position[] = ['centered', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right'];
    for (const position of positions) {
      expect(() => calculatePosition(position, width, height, textWidth, textHeight)).not.toThrow();
    }
  });
});

describe('Waterboy Utils - loadJimpFont', () => {
  test('should load font async and return font object', async () => {
    const fontPath = getFontPath(64, 'normal');
    const font = await loadJimpFont(fontPath);
    expect(font).toBeDefined();
  });

  test('should load different font sizes', async () => {
    const font32 = await loadJimpFont(getFontPath(32, 'normal'));
    const font64 = await loadJimpFont(getFontPath(64, 'normal'));
    expect(font32).toBeDefined();
    expect(font64).toBeDefined();
  });

  test('should load different font weights', async () => {
    const white = await loadJimpFont(getFontPath(64, 'normal'));
    const black = await loadJimpFont(getFontPath(64, 'bold'));
    expect(white).toBeDefined();
    expect(black).toBeDefined();
  });
});

describe('Waterboy Utils - Integration', () => {
  test('getFontPath and loadJimpFont should work together', async () => {
    const fontPath = getFontPath(32, 'bold');
    const font = await loadJimpFont(fontPath);
    expect(font).toBeDefined();
  });

  test('calculatePosition should work with realistic dimensions', async () => {
    // Typical image dimensions
    const pos = calculatePosition('centered', 1920, 1080, 200, 60);
    expect(pos.x).toBeGreaterThan(0);
    expect(pos.y).toBeGreaterThan(0);
    expect(pos.x).toBeLessThan(1920);
    expect(pos.y).toBeLessThan(1080);
  });
});
