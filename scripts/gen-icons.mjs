// Generates the PWA icons as PNG files with no image library: a CRC32 table,
// PNG chunk framing, a zlib deflate of the raw scanlines and a map pin drawn
// with arithmetic.
//
// Run from anywhere:
//   node scripts/gen-icons.mjs

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ICON_DIR = fileURLToPath(new URL("../public/icons/", import.meta.url));

function crc32(buffer) {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) crc = table[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function drawIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const centreX = size / 2;
  const centreY = maskable ? size * 0.46 : size * 0.40;
  const radius = size * 0.2;
  const tailLength = size * 0.42;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      const dx = x - centreX;
      const dy = y - centreY;
      const inHead = dx * dx + dy * dy <= radius * radius;
      const progress = Math.max(0, (y - centreY) / tailLength);
      const tailWidth = radius * 0.75 * (1 - progress);
      const inTail = y > centreY && y < centreY + tailLength && Math.abs(dx) <= tailWidth;
      const hole = inHead && Math.abs(dx) <= radius * 0.4 && Math.abs(dy) <= radius * 0.4;
      if ((inHead || inTail) && !hole) {
        rgba[index] = 0x0e;
        rgba[index + 1] = 0x7c;
        rgba[index + 2] = 0x66;
        rgba[index + 3] = 255;
      }
    }
  }
  return rgba;
}

mkdirSync(ICON_DIR, { recursive: true });
writeFileSync(ICON_DIR + "icon-192.png", encodePng(192, 192, drawIcon(192, false)));
writeFileSync(ICON_DIR + "icon-512.png", encodePng(512, 512, drawIcon(512, false)));
writeFileSync(ICON_DIR + "icon-maskable-512.png", encodePng(512, 512, drawIcon(512, true)));
console.log("icons written");
