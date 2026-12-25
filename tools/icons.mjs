// Original geometric icon artwork for SnapUrgency (zero external assets).
// Depicts a crisp cream bill card with red / amber / blue urgency tabs and shredder slits.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function hex(c) {
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function inRoundRect(x, y, rx, ry, rw, rh, r) {
  const cx = Math.max(rx + r, Math.min(rx + rw - r, x));
  const cy = Math.max(ry + r, Math.min(ry + rh - r, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r && x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
}

const BG = hex(0x2c4036);      // Deep Muji forest slate
const CARD = hex(0xfffef9);    // Warm paper white
const RED = hex(0xb83c34);     // Today urgency
const AMBER = hex(0xc48a24);   // 3 days urgency
const BLUE = hex(0x2f6a8a);    // This week urgency
const INK = hex(0x3a463d);     // Barcode / print ink
const LINE = hex(0xdcd8cc);    // Subtle card rule
const SLIT = hex(0x24342c);    // Shredder slit void

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const cx = n * 0.22;
  const cy = n * 0.14;
  const cw = n * 0.56;
  const ch = n * 0.68;
  const tabW = cw * 0.26;
  const tabH = n * 0.105;
  const tabGap = cw * 0.045;
  const tabsX = cx + (cw - (tabW * 3 + tabGap * 2)) / 2;

  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    data[rowOff] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = BG;

      // Three urgency tabs peeking at top edge of card
      if (inRoundRect(px, py, tabsX, cy - tabH * 0.28, tabW, tabH, n * 0.025)) col = RED;
      else if (inRoundRect(px, py, tabsX + tabW + tabGap, cy - tabH * 0.28, tabW, tabH, n * 0.025)) col = AMBER;
      else if (inRoundRect(px, py, tabsX + (tabW + tabGap) * 2, cy - tabH * 0.28, tabW, tabH, n * 0.025)) col = BLUE;

      // Main paper card body
      const bodyTop = cy + tabH * 0.35;
      const bodyH = ch - tabH * 0.35;
      if (inRoundRect(px, py, cx, bodyTop, cw, bodyH, n * 0.048)) {
        col = CARD;
        // Subtle header urgency stripe
        const stripeY = bodyTop + bodyH * 0.11;
        const stripeH = n * 0.022;
        if (py >= stripeY && py <= stripeY + stripeH && px >= cx + cw * 0.12 && px <= cx + cw * 0.55) {
          col = LINE;
        }
        // Code 39 barcode motif in middle
        const bcTop = bodyTop + bodyH * 0.27;
        const bcBot = bodyTop + bodyH * 0.54;
        if (py >= bcTop && py <= bcBot && px >= cx + cw * 0.13 && px <= cx + cw * 0.87) {
          const u = (px - (cx + cw * 0.13)) / (cw * 0.74);
          const slot = Math.floor(u * 29);
          const bars = [1,0,1,1,0,1,0,0,1,0,1,1,0,1,0,1,0,0,1,1,0,1,0,1,1,0,0,1,1];
          if (bars[slot]) col = INK;
        }
        // Shredder cut strips at bottom
        const shredTop = bodyTop + bodyH * 0.68;
        if (py >= shredTop) {
          const u = (px - cx) / cw;
          const cuts = [0.2, 0.4, 0.6, 0.8];
          const slitHalf = 0.024;
          if (cuts.some(c => Math.abs(u - c) < slitHalf)) {
            col = SLIT;
          }
          // Slightly staggered bottom tear line for tactile feel
          const stripIdx = Math.min(4, Math.floor(u * 5));
          const offsets = [0.96, 0.90, 0.98, 0.88, 0.94];
          if (py > bodyTop + bodyH * offsets[stripIdx]) {
            col = BG;
          }
        }
      }

      const off = rowOff + 1 + x * 3;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated SnapUrgency icons: 180, 192, 512');
