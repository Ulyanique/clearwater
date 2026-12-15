import { mulberry } from "./random";

// Four pine silhouettes above two shrubs and two dune-grass tufts. Draw
// into transparent black so linear filtering produces premultiplied edges.
const tile = 256;
export const atlasWidth = 4 * tile,
  atlasHeight = 2 * tile;
export function growCoast() {
  const pixels = new Uint8ClampedArray(atlasWidth * atlasHeight * 4);
  const rand = mulberry(528);
  for (let id = 0; id < 8; id++) {
    const left = (id % 4) * tile,
      bottom = Math.floor(id / 4) * tile;
    function mark(x: number, y: number, r: number, g: number, b: number) {
      const col = Math.round(x),
        row = Math.round(y);
      if (col < 2 || row < 2 || col >= tile - 2 || row >= tile - 2) return;
      const i = 4 * ((bottom + row) * atlasWidth + left + col);
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = 255;
    }
    function twig(
      x: number,
      y: number,
      endX: number,
      endY: number,
      width: number,
    ) {
      const steps = Math.ceil(Math.hypot(endX - x, endY - y)) + 1;
      for (let j = 0; j < steps; j++) {
        const f = j / steps;
        for (let w = -width; w <= width; w++)
          mark(
            x + (endX - x) * f + w,
            y + (endY - y) * f,
            83 + 6 * w,
            61 + 5 * w,
            39 + 4 * w,
          );
      }
    }
    function foliage(x: number, y: number, size: number, light: number) {
      for (let k = 0; k < size * size * 1.8; k++) {
        const angle = rand() * Math.PI * 2,
          d = rand() * size;
        const dx = Math.sin(angle) * d,
          dy = Math.cos(angle) * d * 0.68;
        const value = light * (0.45 + 0.7 * rand() + (dy / size) * 0.6);
        mark(x + dx, y + dy, 74 * value, 88 * value, 50 * value);
      }
    }
    if (id < 4) {
      const lean = (rand() - 0.5) * 31;
      for (let i = 0; i < 245; i++) {
        const t = i / 245;
        twig(
          128 + lean * t,
          i,
          128 + lean * t,
          i + 1,
          Math.floor(4 * (1 - t) + 0.4),
        );
      }
      for (let layer = 0; layer < 38; layer++) {
        const t = layer / 38,
          y = 39 + 202 * t,
          x = 128 + (lean * y) / 245;
        for (const side of [-1, 1]) {
          const span =
            side *
            (7 + 96 * Math.pow(1 - t, 0.54 + id * 0.16)) *
            (0.26 + 0.83 * rand());
          const lift = rand() * 26 - 23 + 15 * t;
          twig(x, y, x + span, y + lift, 0);
          const brightness = 0.4 + 0.5 * rand() + 0.42 * t;
          for (let j = 0; j < 15; j++) {
            const f = rand();
            foliage(
              x + span * f,
              y + lift * f + rand() * 9,
              3 + 9 * rand() * (1 - f * 0.6),
              brightness,
            );
          }
        }
      }
    } else if (id < 6) {
      for (let i = 0; i < 53; i++) {
        const dx = (rand() - 0.5) * 206,
          y = 35 + rand() * 131 * Math.sqrt(1 - (dx / 108) ** 2);
        twig(128 + dx * 0.15, 1, 128 + dx, y, 1);
        for (let j = 0; j < 14; j++)
          foliage(
            128 + dx + rand() * 27 - 14,
            y + rand() * 45 - 16,
            6 + rand() * 11,
            0.37 + 0.62 * rand() + y / 420,
          );
      }
    } else {
      for (let i = 0; i < 114; i++) {
        const base = (rand() - 0.5) * 148,
          lean = base * 0.44 + rand() * 66 - 33;
        const height = (0.28 + 0.7 * rand()) * (227 - Math.abs(base));
        const tint = 0.42 + 0.7 * rand();
        for (let y = 2; y < height; y++) {
          const t = y / height,
            x = 128 + base + lean * t * t;
          const k = tint * (0.55 + 0.72 * t);
          mark(x, y, 149 * k, 143 * k, 61 * k);
          if (t < 0.64) mark(x + 1, y, 102 * k, 103 * k, 37 * k);
        }
      }
    }
  }
  return new Uint8Array(pixels.buffer);
}
