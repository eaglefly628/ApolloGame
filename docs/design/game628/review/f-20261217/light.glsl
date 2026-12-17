  if(fRecipe!=0.){
    float sun=smoothstep(.025,.46,fLight/max(.04,fLight+fIndirect));
    float coverage=smoothstep(.018,.20,fSurface);
    vec3 violet=outgoingLight*vec3(.91,.79,1.25)+vec3(.044,.018,.090)*coverage;
    vec3 honey=outgoingLight*vec3(1.28,1.10,.92)+vec3(.056,.017,.009)*coverage;
    outgoingLight=mix(violet,honey,sun);
    float rim=(1.-smoothstep(.11,.46,fFacing))*coverage;
    outgoingLight=mix(outgoingLight,vec3(.091,.036,.086),rim*.45);
  }
