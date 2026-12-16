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
  float depth=shelf + 0.30*(vnoise(xz*0.22)-0.5) + 0.10*(vnoise(xz*0.9+7.0)-0.5);
  if(uShore>0.)depth=mix(depth,-landHeight(xz),smoothstep(-5.,-1.6,shoreDistance(xz)));
  return depth;
}
