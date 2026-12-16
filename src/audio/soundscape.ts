import { mulberry } from "../simulation/random";
import type { WeatherFrame } from "../simulation/weather";
export type SoundFrame = Pick<WeatherFrame, "gust" | "rain" | "flash"> & {
  immersion?: number;
  waves: number;
  speed: number;
  drop: number;
};
export const channels = [
  "master",
  "surf",
  "rain",
  "wind",
  "drops",
  "thunder",
] as const;
export type Mix = Record<(typeof channels)[number], number>;

export function soundscape(ctx: AudioContext) {
  const random = mulberry(73);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  function gain(out: AudioNode) {
    const node = ctx.createGain();
    node.gain.value = 0;
    node.connect(out);
    return node;
  }
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 20000;
  lowpass.connect(ctx.destination);
  const master = gain(lowpass);
  const buses = {
    master,
    surf: gain(master),
    rain: gain(master),
    wind: gain(master),
    drops: gain(master),
    thunder: gain(master),
  };
  function filtered(out: AudioNode, type: BiquadFilterType, hz: number) {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.connect(out);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.connect(filter);
    return { src, filter };
  }
  function loop(out: AudioNode, type: BiquadFilterType, hz: number) {
    const level = gain(out);
    const { src, filter } = filtered(level, type, hz);
    src.loop = true;
    src.start(0, random() * 4);
    return { level: level.gain, hz: filter.frequency };
  }
  const surf = loop(buses.surf, "lowpass", 750),
    rain = loop(buses.rain, "highpass", 1800),
    wind = loop(buses.wind, "bandpass", 240);
  function pulse(
    out: AudioNode,
    start: number,
    attack: number,
    length: number,
    volume: number,
  ) {
    const env = gain(out);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    return env;
  }
  let lastDrop = -1,
    lit = false,
    phase = 0,
    previous = ctx.currentTime;
  return {
    mix(values: Mix) {
      for (const key of channels)
        buses[key].gain.setTargetAtTime(values[key], ctx.currentTime, 0.025);
    },
    frame({
      immersion = 0,
      waves,
      speed,
      gust,
      rain: amount,
      flash,
      drop,
    }: SoundFrame) {
      const now = ctx.currentTime;
      lowpass.frequency.setTargetAtTime(
        20000 * Math.pow(0.04, immersion),
        now,
        0.08,
      );
      phase += (now - previous) * speed * 1.35;
      previous = now;
      const swell = 0.68 + 0.32 * Math.sin(phase);
      surf.level.setTargetAtTime(0.48 * waves * swell, now, 0.15);
      surf.hz.setTargetAtTime(320 + 640 * swell, now, 0.15);
      rain.level.setTargetAtTime(0.19 * amount, now, 0.15);
      wind.level.setTargetAtTime(0.52 * gust, now, 0.15);
      wind.hz.setTargetAtTime(160 + 420 * gust, now, 0.15);
      if (drop > 0 && now - lastDrop >= 0.085) {
        lastDrop = now;
        const tone = ctx.createOscillator();
        tone.frequency.setValueAtTime(360 + random() * 230, now);
        tone.frequency.exponentialRampToValueAtTime(1150, now + 0.09);
        tone.connect(pulse(buses.drops, now, 0.006, 0.24, 0.14 * drop));
        tone.start(now);
        tone.stop(now + 0.25);
      }
      if (flash > 0.5 && !lit) {
        const start = now + 1.8;
        const { src } = filtered(
          pulse(buses.thunder, start, 0.23, 4, 2.4),
          "lowpass",
          135,
        );
        src.start(start, 0, 4);
      }
      lit = flash > 0.5;
    },
  };
}
