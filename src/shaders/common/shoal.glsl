// A shallow outcrop in world metres. Intersect the same clipped ellipsoids
// for the camera, sky reflection, submerged ray and direct-light visibility bounds.
uniform float uBoulders;
struct Stone { vec3 center; vec3 radius; };
/* GEOMETRY */
Stone stoneAt(int i){
  Stone b=shoal[i];
  // Grow from below the bed, so smaller settings never levitate.
  float size=uBoulders; // precomputed growth shared with the ripple solver
  b.center.y-=(1.0-size)*STONE_DROP;
  b.radius.xz*=.62+.38*size;
  return b;
}
// Plane normals point upward. A vertical column therefore only needs the
// lower of the ellipsoid cap and the four plane ceilings (in local space).
void stonePlanes(int i,out vec3 a,out vec3 b,out vec3 c,out vec3 d){
  float signX=(i%2==0)?1.:-1.;
  float lean=.22*sin(float(i)*13.7+1.);
  a=vec3(.28*signX,1.,lean);b=vec3(.22,.93,-.51);
  c=vec3(-.86*signX,.51,.37);d=vec3(.34*signX,.52,.88);
}
const vec4 limits=vec4(.96,.98,.91,.93);
void clipStone(vec3 p,vec3 d,vec3 plane,float limit,inout float nearT,inout float farT,inout vec3 normal){
  float slope=dot(plane,d), gap=limit-dot(plane,p);
  if(abs(slope)<1e-6){if(gap<0.)farT=-1.;return;}
  float t=gap/slope;
  if(slope>0.) farT=min(farT,t);
  else if(t>nearT){nearT=t;normal=plane;}
}
bool traceStoneIndex(int i,vec3 origin,vec3 ray,inout float distanceToHit,out vec3 normal){
  Stone b=stoneAt(i);vec3 p=(origin-b.center)/b.radius,d=ray/b.radius;
  float a=dot(d,d),v=dot(p,d),disc=v*v-a*(dot(p,p)-1.);
  if(disc<0.)return false;
  float root=sqrt(disc),lo=(-v-root)/a,hi=(-v+root)/a;
  if(hi<=0.||lo>=distanceToHit)return false;
  vec3 local=p+d*lo,n0,n1,n2,n3;stonePlanes(i,n0,n1,n2,n3);
  clipStone(p,d,n0,limits.x,lo,hi,local);clipStone(p,d,n1,limits.y,lo,hi,local);
  clipStone(p,d,n2,limits.z,lo,hi,local);clipStone(p,d,n3,limits.w,lo,hi,local);
  if(lo<=.0005||lo>=min(hi,distanceToHit))return false;
  normal=normalize(mix(local,p+d*lo,.48)/b.radius);distanceToHit=lo;return true;
}
int traceStones(vec3 origin,vec3 ray,inout float distanceToHit,out vec3 normal){
  int hit=-1;normal=vec3(0.,1.,0.);
  // Conservative segment bounds in metres. The entire shoal moves down as
  // it shrinks. Reject parallel and vertical misses without dividing by ray.
  vec3 endPoint=origin+ray*distanceToHit;
  float drop=(1.-uBoulders)*STONE_DROP;
  if(any(lessThan(max(origin,endPoint),SHOAL_MIN-vec3(0.,drop,0.)))||
     any(greaterThan(min(origin,endPoint),SHOAL_MAX-vec3(0.,drop,0.))))return -1;
  for(int i=0;i<STONES;i++){
    Stone b=stoneAt(i);
    vec3 p=(origin-b.center)/b.radius, d=ray/b.radius;
    float a=dot(d,d),v=dot(p,d),disc=v*v-a*(dot(p,p)-1.);
    if(disc<0.)continue;
    float root=sqrt(disc),lo=(-v-root)/a,hi=(-v+root)/a;
    if(hi<=0.||lo>=distanceToHit)continue;
    vec3 local=p+d*lo;
    vec3 n0,n1,n2,n3;stonePlanes(i,n0,n1,n2,n3);
    clipStone(p,d,n0,limits.x,lo,hi,local);
    clipStone(p,d,n1,limits.y,lo,hi,local);
    clipStone(p,d,n2,limits.z,lo,hi,local);
    clipStone(p,d,n3,limits.w,lo,hi,local);
    if(lo>.0005&&lo<min(hi,distanceToHit)){
      vec3 rounded=p+d*lo;
      normal=normalize(mix(local,rounded,.48)/b.radius);distanceToHit=lo;hit=i;
    }
  }
  return hit;
}
