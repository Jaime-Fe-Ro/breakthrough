/* Draws the app icons (a tesseract) from js/shapes.js and saves them to icons/.
   node tests/icons.mjs */
import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { ncube } from "../js/shapes.js";

for (const size of [180, 192, 512]) {
  const px = Buffer.alloc(size*(size*3 + 1));          // each row starts with a filter byte
  const { points, edges } = ncube(4, { turn: 0 });
  const at = points.map(([x, y]) => [size/2 + x*size*.29, size/2 + y*size*.29]);
  const width = size*.008;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let light = 0;
    for (const [a, b] of edges) {
      const [ax, ay] = at[a], dx = at[b][0] - ax, dy = at[b][1] - ay;
      const t = Math.max(0, Math.min(1, ((x - ax)*dx + (y - ay)*dy)/(dx*dx + dy*dy || 1)));
      light = Math.max(light, Math.min(1, width + .5 - Math.hypot(x - ax - t*dx, y - ay - t*dy)));
    }
    let dot = 0;
    for (const [ax, ay] of at) dot = Math.max(dot, Math.min(1, size*.022 + .5 - (Math.abs(x - ax) + Math.abs(y - ay))*.75));
    const i = y*(size*3 + 1) + 1 + x*3;
    [255, 205, 40].forEach((c, k) => { px[i + k] = Math.round(Math.max(Math.max(0, light)*c, Math.max(0, dot)*255)); });
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url),
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(px)), chunk("IEND", Buffer.alloc(0))]));
}
