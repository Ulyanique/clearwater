import type { createDevice } from "../webgl/context";
import { N, L, buildSpectrum } from "./spectrum";
const LOGN = Math.log2(N);
export function createOcean(
  device: ReturnType<typeof createDevice>,
  VS: string,
  HEAD: string,
  fullscreen: () => void,
) {
  const { gl, tex, FFT_FMT, bindT, target } = device;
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
    cleanup.push(() => gl.deleteProgram(program.p));
    return program;
  }
  try {
    const data = buildSpectrum();
    const t = tex(N, N, gl.RGBA32F, { filter: gl.NEAREST, wrap: gl.REPEAT });
    cleanup.push(() => gl.deleteTexture(t));
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, data);
    const h0Tex = t;
    const fftA = rt(N, N, FFT_FMT, { filter: gl.NEAREST, wrap: gl.REPEAT });
    const fftB = rt(N, N, FFT_FMT, { filter: gl.NEAREST, wrap: gl.REPEAT });
    const surfRT = rt(N, N, gl.RGBA16F, {
      wrap: gl.REPEAT,
      mip: true,
      aniso: 8,
    });

    const pSpec = prog(
      VS,
      HEAD +
        `
uniform sampler2D uH0; uniform float uT, uL;
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uH0, id, 0);
  vec2 n = vec2(id); n -= step(${N / 2}.0, n) * ${N}.0;
  vec2 k = 6.28318530718*n/uL; float kl = length(k);
  float w = sqrt(9.81*kl + 7.4e-5*kl*kl*kl);
  // gentle dispersion quantisation keeps the loop seamless over 60 s
  float w0 = 6.28318530718/60.0; w = floor(w/w0)*w0;
  float c = cos(w*uT), sn = sin(w*uT);
  vec2 H = cmul(s.xy, vec2(c,sn)) + cmul(s.zw, vec2(c,-sn));
  vec2 C1 = H - k.x*H;                    // h + i*dh/dx
  vec2 C2 = vec2(-k.y*H.y, k.y*H.x);      // dh/dz
  o = vec4(C1, C2);
}`,
      "spectrum",
    );

    const pFFT = prog(
      VS,
      HEAD +
        `
uniform sampler2D uSrc; uniform int uP, uHoriz;
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  int j = uHoriz==1 ? id.x : id.y;
  int k = j & (uP-1);
  int i = ((j - (j & (2*uP-1))) >> 1) + k;
  bool y1 = (j & uP) != 0;
  ivec2 a = uHoriz==1 ? ivec2(i, id.y) : ivec2(id.x, i);
  ivec2 b = uHoriz==1 ? ivec2(i+${N / 2}, id.y) : ivec2(id.x, i+${N / 2});
  vec4 x0 = texelFetch(uSrc, a, 0), x1 = texelFetch(uSrc, b, 0);
  float ang = 3.14159265359*float(k)/float(uP);
  vec2 w = vec2(cos(ang), sin(ang));
  vec4 wx = vec4(cmul(w,x1.xy), cmul(w,x1.zw));
  o = y1 ? x0-wx : x0+wx;
}`,
      "fft",
    );

    const pResolve = prog(
      VS,
      HEAD +
        `
uniform sampler2D uSrc;
void main(){
  vec4 s = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0);
  vec2 sl = vec2(s.y, s.z);
  o = vec4(s.x, sl, dot(sl,sl));
}`,
      "resolve",
    );

    function runFFT(t: number) {
      gl.disable(gl.BLEND);
      target(fftA);
      gl.useProgram(pSpec.p);
      bindT(0, h0Tex);
      gl.uniform1i(pSpec.u.uH0, 0);
      gl.uniform1f(pSpec.u.uT, t);
      gl.uniform1f(pSpec.u.uL, L);
      fullscreen();
      gl.useProgram(pFFT.p);
      gl.uniform1i(pFFT.u.uSrc, 0);
      let src = fftA,
        dst = fftB;
      for (let horiz = 1; horiz >= 0; horiz--)
        for (let s = 0; s < LOGN; s++) {
          target(dst);
          bindT(0, src.t);
          gl.uniform1i(pFFT.u.uP, 1 << s);
          gl.uniform1i(pFFT.u.uHoriz, horiz);
          fullscreen();
          [src, dst] = [dst, src];
        }
      target(surfRT);
      gl.useProgram(pResolve.p);
      bindT(0, src.t);
      gl.uniform1i(pResolve.u.uSrc, 0);
      fullscreen();
      gl.bindTexture(gl.TEXTURE_2D, surfRT.t);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    return { surfRT, runFFT, dispose, L };
  } catch (error) {
    dispose();
    throw error;
  }
}
