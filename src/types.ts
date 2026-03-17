/**
 * Shared types for Waterboy SDK and CLI.
 */

/** Watermark position options. */
export type Position = 'centered' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom' | 'left' | 'right';

/** Font weight options. */
export type FontWeight = 'normal' | 'bold' | 'bolder' | 'boldest';

import type { Readable } from 'stream';

/**
 * Options for watermarking an image.
 */
export interface WatermarkOptions {
  /** Watermark text (required for text watermarks) */
  text?: string;
  /** Opacity of watermark (0-100, default: 50) */
  opacity?: number;
  /** Text color (hex e.g. #ff0000 or name, default: #ffffff) */
  color?: string;
  /** Font size in points (default: 64; maps to Jimp sizes) */
  fontSize?: number;
  /** Font weight (default: normal) */
  fontWeight?: FontWeight;
  /** Watermark position (default: 'centered') */
  position?: Position;
  /** If true, return Readable stream instead of Buffer (for streaming) */
  returnStream?: boolean;
  /** Path to watermark image (PNG or JPEG) - alternative to text watermark */
  image?: string;
  /** Size of image watermark as percentage of source image width (default: 40) */
  imageSize?: number;
  /** Rotation angle in degrees for the watermark (default: 0) */
  rotation?: number;
  /** Enable tiled watermark mode (default: false) */
  tiled?: boolean;
  /** Rotation angle for each tile (default: -45 for diagonal pattern) */
  tileRotation?: number;
  /** Opacity for tiled watermarks (0-100, default: 10) */
  tileOpacity?: number;
  /** Color for tiled text watermarks (default: same as color) */
  tileColor?: string;
  /** Size of image watermark in tiled mode (default: 10) */
  tileImageSize?: number;
}

/** Input source for add(): Buffer, path string, or Readable stream. */
export type ImageSource = Buffer | string | Readable;

/** Parsed CLI options (strong typing for commander). */
export interface CLIOptions {
  input?: string;
  text?: string;
  output?: string;
  opacity?: string;
  color?: string;
  fontSize?: string;
  fontWeight?: string;
  warnOverwrite?: string;
  position?: string;
  dir?: string;
  concurrency?: string;
  // Image watermark options
  image?: string;
  imageSize?: string;
  rotation?: string;
  // Tiled watermark options
  tiled?: boolean;
  tileRotation?: string;
  tileOpacity?: string;
  tileColor?: string;
  tileImageSize?: string;
}

/**
 * Bounding box for a region to remove (used internally).
 */
export interface BoundingBox {
  /** X coordinate of top-left corner */
  x: number;
  /** Y coordinate of top-left corner */
  y: number;
  /** Width of the bounding box */
  width: number;
  /** Height of the bounding box */
  height: number;
}

