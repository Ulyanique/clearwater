// Compatibility path: no terrain traversal, foliage, or nested ray searches.
uniform float uCaustic,uPower,uNight;
void main(){
  vec2 p=vUv*2.-1.;
  vec3 d=normalize(uF+uTanF*(p.x*uAspect*uR+p.y*uU));
  vec3 sky=mix(vec3(.68,.83,.94),vec3(.09,.31,.64),max(d.y,0.));
  float h=max(.03,uCam.y);
  vec2 x=uCam.xz+d.xz*h/max(.008,-d.y);
  vec2 local=(x-uRipCenter)/uRipSize;
  vec2 slope=texture(uSurf,x/uL).yz+texture(uRip,local+.5).yz*(1.-smoothstep(.42,.5,max(abs(local.x),abs(local.y))));
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 r=refract(d,n,1./IOR);
  vec2 bed=x+r.xz*uDepth/max(.25,-r.y);
  float path=uDepth/max(.25,-r.y)+length(x-uCam.xz)*.1;
  if(uCam.y<0.){
    path=max(.05,uDepth+uCam.y)/max(.02,-d.y);
    bed=uCam.xz+d.xz*path;
    sky=vec3(.06,.42,.46);
  }
  vec3 light=texture(uCaus,(bed-uCausShift)/uL,1.).rgb;
  vec3 sand=texture(uPeb,bed/2.3).rgb*max(vec3(.1),mix(vec3(1.),light,uCaustic));
  vec3 water=mix(vec3(.018,.16,.19),sand,exp(-SIG_A*uDensity*path));
  float f=.02+.98*pow(1.-clamp(dot(-d,n),0.,1.),5.);
  float glint=pow(max(0.,dot(reflect(d,n),uSun)),350.);
  if(uCam.y>=0.)water=mix(water,sky,f)+glint*DAYLIGHT;
  vec3 color=mix(water,sky,smoothstep(-.035,0.,d.y));
  o=vec4(color*(.04+uPower*max(.12,uSun.y)) * mix(vec3(1.),vec3(.3,.45,.8),uNight),1.);
}
