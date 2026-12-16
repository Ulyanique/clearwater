import { direction } from "../vector";
export const DAY = 1440;
export function clockLabel(minutes: number) {
  const value = Math.floor(minutes) % DAY;
  return [Math.floor(value / 60), value % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
// Stylized twelve-hour arcs. The visible light stays above the surface so
// the refraction pass always receives an incident ray, even at midnight.
export function daylight(minutes: number) {
  const phase = (minutes * Math.PI) / 720;
  const height = -Math.cos(phase);
  const moon = height < 0;
  const twilight = Math.min(1, Math.max(0, (0.08 - height) / 0.38));
  const night = twilight * twilight * (3 - 2 * twilight);
  const elevation = Math.asin(Math.abs(height) * (moon ? 0.46 : 0.92));
  const yaw = Math.sin(phase) * (moon ? 1.15 : -1.15);
  const power = Math.min(1, Math.abs(height) * 6);
  return { SUNV: direction(yaw, elevation), moon, night, power };
}
