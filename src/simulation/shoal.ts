// World metres. Stable order: the stone index also selects its clipping planes.
export const shoal = [
  { center: [-1.12, -0.84, -2.8], radius: [0.91, 1.16, 0.77] },
  { center: [-0.42, -1.08, -3.17], radius: [0.57, 1.16, 0.59] },
  { center: [1.55, -0.96, -4.65], radius: [1.04, 1.24, 0.87] },
  { center: [0.95, -1.36, -2.23], radius: [0.62, 0.68, 0.51] },
  { center: [-1.58, -1.18, -1.68], radius: [0.5, 0.74, 0.47] },
  { center: [1.95, -1.11, -3.78], radius: [0.49, 1.18, 0.58] },
  { center: [0.27, -1.46, -2.02], radius: [0.36, 0.4, 0.34] },
  { center: [-0.47, -1.46, -1.73], radius: [0.28, 0.36, 0.39] },
  { center: [-2.35, -1.15, -3.57], radius: [0.88, 0.93, 0.69] },
  { center: [2.15, -1.54, -2.46], radius: [0.81, 0.89, 0.68] },
] as const;
export const stoneDrop = 2.85;
export function stoneGrowth(amount: number) {
  return 1 - (1 - amount) ** 2.4;
}
export function shoalBounds(side: -1 | 1) {
  return [0, 1, 2].map(
    (axis) =>
      side *
      (0.01 +
        Math.max(
          ...shoal.map(
            ({ center, radius }) => side * center[axis] + radius[axis],
          ),
        )),
  );
}
