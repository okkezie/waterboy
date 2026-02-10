console.log('Waterboy CLI Examples (now TypeScript SDK + CLI):');
console.log(`
1. Basic usage (single file):
   npx waterboy add -i examples/data/image1.jpg -t "Confidential"

2. With custom output, opacity, color, position:
   npx waterboy add -i examples/data/image2.jpg -t "Draft" -o examples/data/watermarked_draft.jpg -op 30 -c "#00ff00" -fs 48 -fw bold -p bottom-right -wo false

3. Batch processing via --dir (all images in dir):
   npx waterboy add -t "Batch Watermark" --dir examples/data -op 40 --position top -wo false

4. Help (full options):
   npx waterboy add --help

5. SDK usage (see examples/basic.js):
   node examples/basic.js

Run tests:
   npm test

Note: TypeScript SDK/CLI with Jimp (only image dep). Build with 'npm run build'. New: batch support, improved UX with spinners/colors, full TS types.
`);
