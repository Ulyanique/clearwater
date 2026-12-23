// Above-water intersection, filtered slopes and variance for the glint lobe.
void interfaceHit(vec3 eye, vec3 wd, float waterline, out vec3 P,
                  out vec2 slope, out float dist, out float variance){
  // ---- surface intersection (height field, fixed-point) ----
  float t = (waterline-eye.y) / wd.y;
  vec2 xz; vec4 A; vec4 B; vec4 R;
  const mat2 M = mat2(0.8, -0.6, 0.6, 0.8);
  const float SC = 0.41, WB = 0.10;
  float hsum = 0.0;
  for (int i=0;i<3;i++){
    xz = eye.xz + wd.xz*t;
    A = texture(uSurf, xz/uL);
    B = texture(uSurf, (M*xz)/(uL*SC) + 0.37);
    vec2 ruv = (xz - uRipCenter)/uRipSize + 0.5;
    R = texture(uRip, ruv);
    hsum = A.x + WB*SC*B.x + R.x;
    if(uShore>0.)hsum+=breaker(xz).x;
    t = max(.0001,(hsum - eye.y) / wd.y);
  }
  P = eye + wd*t;
  A = texBS(uSurf, P.xz/uL);
  B = texBS(uSurf, (M*P.xz)/(uL*SC) + 0.37);
  slope = A.yz + WB*(transpose(M)*B.yz) + R.yz;
  const mat2 M2 = mat2(0.28, 0.96, -0.96, 0.28);
  vec4 Cm = texture(uSurf, (M2*P.xz)/(uL*0.13) + 0.71);
  slope += 0.13*exp(-t*0.18)*(transpose(M2)*Cm.yz);
  if(uShore>0.)slope+=breaker(P.xz).yz;
  variance = max(A.w - dot(A.yz,A.yz), 0.0) + WB*WB*max(B.w - dot(B.yz,B.yz), 0.0);
  dist = t;
}
