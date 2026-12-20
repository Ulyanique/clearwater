vec3 waterColumn(WaterLight light, vec3 P, vec3 tr, float s, vec3 SUN){
  vec3 SIG_T=light.extinction, sunT=light.sunT, skyIrr=light.skyIrr;
  float Ts=light.transmission, depthHere=light.depthM;
  vec3 Tv = exp(-SIG_T*s);
  float cosS = dot(sunT, -tr);
  float g = 0.8; float ph = (1.0-g*g)/(4.0*PI*pow(1.0+g*g-2.0*g*cosS, 1.5));
  vec3 Lmid = SUN*Ts*exp(-SIG_T*depthHere*0.5/(-sunT.y))*(ph+0.02) + skyIrr*exp(-SIG_A*depthHere*0.6)/(4.0*PI);
  vec3 Lin = SIG_S/SIG_T * Lmid * (1.0 - Tv) * 3.2;
  vec3 under = light.floorRadiance*Tv + Lin;
  under=suspended(under,P,tr,s,SIG_T,SUN,Ts);
  if(uRays>0.0 && uNight<1.0) under+=shafts(P,tr,s,sunT,SIG_T)*SUN*Ts*(1.0-uNight);
  if(uBubbles>0.0) under=bubbles(under,P,tr,s,SIG_T,SUN*Ts+skyIrr);
  return under;
}
vec3 submergedView(WaterLight light, vec3 under, float s, vec3 eye, vec3 rd,
                   float toSurface, vec3 ceilingNormal, vec3 SUN, vec3 P){
  vec3 SIG_T=light.extinction, sunT=light.sunT, skyIrr=light.skyIrr;
  float Ts=light.transmission;
  vec3 hazeLight=mix(vec3(.012,.21,.25),vec3(.002,.012,.024),uNight)*(1.-.48*uRain);
  vec3 view=mix(under,hazeLight,1.-exp(-s*.085*uDensity));
  if(toSurface>0.){
    view=waterWindow(view,rd,ceilingNormal,SUN,P);
    vec3 transmittance=exp(-SIG_T*toSurface);
    view=mix(hazeLight,view,transmittance);
    if(uRays>0.)view+=shafts(eye,rd,toSurface,sunT,SIG_T)*SUN*Ts*(1.-uNight);
  }
  if(uEntry>0.)view=entryBubbles(view,skyIrr+SUN*.18);
  return view;
}
