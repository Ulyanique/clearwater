uniform sampler2D uField;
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
vec3 exposedStone(vec3 p,vec3 n,vec3 view,vec3 sun){
  vec3 base=granite(p,n);
  vec2 uv=(p.xz-uRipCenter)/uRipSize+.5;
  vec4 local=textureLod(uField,uv,0.);
  float line=textureLod(uSurf,p.xz/uL,0.).r+local.r+.065*local.a;
  float wet=1.-smoothstep(.012,.125,p.y-line+.025*vnoise(p.xz*30.));
  float glint=pow(max(0.,dot(reflect(-uSun,n),view)),48.);
  vec3 ambient=mix(vec3(.62,.71,.82),vec3(.025,.04,.09),uNight);
  return base*(1.-.43*wet)*(ambient+sun*max(0.,dot(n,uSun))/PI)+wet*sun*glint*.13;
}
// Contact darkening and sediment collect around the buried bases.
// Approximate penumbra from the minimum scaled ray distance to each rock.
float stoneContact(vec3 p,int own,vec3 light,float path,out float visibility){
  visibility=1.;
  float gap=1.;
  for(int i=0;i<STONES;i++){
    if(i==own)continue;
    Stone b=stoneAt(i);
    vec3 q=(p-b.center)/b.radius,d=light/b.radius;
    gap=min(gap,(length(q)-1.)*b.radius.x);
    float t=clamp(-dot(q,d)/dot(d,d),0.,path);
    float separation=(length(q+t*d)-.97)*b.radius.x;
    float width=.025+.065*t;
    visibility=min(visibility,smoothstep(-width,width,separation));
  }
  return 1.-smoothstep(.0,.24,gap);
}
