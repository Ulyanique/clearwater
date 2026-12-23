import { expect, it } from "vitest";
import { clockLabel, daylight } from "../../src/lighting/daylight";
import { validateSky } from "../../src/ui/sky";
it("formats minutes through midnight", () => {
  expect(clockLabel(390)).toBe("06:30");
  expect(clockLabel(1439.9)).toBe("23:59");
  expect(clockLabel(1440)).toBe("00:00");
});
it("keeps the dominant light normalized above the water throughout a full orbit", () => {
  for (let m = 0; m <= 1440; m += 5) {
    const { SUNV } = daylight(m);
    expect(Math.hypot(...SUNV)).toBeCloseTo(1, 12);
    expect(SUNV[1]).toBeGreaterThanOrEqual(0);
  }
  expect(daylight(0).moon).toBe(true);
  expect(daylight(720).night).toBe(0);
  expect(daylight(0).night).toBe(1);
  expect(daylight(1080).power).toBeCloseTo(0);
  expect(daylight(360).power).toBeCloseTo(0);
});
it("accepts legacy scenes and rejects out-of-range sky parameters", () => {
  const defaults = validateSky();
  expect(defaults.clock).toBe(false);
  for (const invalid of [
    { clock: 0 },
    { auto: 1 },
    { minutes: -1 },
    { minutes: 1440 },
    { duration: 0 },
    { clouds: 101 },
    { clouds: 0.2 },
  ])
    expect(() =>
      validateSky({ ...defaults, ...invalid } as typeof defaults),
    ).toThrow();
});
