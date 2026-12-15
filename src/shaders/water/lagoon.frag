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
  vec2 slope=texture(uSurf,x/uL).yz;
  mat2 rot=mat2(.8,-.6,.6,.8);
  slope+=uDetail*.23*transpose(rot)*texture(uSurf,rot*x/(uL*.38)).yz;
  slope+=texture(uRip,local+.5).yz*(1.-smoothstep(.42,.5,max(abs(local.x),abs(local.y))));
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 reflected=reflect(d,n), r=refract(d,n,1./IOR);
  float depth=max(.12,floorDepth(x)*uShelf+wave);
  float path=depth/max(.25,-r.y);
  vec2 bed=x+r.xz*path;
  bool dive=uCam.y<0.;
  if(dive){path=max(.05,floorDepth(uCam.xz)*uShelf+uCam.y)/down;bed=uCam.xz+d.xz*path;}
  float relief;
  vec3 stone=bedColor(bed*uGrain,relief);
  vec3 caustic=texture(uCaus,(bed-uCausShift)/uL,1.).rgb;
  vec3 sun=DAYLIGHT*uPower*max(.04,uSun.y)*(1.-.78*uRain);
  vec3 lit=stone*(.18*(1.-uNight)+sun*max(vec3(0.),mix(vec3(1.),caustic,uCaustic))/PI);
  vec3 extinction=(SIG_A+SIG_S)*uDensity*mix(vec3(1.),vec3(2.,.82,.54),uTint);
  vec3 haze=mix(vec3(.009,.145,.17),vec3(.006,.19,.32),uTint)*uScatter*(.06+uPower);
  vec3 color=mix(haze,lit,exp(-extinction*(path+depth*.65)));
  float f=.02+.98*pow(1.-clamp(dot(-d,n),0.,1.),5.);
  float horizon=smoothstep(-.032,0.,d.y);
  vec3 env=sky(normalize(mix(reflected,d,horizon)+vec3(0.,.0001,0.)));
  float sparkle=pow(clamp(dot(reflected,uSun),0.,1.),950.);
  if(!dive){
    color=mix(color,env,min(1.,f*uMirror))+sparkle*sun*5.*uSpark;
    color=mix(color,env,horizon);
    color=weatherColor(color,d,h/down,horizon);
  }else color=mix(color,mix(haze,env,.65),smoothstep(.62,.69,d.y));
  o=vec4(color,1.);
}
