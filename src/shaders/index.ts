import vegetation from "./water/vegetation.glsl?raw";
import coast from "./common/coast.glsl?raw";
import beach from "./water/beach.glsl?raw";
import noise from "./common/noise.glsl?raw";
import bathymetry from "./common/bathymetry.glsl?raw";
import { shoalSource as shoal } from "./shoal";
import dive from "./water/dive.glsl?raw";
import lens from "./water/lens.glsl?raw";
import grass from "./water/grass.glsl?raw";
import boulders from "./water/boulders.glsl?raw";
import underwater from "./water/underwater.glsl?raw";
import fullscreen from "./common/fullscreen.vert?raw";
import header from "./common/header.glsl?raw";
import surface from "./water/surface.glsl?raw";
import leaves from "./water/leaves.glsl?raw";
import weather from "./water/weather.glsl?raw";
import fbm from "./common/fbm.glsl?raw";
import granite from "./geometry/granite.glsl?raw";
import atmosphere from "./water/atmosphere.glsl?raw";
import sampling from "./water/sampling.glsl?raw";
import seabed from "./water/seabed.glsl?raw";
import fresnel from "./water/fresnel.glsl?raw";
import interfaceHit from "./water/interfaceHit.glsl?raw";
import surfaceOptics from "./water/surfaceOptics.glsl?raw";
import bottomHit from "./water/bottomHit.glsl?raw";
import hybrid from "./water/hybrid.glsl?raw";
import bottomLight from "./water/bottomLight.glsl?raw";
import waterColumn from "./water/waterColumn.glsl?raw";
import aboveView from "./water/aboveView.glsl?raw";
import water from "./water/water.frag?raw";
import bright from "./post/bright.frag?raw";
import streak from "./post/streak.frag?raw";
import blur from "./post/blur.frag?raw";
import copy from "./post/copy.frag?raw";
import raw from "./post/raw.frag?raw";
import final from "./post/final.frag?raw";
import fftGlare from "./post/fftGlare.frag?raw";
import glareSrc from "./post/glareSrc.frag?raw";
import glareMul from "./post/glareMul.frag?raw";
import glareOut from "./post/glareOut.frag?raw";
import spectrum from "./ocean/spectrum.frag?raw";
import fft from "./ocean/fft.frag?raw";
import resolve from "./ocean/resolve.frag?raw";
import stoneDepth from "./ripples/stoneDepth.glsl?raw";
import ripple from "./ripples/ripple.frag?raw";
import rippleNormals from "./ripples/rippleNormals.frag?raw";
import causticsVertex from "./caustics/caustics.vert?raw";
import causticsFragment from "./caustics/caustics.frag?raw";
import { N } from "../simulation/spectrum";
function pass(fragment: string, name: string, vertex = fullscreen) {
  return [vertex, header + fragment, name] as const;
}
const grid = `const int GRID_SIZE = ${N};\nconst int HALF_GRID = GRID_SIZE / 2;\n`;
const waterSource =
  surface +
  noise +
  weather +
  leaves +
  fbm +
  atmosphere +
  sampling +
  coast +
  bathymetry +
  shoal +
  vegetation +
  beach +
  seabed +
  fresnel +
  underwater +
  grass +
  granite +
  boulders +
  dive +
  lens +
  interfaceHit +
  surfaceOptics +
  hybrid +
  bottomHit +
  bottomLight +
  waterColumn +
  aboveView +
  water;
const lensVertex = (openWater: boolean) => `#version 300 es
${openWater ? "#define OPEN_WATER\n" : ""}precision highp float;
precision highp int;
layout(location=0) in vec2 p;
out vec2 vUv;
flat out vec3 vLensPosition;
uniform vec3 uCam;
${noise}${coast}${bathymetry}${shoal}${lens}
void main(){
  vUv = p*.5+.5;
  vLensPosition = lensPosition();
  gl_Position = vec4(p,0.,1.);
}
`;
export const shaders = {
  water: pass("#define OPEN_WATER\n" + waterSource, "water", lensVertex(true)),
  coast: pass(waterSource, "coast", lensVertex(false)),
  bright: pass(bright, "bright"),
  streak: pass(streak, "streak"),
  blur: pass(blur, "blur"),
  copy: pass(copy, "copy"),
  raw: pass(raw, "raw"),
  final: pass(final, "final"),
  fftGlare: pass(fftGlare, "fftGlare"),
  glareSrc: pass(glareSrc, "glareSrc"),
  glareMul: pass(glareMul, "glareMul"),
  glareOut: pass(glareOut, "glareOut"),
  spectrum: pass(grid + spectrum, "spectrum"),
  fft: pass(grid + fft, "fft"),
  resolve: pass(resolve, "resolve"),
  ripple: pass(
    noise + coast + bathymetry + shoal + stoneDepth + ripple,
    "ripple",
  ),
  rippleNormals: pass(rippleNormals, "rippleNormals"),
  caustics: [causticsVertex, causticsFragment, "caustics"] as const,
};

export const bareCoast = pass(
  "#define BARE_COAST\n" + waterSource,
  "bare coast",
  lensVertex(false),
);
import compact from "./water/compact.frag?raw";
export const compactWater = pass(surface + compact, "compact");
import lagoonBed from "./water/lagoonBed.glsl?raw";
import lagoon from "./water/lagoon.frag?raw";
export const lagoonWater = pass(
  "#define OPEN_WATER\n" +
    surface +
    noise +
    weather +
    fbm +
    atmosphere +
    coast +
    bathymetry +
    seabed +
    fresnel +
    lagoonBed +
    lagoon,
  "lagoon",
);

export const openRipple = pass(
  "#define OPEN_WATER\n" + noise + coast + bathymetry + ripple,
  "openRipple",
);
