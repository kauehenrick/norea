/* Generates the Play Store raster assets from the Norea monogram. */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const size = 1024;
const indigo = [79, 70, 229, 255];
const white = [255, 255, 255, 255];
const transparent = [0, 0, 0, 0];

function setPixel(png, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const index = (size * Math.round(y) + Math.round(x)) << 2;
  png.data[index] = color[0];
  png.data[index + 1] = color[1];
  png.data[index + 2] = color[2];
  png.data[index + 3] = color[3];
}

function fillRoundedSquare(png, color, radius) {
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const dx = Math.max(radius - x, x - (size - radius - 1), 0);
      const dy = Math.max(radius - y, y - (size - radius - 1), 0);
      if (dx * dx + dy * dy <= radius * radius) setPixel(png, x, y, color);
    }
}

function drawLine(png, x1, y1, x2, y2, width, color) {
  const minX = Math.floor(Math.min(x1, x2) - width / 2);
  const maxX = Math.ceil(Math.max(x1, x2) + width / 2);
  const minY = Math.floor(Math.min(y1, y2) - width / 2);
  const maxY = Math.ceil(Math.max(y1, y2) + width / 2);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  for (let y = minY; y <= maxY; y += 1)
    for (let x = minX; x <= maxX; x += 1) {
      const projection = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared));
      const nearestX = x1 + projection * dx;
      const nearestY = y1 + projection * dy;
      if ((x - nearestX) ** 2 + (y - nearestY) ** 2 <= (width / 2) ** 2) setPixel(png, x, y, color);
    }
}

function drawMonogram(png, color, inset = 0) {
  const scale = (size - inset * 2) / size;
  const point = (value) => inset + value * scale;
  const width = 72 * scale;
  drawLine(png, point(302), point(718), point(302), point(306), width, color);
  drawLine(png, point(302), point(306), point(722), point(718), width, color);
  drawLine(png, point(722), point(718), point(722), point(306), width, color);
}

function write(name, background, mark, inset = 0) {
  const png = new PNG({ width: size, height: size, colorType: 6 });
  if (background) fillRoundedSquare(png, background, 246);
  else png.data.fill(0);
  drawMonogram(png, mark, inset);
  fs.writeFileSync(path.join(__dirname, '..', 'assets', name), PNG.sync.write(png));
}

write('icon.png', indigo, white);
write('adaptive-icon.png', null, white, 152);
write('splash-icon.png', null, indigo, 196);
