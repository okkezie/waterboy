// Example usage of Waterboy SDK
const fs = require('fs');
const { Waterboy } = require('../dist/sdk');

async function main() {
  const waterboy = new Waterboy();
  const buffer = fs.readFileSync('./data/image1.jpg');
  const watermarked = await waterboy.add(buffer, {
    text: 'Confidential',
    opacity: 50,
    color: '#00ff00',
    fontSize: 48,
    position: 'bottom-right'
  });
  // SDK returns JPEG buffer by default for consistency; save to tmp/
  const tmpDir = '../tmp';
  if (!require('fs').existsSync(tmpDir)) require('fs').mkdirSync(tmpDir);
  fs.writeFileSync('../tmp/custom_output.jpg', watermarked);
  console.log('Watermarked image saved to tmp/custom_output.jpg');
}

main().catch(console.error);
