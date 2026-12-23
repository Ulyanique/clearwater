float stoneDepth(vec2 world,float depth){
  if(any(lessThan(world,SHOAL_MIN.xz))||any(greaterThan(world,SHOAL_MAX.xz)))return depth;
  for(int i=0;i<STONES;i++){
    Stone rock=stoneAt(i);
    vec2 q=(world-rock.center.xz)/rock.radius.xz;
    float h2=1.-dot(q,q);
    if(h2<=0.)continue;
    vec3 a,b,c,d;stonePlanes(i,a,b,c,d);
    vec4 cuts=(limits-vec4(dot(a.xz,q),dot(b.xz,q),dot(c.xz,q),dot(d.xz,q)))/vec4(a.y,b.y,c.y,d.y);
    float h=sqrt(h2);
    float top=min(h,min(min(cuts.x,cuts.y),min(cuts.z,cuts.w)));
    if(top>-h)depth=min(depth,-(rock.center.y+rock.radius.y*top));
  }
  return depth;
}
