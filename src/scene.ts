import { direction } from "./vector";
interface Settings {
  elevation: number;
  azimuth: number;
  density: number;
  exposure: number;
}
export function sceneState(settings: Settings) {
  return {
    SUNV: direction(
      (settings.azimuth * Math.PI) / 180,
      (settings.elevation * Math.PI) / 180,
    ),
    density: settings.density / 100,
    exposure: (0.63 * settings.exposure) / 100,
  };
}
