import type { createDevice } from "../webgl/context";
import { resourceScope } from "../webgl/resources";
import { RN, RSIZE, TEXEL, shiftWindow, type View } from "./rippleWindow";
export function createRipples(
  device: ReturnType<typeof createDevice>,
  VS: string,
  HEAD: string,
  fullscreen: () => void,
) {
  const { gl, target, bindT } = device;
  const { rt, prog, dispose } = resourceScope(device);
  try {
    const rip = [0, 1].map(() =>
      rt(RN, RN, gl.RGBA16F, { wrap: gl.CLAMP_TO_EDGE }),
    );
    let ripIdx = 0;
    const center = [0, 0];
    const pRipple = prog(
      VS,
      HEAD +
        `
uniform sampler2D uSrc; uniform vec2 uShift; uniform vec4 uDrop; // xy uv, z radius(uv), w strength
void main(){
  vec2 px = 1.0/vec2(textureSize(uSrc,0));
  vec2 uv = vUv + uShift;
  vec4 c = texture(uSrc, uv);
  float avg = 0.25*(texture(uSrc, uv+vec2(px.x,0)).r + texture(uSrc, uv-vec2(px.x,0)).r + texture(uSrc, uv+vec2(0,px.y)).r + texture(uSrc, uv-vec2(0,px.y)).r);
  float v = c.g + (avg - c.r)*0.9;
  v *= 0.9955;
  float h = c.r + v;
  h *= 0.9985;
  if (uDrop.w != 0.0){ float d = length((vUv - uDrop.xy)); float r = uDrop.z; if (d < r){ float f = 0.5+0.5*cos(3.14159*d/r); h -= uDrop.w*f; } }
  // fade out near borders so the local field blends into open water
  vec2 e = min(vUv, 1.0-vUv); float edge = smoothstep(0.0, 0.06, min(e.x,e.y));
  h *= mix(0.9, 1.0, edge); v *= mix(0.9, 1.0, edge);
  if (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) { h=0.; v=0.; }
  o = vec4(h, v, 0, 1);
}`,
      "ripple",
    );
    const pRipN = prog(
      VS,
      HEAD +
        `
uniform sampler2D uSrc; uniform float uTexel;  // metres per texel
void main(){
  vec2 px = 1.0/vec2(textureSize(uSrc,0));
  float hx = texture(uSrc, vUv+vec2(px.x,0)).r - texture(uSrc, vUv-vec2(px.x,0)).r;
  float hz = texture(uSrc, vUv+vec2(0,px.y)).r - texture(uSrc, vUv-vec2(0,px.y)).r;
  float h = texture(uSrc,vUv).r;
  float lap = (texture(uSrc, vUv+vec2(px.x,0)).r + texture(uSrc, vUv-vec2(px.x,0)).r + texture(uSrc, vUv+vec2(0,px.y)).r + texture(uSrc, vUv-vec2(0,px.y)).r - 4.0*h)/(uTexel*uTexel);
  o = vec4(h, hx/(2.0*uTexel), hz/(2.0*uTexel), lap);
}`,
      "rippleNormals",
    );
    const ripN = rt(RN, RN, gl.RGBA16F, { wrap: gl.CLAMP_TO_EDGE });
    gl.bindFramebuffer(gl.FRAMEBUFFER, rip[0].fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rip[1].fb);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ripN.fb);
    gl.clear(gl.COLOR_BUFFER_BIT);

    let idleFrames = 0;
    function step(view: View, drop: number[] | null) {
      const shift = shiftWindow(center, view);
      if (drop) idleFrames = 0;
      if (idleFrames >= 900) return;
      idleFrames++;
      gl.disable(gl.BLEND);
      gl.useProgram(pRipple.p);
      gl.uniform1i(pRipple.u.uSrc, 0);
      target(rip[1 - ripIdx]);
      bindT(0, rip[ripIdx].t);
      gl.uniform2f(pRipple.u.uShift, shift[0], shift[1]);
      const [u, v, radius, strength] = drop ?? [0, 0, 0, 0];
      gl.uniform4f(pRipple.u.uDrop, u, v, radius, strength);
      fullscreen();
      ripIdx = 1 - ripIdx;
      target(ripN);
      gl.useProgram(pRipN.p);
      bindT(0, rip[ripIdx].t);
      gl.uniform1i(pRipN.u.uSrc, 0);
      gl.uniform1f(pRipN.u.uTexel, TEXEL);
      fullscreen();
    }

    return { step, center, size: RSIZE, texture: ripN.t, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
