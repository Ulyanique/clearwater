uniform sampler2D uSrc; uniform float uTexel;  // metres per texel
void main(){
  vec2 px = 1.0/vec2(textureSize(uSrc,0));
  vec4 c=texture(uSrc,vUv);
  vec4 l=texture(uSrc,vUv-vec2(px.x,0)),r=texture(uSrc,vUv+vec2(px.x,0));
  vec4 down=texture(uSrc,vUv-vec2(0,px.y)),up=texture(uSrc,vUv+vec2(0,px.y));
  vec4 d=(vec4(l.r,r.r,down.r,up.r)-c.r)*step(0.,vec4(l.b,r.b,down.b,up.b));
  vec2 slope=vec2(d.y-d.x,d.w-d.z)/(2.*uTexel);
  o=c.b<0.?vec4(0.):vec4(c.r,slope,dot(d,vec4(1.))/(uTexel*uTexel));
}
