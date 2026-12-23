uniform float uTint, uCaustic;
struct WaterLight {
  vec3 floorRadiance;
  vec3 extinction;
  vec3 skyIrr;
  vec3 sunT;
  float transmission;
  float depthM;
};
WaterLight bottomLight(BottomHit hit, vec3 P, vec3 SUN, bool submerged){
  vec3 FP=hit.point, rockN=hit.normal;
  int stone=hit.stone;
  bool nearby=hit.nearby;
  float grass=hit.grass;
  float hgt;
  vec3 alb=bedColor(FP.xz,hgt);

  vec3 sunT = refract(-uSun, vec3(0,1,0), 1.0/IOR);
  float Ts = 1.0 - fresnel(uSun.y, IOR);
  float depthHere = max(P.y - FP.y, 0.0);
  if(submerged)depthHere=max(0.,-FP.y);
  if(uShore>0.)alb=mix(alb,beachSand(FP.xz),smoothstep(-2.4,-.35,shoreDistance(FP.xz)));
  float contact=0.,visibility=1.;
  if(nearby){
    contact=stoneContact(FP,stone,-sunT,depthHere/(-sunT.y),visibility);
    if(stone>=0){
#ifdef HYBRID_ROCKS
      if(hit.mesh)alb=uMeshMask?vec3(0.,10.,0.):hit.meshBase;
      else
#endif
      alb=granite(FP,rockN);
      hgt=.45;
    }
    else {
      float drift=contact*(1.-smoothstep(.18,.56,hgt))*(.65+.35*vnoise(FP.xz*21.));
      alb=mix(alb,vec3(.48,.38,.24),drift);
    }
  }
  if(grass>0.){alb=mix(vec3(.038,.055,.009),vec3(.26,.38,.055),grass);hgt=.38;}
  // relief: nudge caustic lookup by pseudo height along the sun path; darken gaps a little
  vec2 cuv = (FP.xz - uCausShift + sunT.xz/(-sunT.y)*(hgt-0.35)*0.05)/uL;
  // Reproject the reference caustics plane to the local bottom depth.
  if(uBed!=0 || stone>=0) cuv+=sunT.xz*(uDepth+FP.y)/(-sunT.y*uL);
  vec3 caus = texture(uCaus, cuv, 1.0).rgb;
  if(uBed==1) caus=mix(vec3(1.0),caus,.64);
  // touch ripples focus light too: first-order lensing from the local curvature where the sun ray entered
  vec2 S = FP.xz - sunT.xz*depthHere/(-sunT.y);
  float lap = texture(uRip, (S - uRipCenter)/uRipSize + 0.5).a;
  caus *= clamp(1.0/(1.0 + 0.12*depthHere*lap), 0.45, 3.0);
  float ao = mix(0.55, 1.0, smoothstep(0.08, 0.42, hgt));
  if (uCaustic != 1.0) caus = max(vec3(0.), mix(vec3(1.), caus, uCaustic));
  vec3 SIG_T = (SIG_A + SIG_S) * uDensity * mix(vec3(1.),vec3(2.0,0.82,0.54),uTint);
  vec3 Esun = SUN * Ts * exp(-SIG_T*depthHere/(-sunT.y)) * caus * (-sunT.y) * mix(0.75, 1.0, ao);
  if(uShore>0. && shoreDistance(S)>-12.)Esun*=coastLight(vec3(S.x,0.,S.y));
  if(nearby){
    Esun*=mix(.15,1.,visibility);
    ao*=1.-.64*contact;
    Esun*=1.-.38*contact;
  }
  if(stone>=0){
    Esun*=max(0.,dot(rockN,-sunT))/(-sunT.y);
    ao*=.55+.45*max(rockN.y,0.);
  }else if(uBed!=0){
    // Orient direct lighting to the same relief used for ray intersection.
    vec2 e=vec2(0.012,0.0);
    float d=floorDepth(FP.xz);
    vec3 bedN=normalize(vec3(floorDepth(FP.xz+e)-d,e.x,floorDepth(FP.xz+e.yx)-d));
    Esun*=max(0.0,dot(bedN,-sunT))/(-sunT.y);
  }
  vec3 skyIrr = vec3(0.62, 0.70, 0.78) * PI * 0.22;
  skyIrr *= mix(vec3(1.0),vec3(0.016,0.037,0.082),uNight);
  skyIrr *= 1.0-0.38*uRain;
  skyIrr += uFlash*vec3(0.5,0.6,0.85);
  vec3 Esky = skyIrr * exp(-(SIG_A + 0.4*SIG_S)*depthHere*1.25) * ao;
  vec3 Lfloor = alb/PI * (Esun + Esky);
  return WaterLight(Lfloor,SIG_T,skyIrr,sunT,Ts,depthHere);
}
