#if !defined(OPEN_WATER) && !defined(BARE_COAST)
uniform sampler2D uPlants;
uniform float uVegetation;
const vec2 alongBeach=vec2(.8,.6);
// Sparse strips of grass, low scrub and pines. Positions are independent of
// the camera; sunlight, reflections and the eye intersect the same strips.
vec4 grove(vec3 origin,vec3 ray,float limit,bool shadow){
  vec4 result=vec4(0.);
  float toward=dot(ray.xz,inland);
  if(uVegetation<=0.)return result;
  float start=dot(origin.xz,inland)-shoreOffset();
  if(max(start,start+limit*toward)<0.)return result;
  for(int j=0;j<10;j++){
    int i=toward>0.?j:9-j;
    bool tree=i>=5,grass=i<3;
    float row=grass?1.58+.31*float(i):tree?4.7+float(i-5)*1.76:2.56+float(i-3)*.98;
    // Slightly skew each planting strip instead of aligning whole rows.
    float skew=.085*sin(13.4*float(i)+1.1);
    float along=dot(origin.xz,alongBeach);
    float rate=toward-skew*dot(ray.xz,alongBeach);
    if(abs(rate)<.003)continue;
    float t=(row-start+skew*along)/rate;
    if(t<=.005||t>=limit)continue;
    vec3 hit=origin+ray*t;
    float span=tree?3.25:grass?.42:1.07;
    float shift=float(i)*17.43;
    float across=dot(hit.xz,alongBeach)/span+shift;
    vec2 key=vec2(floor(across),float(i)+9.);
    float seed=hash12(key);
    float cluster=vnoise(vec2(key.x*.43,key.y));
    if(seed>uVegetation*(.48+cluster))continue;
    float variant=hash12(key+6.18);
    float center=.36+.28*hash12(key+2.71);
    float lateral=(key.x+center-shift)*span;
    vec2 root=inland*(row+shoreOffset()+skew*lateral)+alongBeach*lateral;
    if(shoreDistance(root)<.97)continue;
    float scale=.5+.59*hash12(key+12.47);
    float height=(tree?3.84:grass?.32:.84)*scale;
    // Follow the slope under the full width of low plants, but keep tree
    // trunks vertical even on steep banks.
    float ground=landHeight(tree?root:hit.xz);
    float y=(hit.y-ground)/height+(tree?.074:grass?.13:.18);
    if(y<0.||y>=1.)continue;
    float wind=dot(uWind,alongBeach)+.4*dot(uWind,inland);
    float sway=wind*(.68+.32*sin(uTime*2.1+shift+root.x))*y*y;
    float x=(fract(across)-center)/(.92*scale)+.5-sway*(grass?.27:tree?.062:.11);
    if(x<0.||x>1.)continue;
    float tile=tree?floor(variant*4.):(grass?2.:0.)+floor(variant*2.);
    vec2 atlas=(vec2(tile,tree?0.:1.)+vec2(x,y))/vec2(4.,2.);
    float lod=clamp(log2(max(.25,.57*t/height))+(shadow?2.55:.4),0.,4.);
    vec4 plant=textureLod(uPlants,atlas,lod);
    if(plant.a<.018)continue;
    float opacity=smoothstep(.035,.91,plant.a)*(1.-smoothstep(17.,57.,t));
    vec3 pigment=plant.rgb/max(plant.a,.018);
    pigment*=mix(vec3(.74,.86,.98),vec3(1.18,1.06,.79),seed);
    pigment*=mix(.41,1.12,smoothstep(.18,.74,y));
    float mist=1.-exp(-.011*t);
    pigment=mix(pigment,vec3(.28,.34,.39),mist);
    result+=vec4(pigment*opacity,opacity)*(1.-result.a);
    if(result.a>.985)break;
  }
  return result;
}
float coastLight(vec3 p){
  float visibility=1.;
  // Coarse horizon test for cast shadows from dunes and rocky ridges.
  float t=.18;
  for(int i=0;i<8;i++){
    vec3 q=p+uSun*t;
    float gap=q.y-landHeight(q.xz);
    visibility=min(visibility,smoothstep(-.07,.025,gap/t));
    t*=1.95;
  }
  float shade=grove(p+vec3(0.,.015,0.),uSun,26.,true).a;
  if(uBoulders>0. && p.y<.35 && length(p.xz-vec2(0.,-3.))<8.){
    float reach=8.;vec3 normal;
    if(traceStones(p+vec3(0.,.01,0.),uSun,reach,normal)>=0)visibility*=.12;
  }
  return mix(.13,1.,visibility*(1.-.65*shade));
}
vec3 vegetationView(vec3 origin,vec3 ray,float limit,vec3 background,vec3 sun){
  vec4 plants=grove(origin,ray,min(limit,66.),false);
  if(plants.a==0.)return background;
  float back=pow(max(0.,dot(ray,uSun)),6.);
  vec3 ambient=mix(vec3(.44,.56,.65),vec3(.018,.036,.078),uNight);
  vec3 light=ambient+sun*(.14+.1*back);
  vec3 color=plants.rgb*light;
  return background*(1.-plants.a)+color;
}
#else
#define coastLight(p) 1.
#define vegetationView(o,r,t,c,s) c
#endif
