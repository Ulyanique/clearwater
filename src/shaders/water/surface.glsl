uniform sampler2D uSurf, uCaus, uPeb, uRip;
uniform vec3 uCam, uR, uU, uF, uSun;
uniform float uTanF, uAspect, uL, uDepth, uTime, uRipSize;
uniform vec2 uCausShift, uRipCenter;

const float IOR = 1.3335;
const vec3 SIG_A = vec3(0.40, 0.074, 0.088);
const vec3 SIG_S = vec3(0.028, 0.052, 0.068);
uniform float uDensity;
const vec3 DAYLIGHT = vec3(1.0, 0.90, 0.74) * 6.0;
const float PI = 3.14159265359;

float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
