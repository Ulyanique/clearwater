import { it, expect } from "vitest";
import {
  rockMeshes,
  stonePlanes,
  stoneTransform,
} from "../../src/geometry/rocks";
import { sphereGrid } from "../../src/geometry/sphere";
import { shoal } from "../../src/simulation/shoal";
import { cross, type Vec3 } from "../../src/vector";
it("bounds subdivision and keeps the maximum grid in 16-bit indices", () => {
  for (const n of [-1, 0.5, 7]) expect(() => sphereGrid(n)).toThrow(RangeError);
  expect(sphereGrid(6).directions.length).toBe(16386);
  expect(() => stoneTransform(0, NaN)).toThrow(RangeError);
  expect(stoneTransform(0, 1)).toEqual(shoal[0]);
  expect(stoneTransform(0, 0).center[1]).toBeCloseTo(-3.69);
});
it.each([0, 2, 4, 5])(
  "checks manifold, orientation and radial error at LOD %i",
  (level) => {
    const { meshes, indices } = rockMeshes(level);
    expect(indices.length).toBe(24 * 4 ** level);
    expect(meshes.length).toBe(10);
    const edges = new Set<number>();
    for (let i = 0; i < indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)];
        if (!edges.delete(b * 65536 + a)) edges.add(a * 65536 + b);
      }
    expect(edges.size).toBe(0);
    let worst = 0;
    meshes.forEach(({ positions: p, normals }, k) => {
      const planes = stonePlanes(k);
      const read = (i: number) =>
        [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] as Vec3;
      function extent([x, y, z]: Vec3) {
        return Math.max(
          Math.hypot(x, y, z),
          ...planes.map(([a, b, c, d]) => (x * a + y * b + z * c) / d),
        );
      }
      for (let i = 0; i < p.length; i += 3) {
        const v = read(i / 3);
        if (
          Math.abs(extent(v) - 1) > 1e-6 ||
          Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) >
            1e-6 ||
          v[0] * normals[i] + v[1] * normals[i + 1] + v[2] * normals[i + 2] <= 0
        )
          throw Error("invalid surface");
      }
      for (let i = 0; i < indices.length; i += 3) {
        const a = read(indices[i]),
          b = read(indices[i + 1]),
          c = read(indices[i + 2]);
        const n = cross(
          b.map((v, j) => v - a[j]) as Vec3,
          c.map((v, j) => v - a[j]) as Vec3,
        );
        if (!(n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0))
          throw Error("inverted face");
        const center = a.map((v, j) => (v + b[j] + c[j]) / 3) as Vec3;
        const { radius: r } = shoal[k];
        worst = Math.max(
          worst,
          (1 / extent(center) - 1) *
            Math.hypot(center[0] * r[0], center[1] * r[1], center[2] * r[2]),
        );
      }
    });
    expect(worst).toBeLessThan([0.46, 0, 0.09, 0, 0.021, 0.011][level]);
  },
);
import { geometryPass } from "../../src/geometry/pass";
import { mock } from "../mockGL";
import { cameraBasis } from "../../src/camera";
it("shares indices, rolls back resize failures and releases every attachment", () => {
  const { open, gl } = mock();
  const pass = geometryPass(open(), 2);
  const basis = cameraBasis(
    { yaw: 0, pitch: -0.4, h: 1, vy: 0, vp: 0 },
    0,
    true,
  );
  const draw = (w: number, amount = 1) => pass.render(w, 90, basis, 1, amount);
  const first = draw(160, 0);
  expect(gl.drawElements).not.toHaveBeenCalled();
  expect(draw(160)).toBe(first);
  expect(gl.drawElements).toHaveBeenCalledTimes(10);
  gl.checkFramebufferStatus.mockReturnValueOnce(3).mockReturnValueOnce(0);
  expect(() => draw(320)).toThrow("Incomplete geometry");
  expect(draw(160)).toBe(first);
  expect(draw(320)).not.toBe(first);
  expect(gl.bufferData).toHaveBeenCalledTimes(21);
  pass.dispose();
  pass.dispose();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(9);
  expect(gl.deleteBuffer).toHaveBeenCalledTimes(21);
  expect(gl.deleteVertexArray).toHaveBeenCalledTimes(10);
  gl.createBuffer.mockReturnValueOnce(null);
  expect(() => geometryPass(open(), 2)).toThrow();
  expect(gl.deleteProgram).toHaveBeenCalledTimes(2);
});
import { frustum, shoalVisible } from "../../src/geometry/frustum";
it("keeps tangent and straddling ellipsoids and rejects all six outside planes", () => {
  const visible = frustum(
    cameraBasis({ yaw: 0, pitch: 0, h: 0, vp: 0, vy: 0 }, 0, true),
    2,
    Math.PI / 2,
  );
  const hit = (x: number, y: number, z: number) =>
    visible({ center: [x, y, z], radius: [1, 1, 1] });
  expect(hit(0, 0, 0)).toBe(true);
  expect(hit(0, 0, -101)).toBe(true);
  expect(hit(0, 0, -101.1)).toBe(false);
  expect(hit(0, 0, 1)).toBe(false);
  for (const sign of [-1, 1]) {
    expect(hit(sign * (4 + Math.sqrt(5)), 0, -2)).toBe(true);
    expect(hit(sign * 6.3, 0, -2)).toBe(false);
    expect(hit(0, sign * 3.5, -2)).toBe(false);
  }
});
it("preflights shoal visibility before creating WebGL resources", () => {
  const front = cameraBasis(
    { yaw: 0, pitch: -0.7, h: 1.55, vp: 0, vy: 0 },
    0,
    true,
  );
  const away = cameraBasis(
    { yaw: Math.PI, pitch: -0.7, h: 1.55, vp: 0, vy: 0 },
    0,
    true,
  );
  expect(shoalVisible(front, 4 / 3, 1.1, 1)).toBe(true);
  expect(shoalVisible(away, 4 / 3, 1.1, 1)).toBe(false);
  expect(() => shoalVisible(front, 4 / 3, 1.1, NaN)).toThrow(RangeError);
});
it("skips all GPU draws when facing away but permits an uncropped reference", () => {
  const { open, gl } = mock();
  const pass = geometryPass(open(), 1);
  const basis = cameraBasis(
    { yaw: Math.PI, pitch: 0, h: 1, vp: 0, vy: 0 },
    2,
    false,
  );
  pass.render(200, 100, basis, 1, 1);
  expect(pass.draws).toBe(0);
  pass.render(200, 100, basis, 1, 1, false);
  expect(pass.draws).toBe(10);
  expect(gl.drawElements).toHaveBeenCalledTimes(10);
  pass.dispose();
});
import { selectLevel, packLevels } from "../../src/geometry/lod";
it("avoids LOD oscillation while refining immediately at the pixel threshold", () => {
  expect(selectLevel(1)).toBe(2);
  expect(selectLevel(48)).toBe(5);
  expect(selectLevel(43, 5)).toBe(5);
  expect(selectLevel(43, 4)).toBe(4);
  expect(selectLevel(32, 5)).toBe(4);
  expect(selectLevel(1, 5)).toBe(2);
});
it("addresses each coarse mesh in the shared LOD 5 vertex and index buffers", () => {
  const high = sphereGrid(5);
  const { indices, ranges } = packLevels(high.indices);
  ranges.forEach(({ bytes, count }, i) => {
    const low = sphereGrid(i + 2);
    expect(indices.slice(bytes / 2, bytes / 2 + count)).toEqual(low.indices);
    expect(high.directions.slice(0, low.directions.length)).toEqual(
      low.directions,
    );
  });
});
it("changes detail with camera and resolution without uploads", () => {
  const { open, gl } = mock();
  const pass = geometryPass(open(), "auto");
  const basis = cameraBasis({ yaw: 0, pitch: 0, h: 0, vp: 0, vy: 0 }, 0, true);
  basis.pos[2] = 30;
  pass.render(320, 180, basis, 1, 1);
  expect(pass.triangles).toBe(1280);
  pass.render(3200, 1800, basis, 1, 1);
  expect(pass.triangles).toBeGreaterThan(1280);
  basis.pos[2] = 0;
  pass.render(3200, 1800, basis, 1, 1, false);
  expect(pass.triangles).toBe(81920);
  expect(gl.bufferData).toHaveBeenCalledTimes(21);
  pass.dispose();
});
