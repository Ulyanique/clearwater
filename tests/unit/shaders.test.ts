import { expect, it } from "vitest";
import { shaders } from "../../src/shaders";
import { N } from "../../src/simulation/spectrum";
it("uses the simulation grid size in both Fourier passes", () => {
  for (const [, fragment] of [shaders.fft, shaders.spectrum])
    expect(fragment).toContain(`const int GRID_SIZE = ${N};`);
});
it("assembles named programs with exactly one GLSL version and entry point per stage", () => {
  for (const [key, [vertex, fragment, name]] of Object.entries(shaders)) {
    expect(name).toBe(key);
    for (const stage of [vertex, fragment]) {
      expect(stage).toMatch(/^#version 300 es/);
      expect(stage.match(/#version/g)).toHaveLength(1);
      expect(stage.match(/void main\(/g)).toHaveLength(1);
    }
  }
});
it("keeps every full-size ellipsoid inside the shared segment rejection bounds", () => {
  const source = shaders.water[1];
  const shapes = [
    ...source.matchAll(/Stone\(vec3\(([^)]+)\),vec3\(([^)]+)\)\)/g),
  ];
  expect(shapes).toHaveLength(10);
  const limits = [
    ...source.matchAll(
      /(?:lessThan\(max|greaterThan\(min)\(origin,endPoint\),vec3\(([^)]+)\)/g,
    ),
  ].map((m) => m[1].replace("-drop", "").split(",").map(Number));
  expect(limits).toHaveLength(2);
  for (const [, center, radius] of shapes) {
    const r = radius.split(",").map(Number);
    center
      .split(",")
      .map(Number)
      .forEach((v, i) => {
        expect(v - r[i]).toBeGreaterThanOrEqual(limits[0][i]);
        expect(v + r[i]).toBeLessThanOrEqual(limits[1][i]);
      });
  }
});
