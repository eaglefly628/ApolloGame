const layout = {width:1024, height:512, stripTop:232, stripHeight:48};
const image = new Image();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const start = performance.now();
let decoded = false;
image.src = new URL('./cloud-belt.png', import.meta.url).href;
image.decode().then(() => {
  decoded = image.naturalWidth===layout.width && image.naturalHeight===layout.stripHeight;
}).catch(error => console.warn('[cloud-art:load-reject]', String(error)));

// The R3 sunny preset uses this warm tint. Other weather profiles supply
// a cloud tint for the native sky to render their own cover.
const sunnyCloudTint = 0xfffaf1;

export function cloudArtReady(sky) {
  return decoded && sky?.cloudTint === sunnyCloudTint;
}

export function bakeCloudSky(canvas, sky) {
  canvas.width=layout.width;
  canvas.height=layout.height;
  const ctx=canvas.getContext('2d');
  const hex=value=>'#'+(value&0xffffff).toString(16).padStart(6,'0');
  const gradient=ctx.createLinearGradient(0,0,0,layout.height);
  gradient.addColorStop(0,hex(sky.top));
  gradient.addColorStop(1,hex(sky.bottom));
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,layout.width,layout.height);
  ctx.drawImage(image,0,layout.stripTop);
}

export function cloudYaw() {
  return reducedMotion.matches ? 0 : Math.sin((performance.now()-start)*Math.PI/36000)*.017;
}
