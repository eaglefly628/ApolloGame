import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import run from '../game628-player-run-20261126/vite.config.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const replace = (source, anchor, replacement) => {
  if (source.split(anchor).length !== 2) throw new Error('Bicycle candidate anchor changed: ' + anchor);
  return source.replace(anchor, replacement);
};
const imports = (name, from) => 'import { ' + name + ' } from ' + JSON.stringify(file(from)) + ';\n';
const bicycleHook = {
  name: 'game628-bike-demo',
  enforce: 'pre',
  transform(source, id) {
    if (id.endsWith('/game628-pedestrian-life-20261121/host.ts')) {
      source = replace(source, 'keys:KeyboardInputSource;', 'keys:KeyboardInputSource;bike?:ReturnType<typeof bindBicycle>;stream?:Awaited<ReturnType<typeof bindStorefronts>>;');
      source = replace(source, 'const commands=input.commandsForTick(tick);', 'let commands=input.commandsForTick(tick);');
      source = replace(source, 'if(v?.enabled){', 'if(v?.enabled){\n      if (v.bike) commands = v.bike.commands(commands);');
      source = replace(source, '      v.sprint?.update(', '      if (!v.bike?.mounted) v.sprint?.update(');
      source = replace(source, 'renderer,keys,sprint:', 'renderer,keys,bike:bindBicycle(engine.world),sprint:');
      source = replace(source, 'v.off();v.keys.dispose();', 'v.off();v.stream?.dispose();v.keys.dispose();');
      source = replace(source, '  try{\n   if(config.environment)', `  try{
   if(v.bike) {
    v.stream=await bindStorefronts(engine.world,assets);
    await v.stream.prepare(engine.world.getComponent<Transform>('player','Transform')!.x);
   }
   if(config.environment)`);
      source = replace(source, 'performance.now()+8000;', 'performance.now()+30000;');
      source = replace(source, 'e.Visibility?.visible!==false).length,deadline=', 'e.Visibility?.visible!==false).length + (v.stream?.snapshot().sections.reduce((sum,s)=>sum+s.active,0) ?? 0),deadline=');
      source = replace(source, 'v.characters?.update(performance.now());', `v.characters?.update(performance.now());
      v.bike?.afterTick();
      v.stream?.update(v.engine.world.getComponent<Transform>('player','Transform')!.x);
      if (v.bike?.mounted) Object.assign(v.engine.world.getComponent('player', 'AnimState3D')!, {clip:'idle',speed:1,loop:true});`);
      source = replace(source, 'snapshot:()=>active.engine.world.snapshot(),', 'snapshot:()=>active.engine.world.snapshot(),bicycle:()=>active.bike?.snapshot(),stream:()=>active.stream?.snapshot(),roadFrame:()=>roadFrame(active.engine.world),');
      return imports('bindBicycle', 'bicycle.ts') + imports('bindStorefronts', '../game628-bicycle-road-20261126/stream.ts') + imports('roadFrame', 'road-view.mjs') + source;
    }
    if (id.endsWith('/src/renderer/three/models.ts')) {
      source = replace(source, "      if (transitionPlayer) this.playerTransition?.restore();",
        "      if (transitionPlayer) {\n        restoreRidePose(this.instances.get(entity));\n        this.playerTransition?.restore();\n      }");
      return imports('restoreRidePose', 'ride-pose.mjs') + source;
    }
    if (id.endsWith('/src/renderer/three-renderer.ts')) {
      source = replace(source, '          const pose = pivotPose(r.entityId, rawPose);', `          if (bicycleFor(world.root ?? world) && r.entityId === 'player') rawPose.y = streetHeight(rawPose.z);
          const pose = pivotPose(r.entityId, rawPose);`);
      source = replace(source, '    let followCenter: DampedCenter | null = null;', `    const bikeView = bicycleFor(world.root ?? world);
    const zoom = bikeView && bicycleCamera(world,bikeView.mounted,world.getComponent<{type:'Transform';y:number}>('player','Transform')?.y ?? 2.9);
    let followCenter: DampedCenter | null = null;`);
      source = replace(source, 'this.followDamp.update({ x: followPose.x, y: followPose.y, z: followPose.z }',
        'this.followDamp.update({ x: followPose.x, y: zoom ? zoom.y : followPose.y, z: zoom ? zoom.z : followPose.z }');
      source = replace(source, 'const renderSig = `${ph}|', 'const renderSig = `${zoom ? zoom.distance : 0}|${ph}|');
      source = replace(source, 'const dist = cam3d.distance ??', 'const dist = (zoom ? zoom.distance : cam3d.distance) ??');
      source = replace(source, '    if (post) this.post.render(this.scene, cam, post, flashAmt);', `    drawBicycle(world, id => this.models.inspectionModel(id).model, this.models.inspectionModel('player').model);
    measureRoadView(world,cam,this.models.inspectionModel(bikeView?.profile.id ?? 'shop-bicycle').model,zoom);
    if (post) this.post.render(this.scene, cam, post, flashAmt);`);
      return imports('drawBicycle', 'ride-pose.mjs') + imports('bicycleFor', 'bicycle.ts') +
        imports('bicycleCamera, measureRoadView, streetHeight', 'road-view.mjs') + source;
    }
  },
};
export default defineConfig(context => mergeConfig(run(context), {
  plugins: [bicycleHook],
  build: {outDir: file('build'), emptyOutDir: true},
}));
