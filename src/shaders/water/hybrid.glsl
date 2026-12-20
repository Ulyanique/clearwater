#ifdef HYBRID_ROCKS
uniform highp sampler2D uRockBase,uRockDepth;
uniform bool uMeshReady,uMeshMask;
// Screen-space depth search proposes a stone; the exact analytic intersection
// validates only that candidate before replacing the ten-stone full search.
bool meshCandidate(vec3 origin,vec3 ray,float limit,out int stone,out float distanceM,out vec3 base,out vec3 normal){
  if(!uMeshReady||limit<=0.)return false;
  float t=limit*.5;
  for(int i=0;i<8;i++){
    vec3 v=origin+ray*t-uCam;float z=dot(v,uF);if(z<=.02)return false;
    vec2 uv=.5+.5*vec2(dot(v,uR)/uAspect,dot(v,uU))/(z*uTanF);
    if(any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))return false;
    vec4 nd=textureLod(uRockDepth,uv,0.);float delta=nd.a-length(v);
    if(nd.a>0.&&abs(delta)<.025){
      vec4 material=textureLod(uRockBase,uv,0.);int id=int(floor(material.a+.5))-1;
      if(id<0||id>=STONES)return false;
      float exact=limit;vec3 exactNormal;
      if(!traceStoneIndex(id,origin,ray,exact,exactNormal)||abs(exact-t)>.045||dot(nd.xyz,exactNormal)<.88)return false;
      stone=id;distanceM=exact;base=material.rgb;normal=normalize(nd.xyz);return true;
    }
    if(t>=limit)return false;
    t=min(limit,t+clamp(delta,.01,limit*.125+.01));
    if(nd.a<=0.||delta<0.)t=limit;
  }
  return false;
}
#endif
