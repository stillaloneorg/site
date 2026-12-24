import { encodeBase64 } from "hono/utils/encode";

// The picture renderer: a JPEG page copy in, PNG out. Its WebAssembly loads on the first picture an isolate makes, never at startup.
type Pixels = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
const fontFiles = ["inter-500", "inter-600", "inter-700", "courier-prime-700"];

async function start() {
  const [resvg, wasm] = await Promise.all([import("@resvg/resvg-wasm"), import("@resvg/resvg-wasm/index_bg.wasm")]);
  await resvg.initWasm(wasm.default);
  return resvg.Resvg;
}
let started: ReturnType<typeof start> | undefined;
let fonts: Uint8Array[] | undefined;
// Requests share the module's start, which may run only once and needs no network. The fonts are kept only once they are here:
// a shared fetch would leave every later picture waiting if the request that began it were cancelled.
export async function renderer(assets: Fetcher, origin: string) {
  const [Resvg, loaded] = await Promise.all([started ??= start(), fonts ?? Promise.all(fontFiles.map(async name => {
    const response = await assets.fetch(new Request(origin + "/assets/profiles/card/v1/" + name + ".ttf"));
    if (!response.ok) throw new Error("Picture font unavailable");
    return new Uint8Array(await response.arrayBuffer());
  }))]);
  fonts = loaded;
  return { Resvg, fonts };
}
export type Renderer = Awaited<ReturnType<typeof renderer>>;

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function chunk(type: string, data: Uint8Array) {
  const bytes = new Uint8Array(data.length + 12), view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) bytes[4 + i] = type.charCodeAt(i);
  bytes.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc >>> 0);
  return bytes;
}
// An RGB PNG, or an indexed one when a palette is given.
export async function png({ width, height, data }: Pixels, palette?: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const row = width * (palette ? 1 : 3), rows = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) rows.set(data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  const body = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width); view.setUint32(4, height); head.set([8, palette ? 3 : 2], 8);
  return new Uint8Array(await new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk("IHDR", head),
    ...palette ? [chunk("PLTE", palette)] : [], chunk("IDAT", body), chunk("IEND", new Uint8Array())]).arrayBuffer());
}

// 256 colours keep a picture under a third of its RGB size (messengers drop previews near 600 KB). The box with the most
// spread for its brightness is cut at its mean until there are 256: an eye sees steps in the dark ground before steps in the paper.
export function indexed({ width, height, data }: Pixels) {
  const bins = new Uint32Array(1 << 21), bin = (at: number) => data[at] >> 1 << 14 | data[at + 1] >> 1 << 7 | data[at + 2] >> 1;
  for (let at = 0; at < data.length; at += 4) bins[bin(at)]++;
  const shifts = [14, 7, 0];
  function box(colours: number[]) {
    let count = 0, score = -1, shift = 0, cut = 0;
    const mean = [0, 0, 0], square = [0, 0, 0];
    for (const colour of colours) {
      const n = bins[colour];
      count += n;
      for (let k = 0; k < 3; k++) { const v = colour >> shifts[k] & 127; mean[k] += v * n; square[k] += v * v * n; }
    }
    for (let k = 0; k < 3; k++) {
      mean[k] /= count;
      const spread = square[k] - mean[k] * mean[k] * count;
      if (spread > score) { score = spread; shift = shifts[k]; cut = mean[k]; }
    }
    return { colours, mean, shift, cut, score: colours.length > 1 ? score / (mean[0] + mean[1] + mean[2] + 1) : -1 };
  }
  const used: number[] = [];
  bins.forEach((n, colour) => { if (n) used.push(colour); });
  const boxes = [box(used)];
  while (boxes.length < 256) {
    const widest = boxes.reduce((best, next, index) => next.score > boxes[best].score ? index : best, 0), { colours, shift, cut, score } = boxes[widest];
    if (score <= 0) break;
    boxes[widest] = box(colours.filter(colour => (colour >> shift & 127) <= cut));
    boxes.push(box(colours.filter(colour => (colour >> shift & 127) > cut)));
  }
  const palette = new Uint8Array(boxes.length * 3);
  boxes.forEach(({ colours, mean }, index) => {
    mean.forEach((v, k) => { palette[index * 3 + k] = Math.min(255, Math.round(v * 2 + .5)); });
    for (const colour of colours) bins[colour] = index;
  });
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i++) result[i] = bins[bin(i * 4)];
  return { image: { width, height, data: result }, palette };
}

// The page copies are JPEG files, which the renderer reads itself: the page drawn at its own size gives its pixels.
export function pixels({ Resvg }: Renderer, page: Uint8Array<ArrayBuffer>): Pixels {
  const view = new DataView(page.buffer, page.byteOffset, page.byteLength);
  let at = 2;
  // Segment after segment to the frame header, which holds the height and the width.
  while (![0xffc0, 0xffc1, 0xffc2].includes(view.getUint16(at))) at += 2 + view.getUint16(at + 2);
  const height = view.getUint16(at + 5), width = view.getUint16(at + 7);
  const picture = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="${width}" height="${height}" href="data:image/jpeg;base64,${encodeBase64(page.buffer)}"/></svg>`);
  try {
    const drawn = picture.render();
    try { return { width: drawn.width, height: drawn.height, data: drawn.pixels }; } finally { drawn.free(); }
  } finally { picture.free(); }
}

// Warm paper: sepia .35, then saturate 1.25, then brightness 1.04, as one matrix of the three filters.
const mix = (a: number[], b: number[]) => a.map((_, i) => [0, 1, 2].reduce((sum, k) => sum + a[i - i % 3 + k] * b[k * 3 + i % 3], 0));
const s = 1 - .35, t = 1.25;
const warm = mix([
  .213 + .787 * t, .715 - .715 * t, .072 - .072 * t, .213 - .213 * t, .715 + .285 * t, .072 - .072 * t, .213 - .213 * t, .715 - .715 * t, .072 + .928 * t,
], [
  .393 + .607 * s, .769 - .769 * s, .189 - .189 * s, .349 - .349 * s, .686 + .314 * s, .168 - .168 * s, .272 - .272 * s, .534 - .534 * s, .131 + .869 * s,
]).map(value => value * 1.04);

// The part of the page the card shows (its top, centred), averaged down to at most `most` pixels across, in warm paper tones.
export function sheet(page: Pixels, aspect: number, most: number): Pixels {
  const across = Math.min(page.width, page.height * aspect), down = across / aspect, left = (page.width - across) / 2;
  const width = Math.max(1, Math.round(Math.min(across, most))), height = Math.max(1, Math.round(width / aspect));
  const data = new Uint8ClampedArray(width * height * 3), scale = across / width;
  for (let y = 0, i = 0; y < height; y++) {
    const top = Math.min(page.height - 1, Math.floor(y * down / height)), bottom = Math.min(page.height, Math.max(top + 1, Math.floor((y + 1) * down / height)));
    for (let x = 0; x < width; x++, i += 3) {
      const from = Math.min(page.width - 1, Math.floor(left + x * scale)), to = Math.min(page.width, Math.max(from + 1, Math.floor(left + (x + 1) * scale)));
      let r = 0, g = 0, b = 0;
      for (let v = top; v < bottom; v++) for (let u = from, at = (v * page.width + u) * 4; u < to; u++, at += 4) {
        r += page.data[at]; g += page.data[at + 1]; b += page.data[at + 2];
      }
      const n = (bottom - top) * (to - from);
      for (let k = 0; k < 3; k++) data[i + k] = (warm[k * 3] * r + warm[k * 3 + 1] * g + warm[k * 3 + 2] * b) / n;
    }
  }
  return { width, height, data };
}

export function draw({ Resvg, fonts }: Renderer, svg: string): Promise<Uint8Array<ArrayBuffer>> {
  const picture = new Resvg(svg, { font: { fontBuffers: fonts, defaultFontFamily: "Inter" } });
  try {
    const drawn = picture.render();
    try {
      const { image, palette } = indexed({ width: drawn.width, height: drawn.height, data: drawn.pixels });
      return png(image, palette);
    } finally { drawn.free(); }
  } finally { picture.free(); }
}
