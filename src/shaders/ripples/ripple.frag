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
uniform vec2 uFrom;
uniform sampler2D uSrc; uniform vec2 uShift; uniform vec4 uDrop; // xy uv, z radius(uv), w strength
void main(){
  vec2 px = 1.0/vec2(textureSize(uSrc,0));
  vec2 uv = vUv + uShift;
  vec4 c = texture(uSrc, uv);
  float avg = 0.25*(texture(uSrc, uv+vec2(px.x,0)).r + texture(uSrc, uv-vec2(px.x,0)).r + texture(uSrc, uv+vec2(0,px.y)).r + texture(uSrc, uv-vec2(0,px.y)).r);
  float v = c.g + (avg - c.r)*0.9;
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
  if (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) { h=0.; v=0.; }
  o = vec4(h, v, 0, 1);
}
