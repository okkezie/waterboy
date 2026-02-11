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
  .description('Add text watermarks to images')
  .version('1.0.0');

program
  .command('add')
  .description('Add watermark to image(s)')
  .option('-i, --input <file>', 'Input image file')
  .option('-t, --text <text>', 'Watermark text')
  .option('-o, --output <file>', 'Output image file')
  .option('-op, --opacity <number>', 'Opacity (0-100)', '25')
  .option('-c, --color <color>', 'Text color', '#ffffff')
  .option('-fs, --font-size <number>', 'Font size', '64')
  .option('-fw, --font-weight <weight>', 'Font weight', 'normal')
  .option('-wo, --warn-overwrite <boolean>', 'Warn before overwrite', 'true')
  .option('-p, --position <position>', 'Position', 'centered')
  .option('--dir <directory>', 'Batch process directory')
  .option('--concurrency <number>', 'Batch concurrency limit (default: 3)', '3')
  .action(async (options: CLIOptions) => {
    const waterboy = new Waterboy();
    const spinner = ora();

    try {
      // Validate
      if (!options.text) {
        throw new Error('Text is required. Use --help for usage.');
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
              text: options.text!,
              opacity: parseFloat(options.opacity || '25'),
              color: options.color || '#ffffff',
              fontSize: parseInt(options.fontSize || '64'),
              fontWeight: (options.fontWeight as FontWeight) || 'normal',
              position: (options.position as Position) || 'centered'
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
          text: options.text!,
          opacity: parseFloat(options.opacity || '25'),
          color: options.color || '#ffffff',
          fontSize: parseInt(options.fontSize || '64'),
          fontWeight: (options.fontWeight as FontWeight) || 'normal',
          position: (options.position as Position) || 'centered'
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

program.parse();
