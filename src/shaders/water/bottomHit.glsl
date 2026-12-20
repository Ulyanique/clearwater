// Closest visible bed, rock or blade along the transmitted ray.
struct BottomHit {
  vec3 point;
  float distanceM;
  int stone;
  vec3 normal;
  bool nearby;
  float grass;
  bool mesh;
  vec3 meshBase;
};
BottomHit bottomHit(vec3 P, vec3 tr, float dist, bool submerged){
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
  bool mesh=false;vec3 meshBase=vec3(0.);
#ifdef HYBRID_ROCKS
  if(nearby&&!submerged){
    float meshDistance;vec3 meshNormal;int meshStone;
    if(meshCandidate(P,tr,s,meshStone,meshDistance,meshBase,meshNormal)){
      stone=meshStone;rockN=meshNormal;s=meshDistance;FP=P+tr*s;mesh=true;
    }
  }
#endif
  if(nearby&&stone<0){
    stone=traceStones(P,tr,s,rockN);
    FP=P+tr*s;
  }
  float grass=0.;
  if(uGrass>0. && dist<11.){
    grass=seaGrass(P,tr,s);
    if(grass>0.){FP=P+tr*s;stone=-1;mesh=false;}
  }
  return BottomHit(FP,s,stone,rockN,nearby,grass,mesh,meshBase);
}
