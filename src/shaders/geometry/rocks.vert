#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform vec3 center,radius,eye,rightAxis,upAxis,forwardAxis;
uniform vec2 projection;
out vec3 world,worldNormal;
void main(){
  world=center+position*radius;
  worldNormal=normalize(normal/radius);
  vec3 v=world-eye;
  float z=dot(v,forwardAxis);
  const float nearZ=.02,farZ=100.;
  gl_Position=vec4(vec2(dot(v,rightAxis),dot(v,upAxis))*projection,
    ((farZ+nearZ)*z-2.*nearZ*farZ)/(farZ-nearZ),z);
}
