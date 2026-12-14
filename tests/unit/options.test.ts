import { it, expect } from "vitest";
import { readOptions } from "../../src/options.js";
const parse = (s: string) => readOptions(new URLSearchParams(s));
it("defaults", () =>
  expect(parse("")).toEqual({ time: null, frames: 4, yaw: 0, pitch: -0.72 }));
it("preserves zero and signed angles", () =>
  expect(parse("t=0&frames=8&yaw=-1.2&pitch=0")).toEqual({
    time: 0,
    frames: 8,
    yaw: -1.2,
    pitch: 0,
  }));
it.each(["", " ", "5abc", "Infinity", "NaN", "1e999"])(
  "rejects malformed values %s",
  (v) =>
    expect(parse(`t=${v}&frames=${v}&yaw=${v}&pitch=${v}`)).toEqual(parse("")),
);
it.each(["0", "-1", "1.5", "9007199254740992"])(
  "rejects invalid frame counts %s",
  (v) => expect(parse(`frames=${v}`).frames).toBe(4),
);
