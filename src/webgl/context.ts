import { trackResources } from "../performance/resources";
import { createProfiler, textureBytes } from "../performance/profiler";
import { createProgram } from "./program";
interface TextureOptions {
  filter?: number;
  wrap?: number;
  mip?: boolean;
  aniso?: number;
}
export function createDevice(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preserveDrawingBuffer: boolean,
  debug = false,
) {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer,
  });
  if (!context) throw Error("WebGL2 is not available in this browser.");
  const tracker = debug ? trackResources(context) : undefined;
  const gl = tracker?.gl ?? context;
  const extF32 = gl.getExtension("EXT_color_buffer_float");
  const extF16 = gl.getExtension("EXT_color_buffer_half_float");
  const extAniso = gl.getExtension("EXT_texture_filter_anisotropic");
  if (!extF32 && !extF16)
    throw Error("This GPU cannot render to floating-point textures.");
  const profiler = debug ? createProfiler(gl) : undefined;
  const FFT_FMT = extF32 ? gl.RGBA32F : gl.RGBA16F;
  const prog = (vs: string, fs: string, name: string) =>
    createProgram(gl, vs, fs, name);
  function tex(
    w: number,
    h: number,
    fmt: number,
    {
      filter = gl.LINEAR,
      wrap = gl.CLAMP_TO_EDGE,
      mip = false,
      aniso = 0,
    }: TextureOptions = {},
  ) {
    const t = gl.createTexture();
    if (!t) throw Error("Cannot allocate texture");
    try {
      gl.bindTexture(gl.TEXTURE_2D, t);
      const levels = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        mip ? gl.LINEAR_MIPMAP_LINEAR : filter,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (aniso && extAniso)
        gl.texParameterf(
          gl.TEXTURE_2D,
          extAniso.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(
            aniso,
            gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT),
          ),
        );
      if (profiler)
        profiler.textures.set(
          t,
          textureBytes(
            w,
            h,
            levels,
            fmt === gl.RGBA32F ? 16 : fmt === gl.RGBA16F ? 8 : 4,
          ),
        );
      tracker?.storage(t, profiler!.textures.get(t)!);
      return t;
    } catch (error) {
      freeTexture(t);
      throw error;
    }
  }
  function freeTexture(t: WebGLTexture) {
    profiler?.textures.delete(t);
    gl.deleteTexture(t);
  }
  function rt(w: number, h: number, fmt: number, opts?: TextureOptions) {
    const t = tex(w, h, fmt, opts);
    const fb = gl.createFramebuffer();
    try {
      if (!fb) throw Error("Cannot allocate framebuffer");
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t,
        0,
      );
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE)
        throw Error(`Incomplete framebuffer (${st}) ${w}x${h}`);
      return { t, fb, w, h };
    } catch (error) {
      gl.deleteFramebuffer(fb);
      freeTexture(t);
      throw error;
    }
  }
  type Target = ReturnType<typeof rt>;
  function release(r: Target) {
    gl.deleteFramebuffer(r.fb);
    freeTexture(r.t);
  }
  function bindT(unit: number, t: WebGLTexture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
  }
  function target(r: Target | null) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.fb : null);
    gl.viewport(0, 0, r ? r.w : canvas.width, r ? r.h : canvas.height);
  }

  return {
    tracker,
    profiler,
    freeTexture,
    gl,
    extF32,
    FFT_FMT,
    prog,
    tex,
    rt,
    release,
    bindT,
    target,
  };
}
