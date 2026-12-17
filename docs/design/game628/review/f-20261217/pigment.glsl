  vec2 p=fUV+fOrigin;
  vec3 c=diffuseColor.rgb;
  vec3 paperRGB=sqrt(max(c,vec3(0.)));
  float hi=max(max(paperRGB.r,paperRGB.g),paperRGB.b);
  float lo=min(min(paperRGB.r,paperRGB.g),paperRGB.b);
  float sat=(hi-lo)/max(.03,hi);
  float warm=smoothstep(-.16,.19,paperRGB.r-paperRGB.b);
  float green=smoothstep(.0,.22,paperRGB.g-max(paperRGB.r,paperRGB.b));
  float value=fLuma(paperRGB);
  vec3 tint=mix(mix(vec3(.72,.83,1.),vec3(1.,.82,.54),warm),vec3(.86,1.,.56),green);
  vec3 chalk=mix(tint,c,.16+.48*sat);
  float gain=(.65+.55*sat)*(1.-.4*smoothstep(.74,.98,value));
  float pitch=max(length(dFdx(p)),length(dFdy(p)));
  float nearMark=1.-smoothstep(.009,.036,pitch);
  float tooth=(fNoise(p*71.)-.5)*nearMark;
  float stroke=0.;
  float amount=1.;
  if(fRecipe==1.){
    // Plaster: mostly unbroken wash, small dry islands.
    float edge=smoothstep(.44,.86,fNoise(p*2.6));
    stroke=edge*(fNoise(p*vec2(14.,11.))-.5+tooth*.67);
    amount=.49;
  }else if(fRecipe==2.){
    // Clay: offset courses, drag follows each brick.
    vec2 r=p*vec2(2.3,5.8);r.x+=.5*mod(floor(r.y),2.);
    stroke=.4*(fHash(floor(r))-.5)+.73*(fNoise(p*vec2(4.,31.))-.5)+.36*tooth;
  }else if(fRecipe==3.){
    vec2 g=fLongY>.5?p.yx:p;
    g.y+=.025*fNoise(g*vec2(3.,6.));
    stroke=(fNoise(g*vec2(2.6,34.))-.5)* .63+.23*tooth;
  }else if(fRecipe==4.){
    // Short broken strokes change axis in patches, preserve baked joints.
    vec2 tile=floor(p*vec2(2.1,3.2));
    float k=fHash(tile);
    vec2 q=mat2(cos(k*2.6),-sin(k*2.6),sin(k*2.6),cos(k*2.6))*p;
    float gap=smoothstep(.2,.59,fNoise(p*4.1));
    stroke=(fNoise(q*vec2(8.,26.))-.5)*gap+.24*(k-.5)+.27*tooth;
    amount=.77;
  }else if(fRecipe==5.){
    stroke=(fNoise(p*vec2(11.,29.))-.5)*.82+(fNoise(p*vec2(46.,7.))-.5)*.45+.38*tooth;
    amount=.92;
  }else if(fRecipe==6.){
    stroke=fNoise(p*vec2(13.,4.))-.5+tooth*.6;
    amount=.83;
  }else if(fRecipe==7.){
    stroke=.55*tooth+.2*(fNoise(p*9.)-.5);
    amount=.27;
  }else if(fRecipe==8.){
    stroke=tooth+.38*(fNoise(p*27.)-.5);
    amount=.57;
  }else{
    stroke=.45*tooth+.73*(fNoise(p*14.)-.5);
    amount=.68;
  }
  float weight=gain*amount*(1.-smoothstep(.024,.085,pitch));
  vec3 under=c*fWaxHue*(1.+weight*.46*min(0.,stroke));
  diffuseColor.rgb=mix(under,clamp(chalk+c*.26,0.,1.),weight*smoothstep(.015,.50,stroke)*(.11+.26*value));
