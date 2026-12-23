flat in vec3 vLensPosition;
void main(){
  vec3 SUN = DAYLIGHT * mix(vec3(1.12, 0.62, 0.36), vec3(1.), smoothstep(0.14,0.47,uSun.y));
  SUN = mix(SUN,vec3(0.035,0.065,0.135),uMoon)*uPower;
  if(uClouds>0.0) SUN*=1.0-0.86*cloudLayer(uSun);
  SUN *= 1.0-0.80*uRain;
  vec2 ndc = vUv*2.0-1.0;
  vec3 rd = normalize(uF + ndc.x*uAspect*uTanF*uR + ndc.y*uTanF*uU);
  vec3 eye=vLensPosition;
  // A finite near plane lets a single wave cut across the lens.
  if(abs(eye.y)<.18)eye+=rd*.065*(1.-smoothstep(.08,.18,abs(eye.y)));
  float waterline=eye.y<.4?interfaceSample(eye.xz).x:0.;
  bool submerged=eye.y<waterline;
  vec3 wd = rd; wd.y = min(wd.y, -0.0015); wd = normalize(wd);

  vec3 P,tr,refl,spec;
  vec2 slope;
  float dist,F,nl;
  if(!submerged){
    float variance;
    interfaceHit(eye,wd,waterline,P,slope,dist,variance);
    surfaceOptics(P,wd,slope,dist,variance,SUN,F,refl,spec,nl,tr);
  }
  vec3 ceilingNormal=vec3(0.,-1.,0.);
  float toSurface=0.;
  if(submerged){
    toSurface=ceilingHit(eye,rd,ceilingNormal);
    P=eye+rd*toSurface;
    tr=toSurface>0.?reflect(rd,ceilingNormal):rd;
    dist=toSurface;
  }

  BottomHit hit=bottomHit(P,tr,dist,submerged);
  WaterLight light=bottomLight(hit,P,SUN,submerged);
  vec3 under=waterColumn(light,P,tr,hit.distanceM,SUN);
  vec3 col;
  if(submerged){
    col=submergedView(light,under,hit.distanceM,eye,rd,toSurface,ceilingNormal,SUN,P);
  }else{
    col=F*refl+(1.0-F)*under+spec;
    col=aboveView(col,eye,rd,wd,P,dist,slope,nl,hit.nearby,SUN,light.skyIrr);
  }
  o = vec4(max(col, 0.0), 1.0);
}
