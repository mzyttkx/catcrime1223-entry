// The Cat, Proud of the Crime Scene
//
// One square, wordless picture drawn with shapes only. Unlike the
// innocent-cat gag, this cat is not denying anything: a charcoal cat
// sits tall beside an overturned terracotta flowerpot, one paw
// resting possessively on the pot like a trophy, chin up, eyes
// half-closed in satisfaction. Soil has spilled in a fan, the plant
// lies on its side with roots exposed, and a knocked coffee mug adds
// a second puddle for good measure. Paw prints in soil and coffee
// lead away in two directions, because this was a tour, not an
// accident. No text: pride needs no caption.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);
type Color = [number, number, number];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function mix(a: Color, b: Color, t: number): Color {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
function setPx(x: number, y: number, color: Color, alpha = 1): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
  const i = (yi * W + xi) * 4;
  const a = clamp(alpha, 0, 1);
  px[i] = Math.round(px[i] * (1 - a) + color[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + color[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + color[2] * a);
  px[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, color: Color, alpha = 1): void {
  for (let yy = Math.floor(y); yy < y + h; yy++)
    for (let xx = Math.floor(x); xx < x + w; xx++) setPx(xx, yy, color, alpha);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, color: Color, alpha = 1): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, color, alpha);
    }
}
function circle(cx: number, cy: number, r: number, color: Color, alpha = 1): void {
  ellipse(cx, cy, r, r, color, alpha);
}
/** Ellipse with a bold ink outline, for the main actors. */
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, color: Color, ink: Color, outline = 7): void {
  ellipse(cx, cy, rx + outline, ry + outline, ink);
  ellipse(cx, cy, rx, ry, color);
}
function line(x0: number, y0: number, x1: number, y1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++)
    circle(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps), width / 2, color, alpha);
}
function polygon(points: Array<[number, number]>, color: Color, alpha = 1): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      if (inside) setPx(x, y, color, alpha);
    }
}
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry)));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    circle(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, width / 2, color, alpha);
  }
}
/** One paw print: a pad plus four toe beans, rotated by `rot`. */
function pawPrint(cx: number, cy: number, scale: number, rot: number, color: Color, alpha: number): void {
  const place = (dx: number, dy: number, r: number) => {
    const x = cx + (dx * Math.cos(rot) - dy * Math.sin(rot)) * scale;
    const y = cy + (dx * Math.sin(rot) + dy * Math.cos(rot)) * scale;
    ellipse(x, y, r * scale, r * 0.78 * scale, color, alpha);
  };
  place(0, 6, 17);
  place(-24, -14, 8);
  place(-8, -22, 8);
  place(9, -22, 8);
  place(24, -13, 8);
}

const C = {
  ink: [38, 34, 44] as Color,
  wallTop: [214, 228, 222] as Color,
  wallLow: [178, 204, 196] as Color,
  floor: [196, 158, 116] as Color,
  floorDark: [164, 126, 88] as Color,
  rug: [172, 84, 84] as Color,
  rugDark: [140, 62, 66] as Color,
  cat: [84, 82, 96] as Color,
  catDark: [58, 56, 70] as Color,
  catLight: [126, 124, 140] as Color,
  cream: [240, 236, 226] as Color,
  pink: [240, 150, 158] as Color,
  nose: [216, 104, 118] as Color,
  eye: [120, 196, 120] as Color,
  pot: [196, 104, 66] as Color,
  potDark: [158, 78, 48] as Color,
  potLight: [224, 140, 92] as Color,
  soil: [92, 64, 44] as Color,
  soilDark: [66, 44, 30] as Color,
  leaf: [84, 160, 92] as Color,
  leafDark: [56, 122, 66] as Color,
  mug: [84, 140, 196] as Color,
  mugDark: [58, 106, 158] as Color,
  coffee: [96, 56, 32] as Color,
  coffeeDark: [68, 38, 22] as Color,
  white: [255, 255, 255] as Color,
  gold: [240, 190, 80] as Color,
};

// --- Room -------------------------------------------------------------------------
for (let y = 0; y < 640; y++) rect(0, y, W, 1, mix(C.wallTop, C.wallLow, y / 640));
// Picture frame, slightly crooked now. Nobody knows how.
polygon([[120, 110], [380, 86], [396, 300], [136, 324]], C.ink);
polygon([[136, 126], [366, 104], [380, 286], [150, 308]], C.cream);
circle(252, 196, 44, C.gold);
polygon([[150, 308], [252, 220], [330, 292], [380, 286], [380, 300], [150, 320]], C.leaf, 0.85);
// Window light from the right.
rect(720, 70, 240, 320, C.ink);
rect(736, 86, 208, 288, [186, 222, 238] as Color);
circle(884, 150, 36, C.gold);
ellipse(792, 168, 48, 20, C.white, 0.9);
rect(832, 86, 9, 288, C.ink);
rect(736, 222, 208, 9, C.ink);
// Floorboards and rug.
rect(0, 640, W, 384, C.floor);
for (let i = 0; i < 7; i++) line(0, 668 + i * 54, W, 660 + i * 54, 4, C.floorDark, 0.6);
ellipse(512, 856, 470, 150, C.rugDark);
ellipse(512, 848, 452, 142, C.rug);
ellipse(512, 848, 380, 112, C.rugDark, 0.55);
ellipse(512, 848, 300, 84, C.rug, 0.9);

// --- Spills first, under everything -------------------------------------------------
// Soil fan from the pot.
ellipse(660, 850, 250, 62, C.soilDark);
ellipse(640, 838, 224, 54, C.soil);
for (const [x, y, r] of [[500, 816, 20], [560, 872, 16], [720, 884, 22], [820, 842, 15], [452, 856, 13], [768, 806, 12]] as Array<[number, number, number]>)
  ellipse(x, y, r * 1.5, r * 0.55, C.soilDark, 0.9);
for (const [x, y] of [[540, 832], [620, 858], [700, 828], [780, 862], [480, 842]] as Array<[number, number]>)
  circle(x, y, 7, C.soilDark);
// Coffee puddle, second crime scene.
ellipse(212, 884, 150, 40, C.coffeeDark);
ellipse(204, 876, 132, 34, C.coffee);
ellipse(160, 868, 64, 17, [140, 88, 52] as Color, 0.6);
for (const [x, y, r] of [[352, 862, 11], [96, 920, 9], [300, 916, 8]] as Array<[number, number, number]>)
  ellipse(x, y, r * 1.6, r * 0.6, C.coffee);
// Paw prints: soil ones heading left, coffee ones heading right. A tour.
pawPrint(428, 884, 0.85, 0.6, C.soilDark, 0.85);
pawPrint(340, 830, 0.8, 0.9, C.soilDark, 0.75);
pawPrint(150, 806, 0.8, -0.7, C.coffeeDark, 0.8);
pawPrint(856, 906, 0.85, -0.4, C.coffeeDark, 0.8);
pawPrint(932, 856, 0.8, -0.1, C.coffeeDark, 0.7);

// --- The overturned flowerpot -------------------------------------------------------
// Lying on its side, mouth facing right, soil and roots spilling out.
polygon([[560, 700], [800, 648], [852, 800], [612, 856]], C.ink);
polygon([[572, 710], [790, 660], [838, 792], [620, 842]], C.pot);
polygon([[572, 710], [790, 660], [802, 700], [584, 752]], C.potLight, 0.8);
polygon([[612, 800], [828, 752], [838, 792], [620, 842]], C.potDark, 0.85);
// Rim at the mouth.
ellipse(812, 726, 40, 82, C.ink);
ellipse(812, 726, 31, 72, C.potDark);
ellipse(812, 726, 21, 58, C.soilDark);
// Crack down the side.
line(640, 724, 690, 776, 6, C.ink, 0.8);
line(690, 776, 668, 816, 5, C.ink, 0.8);
line(690, 776, 736, 800, 5, C.ink, 0.7);
// Roots and the fallen plant, leaves still dignified.
for (const [x1, y1] of [[900, 700], [920, 748], [896, 796]] as Array<[number, number]>)
  line(826, 726, x1, y1, 9, C.soil);
for (const [x, y, rx, ry] of [[918, 676, 58, 30], [946, 736, 64, 34], [908, 800, 54, 28], [866, 640, 44, 24]] as Array<[number, number, number, number]>) {
  ellipse(x, y, rx, ry, C.leafDark);
  ellipse(x - 8, y - 6, rx * 0.72, ry * 0.7, C.leaf);
}
line(826, 726, 930, 730, 10, C.leafDark);

// --- The knocked coffee mug, foreground left ---------------------------------------
polygon([[108, 796], [286, 772], [306, 872], [130, 898]], C.ink);
polygon([[118, 804], [276, 782], [294, 862], [138, 886]], C.mug);
polygon([[118, 804], [276, 782], [282, 812], [124, 836]], [140, 188, 228] as Color, 0.8);
ellipse(126, 846, 24, 46, C.ink);
ellipse(126, 846, 17, 38, C.coffeeDark);
arc(300, 806, 46, 48, -Math.PI * 0.55, Math.PI * 0.6, 24, C.ink);
arc(300, 806, 46, 48, -Math.PI * 0.55, Math.PI * 0.6, 15, C.mugDark);
circle(196, 826, 15, C.white, 0.92);
circle(224, 822, 15, C.white, 0.92);
polygon([[183, 834], [237, 830], [210, 864]], C.white);

// --- The cat: tall, chest out, paw on the trophy -----------------------------------
ellipse(408, 880, 220, 42, C.ink, 0.18);
// Tail up and curled at the tip, flag of victory.
arc(228, 640, 96, 170, Math.PI * 0.55, Math.PI * 1.75, 54, C.ink);
arc(228, 640, 96, 170, Math.PI * 0.55, Math.PI * 1.75, 42, C.cat);
circle(268, 466, 30, C.ink);
circle(268, 466, 23, C.catLight);
for (const a of [0.9, 1.25, 1.6])
  line(228 + Math.cos(a) * 76, 640 + Math.sin(a) * 148, 228 + Math.cos(a) * 114, 640 + Math.sin(a) * 192, 13, C.catDark);
// Body, sitting very upright.
outlinedEllipse(412, 672, 172, 196, C.cat, C.ink, 8);
ellipse(412, 712, 98, 140, C.cream);
for (const [x, y] of [[282, 600], [276, 680], [548, 600]] as Array<[number, number]>)
  arc(x, y, 28, 46, Math.PI * 1.15, Math.PI * 1.85, 14, C.catDark, 0.9);
// Haunches and planted front paw.
outlinedEllipse(292, 822, 72, 52, C.cat, C.ink, 7);
outlinedEllipse(532, 822, 72, 52, C.cat, C.ink, 7);
outlinedEllipse(376, 856, 50, 29, C.catLight, C.ink, 6);
for (const x of [360, 390]) line(x, 840, x, 868, 5, C.catDark);
// The other paw rests on the pot. Mine. I did this.
line(516, 640, 618, 700, 60, C.ink);
line(516, 640, 618, 700, 46, C.cat);
outlinedEllipse(636, 708, 46, 38, C.catLight, C.ink, 6);
for (const [x, y] of [[612, 688], [638, 680], [662, 690]] as Array<[number, number]>)
  circle(x, y, 11, C.pink);
ellipse(638, 718, 17, 13, C.pink);
// Soil on the trophy paw, naturally.
circle(618, 726, 9, C.soilDark, 0.9);
circle(656, 730, 7, C.soilDark, 0.9);

// Ears, forward and unashamed.
polygon([[282, 356], [318, 212], [410, 302]], C.ink);
polygon([[296, 340], [324, 240], [392, 304]], C.cat);
polygon([[314, 318], [330, 266], [368, 306]], C.pink);
polygon([[542, 356], [506, 212], [414, 302]], C.ink);
polygon([[528, 340], [500, 240], [432, 304]], C.cat);
polygon([[510, 318], [494, 266], [456, 306]], C.pink);
// Head, chin high.
outlinedEllipse(412, 414, 158, 144, C.cat, C.ink, 8);
ellipse(412, 478, 94, 72, C.cream);
for (const [x, len] of [[374, 42], [412, 54], [450, 42]] as Array<[number, number]>)
  line(x, 288, x, 288 + len, 12, C.catDark);
// Half-closed green eyes: satisfied, not sorry.
for (const cx of [350, 474]) {
  outlinedEllipse(cx, 414, 38, 34, C.eye, C.ink, 5);
  ellipse(cx, 414, 9, 26, C.ink);
  circle(cx - 12, 400, 6, C.white);
  arc(cx, 402, 42, 26, Math.PI * 1.08, Math.PI * 1.92, 13, C.cat);
  line(cx - 38, 388, cx + 38, 388, 8, C.ink);
}
polygon([[396, 470], [428, 470], [412, 488]], C.nose);
// The smirk: one side higher than the other.
arc(388, 500, 26, 16, Math.PI * 0.1, Math.PI * 0.95, 7, C.ink);
arc(442, 494, 28, 18, Math.PI * 0.05, Math.PI * 0.8, 7, C.ink);
circle(302, 484, 23, C.pink, 0.5);
circle(522, 484, 23, C.pink, 0.5);
for (const s of [-1, 1]) {
  line(412 + s * 60, 472, 412 + s * 164, 452, 5, C.ink, 0.75);
  line(412 + s * 60, 492, 412 + s * 168, 496, 5, C.ink, 0.75);
  line(412 + s * 58, 510, 412 + s * 154, 534, 5, C.ink, 0.75);
}
// A single leaf worn like a medal.
ellipse(412, 586, 30, 17, C.leafDark);
ellipse(406, 580, 22, 12, C.leaf);
line(388, 596, 438, 574, 4, C.leafDark);
// Sparkles of self-regard.
for (const [x, y, s] of [[196, 330, 1], [626, 300, 1.3], [700, 420, 0.9]] as Array<[number, number, number]>) {
  polygon([[x, y - 26 * s], [x + 7 * s, y - 7 * s], [x + 26 * s, y], [x + 7 * s, y + 7 * s], [x, y + 26 * s], [x - 7 * s, y + 7 * s], [x - 26 * s, y], [x - 7 * s, y - 7 * s]], C.gold);
}

// One more exhibit: a yarn ball unravelled across the rug, its string
// still leading back toward the suspect, plus a soil smudge worn on
// the cheek like war paint.
arc(470, 946, 150, 34, Math.PI * 0.15, Math.PI * 0.95, 7, C.rugDark, 0.95);
arc(560, 928, 90, 26, Math.PI * 1.05, Math.PI * 1.85, 7, C.rugDark, 0.9);
circle(330, 952, 42, C.ink);
circle(330, 952, 36, C.gold);
arc(330, 952, 30, 18, Math.PI * 0.1, Math.PI * 1.1, 7, C.potDark, 0.85);
arc(330, 952, 18, 30, Math.PI * 0.6, Math.PI * 1.7, 7, C.potDark, 0.8);
arc(330, 946, 34, 12, Math.PI * 1.05, Math.PI * 1.95, 6, C.white, 0.55);
ellipse(520, 462, 20, 12, C.soilDark, 0.85);
circle(506, 478, 8, C.soilDark, 0.8);
circle(536, 474, 6, C.soil, 0.85);

// Vignette.
for (let i = 0; i < 22; i++) {
  const t = i / 22;
  rect(0, i * 4, W, 4, C.ink, 0.09 * (1 - t));
  rect(0, H - (i + 1) * 4, W, 4, C.ink, 0.13 * (1 - t));
}

// --- PNG encoding (zlib + CRC32, standard library only) -----------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 4);
    raw[row] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), row + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outputDir =
  process.env.OUTPUT_DIR || process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, "entry.png");
const png = encodePng();
if (png.length > 1048576) throw new Error(`entry.png is ${png.length} bytes, over 1 MiB`);
fs.writeFileSync(outputPath, png);
console.log(`Wrote ${outputPath} (${W}x${H}, ${png.length} bytes)`);
