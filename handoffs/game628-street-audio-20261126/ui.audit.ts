import {apolloOnyx, mountUI, validateLayoutNode, type LayoutNode} from '../../src/ui/components/index.js';
import {conversationPanel, type Conversation} from './street-conversation.js';
import scripts from './street-dialogue.json';

const script = scripts['shopkeeper-1'].script;
const frame: Conversation = {
  key: 'bakery.pick', target: 'shopkeeper-1', receiver: script.fsmId, candidate: '面包房店主',
  voice: 'baker.pick', music: 'shop-bakery', node: 'pick',
  line: {kind: 'choice', speaker: script.nodes.pick.speaker, prompt: script.nodes.pick.prompt, options: script.nodes.pick.options},
};
const tree: LayoutNode = {
  id: 'street-ui-audit', type: 'Screen', props: {},
  layout: {direction: 'column', gap: 8},
  children: [conversationPanel(frame)],
};
const issues = validateLayoutNode(tree);
if (issues.length) throw Error(JSON.stringify(issues));
mountUI(document.getElementById('root')!, tree, {}, apolloOnyx);
