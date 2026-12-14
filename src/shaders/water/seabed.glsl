uniform int uBed;
// Metres in world space: current-aligned ripples and faulted stone shelves.
float sandWave(vec2 p){
  float phase=dot(p,vec2(10.0,23.0))+4.0*vnoise(p*1.35)+1.8*sin(p.x*2.3);
  return sin(phase)+0.18*sin(phase*2.0+0.7);
}
float fracture(vec2 p){
  vec2 q=mat2(.85,.53,-.53,.85)*p;
  q+=0.28*vec2(vnoise(p*1.2),vnoise(p*1.6))+0.035*vnoise(p*9.);
  vec2 seam=abs(fract(q*vec2(.72,1.65)+0.15*sin(q.yx*3.0))-.5);
  float fault=min(seam.x,seam.y+.14*smoothstep(.38,.7,vnoise(p*1.27)));
  return 1.0-smoothstep(.0,.060,fault);
}
float bedRelief(vec2 p){
  if(uBed==1)return .018*sandWave(p)+.07*vnoise(p*.85)-.32;
  if(uBed==2)return .095*vnoise(p*3.4)+.04*vnoise(p*7.0);
  if(uBed==3)return .33*(vnoise(p*1.5)-.5)+.021*fracture(p);
  return 0.0;
}
float floorDepth(vec2 xz){
  // shelving bottom: shallow near the shore behind the viewer, deeper toward open water
  float shelf = 0.95 + 0.17*clamp(-xz.y + 1.5, 0.0, 14.0);
  shelf += bedRelief(xz);
  return shelf + 0.30*(vnoise(xz*0.22)-0.5) + 0.10*(vnoise(xz*0.9+7.0)-0.5);
}
vec3 pebbles(vec2 x, float sc, out float hgt){
  vec2 uv = x / (vec2(0.78, 0.78)*sc);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float k = vnoise(x*0.85);
  float l = k*8.0; float ia = floor(l), f = fract(l);
  vec2 oa = sin(vec2(3.0,7.0)*ia), ob = sin(vec2(3.0,7.0)*(ia+1.0));
  vec3 a = textureGrad(uPeb, uv+oa, dx, dy).rgb, b = textureGrad(uPeb, uv+ob, dx, dy).rgb;
  float s = dot(a-b, vec3(1));
  float m = smoothstep(0.2, 0.8, f - 0.1*s);
  // coarse luminance as pseudo-height (pale stone tops, dark gaps)
  vec3 ca = textureGrad(uPeb, uv+oa, dx*6.0, dy*6.0).rgb, cb = textureGrad(uPeb, uv+ob, dx*6.0, dy*6.0).rgb;
  hgt = dot(mix(ca,cb,m), vec3(0.3,0.55,0.15));
  return mix(a, b, m);
}

vec3 coastalMix(vec2 p,out float hgt){
  // bottom made of zones: fine pebbles, coarse cobbles, and sand that fills the gaps first
  float hgt2;
  vec3 pf = pebbles(p, 1.0, hgt);
  vec3 pc = pebbles(p.yx*vec2(-1.0,1.0) + 5.3, 1.7, hgt2);
  float coarse = smoothstep(0.45, 0.62, fbm2(p*0.21 + 40.0));
  vec3 alb = mix(pf, pc, coarse); hgt = mix(hgt, hgt2, coarse);
  float zone = fbm2(p*0.16 + 3.0) + 0.10*(vnoise(p*2.5)-0.5);
  float sandM = smoothstep(hgt + 0.02, hgt + 0.16, (zone - 0.46)*1.6);
  float marks = 0.5 + 0.5*sin(dot(p, vec2(0.93, 0.37))*16.0 + 3.0*vnoise(p*0.8));
  vec3 sand = vec3(0.60, 0.55, 0.44) * (0.82 + 0.22*vnoise(p*40.0) + 0.10*marks);
  sand = sand*sand*1.4; // to linear-ish, matching the texture
  alb = mix(alb, sand, sandM); hgt = mix(hgt, 0.42 + 0.05*marks, sandM);
  alb = mix(vec3(dot(alb,vec3(0.3,0.55,0.15))), alb, 0.8) * vec3(1.10, 1.0, 0.86);
  // large-scale variation: sun-bleached patches, darker weedy hollows, a hint of olive film
  float big = vnoise(p*0.45) * 0.65 + vnoise(p*1.3+3.1) * 0.35;
  float weed = smoothstep(0.55, 0.85, vnoise(p*0.32 + 11.0));
  alb *= mix(0.62, 1.22, big);
  alb = mix(alb, alb*vec3(0.55, 0.62, 0.40), weed*0.7); alb = mix(vec3(0.30,0.29,0.27), pow(alb, vec3(1.2)), 0.72) * 0.6;

  return alb;
}
vec3 bedColor(vec2 p,out float hgt){
  if(uBed==0)return coastalMix(p,hgt);
  if(uBed==1){
    float wave=sandWave(p);
    float grain=vnoise(p*85.0);
    float fine=1.0-smoothstep(.005,.03,length(fwidth(p)));
    float silt=fbm2(p*.56);
    hgt=.44-.11*wave;
    return mix(vec3(.35,.245,.135),vec3(.73,.63,.44),silt)*(.95-.14*wave+fine*.38*(grain-.5));
  }
  if(uBed==2){
    float h2;
    vec3 stones=pebbles(p,2.8,hgt);
    vec3 gravel=pebbles(p.yx+2.5,.65,h2);
    float fill=smoothstep(.12,.37,hgt+.16*(vnoise(p*1.8)-.5));
    hgt=mix(h2*.48,hgt,fill);
    return mix(gravel,stones,fill)*mix(vec3(.58,.6,.56),vec3(.28,.39,.19),smoothstep(.53,.76,fbm2(p*1.2)));
  }
  float gap=fracture(p);
  float mineral=fbm2(p*4.0);
  float veins=1.0-smoothstep(.0,.035,abs(fbm2(p*2.1)-.53));
  hgt=.48-.39*gap;
  return (mix(vec3(.044,.045,.052),vec3(.27,.235,.19),mineral)+.08*veins)*(.95-.68*gap)*(.82+.36*vnoise(p*50.));
}
