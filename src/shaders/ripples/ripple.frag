uniform vec2 uRainStep; // intensity, simulation step
// Each cell generates at most one impulse. A raised rim balances the
// depressed center to limit water-level drift during sustained showers.
float rainImpact(vec2 coord){
  vec2 grid=coord*12.0;
  uvec2 id=uvec2(grid);
  uint bits=(id.x+id.y*12u+uint(uRainStep.y)*144u)*747796405u+2891336453u;
  bits=((bits>>((bits>>28u)+4u))^bits)*277803737u;
  bits=(bits>>22u)^bits;
  if(float(bits&65535u)>=uRainStep.x*3200.0)return 0.0;
  vec2 center=0.18+0.64*vec2((bits>>16u)&255u,bits>>24u)/255.0;
  vec2 delta=(fract(grid)-center)*10.0;
  float r2=dot(delta,delta);
  return (r2-1.0)*exp(-r2)*0.008;
}
uniform bool uReuseDepth;
uniform vec2 uFrom,uCenter;
uniform float uSize,uL;
uniform sampler2D uSurf;
uniform sampler2D uSrc; uniform vec2 uShift; uniform vec4 uDrop; // xy uv, z radius(uv), w strength
void main(){
  vec2 px = 1.0/vec2(textureSize(uSrc,0));
  vec2 uv = vUv + uShift;
  vec4 c = texture(uSrc, uv);
  vec2 world=uCenter+(vUv-.5)*uSize;
  // The old field is aligned by whole texels. Never reuse clamped edges.
  bool outside=any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)));
  float depth=c.b;
  if(!uReuseDepth||outside){
    depth=floorDepth(world);
  #ifndef OPEN_WATER
    if(uBoulders>0.){
      // Start above even the tallest crest so dry cells have negative depth.
      float path=depth+1.;vec3 normal;
      traceStones(vec3(world.x,1.,world.y),vec3(0.,-1.,0.),path,normal);
      depth=path-1.;
    }
  #endif
  }
  if(depth<=0.){o=vec4(0.,0.,-1.,0.);return;}
  vec4 l=texture(uSrc,uv-vec2(px.x,0)),r=texture(uSrc,uv+vec2(px.x,0));
  vec4 down=texture(uSrc,uv-vec2(0,px.y)),up=texture(uSrc,uv+vec2(0,px.y));
  // B stores the previous column depth in world coordinates. Symmetric
  // face conductance discretizes div(depth * grad(h)); a dry face carries
  // zero flux (reflecting wall). Cap wave speed at the deep-water stencil.
  vec4 neighborDepth=vec4(l.b,r.b,down.b,up.b);
  vec4 conductance=clamp(min(neighborDepth,vec4(c.b))/1.2,0.,1.);
  vec4 delta=vec4(l.r,r.r,down.r,up.r)-c.r;
  float v=c.g+.225*dot(conductance,delta);
  v *= 0.9955;
  float h = c.r + v;
  h *= 0.9985;
  if (uDrop.w != 0.0){
    vec2 span=uFrom-uDrop.xy, offset=vUv-uDrop.xy;
    float along=clamp(dot(offset,span)/max(dot(span,span),1e-10),0.,1.);
    float d=length(offset-span*along);
    float r = uDrop.z; if (d < r){ float f = 0.5+0.5*cos(3.14159*d/r); h -= uDrop.w*f; } }
  if(uRainStep.x>0.0) h+=rainImpact(vUv);
  // fade out near borders so the local field blends into open water
  vec2 e = min(vUv, 1.0-vUv); float edge = smoothstep(0.0, 0.06, min(e.x,e.y));
  h *= mix(0.9, 1.0, edge); v *= mix(0.9, 1.0, edge);
  if (outside) { h=0.; v=0.; }
  // A stores the froth left by breaking crests. Let it spread a little
  // along the waterline and decay even when the next wave is weaker.
  float foam=0.;
#ifndef OPEN_WATER
  if(uBoulders>0.){
    vec3 ocean=textureLod(uSurf,world/uL,0.).xyz;
    float shore=1.-smoothstep(.015,.21,depth);
    float impact=length(ocean.yz)+5.*abs(ocean.x+h)+12.*abs(v);
    float source=shore*smoothstep(.035,.24,impact);
    float spread=max(max(l.a,r.a),max(down.a,up.a));
    foam=max(source,max(.964*c.a,.78*spread))*edge;
  }
#endif
  o=vec4(h,v,depth,foam);
}
