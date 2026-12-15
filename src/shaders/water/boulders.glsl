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
  float size=1.-pow(1.-uBoulders,2.4);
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
vec3 granite(vec3 p,inout vec3 n){
  vec2 uv=p.xz+vec2(.37,.79)*p.y;
  uv+=.055*vec2(vnoise(uv*12.),vnoise(uv*8.+3.));
  float bands=fbm2(uv*5.0+vec2(0.,p.y*8.));
  float grain=.55*vnoise(uv*95.)+.45*vnoise(uv*32.);
  float vein=1.-smoothstep(.0,.032,abs(bands-.55));
  vec3 stone=mix(vec3(.046,.042,.037),vec3(.39,.34,.28),bands*bands);
  stone=(stone+.075*vein)*(.62+.76*grain);
  float moss=smoothstep(.48,.72,fbm2(uv*2.3))*smoothstep(.03,.27,-p.y);
  n=normalize(n+vec3(grain-.5,bands-.5,vnoise(uv*41.)-.5)*.26);
  return mix(stone,stone*vec3(.56,.82,.29),moss);
}
vec3 exposedStone(vec3 p,vec3 n,vec3 view,vec3 sun){
  vec3 base=granite(p,n);
  float wet=1.-smoothstep(.02,.16,p.y+.025*vnoise(p.xz*30.));
  float glint=pow(max(0.,dot(reflect(-uSun,n),view)),48.);
  vec3 ambient=mix(vec3(.62,.71,.82),vec3(.025,.04,.09),uNight);
  return base*(1.-.43*wet)*(ambient+sun*max(0.,dot(n,uSun))/PI)+wet*sun*glint*.13;
}
// Contact darkening and sediment collect around the buried bases.
// Approximate penumbra from the minimum scaled ray distance to each rock.
float stoneContact(vec3 p,int own,vec3 light,float path,out float visibility){
  visibility=1.;
  float gap=1.;
  for(int i=0;i<STONES;i++){
    if(i==own)continue;
    Stone b=stoneAt(i);
    vec3 q=(p-b.center)/b.radius,d=light/b.radius;
    gap=min(gap,(length(q)-1.)*b.radius.x);
    float t=clamp(-dot(q,d)/dot(d,d),0.,path);
    float separation=(length(q+t*d)-.97)*b.radius.x;
    float width=.025+.065*t;
    visibility=min(visibility,smoothstep(-width,width,separation));
  }
  return 1.-smoothstep(.0,.24,gap);
}
