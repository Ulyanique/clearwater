uniform float uEntry;
// Keep the virtual lens clear of the bottom and emergent stone surfaces.
vec3 lensPosition(){
  vec3 eye=uCam;
  if(eye.y<.4||uShore>0.){
    float path=1.+floorDepth(eye.xz);vec3 normal;
    if(uBoulders>0.)traceStones(vec3(eye.x,1.,eye.z),vec3(0.,-1.,0.),path,normal);
    eye.y=max(eye.y,1.-path+.065);
  }
  return eye;
}
vec3 interfaceSample(vec2 p){
  const mat2 m=mat2(.8,-.6,.6,.8);
  vec3 a=textureLod(uSurf,p/uL,0.).xyz;
  vec3 b=textureLod(uSurf,m*p/(uL*.41)+.37,0.).xyz;
  vec3 r=textureLod(uRip,(p-uRipCenter)/uRipSize+.5,0.).xyz;
  if(uShore>0.)a+=breaker(p);
  return a+vec3(.041*b.x,.1*transpose(m)*b.yz)+r;
}
// Below water, the first interface is either the ceiling or a solid.
// A ceiling ray has a reflected leg back toward the bed, plus transmission
// to air only inside the local critical angle of the moving wave normal.
float ceilingHit(vec3 eye,vec3 rd,out vec3 normal){
  normal=vec3(0.,-1.,0.);
  if(rd.y<=.001)return 0.;
  float t=max(.001,-eye.y/rd.y);
  vec3 surface;
  for(int i=0;i<4;i++){
    surface=interfaceSample(eye.xz+t*rd.xz);
    t=clamp((surface.x-eye.y)/rd.y,.001,32.);
  }
  if(uShore>0. && bankHit(eye,rd,t)>0.)return 0.;
  if(uBoulders>0.){
    float limit=t;vec3 hitN;
    if(traceStones(eye,rd,limit,hitN)>=0)return 0.;
  }
  normal=normalize(vec3(surface.y,-1.,surface.z));
  return t;
}
vec3 waterWindow(vec3 reflected,vec3 dir,vec3 normal,vec3 sun,vec3 origin){
  float F=fresnel(-dot(dir,normal),1./IOR);
  if(F>=1.)return reflected;
  vec3 air=refract(dir,normal,IOR);
  vec3 light=sky(air)+(1.-uMoon)*sun*18.*smoothstep(.99996,.999985,dot(air,uSun));
  if(uShore>0.){
    float land=landHit(origin,air,80.,24);
    if(land>0.)light=landColor(origin+air*land,air,land,sun);
    light=vegetationView(origin,air,land>0.?land:80.,light,sun);
  }
  return mix(light,reflected,F);
}
// Near-lens air released on entry. Each rising ring fades independently.
vec3 entryBubbles(vec3 col,vec3 light){
  vec2 p=(vUv-.5)*vec2(uAspect,1.);
  float age=1.-uEntry;
  for(int i=0;i<18;i++){
    float seed=float(i)+1.;
    float size=.007+.029*hash12(vec2(seed,3.));
    vec2 center=vec2((hash12(vec2(seed,5.))-.5)*uAspect,-.55+.68*hash12(vec2(seed,7.)));
    center+=vec2(.038*sin(age*9.+seed),age*(.72+12.*size));
    vec2 d=(p-center)/size;
    float radius=length(d);
    float rim=1.-smoothstep(.03,.23,abs(radius-.82));
    float spark=1.-smoothstep(.02,.32,length(d-vec2(-.4,.48)));
    col=mix(col,light*(.34+spark),uEntry*(.56*rim+.75*spark));
  }
  return col;
}
