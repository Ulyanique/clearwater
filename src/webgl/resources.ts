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
  function tex(...args: Parameters<typeof device.tex>) {
    const t = device.tex(...args);
    cleanup.push(() => device.gl.deleteTexture(t));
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
  return { rt, prog, tex, dispose, buffer, vertexArray };
}
