#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 aUV;
uniform sampler2D uSurf; uniform float uL, uDepth, uIor; uniform vec3 uSun; uniform vec2 uShift;
out vec2 vSrc;
void main(){
  // Center a 2x2 periodic grid on the target. After removing the flat
  // refraction shift this leaves half a wavelength of padding on each side.
  vec2 uv = aUV - 0.5 + vec2(gl_InstanceID % 2, gl_InstanceID / 2);
  vec4 s = textureLod(uSurf, uv, 0.0);
  vec3 n = normalize(vec3(-s.y, 1.0, -s.z));
  vec3 r = refract(-uSun, n, 1.0/uIor);
  vec3 P = vec3(uv.x*uL, s.x, uv.y*uL);
  vec3 F = P + r*((-uDepth - s.x)/r.y);
  vSrc = uv*uL;
  vec2 c = (F.xz - uShift)/uL;
  gl_Position = vec4(c*2.0-1.0, 0.0, 1.0);
}
