const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Running tests for waterboy...');

// Clean previous test outputs
const testFiles = ['image1_watermarked.jpg', 'image2_watermarked.jpg', 'custom_output.png', 'test_opacity.jpg'];
testFiles.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });

let passed = 0;
let total = 0;

// Test 1: Basic usage with defaults
total++;
console.log('\nTest 1: Basic watermark with default output and opacity');
try {
  execSync('./waterboy.js -i image1.jpg -t "Basic Test" -wo false', { stdio: 'ignore' });
  if (fs.existsSync('image1_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e) {
  console.log('  ✗ Failed:', e.message);
}

// Test 2: Custom output, opacity, color and font
total++;
console.log('\nTest 2: Custom output, opacity, color (#00ff00) and font');
try {
  execSync('./waterboy.js -i image2.jpg -t "Custom Test" -o custom_output.png -op 75 -c "#00ff00" -fs 32 -fw bold -wo false -p top-right', { stdio: 'ignore' });
  if (fs.existsSync('custom_output.png')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: output not created');
  }
} catch (e) {
  console.log('  ✗ Failed:', e.message);
}

// Test 3: Help command
total++;
console.log('\nTest 3: Help option');
try {
  const helpOutput = execSync('./waterboy.js -h', { encoding: 'utf8' });
  if (helpOutput.includes('Usage: waterboy') && helpOutput.includes('--color') && helpOutput.includes('--font-size') && helpOutput.includes('--position')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: help text incorrect');
  }
} catch (e) {
  console.log('  ✗ Failed:', e.message);
}

// Test 4: Error handling - missing input
total++;
console.log('\nTest 4: Error for missing input');
try {
  execSync('./waterboy.js -t "No Input"', { stdio: 'ignore' });
  console.log('  ✗ Failed: should have errored');
} catch (e) {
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
  execSync('./waterboy.js -i image2.jpg -t "Default Opacity" -wo false', { stdio: 'ignore' });
  if (fs.existsSync('image2_watermarked.jpg')) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed');
  }
} catch (e) {
  console.log('  ✗ Failed:', e.message);
}

// Test 6: Validate output image (size check via fs and basic validation)
total++;
console.log('\nTest 6: Validate output image');
try {
  const stats = fs.statSync('image1_watermarked.jpg');
  if (stats.size > 10000) {  // reasonable size for watermarked JPG
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: invalid output size', stats.size);
  }
} catch (e) {
  console.log('  ✗ Failed:', e.message);
}

// Test 7: Error on unknown/invalid option
total++;
console.log('\nTest 7: Error for unknown/invalid option');
try {
  execSync('./waterboy.js -i image1.jpg -t "Test" --invalid-opt foo', { stdio: 'ignore' });
  console.log('  ✗ Failed: should have errored');
} catch (e) {
  if (e.status === 1) {
    console.log('  ✓ Passed');
    passed++;
  } else {
    console.log('  ✗ Failed: wrong exit code');
  }
}

console.log(`\nTests completed: ${passed}/${total} passed.`);
if (passed === total) {
  console.log('All tests passed! ✅');
  process.exit(0);
} else {
  console.log('Some tests failed. ❌');
  process.exit(1);
}
