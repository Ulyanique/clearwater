void surfaceOptics(vec3 P, vec3 wd, vec2 slope, float t, float variance, vec3 SUN,
                   out float F, out vec3 refl, out vec3 spec, out float nl, out vec3 tr){
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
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

  // sun glints: Beckmann with slope-variance widening (LEAN-style)
  float a2 = 0.00012 + 1.2*variance;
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
