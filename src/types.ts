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
  /** Watermark text (required) */
  text: string;
  /** Opacity of watermark (0-100, default: 25) */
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
}

/** Text detection result from OCR. */
export interface TextDetection {
  /** Detected text string. */
  text: string;
  /** Confidence score (0-100). */
  confidence: number;
  /** Bounding box. */
  bbox: { x: number; y: number; width: number; height: number };
}

/**
 * Options for text/watermark removal.
 */
export interface RemovalOptions {
  /** Inpainting strategy (default: 'local'). */
  strategy?: 'local';
  /** If true, return detections only (no image mod). Default false. */
  dryRun?: boolean;
  /** Tesseract language (default: 'eng'). */
  lang?: string;
  /** Min confidence for detection (default: 70). */
  confidence?: number;
  /** Return debug mask Buffer if true (for CLI --debug). */
  debug?: boolean;
  /** If true, return Readable stream (like add). */
  returnStream?: boolean;
}

/** CLI options extended for remove command. */
export interface CLIRemoveOptions extends CLIOptions {
  strategy?: string;
  dryRun?: boolean;
  lang?: string;
  confidence?: string;
  debug?: boolean;
}

