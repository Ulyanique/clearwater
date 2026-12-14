uniform float uLeaves;
// Advect a sparse grid in world space. Keep each blade inside its cell.
vec3 floatLeaves(vec3 water,vec2 world,vec2 slope,float dist,vec3 sun,vec3 ambient){
  vec2 grid=(world-0.065*uDrift-vec2(0.012,0.006)*uTime)*1.65;
  vec2 id=floor(grid);
  float seed=hash12(id+3.73);
  if(seed>=uLeaves) return water;
  vec2 p=fract(grid)-0.25-0.5*vec2(hash12(id+1.3),hash12(id+4.1));
  float a=hash12(id+7.1)*6.28+0.35*sin(uTime*0.85+seed*31.0)+slope.x;
  p=mat2(cos(a),sin(a),-sin(a),cos(a))*p/(0.09+0.065*hash12(id+8.2));
  p.y+=0.08*(p.x*p.x-1.0);
  float edge=abs(p.y)-0.42*(1.0-p.x*p.x)*(1.0+0.15*clamp(p.x,-1.,1.));
  float aa=0.012+0.015*dist;
  float mask=1.0-smoothstep(-aa,aa,edge);
  float vein=1.0-smoothstep(0.01,0.04+aa,abs(p.y));
  vec3 pigment=mix(vec3(0.18,0.28,0.035),vec3(0.76,0.29,0.035),hash12(id+5.4));
  vec3 blade=pigment*(0.85+0.15*sign(p.y)+0.42*vein)*(ambient+sun*max(0.0,dot(normalize(vec3(-slope.x,1.,-slope.y)),uSun)))/PI;
  return mix(water,blade,mask*(1.0-smoothstep(4.,7.,dist)));
}
