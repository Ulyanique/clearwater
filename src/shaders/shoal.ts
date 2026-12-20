import { shoal, stoneDrop, shoalBounds } from "../simulation/shoal";
import source from "./common/shoal.glsl?raw";
const vec = (v: readonly number[]) =>
  `vec3(${v.map((n) => n.toFixed(5)).join(",")})`;
export const shoalSource = source.replace(
  "/* GEOMETRY */",
  `
const int STONES=${shoal.length};
const Stone shoal[STONES]=Stone[](
${shoal.map(({ center, radius }) => `  Stone(${vec(center)},${vec(radius)})`).join(",\n")}
);
const float STONE_DROP=${stoneDrop};
const vec3 SHOAL_MIN=${vec(shoalBounds(-1))};
const vec3 SHOAL_MAX=${vec(shoalBounds(1))};`,
);
