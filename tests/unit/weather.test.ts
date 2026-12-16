import { expect, it } from "vitest";
import {
  WeatherMotion,
  fronts,
  validateWeather,
  calm,
} from "../../src/simulation/weather";
it("rejects corrupt scene weather", () => {
  for (const rain of [-1, 101, 0.5])
    expect(() => validateWeather({ ...calm, rain })).toThrow();
  expect(() =>
    validateWeather({ ...calm, lightning: 1 as unknown as boolean }),
  ).toThrow();
});
it("preserves drift on stopping and requires opt-in for flashes", () => {
  const motion = new WeatherMotion();
  const storm = motion.sample(fronts.storm, 4, 1);
  expect(storm.x).toBeGreaterThan(0);
  expect(storm.flash).toBe(0);
  expect(motion.sample({ ...calm, lightning: true }, 4, 1)).toMatchObject({
    x: storm.x,
    flash: 1,
    gust: 0,
  });
});
