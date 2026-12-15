uniform float uGrass;
// Intersect narrow ribbons rooted on parallel rows. In each row only the
// nearest clump can overlap a ray. Test against the submerged hit distance.
float seaGrass(vec3 origin,vec3 ray,inout float path){
  vec3 endPoint=origin+ray*path;
  vec2 axis=abs(ray.z)>abs(ray.x)?vec2(0.,1.):vec2(1.,0.);
  float result=0.;
  for(int pass=0;pass<2;pass++){
    if(pass==1)axis=axis.yx;
    float slope=dot(ray.xz,axis);
    if(abs(slope)<.06)continue;
    vec2 crossAxis=axis.yx;
    float row=floor(dot(endPoint.xz,axis)*4.);
    for(int i=-2;i<=2;i++){
      float line=(row+float(i)+.5)*.25;
      line+=.13*(hash12(axis*line+7.)-.5);
      float t=(line-dot(origin.xz,axis))/slope;
      if(t<=0.||t>path)continue;
      vec3 q=origin+t*ray;
      float along=dot(q.xz,crossAxis);
      vec2 root=axis*line+crossAxis*((floor(along*2.)+.5)*.5);
      float seed=hash12(root*13.4+1.);
      root+=crossAxis*.09*(hash12(root+5.7)-.5);
      if(seed>uGrass*.23||vnoise(root*1.25)<.38)continue;
      float height=q.y+floorDepth(root);
      if(height<0.||height>.42)continue;
      float x=along-dot(root,crossAxis);
      float sway=.18*sin(uTime*1.6+root.x*3.+root.y)+.19*dot(uWind,crossAxis);
      for(int j=0;j<7;j++){
        float blade=float(j)-3.;
        float h=height/(.17+.24*hash12(root+blade));
        if(h>1.)continue;
        float center=blade*(.009+.035*h)+height*h*sway+.012*sin(h*5.+blade)*h;
        if(abs(x-center)<.011*(1.-h*h)){
          path=t;result=.12+.8*h;break;
        }
      }
    }
  }
  return result;
}
