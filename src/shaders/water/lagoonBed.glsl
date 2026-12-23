// Lagoon has no obstacle solver. Four submerged rounded stones share one
// nearest-hit record; no reflection rays, clip planes or texture allocations.
uniform float uReef, uRelief;
void lagoonStone(vec3 eye,vec3 ray,vec2 center,vec2 radius,float bottom,
                 vec2 floorPoint,inout float shade,inout float limit,inout vec3 normal){
  vec3 axes=vec3(radius.x,min(radius.x*.82,bottom*.78)*uReef,radius.y);
  // Soft contact shadow displaced away from the light on the sand.
  vec2 q=(floorPoint-center+.46*axes.y*uSun.xz)/radius;
  shade=min(shade,1.-.72*uReef*(1.-smoothstep(.58,1.85,dot(q,q))));
  vec3 p=(eye-vec3(center.x,-bottom,center.y))/axes;
  vec3 v=ray/axes;
  float a=dot(v,v),b=dot(p,v),disc=b*b-a*(dot(p,p)-1.);
  if(disc<=0.)return;
  float t=(-b-sqrt(disc))/a;
  if(t<=.001||t>=limit)return;
  normal=normalize((p+v*t)/axes);
  limit=t;
}
// Invert the screen-to-floor Jacobian to recover world-space relief without
// additional bed texture taps. Fade when the refracted footprint is too large.
vec3 floorNormal(vec2 pos,float height){
  vec2 x=dFdx(pos),y=dFdy(pos);
  float det=x.x*y.y-y.x*x.y;
  vec2 grad=vec2(y.y,-y.x)*dFdx(height)+vec2(-x.y,x.x)*dFdy(height);
  float fade=1.-smoothstep(.025,.11,max(length(x),length(y)));
  grad*=det/(det*det+1e-10);
  grad*=.024*uRelief*fade;
  grad/=sqrt(1.+dot(grad,grad));
  return normalize(vec3(-grad.x,1.,-grad.y));
}
