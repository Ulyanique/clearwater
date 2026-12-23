// Camera-dependent clamp is identical for every water fragment in a frame.
vec3 lensPosition(){
  vec3 eye=uCam;
  if(eye.y<.4||uShore>0.){
    float path=1.+floorDepth(eye.xz);vec3 normal;
    if(uBoulders>0.)traceStones(vec3(eye.x,1.,eye.z),vec3(0.,-1.,0.),path,normal);
    eye.y=max(eye.y,1.-path+.065);
  }
  return eye;
}
