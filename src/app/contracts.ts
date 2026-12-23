// Shared UI / render boundary. Only Settings and Frame cross the worker boundary.
import type { cameraBasis } from "../camera";
import type { sceneState } from "../scene";
import type { Weather } from "../simulation/weather";
import type { daylight } from "../lighting/daylight";
import type { SoundFrame } from "../audio/soundscape";
export type Settings = {
  query: string;
  mode: string;
  shore: number;
  vegetation: number;
  dpr: number;
  width: number;
  height: number;
};
export type WaterState = ReturnType<typeof sceneState> & {
  draw: boolean;
  weather: Weather;
  seabed: string;
  shore: number;
  vegetation: number;
  boulders: number;
  grass: number;
  leaves: number;
  bubbles: number;
  particles: number;
  rays: number;
  clouds: number;
  tint: number;
  waves: number;
  speed: number;
  strength: number;
  caustic: number;
  bloom: number;
};
export type Frame = {
  state: WaterState;
  sky: ReturnType<typeof daylight> | null;
  fov: number;
  burst: number;
  basis: ReturnType<typeof cameraBasis>;
  tap?: number[];
  anchor?: number[];
  t: number;
  dt: number;
  seconds: number;
  workSeconds: number;
  width: number;
  height: number;
};
export type Output = {
  status: (message: string, rocks: boolean) => void;
  optics: ReadonlyArray<{ name: string; value: number }>;
  sound: (data: SoundFrame) => void;
  stats: (
    ms: number,
    width: number,
    height: number,
    quality: number,
    details?: string,
    resources?: import("../performance/resources").ResourceReport,
  ) => void;
};
