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
