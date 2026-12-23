vec3 granite(vec3 p,inout vec3 n){
  vec2 uv=p.xz+vec2(.37,.79)*p.y;
  uv+=.055*vec2(vnoise(uv*12.),vnoise(uv*8.+3.));
  float bands=fbm2(uv*5.0+vec2(0.,p.y*8.));
  float grain=.55*vnoise(uv*95.)+.45*vnoise(uv*32.);
  float vein=1.-smoothstep(.0,.032,abs(bands-.55));
  vec3 stone=mix(vec3(.046,.042,.037),vec3(.39,.34,.28),bands*bands);
  stone=(stone+.075*vein)*(.62+.76*grain);
  float moss=smoothstep(.48,.72,fbm2(uv*2.3))*smoothstep(.03,.27,-p.y);
  n=normalize(n+vec3(grain-.5,bands-.5,vnoise(uv*41.)-.5)*.26);
  return mix(stone,stone*vec3(.56,.82,.29),moss);
}
