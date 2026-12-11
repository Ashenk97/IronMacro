import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function paint(size, { background, pad }) {
  const rgba = Buffer.alloc(size * size * 4);
  const ink = [255, 255, 255, 255];
  const fill = background ?? [0, 0, 0, 0];
  for (let i = 0; i < size * size; i += 1) {
    rgba[i * 4] = fill[0];
    rgba[i * 4 + 1] = fill[1];
    rgba[i * 4 + 2] = fill[2];
    rgba[i * 4 + 3] = fill[3];
  }
  const inner = size * (1 - pad * 2);
  const left = Math.round(size * pad);
  const stemWidth = Math.max(2, Math.round(inner * 0.14));
  const capWidth = Math.max(stemWidth, Math.round(inner * 0.42));
  const capHeight = Math.max(2, Math.round(inner * 0.08));
  const stemLeft = left + Math.round((inner - stemWidth) / 2);
  const capLeft = left + Math.round((inner - capWidth) / 2);
  const top = left + Math.round(inner * 0.22);
  const bottom = left + Math.round(inner * 0.78);
  rect(rgba, size, capLeft, top, capWidth, capHeight, ink);
  rect(rgba, size, capLeft, bottom - capHeight, capWidth, capHeight, ink);
  rect(rgba, size, stemLeft, top, stemWidth, bottom - top, ink);
  return rgba;
}

function rect(rgba, size, x, y, width, height, color) {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(size, x + width);
  const y1 = Math.min(size, y + height);
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const index = (py * size + px) * 4;
      rgba[index] = color[0];
      rgba[index + 1] = color[1];
      rgba[index + 2] = color[2];
      rgba[index + 3] = color[3];
    }
  }
}

mkdirSync(outDir, { recursive: true });
const black = [0, 0, 0, 255];
const files = [
  ["icon-192.png", 192, { background: black, pad: 0.16 }],
  ["icon-512.png", 512, { background: black, pad: 0.16 }],
  ["icon-maskable-512.png", 512, { background: black, pad: 0.24 }],
  ["icon-monochrome-512.png", 512, { background: null, pad: 0.16 }],
  ["apple-touch-icon.png", 180, { background: black, pad: 0.16 }],
];

for (const [name, size, options] of files) {
  writeFileSync(join(outDir, name), png(size, size, paint(size, options)));
}
