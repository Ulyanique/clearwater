// Signed distance along the beach slope, positive inland. All passes use
// the same world-space shoreline, including the local depth solver.
#ifdef OPEN_WATER
const float uShore=0.;
#else
uniform float uShore;
#endif
const vec2 inland=vec2(.6,-.8);
float shoreOffset(){return 1.55+24.*(1.-uShore)*(1.-uShore);}
float shoreDistance(vec2 p){
  float along=dot(p,vec2(.8,.6));
  float bay=.61*sin(along*.59)+.27*sin(along*1.43+.8);
  return dot(p,inland)-shoreOffset()+bay;
}
float landHeight(vec2 p){
  float d=shoreDistance(p);
  float beach=.16*d+.032*(vnoise(p*2.)-.5)+.077*(vnoise(p*.63)-.5);
  if(d<2.)return beach;
  // Rocky headlands break up the dunes. Longer wavelengths dominate inland.
  float head=vnoise(p*.13+vec2(3.1,1.7));
  float bluff=smoothstep(.44,.78,head)*smoothstep(2.,6.,d);
  float hills=smoothstep(9.,42.,d)*(2.+8.*vnoise(p*.043));
  float detail=vnoise(p*.37)+.35*vnoise(p*1.2);
  return min(beach,1.12)+bluff*(.68+1.24*detail)+hills+.3*detail*smoothstep(2.,5.,d);
}
