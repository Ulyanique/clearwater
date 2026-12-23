export function linkProgram(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
) {
  const p = gl.createProgram();
  if (!p) throw Error(`Cannot allocate program ${name}`);
  const shaders: WebGLShader[] = [];
  function compile(type: number, src: string) {
    const shader = gl.createShader(type);
    if (!shader) throw Error(`Cannot allocate shader ${name}`);
    shaders.push(shader);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    return shader;
  }
  function validate(shader: WebGLShader, src: string, label: string) {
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
  }
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    gl.deleteProgram(p);
  }
  try {
    const vertex = compile(gl.VERTEX_SHADER, vs);
    const fragment = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.linkProgram(p);
    // Deleting attached shaders marks them for deletion on detach/program
    // deletion. Don't query either compile status before parallel link ends.
    return {
      p,
      dispose,
      finish() {
        validate(vertex, vs, name + ".vs");
        validate(fragment, fs, name + ".fs");
        gl.detachShader(p, vertex);
        gl.detachShader(p, fragment);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw Error(`Link ${name}: ${gl.getProgramInfoLog(p)}`);
        const u: Record<string, WebGLUniformLocation | null> =
          Object.create(null);
        const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < count; i++) {
          const info = gl.getActiveUniform(p, i);
          if (!info) throw Error(`Missing uniform ${i} in ${name}`);
          u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(
            p,
            info.name,
          );
        }
        return { p, u };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

export function createProgram(...args: Parameters<typeof linkProgram>) {
  const job = linkProgram(...args);
  try {
    return job.finish();
  } catch (error) {
    job.dispose();
    throw error;
  }
}
