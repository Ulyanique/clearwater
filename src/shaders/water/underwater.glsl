uniform float uParticles, uBubbles, uRays;
uniform int uLayers;
vec3 suspended(vec3 under, vec3 P, vec3 tr, float s, vec3 SIG_T, vec3 SUN, float Ts){
  // suspended specks at three depths: tiny sunlit particles that give the water column volume
  if(uParticles>0.0) for (int k=0;k<3;k++){
    float dz = 0.22 + 0.38*float(k);
    float tt = dz / max(-tr.y, 0.05);
    vec2 q = (P.xz + tr.xz*tt)*48.0 + vec2(uTime*(0.05+0.03*float(k)), uTime*0.02) + float(k)*17.0;
    vec2 id = floor(q), f = fract(q) - 0.5;
    float r = hash12(id + float(k)*13.1);
    vec2 of = vec2(hash12(id+3.1), hash12(id+7.7)) - 0.5;
    float fw = fwidth(q.x) + fwidth(q.y);
    float dot_ = smoothstep(0.10 + fw, 0.0, length(f - of*0.6)) * step(1.0-0.012*uParticles, r) * step(tt, s);
    float fade = exp(-SIG_T.g*tt*2.0) * (1.0-smoothstep(0.3, 1.2, fw));
    under += dot_ * fade * SUN * Ts * 0.022 * mix(vec3(0.9,1.0,0.95), vec3(0.4,0.35,0.3), step(0.992, r));
  }

  return under;
}
// Integrate excess focused light along the refracted view ray. Project each
// point along the transmitted sunlight to the caustics reference plane.
vec3 shafts(vec3 P,vec3 tr,float path,vec3 sunT,vec3 extinction){
  float stride=path/float(uLayers);
  vec3 light=vec3(0.0);
  for(int i=0;i<uLayers;i++){
    float t=(float(i)+0.5)*stride;
    vec3 q=P+t*tr;
    vec2 focus=q.xz+sunT.xz*(uDepth+q.y)/(-sunT.y);
    float beam=textureLod(uCaus,(focus-uCausShift)/uL,2.0).g;
    light+=exp(-extinction*(t+max(-q.y,0.0)/(-sunT.y)))*clamp(beam-1.05,0.0,3.0);
  }
  return light*stride*uRays*SIG_S*1.6;
}

// Rising depth slices, clipped at the bed. Each cell holds a small spherical
// lens with a reflective rim and a refracted sample of the pebble texture.
vec3 bubbles(vec3 col,vec3 P,vec3 tr,float path,vec3 extinction,vec3 light){
  for(int i=0;i<uLayers;i++){
    float layer=float(i);
    float phase=fract(uTime*(0.16+0.013*layer)+layer*0.618+0.31);
    float t=1.5*(1.0-phase)/max(-tr.y,0.05);
    if(t>=path) continue;
    vec2 p=(P.xz+t*tr.xz)*3.0+layer*9.3;
    vec2 cell=floor(p);
    float seed=hash12(cell+7.4);
    if(seed>uBubbles*0.32) continue;
    vec2 center=0.21+0.58*vec2(hash12(cell),hash12(cell+2.8));
    center.x+=0.07*sin(4.0*uTime+seed*52.0);
    vec2 d=(fract(p)-center)/(0.028+0.047*hash12(cell+5.7));
    float r=dot(d,d);
    if(r>1.0) continue;
    float fade=smoothstep(0.0,0.1,min(phase,1.0-phase))*smoothstep(0.0,0.12,path-t);
    vec3 right=normalize(cross(tr,vec3(0.,0.,1.)));
    vec3 normal=right*d.x+cross(tr,right)*d.y-tr*sqrt(1.0-r);
    vec3 bend=refract(tr,normal,IOR);
    vec3 bed=textureLod(uPeb,(P.xz+t*tr.xz+bend.xz*(path-t))/0.78,1.0).rgb;
    float glint=pow(max(dot(normal,normalize(uSun-tr)),0.0),30.0);
    vec3 lens=light*exp(-extinction*t)*(0.055*bed+0.11*r*r+0.55*glint);
    col=mix(col,lens,fade*(1.0-smoothstep(0.78,1.0,r))*0.85);
  }
  return col;
}
