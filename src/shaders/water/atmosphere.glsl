float ridge(float a){ // periodic headland silhouette, elevation in radians (~1.5-4 deg)
  return 0.040 + 0.016*sin(a*2.0+0.7) + 0.011*sin(a*5.0+2.1) + 0.006*sin(a*11.0+0.3) + 0.003*sin(a*23.0+1.7);
}
uniform float uMoon, uPower, uClouds;

// Project the visible hemisphere to a disk; no azimuth seam at the poles.
float stars(vec3 d){
  vec2 p = d.xz/(1.0+max(d.y,0.0))*82.0;
  vec2 cell = floor(p);
  float seed = hash12(cell);
  vec2 offset = vec2(hash12(cell+2.7),hash12(cell+19.3));
  float radius = length(fract(p)-mix(vec2(0.2),vec2(0.8),offset));
  float core = 1.0-smoothstep(0.0,0.14,radius);
  return smoothstep(0.92,1.0,seed)*core*smoothstep(0.04,0.26,d.y);
}
float cloudLayer(vec3 d){
  vec2 p = d.xz/(max(d.y,0.0)+0.12)*1.6 + uTime*vec2(0.012,0.004) - 0.12*uDrift;
  float f = fbm2(p);
  return smoothstep(0.62,0.87,f+uClouds*0.46)*smoothstep(0.0,0.2,uClouds)*smoothstep(0.015,0.14,d.y);
}
vec3 sky(vec3 d){
  float e = d.y;
  float mu = dot(d, uSun);
  vec3 zen = vec3(0.11, 0.27, 0.62), hor = vec3(0.66, 0.78, 0.90);
  float dawn = 1.0-smoothstep(0.14,0.47,uSun.y);
  hor = mix(hor, vec3(1.18,0.61,0.37), dawn);
  zen = mix(zen, vec3(0.18,0.15,0.35), dawn);
  hor = mix(hor,vec3(0.027,0.053,0.115),uNight);
  zen = mix(zen,vec3(0.002,0.006,0.027),uNight);
  vec3 c = mix(hor, zen, pow(clamp(e,0.,1.), 0.42));
  c += (1.0-uMoon)*uPower*vec3(1.0, 0.86, 0.66) * (0.22*pow(max(mu,0.),6.) + 0.30*pow(max(mu,0.),64.) + 1.6*pow(max(mu,0.),2400.));
  if(uNight>0.0) c += vec3(0.68,0.8,1.0)*stars(d)*uNight*uNight;
  if(uMoon>0.0){
    float disc=1.0-smoothstep(0.013,0.016,length(d-uSun));
    float glow=pow(max(mu,0.0),125.0);
    c+=vec3(0.62,0.78,1.0)*uPower*(disc*3.8+glow*0.18);
  }
  if(uClouds>0.0){
    float cloud=cloudLayer(d);
    vec3 lit=mix(vec3(1.0,1.08,1.13),vec3(1.55,0.73,0.40),dawn);
    lit=mix(lit,vec3(0.045,0.066,0.13),uNight);
    c=mix(c,lit*(1.2-0.52*cloud+0.65*pow(max(mu,0.0),8.0)),cloud*0.88);
  }
  // distant headland: pine canopy over pale limestone, softened by ~2 km of air
  float a = atan(d.z, d.x);
  float r = ridge(a) + 0.0045*(vnoise(vec2(a*260.0, 0.0))-0.5) + 0.002*(vnoise(vec2(a*900.0, 3.0))-0.5);
  // Take derivatives before branching. Outside this band terrain has zero weight.
  float w = fwidth(e)*1.2 + 2e-4;
  if(e>=-0.3 && e<r+w){
    float back = smoothstep(-0.3, 0.95, dot(normalize(vec2(d.x,d.z)+1e-5), normalize(vec2(uSun.x,uSun.z))));
    float u = clamp(e / max(r, 1e-3), 0.0, 1.0);
    vec2 q = vec2(a*420.0, e*420.0);
    float tex = fbm2(q);
    vec3 pine = vec3(0.045, 0.070, 0.042) * (0.6 + 0.8*tex);
    vec3 rock = vec3(0.30, 0.28, 0.23) * (0.55 + 0.7*fbm2(q*1.7+5.0));
    float cliff = (1.0-smoothstep(0.18, 0.42, u + 0.25*(tex-0.5))) * smoothstep(0.35, 0.75, vnoise(vec2(a*18.0, 1.0)));
    vec3 land = mix(pine, rock, cliff);
    land *= 1.0-0.96*uNight;
    land *= mix(1.0, 0.45, back);                         // backlit toward the sun
    land = mix(land, hor*0.92, 0.38 + 0.25*back);          // aerial perspective
    c = mix(c, land, 1.0-smoothstep(r-w, r+w, e));
  }
  c *= 1.0-0.55*uRain;
  c += uFlash*vec3(0.26,0.33,0.54);
  return c;
}
