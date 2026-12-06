// Draws a tarot card (frame + numeral + title) around a picture, entirely in the browser.
// The artwork is only scaled and cropped to fit the window; it is never repainted or filtered.
// All lettering is real text, so it always comes out spelled exactly as typed.

export const CARD_W = 827; // 70 mm at 300 dpi
export const CARD_H = 1417; // 120 mm at 300 dpi

export const MAJOR_ARCANA: { numeral: string; title: string }[] = [
  { numeral: '0', title: 'The Fool' },
  { numeral: 'I', title: 'The Magician' },
  { numeral: 'II', title: 'The High Priestess' },
  { numeral: 'III', title: 'The Empress' },
  { numeral: 'IV', title: 'The Emperor' },
  { numeral: 'V', title: 'The Hierophant' },
  { numeral: 'VI', title: 'The Lovers' },
  { numeral: 'VII', title: 'The Chariot' },
  { numeral: 'VIII', title: 'Strength' },
  { numeral: 'IX', title: 'The Hermit' },
  { numeral: 'X', title: 'Wheel of Fortune' },
  { numeral: 'XI', title: 'Justice' },
  { numeral: 'XII', title: 'The Hanged Man' },
  { numeral: 'XIII', title: 'Death' },
  { numeral: 'XIV', title: 'Temperance' },
  { numeral: 'XV', title: 'The Devil' },
  { numeral: 'XVI', title: 'The Tower' },
  { numeral: 'XVII', title: 'The Star' },
  { numeral: 'XVIII', title: 'The Moon' },
  { numeral: 'XIX', title: 'The Sun' },
  { numeral: 'XX', title: 'Judgement' },
  { numeral: 'XXI', title: 'The World' },
];

export interface CardOptions {
  img: HTMLImageElement;
  numeral: string;
  title: string;
  posX: number; // 0..100, which part of a too-wide/too-tall picture is kept
  posY: number;
}

const SERIF = 'Georgia, "Times New Roman", serif';

function goldGradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#f6e3a1');
  g.addColorStop(0.35, '#d4a73c');
  g.addColorStop(0.65, '#a97b1f');
  g.addColorStop(1, '#e9cf7d');
  return g;
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

// Draw text with letter spacing, shrinking the size until it fits maxWidth.
function fitText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, maxWidth: number, startSize: number, spacing: number) {
  let size = startSize;
  const measure = () => {
    ctx.font = `bold ${size}px ${SERIF}`;
    return ctx.measureText(text).width + spacing * Math.max(0, text.length - 1);
  };
  while (measure() > maxWidth && size > 18) size -= 2;
  const total = measure();
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const ch of text) {
    ctx.fillText(ch, x, cy);
    x += ctx.measureText(ch).width + spacing;
  }
}

export function drawCard(canvas: HTMLCanvasElement, o: CardOptions) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Card body
  ctx.fillStyle = '#0a0907';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const gold = goldGradient(ctx, 0, 0, CARD_W, CARD_H);

  // Outer and inner border lines
  ctx.strokeStyle = gold;
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, CARD_W - 44, CARD_H - 44);
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, CARD_W - 84, CARD_H - 84);

  // Corner diamonds
  ctx.fillStyle = gold;
  for (const [cx, cy] of [[42, 42], [CARD_W - 42, 42], [42, CARD_H - 42], [CARD_W - 42, CARD_H - 42]]) diamond(ctx, cx, cy, 14);

  // Art window
  const wx = 76;
  const wy = 178;
  const ww = CARD_W - 152;
  const wh = 990;
  const iw = o.img.naturalWidth || o.img.width;
  const ih = o.img.naturalHeight || o.img.height;
  const scale = Math.max(ww / iw, wh / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = wx - (dw - ww) * (o.posX / 100);
  const dy = wy - (dh - wh) * (o.posY / 100);
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(o.img, dx, dy, dw, dh);
  ctx.restore();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 5;
  ctx.strokeRect(wx - 2.5, wy - 2.5, ww + 5, wh + 5);

  // Numeral (top)
  ctx.fillStyle = gold;
  fitText(ctx, o.numeral.trim().toUpperCase(), CARD_W / 2, 112, ww - 80, 72, 8);
  ctx.fillRect(wx + 40, 148, ww / 2 - 80, 2);
  ctx.fillRect(CARD_W / 2 + 40, 148, ww / 2 - 80, 2);
  diamond(ctx, CARD_W / 2, 149, 7);

  // Title (bottom band)
  ctx.fillStyle = gold;
  ctx.fillRect(wx + 40, 1196, ww / 2 - 80, 2);
  ctx.fillRect(CARD_W / 2 + 40, 1196, ww / 2 - 80, 2);
  diamond(ctx, CARD_W / 2, 1197, 7);
  fitText(ctx, o.title.trim().toUpperCase(), CARD_W / 2, 1275, ww - 40, 66, 7);
}

// ---- PNG with a 300 dpi tag so print shops and home printers size it correctly ----
function crc32(buf: Uint8Array): number {
  let c: number;
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n += 1) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function canvasToPng300(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not make the PNG.'))), 'image/png'));
  const src = new Uint8Array(await blob.arrayBuffer());
  // pHYs chunk: 300 dpi = 11811 pixels per metre, unit = metre
  const data = new Uint8Array(9);
  const dv = new DataView(data.buffer);
  dv.setUint32(0, 11811);
  dv.setUint32(4, 11811);
  data[8] = 1;
  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  chunk.set(data, 8);
  cv.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Insert straight after the 33-byte signature + IHDR block
  const out = new Uint8Array(src.length + chunk.length);
  out.set(src.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(src.subarray(33), 33 + chunk.length);
  return new Blob([out], { type: 'image/png' });
}
