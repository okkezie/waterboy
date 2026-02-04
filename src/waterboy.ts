#!/usr/bin/env -S node --experimental-strip-types

import * as path from 'path';
import * as fs from 'fs';
import * as readline from 'readline';
import { parseArgs, getDefaultOutput } from './utils/cli-parser.ts';
import { WatermarkService } from './watermark.ts';
import type { CliOptions } from './types.ts';

const args: string[] = process.argv.slice(2);
const options: CliOptions = parseArgs(args);

const defaultOutput = getDefaultOutput(options.input!);
options.output = options.output || defaultOutput;

// Check for overwrite if warn enabled
if (options.warnOverwrite && fs.existsSync(options.output)) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(`Output file ${options.output} exists. Overwrite? (y/N): `, (answer: string) => {
    rl.close();
    if (answer.toLowerCase() !== 'y') {
      console.error('Overwrite cancelled. Use -o for new filename or -wo false to skip confirm.');
      process.exit(1);
    }
    // Proceed if yes
    runWatermark(options);
  });
} else {
  runWatermark(options);
}

function runWatermark(options: CliOptions) {
  // Prepare config (dimensions computed inside service for modularity)
  const config = { ...options } as any;
  const service = new WatermarkService(config);
  service.addWatermark();
}
