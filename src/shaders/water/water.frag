uniform float uTint, uCaustic;
void main(){
  vec3 SUN = DAYLIGHT * mix(vec3(1.12, 0.62, 0.36), vec3(1.), smoothstep(0.14,0.47,uSun.y));
  SUN = mix(SUN,vec3(0.035,0.065,0.135),uMoon)*uPower;
  if(uClouds>0.0) SUN*=1.0-0.86*cloudLayer(uSun);
  SUN *= 1.0-0.80*uRain;
  vec2 ndc = vUv*2.0-1.0;
  vec3 rd = normalize(uF + ndc.x*uAspect*uTanF*uR + ndc.y*uTanF*uU);
  vec3 eye=lensPosition();
  // A finite near plane lets a single wave cut across the lens.
  if(abs(eye.y)<.18)eye+=rd*.065*(1.-smoothstep(.08,.18,abs(eye.y)));
  float waterline=eye.y<.4?interfaceSample(eye.xz).x:0.;
  bool submerged=eye.y<waterline;
  vec3 wd = rd; wd.y = min(wd.y, -0.0015); wd = normalize(wd);

  vec3 P,tr,refl,spec;
  vec2 slope;
  float dist,F,nl;
  if(!submerged){
    // ---- surface intersection (height field, fixed-point) ----
    float t = (waterline-eye.y) / wd.y;
    vec2 xz; vec4 A; vec4 B; vec4 R;
    const mat2 M = mat2(0.8, -0.6, 0.6, 0.8);
    const float SC = 0.41, WB = 0.10;
    float hsum = 0.0;
    for (int i=0;i<3;i++){
      xz = eye.xz + wd.xz*t;
      A = texture(uSurf, xz/uL);
      B = texture(uSurf, (M*xz)/(uL*SC) + 0.37);
      vec2 ruv = (xz - uRipCenter)/uRipSize + 0.5;
      R = texture(uRip, ruv);
      hsum = A.x + WB*SC*B.x + R.x;
      if(uShore>0.)hsum+=breaker(xz).x;
      t = max(.0001,(hsum - eye.y) / wd.y);
    }
    P = eye + wd*t;
    A = texBS(uSurf, P.xz/uL);
    B = texBS(uSurf, (M*P.xz)/(uL*SC) + 0.37);
    slope = A.yz + WB*(transpose(M)*B.yz) + R.yz;
    const mat2 M2 = mat2(0.28, 0.96, -0.96, 0.28);
    vec4 Cm = texture(uSurf, (M2*P.xz)/(uL*0.13) + 0.71);
    slope += 0.13*exp(-t*0.18)*(transpose(M2)*Cm.yz);
    if(uShore>0.)slope+=breaker(P.xz).yz;
    float var = max(A.w - dot(A.yz,A.yz), 0.0) + WB*WB*max(B.w - dot(B.yz,B.yz), 0.0);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    dist = t;

    vec3 v = -wd;
    float nv = dot(n, v);
    if (nv < 0.02) { n = normalize(n + v*(0.02-nv)); nv = dot(n,v); }
    F = fresnel(nv, IOR);

    // ---- reflection ----
    vec3 rr = reflect(wd, n); rr.y = abs(rr.y);
    refl = sky(rr) * 1.25;

    if(uShore>0. && rr.y<.63){
      float beachT=landHit(P,rr,72.,20);
      if(beachT>0.)refl=landColor(P+rr*beachT,rr,beachT,SUN);
      refl=vegetationView(P,rr,beachT>0.?beachT:72.,refl,SUN);
    }
    if(uBoulders>0.0 && t<24.0){
      float reflectedDistance=16.;vec3 reflectedN;
      if(traceStones(P,rr,reflectedDistance,reflectedN)>=0)
        refl=exposedStone(P+rr*reflectedDistance,reflectedN,-rr,SUN);
    }

    // sun glints: GGX with slope-variance widening (LEAN-style)
    float a2 = 0.00012 + 1.2*var;
    vec3 h = normalize(v + uSun);
    float nh = max(dot(n,h),0.0); nl = max(dot(n,uSun),0.0);
    float c2 = max(nh*nh, 1e-4); float tan2 = (1.0-c2)/c2;
    float D = exp(-tan2/a2)/(PI*a2*c2*c2);             // Beckmann: no long GGX tail, crisp glints
    float Vis = 0.5/(nl*sqrt(nv*nv*(1.0-a2)+a2) + nv*sqrt(nl*nl*(1.0-a2)+a2) + 1e-5);
    float Fh = fresnel(max(dot(h,v),0.0), IOR);
    spec = SUN * min(D*Vis*Fh*nl, 12000.0);

    // ---- refraction / underwater ----
    tr = refract(wd, n, 1.0/IOR);
  }
  vec3 ceilingNormal=vec3(0.,-1.,0.);
  float toSurface=0.;
  if(submerged){
    toSurface=ceilingHit(eye,rd,ceilingNormal);
    P=eye+rd*toSurface;
    tr=toSurface>0.?reflect(rd,ceilingNormal):rd;
    dist=toSurface;
  }
  float fy = -floorDepth(P.xz);
  float vertical=min(tr.y,-.001);
  float s = (fy - P.y)/vertical; vec3 FP = P + tr*s;
  for (int i=0;i<2;i++){ fy = -floorDepth(FP.xz); s = (fy - P.y)/vertical; FP = P + tr*s; }
  s = max(s, 0.0);
  if(submerged){
    if(tr.y>=-.002)s=32.;
    s=min(s,32.);
    if(uShore>0.){
      float bank=bankHit(P,tr,min(32.,s+1.));
      if(bank>0.)s=bank;
    }
    FP=P+tr*s;
  }

  int stone=-1;vec3 rockN=vec3(0.,1.,0.);
  bool nearby=uBoulders>0.0 && length(P.xz-vec2(0.,-3.))<10.;
  if(nearby){
    stone=traceStones(P,tr,s,rockN);
    FP=P+tr*s;
  }
  float grass=0.;
  if(uGrass>0. && dist<11.){
    grass=seaGrass(P,tr,s);
    if(grass>0.){FP=P+tr*s;stone=-1;}
  }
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
    if(stone>=0){alb=granite(FP,rockN);hgt=.45;}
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

  vec3 Tv = exp(-SIG_T*s);
  float cosS = dot(sunT, -tr);
  float g = 0.8; float ph = (1.0-g*g)/(4.0*PI*pow(1.0+g*g-2.0*g*cosS, 1.5));
  vec3 Lmid = SUN*Ts*exp(-SIG_T*depthHere*0.5/(-sunT.y))*(ph+0.02) + skyIrr*exp(-SIG_A*depthHere*0.6)/(4.0*PI);
  vec3 Lin = SIG_S/SIG_T * Lmid * (1.0 - Tv) * 3.2;
  vec3 under = Lfloor*Tv + Lin;
  under=suspended(under,P,tr,s,SIG_T,SUN,Ts);
  if(uRays>0.0 && uNight<1.0) under+=shafts(P,tr,s,sunT,SIG_T)*SUN*Ts*(1.0-uNight);
  if(uBubbles>0.0) under=bubbles(under,P,tr,s,SIG_T,SUN*Ts+skyIrr);

  if(submerged){
    vec3 hazeLight=mix(vec3(.012,.21,.25),vec3(.002,.012,.024),uNight)*(1.-.48*uRain);
    vec3 view=mix(under,hazeLight,1.-exp(-s*.085*uDensity));
    if(toSurface>0.){
      view=waterWindow(view,rd,ceilingNormal,SUN,P);
      vec3 transmittance=exp(-SIG_T*toSurface);
      view=mix(hazeLight,view,transmittance);
      if(uRays>0.)view+=shafts(eye,rd,toSurface,sunT,SIG_T)*SUN*Ts*(1.-uNight);
    }
    if(uEntry>0.)view=entryBubbles(view,skyIrr+SUN*.18);
    o=vec4(max(view,0.),1.);return;
  }
  vec3 col = F*refl + (1.0-F)*under + spec;

  if(nearby){
    vec2 uv=(P.xz-uRipCenter)/uRipSize+.5;
    float foam=textureLod(uField,uv,0.).a;
    vec2 drift=P.xz+.03*slope+.015*vec2(sin(uTime),cos(uTime));
    float flecks=vnoise(drift*82.)*.6+vnoise(drift*24.)*.4;
    float cover=smoothstep(.22,.72,foam*(.35+flecks));
    col=mix(col,vec3(.83,.92,.89)*(skyIrr+SUN*nl)/PI,cover*.88);
  }
  if(uShore>0.){
    float foam=washFoam(P.xz,P.y+floorDepth(P.xz));
    col=mix(col,vec3(.83,.93,.92)*(skyIrr+SUN*nl)/PI,foam*.93);
  }
  if(uLeaves>0.0 && dist<7.0) col=floatLeaves(col,P.xz,slope,dist,SUN,skyIrr);

  if(uBoulders>0.0 && rd.y<0.){
    vec3 airN;float airDistance=dist;
    if(traceStones(eye,rd,airDistance,airN)>=0){
      col=exposedStone(eye+rd*airDistance,airN,-rd,SUN);
      dist=airDistance;
    }
  }
  // distant haze over the water
  float haze = 1.0 - exp(-dist*0.004);
  float muh = max(dot(normalize(vec3(wd.x,0.0,wd.z)), uSun), 0.0);
  vec3 hazeC = vec3(0.60, 0.71, 0.82) + vec3(1.0,0.86,0.66)*(0.22*pow(muh,6.0)+0.3*pow(muh,64.0));
  hazeC=mix(hazeC,vec3(0.027,0.053,0.115),uNight);
  col = mix(col, hazeC*0.95, haze*0.8);

  // sky above horizon
  vec3 skyc = sky(rd);
  float mu = dot(rd, uSun);
  skyc += (1.0-uMoon)*SUN*18.0*smoothstep(0.99996, 0.999985, mu);
  float hz = smoothstep(-0.0005, 0.0015, rd.y);
  col = mix(col, skyc, hz);

  // From a low lens the tops of the outcrop can occlude the sky too.
  if(uBoulders>0. && eye.y<.4 && rd.y>=0.){
    float limit=32.;vec3 airN;
    if(traceStones(eye,rd,limit,airN)>=0){
      col=exposedStone(eye+rd*limit,airN,-rd,SUN);
      dist=limit;hz=0.;
    }
  }
  if(uShore>0.){
    float landT=landHit(eye,rd,rd.y>=0.?100.:min(100.,dist),44);
    if(landT>0.){
      col=landColor(eye+rd*landT,rd,landT,SUN);
      dist=landT;hz=0.;
    }
    col=vegetationView(eye,rd,rd.y>=0.&&landT<0.?100.:dist,col,SUN);
  }
  if(uRain+uFog+uFlash>0.0) col=weatherColor(col,rd,dist,hz);
  o = vec4(max(col, 0.0), 1.0);
}
