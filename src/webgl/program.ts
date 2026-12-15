export function createProgram(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
) {
  const p = gl.createProgram();
  if (!p) throw Error(`Cannot allocate program ${name}`);
  const shaders: WebGLShader[] = [];
  function compile(type: number, src: string, label: string) {
    const shader = gl.createShader(type);
    if (!shader) throw Error(`Cannot allocate shader ${label}`);
    shaders.push(shader);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log =
        gl.getShaderInfoLog(shader) ||
        (gl.isContextLost()
          ? "Graphics context lost"
          : "Compilation failed (no driver log)");
      const line = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1]);
      const excerpt = line
        ? src
            .split("\n")
            .map((text, i) => `${i + 1}  ${text}`)
            .slice(Math.max(0, line - 4), line + 2)
            .join("\n")
        : "";
      throw Error(`Shader ${label}: ${log}\n${excerpt}`);
    }
    return shader;
  }
  try {
    const vertex = compile(gl.VERTEX_SHADER, vs, name + ".vs");
    const fragment = compile(gl.FRAGMENT_SHADER, fs, name + ".fs");
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.linkProgram(p);
    gl.detachShader(p, vertex);
    gl.detachShader(p, fragment);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(`Link ${name}: ${gl.getProgramInfoLog(p)}`);
    const u: Record<string, WebGLUniformLocation | null> = Object.create(null);
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      if (!info) throw Error(`Missing uniform ${i} in ${name}`);
      u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  } catch (error) {
    gl.deleteProgram(p);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}
