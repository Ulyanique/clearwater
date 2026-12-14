export interface Weather {
  rain: number;
  wind: number;
  bearing: number;
  fog: number;
  lightning: boolean;
}
export const calm: Weather = {
  rain: 0,
  wind: 0,
  bearing: 90,
  fog: 0,
  lightning: false,
};
export const fronts = {
  clear: { ...calm, clouds: 0 },
  cloudy: { ...calm, clouds: 75, wind: 24, fog: 9 },
  rain: { ...calm, clouds: 87, wind: 32, fog: 24, rain: 58 },
  storm: { ...calm, clouds: 100, wind: 90, fog: 40, rain: 98, bearing: 115 },
  mist: { ...calm, clouds: 42, wind: 6, fog: 82 },
};
export function validateWeather(value: Weather = calm) {
  for (const key of ["wind", "rain", "fog", "bearing"] as const) {
    const n = value[key];
    if (!Number.isInteger(n) || n < 0 || n > (key === "bearing" ? 360 : 100))
      throw Error("Invalid weather");
  }
  if (typeof value.lightning !== "boolean")
    throw Error("Invalid lightning setting");
  return value;
}
// Integrate drift so changing direction never teleports the wave field.
export class WeatherMotion {
  private x = 0;
  private z = 0;
  sample(settings: Weather, t: number, dt: number) {
    const angle = (settings.bearing * Math.PI) / 180;
    const gust =
      (settings.wind / 100) *
      (0.84 + 0.11 * Math.sin(t * 0.87) + 0.05 * Math.sin(t * 2.1));
    const vx = gust * Math.sin(angle),
      vz = -gust * Math.cos(angle);
    this.x += vx * dt;
    this.z += vz * dt;
    // A single soft pulse per 12 seconds, only when explicitly enabled.
    const flash = settings.lightning
      ? Math.exp(-((((t % 12) - 4) / 0.38) ** 2))
      : 0;
    return {
      vx,
      vz,
      x: this.x,
      z: this.z,
      gust,
      flash,
      rain: settings.rain / 100,
      fog: settings.fog / 100,
    };
  }
}
export type WeatherFrame = ReturnType<WeatherMotion["sample"]>;
