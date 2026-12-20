import { packLevels, projectedRadius, selectLevel } from "./lod";
import { frustum } from "./frustum";
import { rockMeshes, stoneTransform } from "./rocks";
import { resourceScope } from "../webgl/resources";
import type { createDevice } from "../webgl/context";
import type { cameraBasis } from "../camera";
import vertex from "../shaders/geometry/rocks.vert?raw";
import noise from "../shaders/common/noise.glsl?raw";
import fbm from "../shaders/common/fbm.glsl?raw";
import granite from "../shaders/geometry/granite.glsl?raw";
import fragment from "../shaders/geometry/rocks.frag?raw";
type Device = ReturnType<typeof createDevice>;
function targets(device: Device, w: number, h: number) {
  const { gl } = device,
    scope = resourceScope(device);
  try {
    const opts = { filter: gl.NEAREST };
    const color = scope.rt(w, h, gl.RGBA16F, opts);
    const normalDistance = scope.tex(w, h, gl.RGBA16F, opts);
    const depth = scope.tex(w, h, gl.DEPTH_COMPONENT24, opts);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      normalDistance,
      0,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      depth,
      0,
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Incomplete geometry target");
    return { color, normalDistance, depth, dispose: scope.dispose };
  } catch (error) {
    scope.dispose();
    throw error;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
// Experimental standalone pass. Assumes the engine's default depth mask and
// LESS test; leaves depth/blend disabled and the default framebuffer bound.
export function geometryPass(device: Device, level: number | "auto" = 4) {
  const { gl } = device,
    scope = resourceScope(device);
  let output: ReturnType<typeof targets> | undefined;
  try {
    const { indices: finest, meshes } = rockMeshes(
      level === "auto" ? 5 : level,
    );
    const packed = level === "auto" ? packLevels(finest) : null;
    const indices = packed?.indices ?? finest;
    const levels: number[] = [];
    const fixed = { count: finest.length, bytes: 0 };
    let triangles = 0;
    const { p, u } = scope.prog(
      vertex,
      "#version 300 es\nprecision highp float;\n" +
        noise +
        fbm +
        granite +
        fragment,
      "geometry",
    );
    const index = scope.buffer();
    const arrays = meshes.map(({ positions, normals }, i) => {
      const vao = scope.vertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      if (!i) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      [positions, normals].forEach((data, slot) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, scope.buffer());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
      });
      return vao;
    });
    let lastAmount = NaN;
    let transforms: ReturnType<typeof stoneTransform>[] = [];
    let draws = 0;
    function render(
      w: number,
      h: number,
      basis: ReturnType<typeof cameraBasis>,
      fov: number,
      amount: number,
      cull = true,
    ) {
      if (!output || output.color.w !== w || output.color.h !== h) {
        const next = targets(device, w, h);
        output?.dispose();
        output = next;
      }
      device.target(output.color);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      try {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(p);
        gl.uniform3fv(u.eye, basis.pos);
        gl.uniform3fv(u.rightAxis, basis.r);
        gl.uniform3fv(u.upAxis, basis.u);
        gl.uniform3fv(u.forwardAxis, basis.f);
        const scale = 1 / Math.tan(fov / 2);
        gl.uniform2f(u.projection, (scale * h) / w, scale);
        draws = triangles = 0;
        if (amount > 0) {
          if (lastAmount !== amount) {
            transforms = arrays.map((_, i) => stoneTransform(i, amount));
            lastAmount = amount;
          }
          const visible = cull ? frustum(basis, w / h, fov) : null;
          arrays.forEach((vao, i) => {
            if (visible && !visible(transforms[i])) return;
            const { center, radius } = transforms[i];
            let range = fixed;
            if (packed) {
              const lod = selectLevel(
                projectedRadius(transforms[i], basis, (h * scale) / 2),
                levels[i],
              );
              levels[i] = lod;
              range = packed.ranges[lod - 2];
            }
            triangles += range.count / 3;
            draws++;
            gl.uniform1f(u.stoneId, i + 1);
            gl.uniform3fv(u.center, center);
            gl.uniform3fv(u.radius, radius);
            gl.bindVertexArray(vao);
            gl.drawElements(
              gl.TRIANGLES,
              range.count,
              gl.UNSIGNED_SHORT,
              range.bytes,
            );
          });
        }
        return output;
      } finally {
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(null);
        device.target(null);
      }
    }
    return {
      render,
      get triangles() {
        return triangles;
      },
      get draws() {
        return draws;
      },
      dispose() {
        output?.dispose();
        scope.dispose();
      },
    };
  } catch (error) {
    scope.dispose();
    throw error;
  } finally {
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
}
