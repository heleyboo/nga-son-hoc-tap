/**
 * Sinh src/app/favicon.ico (16, 32, 48 px) từ hình vẽ gốc trong scripts/favicon/.
 *   favicon-16.svg  bản 16px bám lưới điểm ảnh (bỏ ô cửa tròn cho khỏi nhoè)
 *   favicon.svg     bản đầy đủ cho 32px, 48px
 * Cùng nhận diện với public/icons/* (ngôi trường trắng, nền xanh dương → xanh lục).
 * Chạy: node scripts/make-favicon.mjs   (dùng sharp đi kèm Next)
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const dir = new URL("./favicon/", import.meta.url);
const render = (file, size) =>
  sharp(readFileSync(new URL(file, dir)), { density: Math.ceil((size / 16) * 72 * 8) }).resize(size, size).png().toBuffer();

const layers = [
  { size: 16, png: await render("favicon-16.svg", 16) },
  { size: 32, png: await render("favicon.svg", 32) },
  { size: 48, png: await render("favicon.svg", 48) },
];

// ICO: header 6 byte + mỗi ảnh 16 byte mục lục, rồi dữ liệu PNG (trình duyệt hiện nay đều đọc PNG trong ICO)
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(layers.length, 4);
let offset = 6 + 16 * layers.length;
const entries = layers.map(({ size, png }) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size, 0); e.writeUInt8(size, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(png.length, 8); e.writeUInt32LE(offset, 12);
  offset += png.length;
  return e;
});
const out = new URL("../src/app/favicon.ico", import.meta.url);
writeFileSync(out, Buffer.concat([header, ...entries, ...layers.map((l) => l.png)]));
console.log(`favicon.ico: ${layers.map((l) => l.size).join(", ")} px, ${offset} byte`);
