import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import type { Stats } from 'fs';

console.log('Running tests for waterboy...');

// Clean previous test outputs
const testFiles: string[] = ['demo/image1_watermarked.jpg', 'demo/image2_watermarked.jpg', 'demo/custom_output.png', 'demo/test_opacity.jpg', 'demo/topleft_watermarked.jpg', 'demo/colorname_watermarked.png'];
testFiles.forEach((f: string) => { if (fs.existsSync(f)) fs.unlinkSync(f); });

let passed: number = 0;
let total: number = 0;

// Test 1: Basic usage with defaults
total++;
console.log('\nTest 1: Basic watermark with default output and opacity');
try {
  execSync('./src/waterboy.ts -i demo/image1.jpg -t "Basic Test" -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/image1_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 2: Custom output, opacity, color and font
total++;
console.log('\nTest 2: Custom output, opacity, color (#00ff00) and font');
try {
  execSync('./src/waterboy.ts -i demo/image2.jpg -t "Custom Test" -o demo/custom_output.png -op 75 -c "#00ff00" -fs 32 -fw bold -wo false -p top-right', { stdio: 'ignore' });
  if (fs.existsSync('demo/custom_output.png')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 3: Help command
total++;
console.log('\nTest 3: Help option');
try {
  const helpOutput: string = execSync('./src/waterboy.ts -h', { encoding: 'utf8' });
  if (helpOutput.includes('Usage: waterboy') && helpOutput.includes('--color') && helpOutput.includes('--font-size') && helpOutput.includes('--position')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: help text incorrect');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 4: Error handling - missing input
total++;
console.log('\nTest 4: Error for missing input');
try {
  execSync('./src/waterboy.ts -t "No Input"', { stdio: 'ignore' });
  console.log('  ✗ Failed: should have errored');
} catch (e: any) {
  if (e.status === 1) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: wrong exit code');
  }
}

// Test 5: Watermark on image2 with default opacity
total++;
console.log('\nTest 5: Watermark on image2 with 25% default');
try {
  execSync('./src/waterboy.ts -i demo/image2.jpg -t "Default Opacity" -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/image2_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 6: Validate output image (size check via fs and basic validation)
total++;
console.log('\nTest 6: Validate output image');
try {
  const stats: Stats = fs.statSync('demo/image1_watermarked.jpg');
  if (stats.size > 10000) {  // reasonable size for watermarked JPG
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: invalid output size', stats.size);
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 7: Error on unknown/invalid option
total++;
console.log('\nTest 7: Error for unknown/invalid option');
try {
  execSync('./src/waterboy.ts -i demo/image1.jpg -t "Test" --invalid-opt foo', { stdio: 'ignore' });
  console.log('  ✗ Failed: should have errored');
} catch (e: any) {
  if (e.status === 1) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: wrong exit code');
  }
}

// Test 8: Different position (top-left)
total++;
console.log('\nTest 8: Watermark at top-left position');
try {
  execSync('./src/waterboy.ts -i demo/image1.jpg -t "TopLeft" -o demo/topleft_watermarked.jpg -p top-left -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/topleft_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 9: Invalid opacity error handling
total++;
console.log('\nTest 9: Error for invalid opacity');
try {
  execSync('./src/waterboy.ts -i demo/image1.jpg -t "InvalidOp" -op 101 -wo false', { stdio: 'ignore' });
  console.log('  ✗ Failed: should have errored');
} catch (e: any) {
  if (e.status === 1) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: wrong exit code');
  }
}

// Test 10: Color name support (e.g. red)
total++;
console.log('\nTest 10: Color name (red) support');
try {
  execSync('./src/waterboy.ts -i demo/image2.jpg -t "RedTest" -c red -o demo/colorname_watermarked.png -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/colorname_watermarked.png')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 11: Silent overwrite with -wo false
total++;
console.log('\nTest 11: Silent overwrite (-wo false)');
try {
  execSync('./src/waterboy.ts -i demo/image1.jpg -t "Silent" -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/image1_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

// Test 12: PNG output and font size validation
total++;
console.log('\nTest 12: PNG output with custom font size');
try {
  execSync('./src/waterboy.ts -i demo/image2.jpg -t "PNGTest\nMultiLine" -o demo/test_opacity.jpg -fs 128 -wo false', { stdio: 'ignore' });
  if (fs.existsSync('demo/test_opacity.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e: any) {
  console.log('  ✗ Failed:', e.message);
}

console.log(`\nTests completed: ${passed}/${total} passed.`);
if (passed === total) {
  console.log('All tests passed! ✅');
  process.exit(0);
} else {
  console.log('Some tests failed. ❌');
  process.exit(1);
}
