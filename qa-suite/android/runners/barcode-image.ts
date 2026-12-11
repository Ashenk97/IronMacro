import { deflateSync } from "node:zlib";

import { BARCODE_UPC } from "./commands.ts";

const LEFT = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
] as const;

/** UPC-A modules, 1 = bar. Quiet zones are not included. */
export function upcModules(code: string): string {
  if (!/^\d{12}$/.test(code)) throw new Error(`UPC-A must be 12 digits: ${code}`);
  const left = [...code.slice(0, 6)].map((digit) => LEFT[Number(digit)]).join("");
  const right = [...code.slice(6)].map((digit) => invert(LEFT[Number(digit)] ?? "")).join("");
  return `101${left}01010${right}101`;
}

function invert(bits: string): string {
  return [...bits].map((bit) => (bit === "1" ? "0" : "1")).join("");
}

/** 8-bit grayscale PNG of the UPC, with a white quiet zone so a camera can lock onto it. */
export function upcPng(code = BARCODE_UPC, modulePx = 4, height = 160): Buffer {
  const modules = upcModules(code);
  const quiet = 9;
  const width = (modules.length + quiet * 2) * modulePx;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width);
    row[0] = 0;
    for (let x = 0; x < width; x += 1) {
      const moduleIndex = Math.floor(x / modulePx) - quiet;
      const bar = moduleIndex >= 0 && moduleIndex < modules.length && modules[moduleIndex] === "1";
      row[1 + x] = bar ? 0 : 255;
    }
    rows.push(row);
  }
  return encodePng(width, height, Buffer.concat(rows));
}

function encodePng(width: number, height: number, raw: Buffer): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
