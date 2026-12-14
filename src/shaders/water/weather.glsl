uniform vec2 uWind, uDrift;
uniform float uNight, uRain, uFog, uFlash;

// Project falling streaks along the camera's horizontal axis. The two
// layers move at different speeds; actual impacts live in the wave solver.
float rainLayer(vec2 uv, float scale, float rate, float lean){
  vec2 p = vec2(uv.x + lean*uv.y,uv.y)*vec2(58.0,7.0)*scale;
  p.y += uTime*rate;
  vec2 cell=floor(p), local=fract(p);
  float seed=hash12(cell+scale*13.0);
  float x=abs(local.x-(0.2+0.6*hash12(cell+2.0)));
  float y=abs(local.y-0.5);
  float width=0.045+0.035*seed;
  return step(1.0-0.36*uRain,seed)*(1.0-smoothstep(0.0,width,x))*(1.0-smoothstep(0.0,0.29,y));
}
vec3 weatherColor(vec3 col, vec3 ray, float dist, float skyMask){
  vec3 air=mix(vec3(0.48,0.57,0.63),vec3(0.026,0.049,0.093),uNight);
  float range=mix(min(dist,180.0),180.0,skyMask);
  float mist=1.0-exp(-range*(0.19*uFog*uFog+0.009*uRain));
  col=mix(col,air,mist*(1.0-0.52*smoothstep(0.0,0.65,ray.y)));
  if(uRain>0.0){
    vec2 uv=(vUv-0.5)*vec2(uAspect,1.0);
    float lean=dot(uWind,uR.xz)*0.48;
    float rain=rainLayer(uv,1.0,8.0,lean)+rainLayer(uv,1.85,12.0,lean)*0.72;
    col+=air*rain*(0.24+0.52*uRain);
  }
  return col+uFlash*vec3(0.27,0.32,0.45)*(0.25+mist+skyMask*0.55);
}
