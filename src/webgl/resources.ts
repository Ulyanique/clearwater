import { linkProgram } from "./program";
import type { createDevice } from "./context";
// Register each allocation immediately so partially constructed passes can roll back.
export function resourceScope(device: ReturnType<typeof createDevice>) {
  const cleanup: (() => void)[] = [];
  function dispose() {
    while (cleanup.length) cleanup.pop()!();
  }
  function rt(...args: Parameters<typeof device.rt>) {
    const r = device.rt(...args);
    cleanup.push(() => device.release(r));
    return r;
  }
  function prog(...args: Parameters<typeof device.prog>) {
    const program = device.prog(...args);
    cleanup.push(() => device.gl.deleteProgram(program.p));
    return program;
  }
  function link(...args: Parameters<typeof device.prog>) {
    const job = linkProgram(gl, ...args);
    cleanup.push(job.dispose);
    return job;
  }
  function tex(...args: Parameters<typeof device.tex>) {
    const t = device.tex(...args);
    cleanup.push(() => device.freeTexture(t));
    return t;
  }
  const { gl } = device;
  function buffer() {
    const b = gl.createBuffer();
    if (!b) throw Error("Cannot allocate buffer");
    cleanup.push(() => gl.deleteBuffer(b));
    return b;
  }
  function vertexArray() {
    const vao = gl.createVertexArray();
    if (!vao) throw Error("Cannot allocate vertex array");
    cleanup.push(() => gl.deleteVertexArray(vao));
    return vao;
  }
  return { rt, prog, link, tex, dispose, buffer, vertexArray };
}
