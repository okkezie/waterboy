#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs/promises';
import path from 'path';
import readline from 'readline';
import { Waterboy } from './sdk';
import type { WatermarkOptions, CLIOptions, Position, FontWeight } from './types';
import { Readable } from 'stream';

/**
 * CLI for Waterboy SDK.
 */
const program = new Command();

program
  .name('waterboy')
  .description('Add and remove text or image watermarks from images')
  .version('1.2.0');

program
  .command('add')
  .description('Add watermark to image(s)')
  .option('-i, --input <file>', 'Input image file')
  .option('-t, --text <text>', 'Watermark text')
  .option('-o, --output <file>', 'Output image file')
  .option('-op, --opacity <number>', 'Opacity (0-100)', '50')
  .option('-c, --color <color>', 'Text color', '#ffffff')
  .option('-fs, --font-size <number>', 'Font size', '64')
  .option('-fw, --font-weight <weight>', 'Font weight', 'normal')
  .option('-wo, --warn-overwrite <boolean>', 'Warn before overwrite', 'true')
  .option('-p, --position <position>', 'Position', 'centered')
  .option('--dir <directory>', 'Batch process directory')
  .option('--concurrency <number>', 'Batch concurrency limit (default: 3)', '3')
  // Image watermark options
  .option('-m, --image <file>', 'Path to watermark image (PNG or JPEG)')
  .option('-ms, --image-size <number>', 'Size of image watermark as % of source width (default: 40)', '40')
  .option('-r, --rotation <number>', 'Rotation angle in degrees (default: 0)', '0')
  // Tiled watermark options
  .option('-tl, --tiled', 'Enable tiled watermark mode')
  .option('-tr, --tile-rotation <number>', 'Rotation angle for each tile (default: -45)', '-45')
  .option('-to, --tile-opacity <number>', 'Opacity for tiled watermarks (0-100, default: 10)', '10')
  .option('-tc, --tile-color <color>', 'Color for tiled text watermarks')
  .option('-ti, --tile-image-size <number>', 'Size of image watermark in tiled mode (default: 10)', '10')
  .action(async (options: CLIOptions) => {
    const waterboy = new Waterboy();
    const spinner = ora();

    try {
      // Validate: must have either text or image
      if (!options.text && !options.image) {
        throw new Error('Either --text or --image is required. Use --help for usage.');
      }

      const warnOverwrite = options.warnOverwrite !== 'false';
      const concurrency = parseInt(options.concurrency || '3') || 3;

      if (options.dir) {
        // Batch mode (concurrent, default 3)
        const dir = options.dir!;
        spinner.start(chalk.blue(`Processing images in ${dir}...`));
        const files = await fs.readdir(dir);
        const imageFiles = files.filter(f => /\.(jpg|jpeg|png)$/i.test(f));
        let processed = 0;

        // Chunked concurrent processor
        const processChunk = async (chunk: string[]) => {
          await Promise.all(chunk.map(async (file) => {
            const inputPath = path.join(dir, file);
            const ext = path.extname(file);
            const base = path.basename(file, ext);
            const outputPath = path.join(dir, `${base}_watermarked${ext}`);

            // Original behavior: if warn, skip (non-interactive batch); else overwrite
            if (warnOverwrite && (await fileExists(outputPath))) {
              spinner.warn(chalk.yellow(`Skipping ${file} (output exists). Use -wo false to overwrite.`));
              return;
            }

            const buffer = await fs.readFile(inputPath);
            const opts: WatermarkOptions = {
              text: options.text,
              opacity: parseFloat(options.opacity || '25'),
              color: options.color || '#ffffff',
              fontSize: parseInt(options.fontSize || '64'),
              fontWeight: (options.fontWeight as FontWeight) || 'normal',
              position: (options.position as Position) || 'centered',
              // Image watermark options
              image: options.image,
              imageSize: parseFloat(options.imageSize || '20'),
              rotation: parseFloat(options.rotation || '0'),
              // Tiled options
              tiled: options.tiled,
              tileRotation: parseFloat(options.tileRotation || '-45'),
              tileOpacity: parseFloat(options.tileOpacity || '10'),
              tileColor: options.tileColor,
              tileImageSize: parseFloat(options.tileImageSize || '10')
            };

            const watermarked = await waterboy.add(buffer, opts);
            await fs.writeFile(outputPath, watermarked);
            processed++;
            spinner.text = chalk.blue(`Processed ${processed}/${imageFiles.length}: ${file}`);
          }));
        };

        // Process in chunks for concurrency
        for (let i = 0; i < imageFiles.length; i += concurrency) {
          const chunk = imageFiles.slice(i, i + concurrency);
          await processChunk(chunk);
        }
        spinner.succeed(chalk.green(`Batch completed: ${processed} images watermarked (concurrency: ${concurrency}).`));
      } else {
        // Single file mode
        if (!options.input) {
          throw new Error('Input is required. Use --dir or --input.');
        }

        const inputPath = options.input;
        if (!(await fileExists(inputPath))) {
          throw new Error(`Input file ${inputPath} does not exist.`);
        }

        const ext = path.extname(inputPath);
        const defaultOutput = path.join(
          path.dirname(inputPath),
          path.basename(inputPath, ext) + '_watermarked' + ext
        );
        const outputPath = options.output || defaultOutput;

        // Original behavior: if warn and exists, ask confirm; else auto overwrite
        if (warnOverwrite && (await fileExists(outputPath))) {
          const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
          const answer = await new Promise<string>(resolve => {
            rl.question(`Output file ${outputPath} exists. Overwrite? (y/N): `, resolve);
          });
          rl.close();
          if (answer.toLowerCase() !== 'y') {
            spinner.warn(chalk.yellow('Overwrite cancelled. Use -o for new filename or -wo false.'));
            return;
          }
        }

        spinner.start(chalk.blue(`Adding watermark to ${inputPath}...`));

        const buffer = await fs.readFile(inputPath);
        const opts: WatermarkOptions = {
          text: options.text,
          opacity: parseFloat(options.opacity || '25'),
          color: options.color || '#ffffff',
          fontSize: parseInt(options.fontSize || '64'),
          fontWeight: (options.fontWeight as FontWeight) || 'normal',
          position: (options.position as Position) || 'centered',
          // Image watermark options
          image: options.image,
          imageSize: parseFloat(options.imageSize || '20'),
          rotation: parseFloat(options.rotation || '0'),
          // Tiled options
          tiled: options.tiled,
          tileRotation: parseFloat(options.tileRotation || '-45'),
          tileOpacity: parseFloat(options.tileOpacity || '10'),
          tileColor: options.tileColor,
          tileImageSize: parseFloat(options.tileImageSize || '10')
        };

        const watermarked = await waterboy.add(buffer, opts);
        await fs.writeFile(outputPath, watermarked);
        spinner.succeed(chalk.green(`Watermark added: ${outputPath}`));
      }
    } catch (error: any) {
      spinner.fail(chalk.red(`Error: ${error.message}`));
      process.exit(1);
    }
  });

/**
 * Check if file exists.
 */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Grid command: waterboy grid <path> [options]
 * Outputs an image with a numbered grid overlay for easier position identification.
 */
program
  .command('grid')
  .description('Draw a numbered grid overlay on image for position identification')
  .argument('<input>', 'Input image file')
  .option('-o, --output <file>', 'Output image file (default: <input>_grid.<ext>)')
  .option('-s, --size <number>', 'Grid square size in pixels (default: 20)', '20')
  .option('-c, --color <color>', 'Grid line color (hex, default: #888888)', '#888888')
  .option('-l, --label-color <color>', 'Label color (hex, default: #000000)', '#000000')
  .option('-w, --line-width <number>', 'Grid line width (default: 1)', '1')
  .option('-wo, --warn-overwrite <boolean>', 'Warn before overwrite', 'true')
  .action(async (inputPath: string, options: { output?: string; size?: string; color?: string; labelColor?: string; lineWidth?: string; warnOverwrite?: string }) => {
    const waterboy = new Waterboy();
    const spinner = ora();

    try {
      if (!(await fileExists(inputPath))) {
        throw new Error(`Input file ${inputPath} does not exist.`);
      }

      const warnOverwrite = options.warnOverwrite !== 'false';
      const ext = path.extname(inputPath);
      const defaultOutput = path.join(
        path.dirname(inputPath),
        path.basename(inputPath, ext) + '_grid' + ext
      );
      const outputPath = options.output || defaultOutput;
      const gridSize = parseInt(options.size || '20') || 20;
      const gridColor = options.color || '#888888';
      const labelColor = options.labelColor || '#000000';
      const lineWidth = parseInt(options.lineWidth || '1') || 1;

      if (warnOverwrite && (await fileExists(outputPath))) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const answer = await new Promise<string>(resolve => {
          rl.question(`Output file ${outputPath} exists. Overwrite? (y/N): `, resolve);
        });
        rl.close();
        if (answer.toLowerCase() !== 'y') {
          spinner.warn(chalk.yellow('Overwrite cancelled. Use -o for new filename or -wo false.'));
          return;
        }
      }

      spinner.start(chalk.blue(`Drawing grid on ${inputPath}...`));

      const resultBuffer = await waterboy.grid(inputPath, gridSize, gridColor, labelColor, lineWidth);
      await fs.writeFile(outputPath, resultBuffer);

      spinner.succeed(chalk.green(`Grid created: ${outputPath}`));
      console.log(chalk.gray(`  Grid size: ${gridSize}px, Lines: ${gridColor}, Labels: ${labelColor}`));
      console.log(chalk.cyan(`  Use coordinates from this grid with: waterboy remove ${inputPath} --x1 X --y1 Y --x2 X --y2 Y`));
    } catch (error: any) {
      spinner.fail(chalk.red(`Error: ${error.message}`));
      process.exit(1);
    }
  });

/**
 * Remove command: waterboy remove <path> --x1 X --y1 Y --x2 X --y2 Y [options]
 * Removes watermark from specified region using grid coordinates.
 */
program
  .command('remove')
  .description('Remove watermark from specified region using grid coordinates.')
  .argument('<input>', 'Input image file')
  .requiredOption('--x1 <number>', 'Left X grid index (from grid, 0 at left)')
  .requiredOption('--x2 <number>', 'Right X grid index (from grid, 0 at left)')
  .requiredOption('--y1 <number>', 'Bottom Y grid index (from grid, 0 at bottom)')
  .requiredOption('--y2 <number>', 'Top Y grid index (from grid, 0 at bottom)')
  .option('-o, --output <file>', 'Output image file (default: <input>_removed.<ext>)')
  .option('-s, --grid-size <number>', 'Grid square size in pixels (default: 20)', '20')
  .option('-wo, --warn-overwrite <boolean>', 'Warn before overwrite', 'true')
  .action(async (inputPath: string, options: { x1: string; x2: string; y1: string; y2: string; output?: string; gridSize?: string; warnOverwrite?: string }) => {
    const waterboy = new Waterboy();
    const spinner = ora();

    try {
      const warnOverwrite = options.warnOverwrite !== 'false';
      const gridSize = parseInt(options.gridSize || '20', 10) || 20;

      if (!(await fileExists(inputPath))) {
        throw new Error(`Input file ${inputPath} does not exist.`);
      }

      const x1 = parseInt(options.x1, 10);
      const x2 = parseInt(options.x2, 10);
      const y1 = parseInt(options.y1, 10);
      const y2 = parseInt(options.y2, 10);

      if (isNaN(x1) || isNaN(x2) || isNaN(y1) || isNaN(y2)) {
        throw new Error('Invalid coordinates. All of --x1, --x2, --y1, --y2 must be numbers.');
      }

      const ext = path.extname(inputPath);
      const defaultOutput = path.join(
        path.dirname(inputPath),
        path.basename(inputPath, ext) + '_removed' + ext
      );
      const outputPath = options.output || defaultOutput;

      if (warnOverwrite && (await fileExists(outputPath))) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const answer = await new Promise<string>(resolve => {
          rl.question(`Output file ${outputPath} exists. Overwrite? (y/N): `, resolve);
        });
        rl.close();
        if (answer.toLowerCase() !== 'y') {
          spinner.warn(chalk.yellow('Overwrite cancelled. Use -o for new filename or -wo false.'));
          return;
        }
      }

      spinner.start(chalk.blue(`Removing region grid(${x1},${y1}) to grid(${x2},${y2}) from ${inputPath}...`));

      const result = await waterboy.removeAt(inputPath, x1, y1, x2, y2, gridSize);
      await fs.writeFile(outputPath, result);

      const pixelX1 = x1 * gridSize;
      const pixelY1 = y1 * gridSize;
      const pixelX2 = (x2 + 1) * gridSize;
      const pixelY2 = (y2 + 1) * gridSize;

      spinner.succeed(chalk.green(`Region removed: ${outputPath}`));
      console.log(chalk.gray(`  Grid coordinates: x1=${x1}, y1=${y1}, x2=${x2}, y2=${y2}`));
      console.log(chalk.gray(`  Pixel region: ${pixelX1},${pixelY1} to ${pixelX2},${pixelY2}`));
    } catch (error: any) {
      spinner.fail(chalk.red(`Error: ${error.message}`));
      process.exit(1);
    }
  });

program.parse();
