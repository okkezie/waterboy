console.log('Waterboy CLI Examples:');
console.log(`
1. Basic usage:
   ./waterboy.js -i image1.jpg -t "Confidential"

2. With custom output and opacity:
   ./waterboy.js -i image2.jpg -t "Draft" -o watermarked_draft.jpg -op 30

3. Custom color/font options/position (silent overwrite):
   ./waterboy.js -i image1.jpg -t "Waterboy" -c "#00ffff" -fs 48 -fw bold -op 60 -wo false -p bottom-right

4. Help (shows fonts):
   ./waterboy.js -h

Run tests:
   npm test

Note: Pure JS (Jimp), no system deps beyond Node/npm install.
`);
