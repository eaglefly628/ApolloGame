import type { AssetManager } from '../../src/assets/index.js';
import type { IWorld } from '../../src/engine/core/types.js';

type Section = { id: string; minX: number; maxX: number; url: string };
type Shop = { id: string; asset: string; x: number };
type Index = { chunks: Section[]; assets: Record<string, string> };
type Entry = { shops?: Shop[]; entities: string[]; pending?: Promise<void>; retryAt?: number };

const preloadDistance = 32;
const showDistance = 25;
const releaseDistance = 34;

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json() as Promise<T>;
}

export async function bindStorefronts(world: IWorld, assets: AssetManager) {
  const index = await readJson<Index>('/stream-index.json');
  return new StorefrontStream(world, assets, index);
}

class StorefrontStream {
  private entries = new Map<string, Entry>();
  private trace: { section: string; event: string; x: number }[] = [];
  private disposed = false;
  private x = 0;

  constructor(private world: IWorld, private assets: AssetManager, private index: Index) {}

  private log(section: string, event: string) {
    this.trace.push({ section, event, x:this.x });
    if (this.trace.length > 120) this.trace.shift();
  }

  private prefetch(chunk: Section, entry: Entry) {
    this.log(chunk.id, 'prefetch');
    entry.pending = readJson<{id: string; stores: Shop[]}>(chunk.url).then(async block => {
      if (block.id !== chunk.id) throw new Error('Unexpected storefront section ' + block.id);
      if (this.disposed) return;
      await Promise.all(block.stores.map(async shop => {
        const src = this.index.assets[shop.asset];
        if (!src) throw new Error('Unknown storefront ' + shop.asset);
        const key = 'road-store-' + shop.asset;
        if (!this.assets.has(key)) this.assets.register({key, src, kind:'model'});
        await this.assets.load(key);
      }));
      if (this.disposed) return;
      entry.shops = block.stores;
      this.log(chunk.id, 'ready');
    }).catch(error => {
      if (this.disposed) return;
      console.warn('[street:stream-retry]', chunk.id, error);
      entry.retryAt = performance.now() + 1000;
      this.log(chunk.id, 'retry');
    }).finally(() => { entry.pending = undefined; });
  }

  update(x: number) {
    this.x = x;
    for (const chunk of this.index.chunks) {
      const distance = Math.max(0, chunk.minX-x, x-chunk.maxX);
      let entry = this.entries.get(chunk.id);
      if (!entry && distance <= preloadDistance) {
        entry = {entities:[]};
        this.entries.set(chunk.id, entry);
      }
      if (!entry) continue;
      if (!entry.shops && !entry.pending && distance <= preloadDistance &&
          performance.now() >= (entry.retryAt ?? 0)) this.prefetch(chunk, entry);
      if (distance <= showDistance && entry.shops && entry.entities.length === 0) {
        for (const shop of entry.shops) {
          const id = chunk.id + '-' + shop.id;
          this.world.createEntity(id);
          this.world.addComponent(id, {type:'Transform3D', x:shop.x, y:0, z:0});
          this.world.addComponent(id, {type:'Model3D', modelKey:'road-store-' + shop.asset, scale:1});
          entry.entities.push(id);
        }
        this.log(chunk.id, 'activate');
      } else if (distance > releaseDistance && entry.entities.length) {
        for (const entity of entry.entities) this.world.destroyEntity(entity);
        entry.entities = [];
        this.log(chunk.id, 'retire');
      }
    }
  }

  async prepare(x: number) {
    this.update(x);
    const nearby = this.index.chunks.filter(chunk => Math.max(0,chunk.minX-x,x-chunk.maxX) <= showDistance);
    await Promise.all(nearby.map(chunk => this.entries.get(chunk.id)?.pending));
    this.update(x);
    if (nearby.some(chunk => !this.entries.get(chunk.id)?.shops)) throw new Error('Initial storefronts unavailable');
  }

  snapshot() { return {events:[...this.trace], sections:Array.from(this.entries, ([id, e]) => ({
    id, ready:Boolean(e.shops), active:e.entities.length,
  }))}; }

  dispose() { this.disposed = true; }
}
