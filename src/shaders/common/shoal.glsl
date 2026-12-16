// A shallow outcrop in world metres. Intersect the same clipped ellipsoids
// for the camera, sky reflection, submerged ray and direct-light visibility bounds.
uniform float uBoulders;
struct Stone { vec3 center; vec3 radius; };
const int STONES=10;
const Stone shoal[STONES]=Stone[](
  Stone(vec3(-1.12,-.84,-2.8),vec3(.91,1.16,.77)),
  Stone(vec3(-.42,-1.08,-3.17),vec3(.57,1.16,.59)),
  Stone(vec3(1.55,-.96,-4.65),vec3(1.04,1.24,.87)),
  Stone(vec3(.95,-1.36,-2.23),vec3(.62,.68,.51)),
  Stone(vec3(-1.58,-1.18,-1.68),vec3(.50,.74,.47)),
  Stone(vec3(1.95,-1.11,-3.78),vec3(.49,1.18,.58)),
  Stone(vec3(.27,-1.46,-2.02),vec3(.36,.4,.34)),
  Stone(vec3(-.47,-1.46,-1.73),vec3(.28,.36,.39)),
  Stone(vec3(-2.35,-1.15,-3.57),vec3(.88,.93,.69)),
  Stone(vec3(2.15,-1.54,-2.46),vec3(.81,.89,.68))
);
Stone stoneAt(int i){
  Stone b=shoal[i];
  // Grow from below the bed, so smaller settings never levitate.
  float size=uBoulders; // precomputed growth shared with the ripple solver
  b.center.y-=(1.0-size)*2.85;
  b.radius.xz*=.62+.38*size;
  return b;
}
void clipStone(vec3 p,vec3 d,vec3 plane,float limit,inout float nearT,inout float farT,inout vec3 normal){
  float slope=dot(plane,d), gap=limit-dot(plane,p);
  if(abs(slope)<1e-6){if(gap<0.)farT=-1.;return;}
  float t=gap/slope;
  if(slope>0.) farT=min(farT,t);
  else if(t>nearT){nearT=t;normal=plane;}
}
int traceStones(vec3 origin,vec3 ray,inout float distanceToHit,out vec3 normal){
  int hit=-1;normal=vec3(0.,1.,0.);
  // Conservative segment bounds in metres. The entire shoal moves down as
  // it shrinks. Reject parallel and vertical misses without dividing by ray.
  vec3 endPoint=origin+ray*distanceToHit;
  float drop=(1.-uBoulders)*2.85;
  if(any(lessThan(max(origin,endPoint),vec3(-3.24,-2.61-drop,-5.53)))||
     any(greaterThan(min(origin,endPoint),vec3(2.97,.33-drop,-1.20))))return -1;
  for(int i=0;i<STONES;i++){
    Stone b=stoneAt(i);
    vec3 p=(origin-b.center)/b.radius, d=ray/b.radius;
    float a=dot(d,d),v=dot(p,d),disc=v*v-a*(dot(p,p)-1.);
    if(disc<0.)continue;
    float root=sqrt(disc),lo=(-v-root)/a,hi=(-v+root)/a;
    if(hi<=0.||lo>=distanceToHit)continue;
    vec3 local=p+d*lo;
    float signX=(i%2==0)?1.:-1.;
    float lean=.22*sin(float(i)*13.7+1.);
    clipStone(p,d,vec3(.28*signX,1.,lean),.96,lo,hi,local);
    clipStone(p,d,vec3(.22,.93,-.51),.98,lo,hi,local);
    clipStone(p,d,vec3(-.86*signX,.51,.37),.91,lo,hi,local);
    clipStone(p,d,vec3(.34*signX,.52,.88),.93,lo,hi,local);
    if(lo>.0005&&lo<min(hi,distanceToHit)){
      vec3 rounded=p+d*lo;
      normal=normalize(mix(local,rounded,.48)/b.radius);distanceToHit=lo;hit=i;
    }
  }
  return hit;
}
