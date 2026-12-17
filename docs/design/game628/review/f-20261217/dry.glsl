  // Local wax deposits, short torn ends, broken paper skips.
  vec2 uv=p;
  if(fRecipe==3.) uv=fLongY>.5?p.yx:p;
  float kind=fRecipe;
  vec2 axis=kind==3.?vec2(.999,.035):kind==1.?vec2(.72,.69):kind==2.?vec2(.99,.10):kind==4.?vec2(.91,.41):kind==5.?vec2(.78,-.62):vec2(.73,.68);
  if(kind==4.){
    float angle=fHash(floor(p*vec2(2.1,3.2)))*2.6;
    axis=vec2(cos(angle),sin(angle));
  }
  vec2 brush=mat2(axis.x,-axis.y,axis.y,axis.x)*uv;
  if(kind==4.)brush+=vec2(.12,.04)*fNoise(uv*3.);
  if(kind==1.)brush=mat2(.76,-.65,.65,.76)*uv+vec2(.08,.055)*fNoise(uv*2.);
  vec2 pigmentUV=brush*vec2(7.,52.);
  pigmentUV.y+=1.3*fNoise(brush*5.);
  float sweep=fNoise(pigmentUV);
  float grain=fNoise(uv*90.);
  float pressure=fNoise(uv*3.6);
  float skip=smoothstep(.52,.86,sweep+.4*(grain-.5)+.17*(pressure-.5));
  float dent=smoothstep(.51,.89,1.-sweep+.24*(grain-.5));
  float strength=kind==7.?.08:kind==10.?.23:kind==8.?.61:kind==1.?.38+.63*smoothstep(.22,.73,pressure):kind==2.?.52:kind==4.?.65:kind==3.?.48:kind==5.?.65:kind==9.?.82:1.;
  float detail=(1.-smoothstep(.014,.045,pitch))*strength;
  vec3 pigment=diffuseColor.rgb;
  pigment=mix(vec3(fLuma(pigment)),pigment,1.18);
  pigment=max(pigment,vec3(.004));
  pigment*=1.-dent*.32*detail;
  vec3 cream=mix(vec3(1.,.92,.78),tint,.47*sat);
  diffuseColor.rgb=mix(pigment,cream,detail*skip*(.06+.50*value));
