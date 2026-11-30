// Independent preview only. The park scene imports session.ts and owns returning to its stall.
import { mountFishingSession, type FishingSession } from './session.js';
import { apolloBrocade, mountUI, type LayoutNode } from '../../src/ui/components/index.js';
import themeData from './ui/theme.json';

const root = document.getElementById('root')!;
const theme = { ...apolloBrocade, ...themeData };
let session: FishingSession | undefined;
let status: ReturnType<typeof mountUI> | undefined;
function showStatus(title: string, message: string) {
  const layout: LayoutNode = {
    id: 'fishing-load-state', type: 'Screen', props: { center: true, bg: 'sunken' }, layout: { padding: 24 }, children: [
      { id: 'fishing-load-title', type: 'Label', props: { text: title, size: 'xl', color: 'text' } },
      { id: 'fishing-load-message', type: 'Label', props: { text: message, color: 'text' } },
    ],
  };
  status?.(); status = mountUI(root, layout, {}, theme);
}
async function main() {
  const response = await fetch('/prototype.json');
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw Error('池塘场景配置尚未接入。需要场景线提供指定池塘的来源、资产与落点。');
  }
  const presentation = await response.json();
  session = await mountFishingSession({ container: root, presentation, sessionId: 'independent-pond-preview', onExit(receipt) {
    session?.dispose();
    console.info('[fishing:exit]', { sessionId: receipt.sessionId, sequence: receipt.sequence, view: receipt.view });
    showStatus('已退出钓鱼', '当前是独立接口预览；游戏内由公园场景接回钓鱼摊。');
  } });
  session.enter();
}
window.addEventListener('pagehide', () => { session?.dispose(); status?.(); }, { once: true });
void main().catch(error => { console.error('[fishing:load-reject]', String(error)); showStatus('钓鱼原型 · 场景待接入', String(error)); });
