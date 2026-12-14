import { start } from "./app/application";
import bed from "./assets/bed.jpg";
export { shaders } from "./shaders";
export const app = start(
  document.querySelector("canvas")!,
  bed,
  new URLSearchParams(location.search),
);
