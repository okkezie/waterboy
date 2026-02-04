console.log('Waterboy CLI Examples:');
console.log(`
1. Basic usage:
   ./src/waterboy.ts -i demo/image1.jpg -t "Confidential"

2. With custom output and opacity:
   ./src/waterboy.ts -i demo/image2.jpg -t "Draft" -o demo/watermarked_draft.jpg -op 30

3. Custom color/font options/position (silent overwrite):
   ./src/waterboy.ts -i demo/image1.jpg -t "Waterboy" -c "#00ffff" -fs 48 -fw bold -op 60 -wo false -p bottom-right

4. Help (shows fonts):
   ./src/waterboy.ts -h

Run tests:
   npm test

Note: TypeScript (Jimp), no system deps beyond Node/npm install.
`);
