// Lagoon optics: one refracted bottom sample, no shoreline ray marches.
uniform float uTint,uCaustic,uMirror,uSpark,uDetail,uShelf,uScatter,uGrain;
void main(){
  vec2 p=vUv*2.-1.;
  vec3 d=normalize(uF+uTanF*(p.x*uAspect*uR+p.y*uU));
  float h=max(.035,uCam.y), down=max(.008,-d.y);
  vec2 x=uCam.xz+d.xz*h/down;
  float wave=texture(uSurf,x/uL).x;
  x=uCam.xz+d.xz*max(.01,h-wave)/down;
  vec2 local=(x-uRipCenter)/uRipSize;
  vec4 swell=texture(uSurf,x/uL);
  vec2 slope=swell.yz;
  mat2 rot=mat2(.8,-.6,.6,.8);
  vec4 detail=texture(uSurf,rot*x/(uL*.38));
  float weight=uDetail*.23;
  slope+=weight*transpose(rot)*detail.yz;
  slope+=texture(uRip,local+.5).yz*(1.-smoothstep(.42,.5,max(abs(local.x),abs(local.y))));
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 reflected=reflect(d,n), r=refract(d,n,1./IOR);
  bool dive=uCam.y<0.;
  vec3 origin=dive?uCam:vec3(x.x,wave,x.y);
  vec3 ray=dive?d:r;
  float bottom=max(.12,floorDepth(origin.xz)*uShelf);
  float path=max(.05,bottom+origin.y)/max(.008,-ray.y);
  vec3 rockN=vec3(0.);
  float shade=1.;
  vec2 floorPoint=origin.xz+ray.xz*path;
  if(uReef>0.){
    lagoonStone(origin,ray,vec2(-1.1,-2.8),vec2(.83,.67),bottom,floorPoint,shade,path,rockN);
    lagoonStone(origin,ray,vec2(-.48,-2.38),vec2(.41,.44),bottom,floorPoint,shade,path,rockN);
    lagoonStone(origin,ray,vec2(1.22,-3.7),vec2(.94,.66),bottom,floorPoint,shade,path,rockN);
    lagoonStone(origin,ray,vec2(1.56,-2.95),vec2(.47,.45),bottom,floorPoint,shade,path,rockN);
  }
  vec3 hit=origin+ray*path;
  vec2 bed=hit.xz;
  float depth=max(.05,-hit.y);
  float relief;
  vec3 stone=bedColor(bed*uGrain,relief);
  vec3 baseN=floorNormal(bed*uGrain,relief);
  stone*=shade;
  if(dot(rockN,rockN)>.5){
    vec2 uv=bed+hit.y*vec2(.53,.78);
    float mineral=vnoise(uv*9.)*.65+vnoise(uv*64.)*.35;
    stone=mix(vec3(.08,.085,.075),vec3(.44,.39,.31),mineral*.84);
    stone*=.65+.35*smoothstep(.0,.24,bottom-depth);
    baseN=normalize(rockN+.15*vec3(mineral-.5,0.,vnoise(uv*31.)-.5));
  }
  vec3 caustic=texture(uCaus,(bed-uCausShift)/uL,1.).rgb;
  float dawn=1.-smoothstep(.08,.45,uSun.y);
  vec3 illuminant=mix(DAYLIGHT,vec3(6.8,3.4,1.6),dawn);
  illuminant=mix(illuminant,vec3(.18,.29,.51),uMoon);
  vec3 sun=illuminant*uPower*max(.04,uSun.y)*(1.-.78*uRain);
  vec3 lightDir=-refract(-uSun,vec3(0.,1.,0.),1./IOR);
  float incidence=max(0.,dot(baseN,lightDir))/lightDir.y;
  vec3 lit=stone*(.18*(1.-uNight)+sun*incidence*max(vec3(0.),mix(vec3(1.),caustic,uCaustic))/PI);
  vec3 extinction=(SIG_A+SIG_S)*uDensity*mix(vec3(1.),vec3(2.,.82,.54),uTint);
  vec3 haze=mix(vec3(.009,.145,.17),vec3(.006,.19,.32),uTint)*uScatter*(.06+uPower)*(1.-.92*uNight);
  // Light travels through the water twice; only the camera leg adds veiling light.
  vec3 transmit=exp(-extinction*path);
  vec3 irradiance=lit*exp(-extinction*depth/lightDir.y);
  float forward=pow(max(0.,dot(ray,-lightDir)),4.);
  vec3 color=irradiance*transmit+haze*(1.-transmit)*(.92+.48*forward);
  float f=fresnel(dot(-d,n),IOR);
  float horizon=smoothstep(-.032,0.,d.y);
  vec3 env=sky(normalize(mix(reflected,d,horizon)+vec3(0.,.0001,0.)));
  // Mips retain E[slope²]. Broaden glints on unresolved ripples while
  // conserving their integrated brightness instead of aliasing to pinpoints.
  float variance=max(0.,swell.w-dot(swell.yz,swell.yz))
                +weight*weight*max(0.,detail.w-dot(detail.yz,detail.yz));
  float width=.0014+6.*variance;
  float sparkle=exp(-max(0.,1.-dot(reflected,uSun))/width)*(.00105/width);
  if(!dive){
    color=mix(color,env,min(1.,f*uMirror))+sparkle*sun*5.*uSpark;
    color=mix(color,env,horizon);
    color=weatherColor(color,d,h/down,horizon);
  }else color=mix(color,mix(haze,env,.65),smoothstep(.62,.69,d.y));
  o=vec4(color,1.);
}
