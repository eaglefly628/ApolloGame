import {writeFileSync} from 'node:fs';
import {buildFishingLifecycleManifest} from './build-lifecycle.js';
writeFileSync(new URL('./fishing-session.json',import.meta.url),JSON.stringify(buildFishingLifecycleManifest(),null,2)+'\n');
