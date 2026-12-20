vec3 aboveView(vec3 col, vec3 eye, vec3 rd, vec3 wd, vec3 P, float dist,
               vec2 slope, float nl, bool nearby, vec3 SUN, vec3 skyIrr){
  if(nearby){
    vec2 uv=(P.xz-uRipCenter)/uRipSize+.5;
    float foam=textureLod(uField,uv,0.).a;
    vec2 drift=P.xz+.03*slope+.015*vec2(sin(uTime),cos(uTime));
    float flecks=vnoise(drift*82.)*.6+vnoise(drift*24.)*.4;
    float cover=smoothstep(.22,.72,foam*(.35+flecks));
    col=mix(col,vec3(.83,.92,.89)*(skyIrr+SUN*nl)/PI,cover*.88);
  }
  if(uShore>0.){
    float foam=washFoam(P.xz,P.y+floorDepth(P.xz));
    col=mix(col,vec3(.83,.93,.92)*(skyIrr+SUN*nl)/PI,foam*.93);
  }
  if(uLeaves>0.0 && dist<7.0) col=floatLeaves(col,P.xz,slope,dist,SUN,skyIrr);

  if(uBoulders>0.0 && rd.y<0.){
    vec3 airN;float airDistance=dist;
    if(traceStones(eye,rd,airDistance,airN)>=0){
      col=exposedStone(eye+rd*airDistance,airN,-rd,SUN);
      dist=airDistance;
    }
  }
  // distant haze over the water
  float haze = 1.0 - exp(-dist*0.004);
  float muh = max(dot(normalize(vec3(wd.x,0.0,wd.z)), uSun), 0.0);
  vec3 hazeC = vec3(0.60, 0.71, 0.82) + vec3(1.0,0.86,0.66)*(0.22*pow(muh,6.0)+0.3*pow(muh,64.0));
  hazeC=mix(hazeC,vec3(0.027,0.053,0.115),uNight);
  col = mix(col, hazeC*0.95, haze*0.8);

  // sky above horizon
  vec3 skyc = sky(rd);
  float mu = dot(rd, uSun);
  skyc += (1.0-uMoon)*SUN*18.0*smoothstep(0.99996, 0.999985, mu);
  float hz = smoothstep(-0.0005, 0.0015, rd.y);
  col = mix(col, skyc, hz);

  // From a low lens the tops of the outcrop can occlude the sky too.
  if(uBoulders>0. && eye.y<.4 && rd.y>=0.){
    float limit=32.;vec3 airN;
    if(traceStones(eye,rd,limit,airN)>=0){
      col=exposedStone(eye+rd*limit,airN,-rd,SUN);
      dist=limit;hz=0.;
    }
  }
  if(uShore>0.){
    float landT=landHit(eye,rd,rd.y>=0.?100.:min(100.,dist),44);
    if(landT>0.){
      col=landColor(eye+rd*landT,rd,landT,SUN);
      dist=landT;hz=0.;
    }
    col=vegetationView(eye,rd,rd.y>=0.&&landT<0.?100.:dist,col,SUN);
  }
  if(uRain+uFog+uFlash>0.0) col=weatherColor(col,rd,dist,hz);
  return col;
}
