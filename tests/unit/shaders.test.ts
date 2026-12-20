import { expect, it } from "vitest";
import {
  shaders,
  bareCoast,
  compactWater,
  lagoonWater,
  openRipple,
} from "../../src/shaders";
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
    ...source.matchAll(/const vec3 SHOAL_(?:MIN|MAX)=vec3\(([^)]+)\)/g),
  ].map((m) => m[1].split(",").map(Number));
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
it("keeps literal smoothstep edges strictly increasing across water variants", () => {
  for (const [, src, name] of [
    ...Object.values(shaders),
    bareCoast,
    compactWater,
    lagoonWater,
    openRipple,
  ]) {
    for (const [call, lo, hi] of src.matchAll(
      /\bsmoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g,
    ))
      expect(Number(lo), `${name}: ${call}`).toBeLessThan(Number(hi));
  }
});
it("shares the Full pipeline across coast variants without loading it in lighter programs", () => {
  for (const fn of [
    "interfaceHit",
    "surfaceOptics",
    "bottomHit",
    "bottomLight",
    "waterColumn",
    "submergedView",
    "aboveView",
  ]) {
    for (const [, src] of [shaders.water, shaders.coast, bareCoast])
      expect(src.indexOf(fn + "(")).toBeGreaterThan(0);
    for (const [, src] of [compactWater, lagoonWater])
      expect(src).not.toContain(fn + "(");
  }
});
it("uses identical outcrop geometry but only specializes vertical ripple columns", () => {
  const rocks = shaders.water[1].match(
    /const int STONES=[\s\S]*?const vec3 SHOAL_MAX=[^;]+;/,
  )![0];
  expect(shaders.ripple[1]).toContain(rocks);
  expect(shaders.ripple[1]).toContain("depth=stoneDepth(world,depth)");
  for (const [, src] of [shaders.water, shaders.coast, bareCoast, openRipple])
    expect(src).not.toContain("float stoneDepth(");
});
