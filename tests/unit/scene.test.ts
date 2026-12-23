import { expect, it } from "vitest";
import {
  sceneState,
  cameraBasis,
  moveCamera,
  advanceCamera,
  isTap,
} from "../../src";
const create = () => ({ yaw: 0, pitch: 0, vy: 0, vp: 0, h: 1.55 });
it("maps panel units to shader values", () => {
  const state = sceneState({
    elevation: 30,
    azimuth: 90,
    density: 150,
    exposure: 50,
  });
  expect(state.density).toBe(1.5);
  expect(state.exposure).toBeCloseTo(0.315);
  expect(state.SUNV[0]).toBeCloseTo(Math.sqrt(3) / 2);
  expect(state.SUNV[1]).toBeCloseTo(0.5);
  expect(state.SUNV[2]).toBeCloseTo(0);
});
it("keeps the fixed camera still looking down negative Z", () => {
  const basis = cameraBasis(create(), 0, true);
  expect(basis.f).toEqual([0, 0, -1]);
  expect(basis.u[1]).toBe(1);
  expect(basis.r[0]).toBe(1);
  expect(basis.pos).toEqual([0, 1.55, 0]);
  expect(cameraBasis(create(), 2, true)).toEqual(basis);
});
it.each([0, 5, 90])("orthonormal moving camera at %s", (t) => {
  const { f, r, u, pos } = cameraBasis(
    { ...create(), yaw: 0.7, pitch: -1 },
    t,
    false,
  );
  expect(pos).not.toEqual([0, 1.55, 0]);
  for (const a of [f, r, u])
    for (const b of [f, r, u])
      expect(a.reduce((v, x, i) => v + x * b[i], 0)).toBeCloseTo(
        a === b ? 1 : 0,
        10,
      );
});
it("scales drag by viewport and damps velocity on release", () => {
  const cam = create();
  moveCamera(cam, 10, -10, 100);
  expect(cam.yaw).toBeCloseTo(-0.12);
  advanceCamera(cam);
  expect(cam.vy).toBeCloseTo(-0.108);
  expect(cam.pitch).toBeCloseTo(-0.228);
  expect(cam.yaw).toBeCloseTo(-0.228);
});
it.each([
  [200, 0.35],
  [-200, -1.45],
])("limits pitch during drag and inertia %s", (dy, limit) => {
  const cam = create();
  moveCamera(cam, 0, dy, 100);
  expect(cam.pitch).toBe(limit);
  advanceCamera(cam);
  expect(cam.pitch).toBe(limit);
});
it.each([
  [3, 4, 349, true],
  [8, 0, 10, false],
  [6, 6, 5, false],
  [0, 0, 350, false],
] as const)("tap delta %s %s after %s ms", (x, y, t, expected) =>
  expect(isTap(x, y, t)).toBe(expected),
);
it("allows looking up at the wave ceiling underwater", () => {
  const cam = { ...create(), h: -0.5 };
  moveCamera(cam, 0, 200, 100);
  expect(cam.pitch).toBe(1.55);
});
