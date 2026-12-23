import { direction, cross, type Vec3 } from "./vector";
interface Camera {
  yaw: number;
  pitch: number;
  vy: number;
  vp: number;
  h: number;
}
function clampPitch(pitch: number, height: number) {
  return Math.max(-1.45, Math.min(height < 0 ? 1.55 : 0.35, pitch));
}
export function moveCamera(
  cam: Camera,
  x: number,
  y: number,
  shortSide: number,
) {
  const k = 1.2 / shortSide;
  cam.vy = -x * k;
  cam.vp = y * k;
  cam.yaw += cam.vy;
  cam.pitch = clampPitch(cam.pitch + cam.vp, cam.h);
}
export function advanceCamera(cam: Camera) {
  cam.vy *= 0.9;
  cam.vp *= 0.9;
  cam.yaw += cam.vy;
  cam.pitch = clampPitch(cam.pitch + cam.vp, cam.h);
}
export function isTap(dx: number, dy: number, elapsed: number) {
  return Math.hypot(dx, dy) < 8 && elapsed < 350;
}
export function cameraBasis(cam: Camera, t: number, fixed: boolean) {
  const hy = fixed ? 0 : 1;
  const yaw =
    cam.yaw +
    hy * (0.01 * Math.sin(t * 0.31) + 0.005 * Math.sin(t * 0.83 + 1.3));
  const pit =
    cam.pitch +
    hy * (0.007 * Math.sin(t * 0.47 + 2.0) + 0.003 * Math.sin(t * 1.13));
  const roll = hy * (0.006 * Math.sin(t * 0.39 + 0.4));
  const f = direction(yaw, pit);
  const r: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
  const u = cross(r, f);
  const cr = Math.cos(roll),
    sr = Math.sin(roll);
  const r2 = r.map((x, i) => x * cr + u[i] * sr),
    u2 = u.map((x, i) => u[i] * cr - r[i] * sr);
  const pos = [
    hy * 0.03 * Math.sin(t * 0.21),
    cam.h + hy * 0.015 * Math.sin(t * 0.57),
    hy * 0.03 * Math.cos(t * 0.17),
  ];
  return { f, r: r2, u: u2, pos };
}
