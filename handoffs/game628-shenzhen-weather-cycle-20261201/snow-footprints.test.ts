import { expect, it } from 'vitest';
import { World } from '../../src/engine/core/world.js';
import type { Decal3D, Transform, Transform3D } from '../../src/engine/protocol/components.js';
import { SnowFootprints } from './snow-footprints.js';

it('stamps alternating prints only on snow and bounds their lifetime and count', () => {
  const world = new World();
  world.createEntity('player');
  world.addComponent('player',{type:'Transform',x:0,y:0,rotation:0,scaleX:1,scaleY:1} as Transform);
  const player = world.getComponent<Transform>('player','Transform')!;
  const tracks = new SnowFootprints(world,[{minX:-1,maxX:30,minZ:-.5,maxZ:.5,y:.029}]);
  tracks.select('weather.snow');
  tracks.update(0);
  tracks.update(10);
  expect([...world.query('Decal3D')]).toHaveLength(0);
  player.x = .8;
  tracks.update(20);
  const first = [...world.query('Decal3D')].map(([id]) => ({
    pose:world.getComponent<Transform3D>(id,'Transform3D')!,
    tex:world.getComponent<Decal3D>(id,'Decal3D')!.tex,
  }));
  expect(first.map(x => x.tex)).toEqual(['snow-print-left','snow-print-right']);
  expect(first.map(x => Math.sign(x.pose.z))).toEqual([-1,1]);
  player.y = 2;
  tracks.update(30);
  player.x = 1.6;
  tracks.update(40);
  expect([...world.query('Decal3D')]).toHaveLength(2);
  tracks.update(52_030);
  expect([...world.query('Decal3D')]).toHaveLength(0);
  player.y = 0;
  tracks.update(52_040);
  for (let i=0;i<32;i++) {
    player.x += .4;
    tracks.update(52_050+i);
  }
  expect([...world.query('Decal3D')]).toHaveLength(28);
  tracks.select('weather.clear');
  expect([...world.query('Decal3D')]).toHaveLength(0);
});
