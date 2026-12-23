uniform float uWaveClock,uWaveHeight;
// A travelling swell, damped offshore, moves the contact line up the sand.
vec3 breaker(vec2 p){
  float d=shoreDistance(p);
  float phase=2.5*d-1.65*uWaveClock+.44*sin(p.x*2.);
  float amp=.06*uWaveHeight*smoothstep(-3.,-.65,d)*(1.-smoothstep(.05,.44,d));
  float crest=sin(phase)+.22*sin(2.*phase);
  return amp*vec3(crest,2.5*(cos(phase)+.44*cos(2.*phase))*inland);
}
// Bracket the first terrain crossing, then refine the same height field
// used by the submerged bed. Reflections use a shorter search budget.
float landHit(vec3 origin,vec3 ray,float limit,int steps){
  float facing=dot(ray.xz,inland);
  float toBeach=shoreDistance(origin.xz);
  if(toBeach< -2. && facing<=0.)return -1.;
  float t=.012;
  if(facing>0.) t=max(t,(-toBeach-2.8)/facing);
  float last=0.;
  for(int i=0;i<steps;i++){
    // Always test the water endpoint. A step that overshoots a shallow
    // crossing must not leave an isolated patch of water on dry sand.
    t=min(t,limit);
    vec3 q=origin+ray*t;
    float gap=q.y-landHeight(q.xz);
    if(gap<=0.){
      for(int j=0;j<6;j++){
        float mid=.5*(t+last);vec3 m=origin+mid*ray;
        if(m.y>landHeight(m.xz))last=mid;else t=mid;
      }
      return t;
    }
    if(t>=limit) break;
    last=t;
    float d=shoreDistance(q.xz);
    if(d< -3. && facing<=0.)break;
    float stride=d<2.?max(.085,gap/max(.38-ray.y,.15)*.76):max(.095+t*.038,gap*.36);
    t+=max(stride,(limit-t)/float(steps-i)*smoothstep(7.,18.,t));
  }
  return -1.;
}
// The upward underwater ray may encounter a rising beach before it exits
// the water. Bracket this crossing rather than projecting through the slope.
float bankHit(vec3 origin,vec3 ray,float limit){
  if(dot(ray.xz,inland)<-.3 || shoreDistance(origin.xz)<-limit*1.8-5.)return -1.;
  float last=0.;
  for(int i=1;i<=14;i++){
    float t=limit*float(i)/14.;vec3 q=origin+t*ray;
    if(q.y+floorDepth(q.xz)<=0.){
      for(int j=0;j<7;j++){
        float mid=.5*(last+t);vec3 m=origin+mid*ray;
        if(m.y+floorDepth(m.xz)>0.)last=mid;else t=mid;
      }
      return t;
    }
    last=t;
  }
  return -1.;
}
vec3 beachSand(vec2 p){
  float grains=vnoise(p*130.);
  float bands=sin(shoreDistance(p)*37.+4.*vnoise(p*2.));
  return mix(vec3(.42,.29,.17),vec3(.82,.69,.46),fbm2(p*.72))*(.84+.29*grains+.035*bands);
}
vec3 landColor(vec3 q,vec3 ray,float dist,vec3 sun){
  vec2 p=q.xz;
  float d=shoreDistance(p);
  float e=.018+.002*dist;
  float h=landHeight(p);
  vec3 n=normalize(vec3(h-landHeight(p+vec2(e,0.)),e,h-landHeight(p+vec2(0.,e))));
  float wet=1.-smoothstep(.075,.23,h-.31*breaker(p).x+.018*vnoise(p*9.));
  float rough=fbm2(p*2.6);
  float fleck=vnoise(p*19.);
  n=normalize(n+.14*smoothstep(2.,3.5,d)*vec3(rough-.5,0.,fleck-.5));
  vec3 sand=beachSand(p)*(1.-.54*wet);
  // A sparse strand line of pebbles and shell fragments above high water.
  if(d>.25 && d<2.6 && dist<14.){
    vec2 grid=p*8.;
    vec2 cell=floor(grid);
    float seed=hash12(cell+3.4);
    float line=1.-smoothstep(.08,.58,abs(d-.86-.55*vnoise(p*1.7)));
    vec2 local=fract(grid)-.22-.56*vec2(hash12(cell),hash12(cell+4.));
    local.y+=local.x*(seed-.5);
    local.y*=1.55;
    float radius=.06+.15*hash12(cell+1.);
    float mask=(1.-smoothstep(.7,1.,length(local)/radius))*step(seed,.05+.52*line);
    vec3 shell=mix(vec3(.12,.085,.049),vec3(.85,.77,.59),step(.62,hash12(cell+2.)));
    sand=mix(sand,shell*(.86-.55*local.y/radius),mask*(1.-smoothstep(6.,14.,dist)));
  }
  float stone=smoothstep(.35,.72,rough+.55*(1.-n.y));
  vec3 rock=mix(vec3(.079,.053,.034),vec3(.5,.46,.34),rough);
  float shrub=smoothstep(.47,.61,fbm2(p*.63)+.18*(fleck-.5)+.1*rough)*smoothstep(.57,.96,n.y);
  vec3 scrub=mix(vec3(.023,.046,.013),vec3(.16,.185,.047),rough*fleck);
  vec3 bluff=mix(rock,scrub,shrub)*(.65+.52*fleck);
  vec3 base=mix(sand,bluff,smoothstep(1.8,4.3,d+stone+rough));
  vec3 ambient=mix(vec3(.54,.63,.74),vec3(.02,.045,.09),uNight);
  vec3 color=base*(ambient*(.56+.44*n.y)+sun*max(0.,dot(n,uSun))*coastLight(q)/PI);
  float grazing=pow(1.-clamp(-dot(n,ray),0.,1.),4.);
  color=mix(color,ambient,wet*grazing*.55);
  return mix(color,ambient,.92*(1.-exp(-dist*.014)));
}
float washFoam(vec2 p,float depth){
  float d=shoreDistance(p);
  float phase=2.5*d-1.65*uWaveClock+.44*sin(p.x*2.);
  float crest=smoothstep(.54,.94,sin(phase));
  vec2 uv=p-inland*.14*sin(phase);
  float froth=.53*vnoise(uv*22.)+.3*vnoise(uv*81.)+.17*vnoise(uv*6.);
  float band=1.-smoothstep(.018,.135,depth);
  float lace=smoothstep(.28,.72,froth+.13*band);
  return clamp(uWaveHeight,0.,1.)*lace*max(band,crest*smoothstep(-2.4,-.44,d));
}
