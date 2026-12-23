uniform vec3 eye;
uniform float stoneId;
in vec3 world,worldNormal;
layout(location=0) out vec4 albedo;
layout(location=1) out vec4 normalDistance;
void main(){
  vec3 n=normalize(worldNormal);
  vec3 base=granite(world,n);
  albedo=vec4(base,stoneId);
  normalDistance=vec4(n,length(world-eye));
}
