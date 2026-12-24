/**
 * Draws the engraving on the InOutly coin into a canvas that is used as one packed texture:
 *   red = height, green = roughness, blue = soft shadow around raised parts.
 * The struck parts are frosted and the field stays bright, like a proof coin.
 */

const TAU = Math.PI * 2;

/** The In and Out arrows, in the same proportions as the app icon (108-unit canvas). */
export const MARK_STROKES: [number, number, number, number][] = [
  [43, 33, 43, 73],
  [34, 64, 43, 73],
  [43, 73, 52, 64],
  [65, 75, 65, 35],
  [56, 44, 65, 35],
  [65, 35, 74, 44],
];

/** Icon units → coin units (the coin has radius 1). */
export const MARK_SCALE = 0.0203;

const FIELD = { h: 110, r: 58 };
const FROST = { h: 200, r: 150 };

const paint = (h: number, r: number, a = 1) => `rgba(${Math.round(h)}, ${Math.round(r)}, 0, ${a})`;

/** One closed guilloché curve: a circle whose radius is modulated by two sine waves. */
function rosette(ctx: CanvasRenderingContext2D, c: number, radius: number, depth: number, lobes: number, twist: number, phase: number) {
  ctx.beginPath();
  const steps = lobes * 26;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const r = radius + depth * Math.sin(a * lobes + phase) * (0.78 + 0.22 * Math.cos(a * twist));
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function ring(ctx: CanvasRenderingContext2D, c: number, radius: number, width: number) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, TAU);
  ctx.stroke();
}

function textRing(ctx: CanvasRenderingContext2D, c: number, radius: number, text: string, px: number) {
  ctx.save();
  ctx.translate(c, c);
  ctx.font = `700 ${px}px "Figtree Variable", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const step = TAU / text.length;
  for (let i = 0; i < text.length; i++) {
    ctx.save();
    ctx.rotate(i * step);
    ctx.fillText(text[i], 0, -radius);
    ctx.restore();
  }
  ctx.restore();
}

/** `size` is the texture width in pixels; the coin face (radius `faceRadius`) fills the inscribed circle. */
export function drawCoinFace(size: number, faceRadius: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const R = size / 2;
  const u = size / 1024;

  ctx.fillStyle = paint(FIELD.h, FIELD.r);
  ctx.fillRect(0, 0, size, size);

  // Sunburst brushing on the field: catches the light in moving rays as the coin turns.
  const rays = 240;
  for (let i = 0; i < rays; i++) {
    const a = ((i + 0.5) / rays) * TAU;
    const k = i % 2 === 0 ? 1 : -1;
    const g = ctx.createRadialGradient(c, c, R * 0.08, c, c, R * 0.5);
    g.addColorStop(0, paint(FIELD.h, FIELD.r, 0));
    g.addColorStop(1, paint(FIELD.h + k * 13, FIELD.r + (k > 0 ? 34 : 0), 0.9));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, R * 0.52, a - TAU / rays / 2, a + TAU / rays / 2);
    ctx.fill();
  }

  // Guilloché band, the fine line work used on banknotes.
  ctx.strokeStyle = paint(FROST.h - 8, FROST.r, 0.95);
  ctx.lineWidth = 3 * u;
  const waves = 6;
  for (let i = 0; i < waves; i++) {
    const p = (i / waves) * TAU;
    rosette(ctx, c, R * 0.626, R * 0.078, 18, 3, p);
    rosette(ctx, c, R * 0.626, R * 0.078, 18, 3, -p + 0.2);
  }

  ctx.strokeStyle = paint(FROST.h + 24, FROST.r - 40);
  ring(ctx, c, R * 0.522, 8 * u);
  ring(ctx, c, R * 0.73, 8 * u);

  ctx.fillStyle = paint(FROST.h + 26, FROST.r - 20);
  textRing(ctx, c, R * 0.812, 'INOUTLY • DAILY MONEY • INOUTLY • DAILY MONEY • ', 66 * u);

  // Beaded border.
  const beads = 78;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * TAU;
    const x = c + Math.cos(a) * R * 0.93;
    const y = c + Math.sin(a) * R * 0.93;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 15 * u);
    g.addColorStop(0, paint(244, 60));
    g.addColorStop(0.7, paint(200, 80));
    g.addColorStop(1, paint(FIELD.h, FIELD.r));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 15 * u, 0, TAU);
    ctx.fill();
  }

  // Soft shadow around the arrows and inside the rim (blue channel only).
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const k = (MARK_SCALE / faceRadius) * R;
  for (let w = 0; w < 7; w++) {
    ctx.strokeStyle = `rgba(0, 0, 255, ${0.075})`;
    ctx.lineWidth = (6.5 + 1.6 * (w + 1)) * k;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of MARK_STROKES) {
      ctx.moveTo(c + (x1 - 54) * k, c + (y1 - 52.5) * k);
      ctx.lineTo(c + (x2 - 54) * k, c + (y2 - 52.5) * k);
    }
    ctx.stroke();
    ring(ctx, c, R, (10 + 14 * w) * u);
  }
  return canvas;
}
