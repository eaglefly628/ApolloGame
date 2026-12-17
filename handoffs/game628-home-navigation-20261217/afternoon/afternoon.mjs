// Project sunlight once into the daytime receiver textures, before dusk mixing.
export function bakeAfternoon(renderer, surfaces) {
  const receivers = surfaces.filter(s => ['r4-home-floor','r4-left-wall'].includes(s.entity));
  const textures = receivers.map(s => renderer.pbrMapTexture(s.dayKey, true));
  if (textures.some(t => !t?.image?.width)) return false;
  textures.forEach((texture, i) => {
    const image = texture.image;
    const floor = receivers[i].entity === 'r4-home-floor';
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    ctx.scale(canvas.width/1000, canvas.height/1000);
    const glow = ctx.createRadialGradient(505,455,65,505,455,595);
    glow.addColorStop(0,'rgba(255,166,51,.10)');
    glow.addColorStop(1,'rgba(83,29,12,.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,1000,1000);
    const layer = document.createElement('canvas');
    layer.width = canvas.width;
    layer.height = canvas.height;
    const beam = layer.getContext('2d');
    beam.scale(canvas.width/1000, canvas.height/1000);
    if (floor) beam.transform(1,0,.46,1,409,247);
    else beam.transform(.78,-.46,-.24,1.22,476,237);
    const panes = new Path2D();
    for (let row=0; row<3; row++) {
      for (let col=0; col<4; col++) {
        panes.rect(col*69, row*97, 58,83);
      }
    }
    beam.globalCompositeOperation='screen';
    beam.filter='blur(12px)';
    beam.fillStyle='rgba(255,154,38,.45)';
    beam.fill(panes);
    beam.filter='blur(2px)';
    const light = beam.createRadialGradient(137,145,40,137,145,192);
    light.addColorStop(0,'rgba(255,166,51,.75)');
    light.addColorStop(.7,'rgba(255,149,38,.62)');
    light.addColorStop(1,'rgba(255,145,40,0)');
    beam.fillStyle=light;
    beam.fill(panes);
    // Break up the edge of the projection with a fixed canopy silhouette.
    let seed = 42;
    function random() {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    beam.globalCompositeOperation = 'destination-out';
    beam.fillStyle = 'rgba(0,0,0,.82)';
    beam.filter = 'blur(1.5px)';
    const clusters = floor ? [[245,50],[220,247],[90,277],[18,16]]
                           : [[215,23],[157,230],[34,192],[96,13]];
    for (const [x,y] of clusters) {
      beam.beginPath();
      for (let i=0; i<38; i++) {
        const angle = random()*Math.PI*2;
        const radius = random()*72;
        const u = x+Math.sin(angle)*radius;
        const v = y+Math.cos(angle)*radius;
        beam.moveTo(u,v);
        beam.ellipse(u,v,6+random()*13,4+random()*4,random()*2,0,Math.PI*2);
      }
      beam.fill('nonzero');
    }
    ctx.globalCompositeOperation='screen';
    ctx.drawImage(layer,0,0,1000,1000);
    texture.image=canvas;
    texture.needsUpdate=true;
  });
  return true;
}
