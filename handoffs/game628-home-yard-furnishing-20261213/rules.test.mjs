import {test} from 'vitest';

test('home furniture validates placement, preserves the cup and rejects stale edits', async () => {
  await import('./check-rules.mjs');
});
