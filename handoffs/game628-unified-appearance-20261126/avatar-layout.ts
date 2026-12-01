import {resolveBindings, type ButtonProps, type LayoutNode} from '@ui/components/index.js';
import {sceneLayout} from './transition-layout.js';
import cream from './ui-art/button-cream.svg?url';
import brick from './ui-art/button-brick.svg?url';
import olive from './ui-art/button-olive.svg?url';
import frame from './ui-art/workshop-frame.svg?url';

const group=(id:string, children:LayoutNode[]):LayoutNode=>({id,type:'Panel',props:{bare:true},children});
const label=(id:string,text:string,size:number,bold=false):LayoutNode=>({id,type:'Label',props:{text,size,bold}});
const button=(id:string,text:string,action:string, options:Partial<ButtonProps>={}):LayoutNode=>({
  id,type:'Button',props:{label:text,action,...options}, layout:{minHeight:44},
});

function own(node:LayoutNode,nodeId:string):LayoutNode|undefined {
  if(node.id===nodeId) return node;
  for(const child of node.children??[]){
    const found=own(child,nodeId);
    if(found) return found;
  }
}

function stylize(node:LayoutNode,selected:boolean):void {
  if(node.type==='Button'){
    const props=node.props as ButtonProps;
    const on=selected||props.label.startsWith('✓ ');
    props.label=props.label.replace(/^✓\s*/, '');
    if(props.action==='looks.tab.body') props.label='体型';
    props.skin=on?olive:cream;
    props.skinSlice=10;
    if(on) props.kind='primary';
    node.layout={...node.layout,minHeight:44};
  }
  for(const child of node.children??[]) stylize(child,selected||node.id.endsWith('-selected'));
}

export function avatarLayout(source:LayoutNode,flags:ReadonlyMap<string,boolean>,full:boolean,embedded:boolean):LayoutNode {
  const rendered=resolveBindings(structuredClone(source),{flag:id=>flags.get(id)});
  const controls=own(rendered,'avatar-controls');
  const options=controls?.children?.filter(node=>node.id.startsWith('appearance-')&&node.id!=='appearance-tabs')??[];
  const body=options.find(node=>node.id==='appearance-body');
  const starter=own(rendered,'row-starter');
  if(body&&starter) body.children=[starter,...body.children??[]];
  for(const node of options) stylize(node,false);
  const tabs=own(rendered,'appearance-tabs');
  if(tabs) stylize(tabs,false);
  const reset=own(source,'avatar-reset');
  const loading=flags.get('avatar.model.loading');
  const failed=flags.get('avatar.model.failed');
  const ready=!loading&&!failed&&(flags.get('avatar.status.draft')===true||flags.get('avatar.status.applied')===true);
  return sceneLayout({id:'avatar-workbench',type:'Screen',props:{fill:true},children:[
    group('workbench-heading',[
      group('workbench-titles',[label('workbench-place','小生活 · 梧桐街',12),label('workbench-name','角色编辑',30,true)]),
      group('workbench-utilities',[
        button('avatar-framing',full?'看近景':'看全身','avatar-ui.framing',{skin:cream,skinSlice:10}),
      ]),
    ]),
    {id:'scene-stage',type:'Panel',props:{bare:true,skin:frame,skinSlice:20}},
    {id:'workbench-controls',type:'Panel',props:{bg:'raised'},children:[
      ...(tabs ? [tabs]:[]),
      {id:'workbench-options',type:'Panel',props:{bare:true,scroll:true},children:options},
      group('workbench-footer',[
        label('workbench-status',failed?'角色加载失败，可以切换体型重试。':ready?'草稿 · 确认后保存，返回将放弃修改。':'正在准备角色预览…',12),
        group('workbench-buttons',[
          button('workbench-back','返回标题','avatar-ui.back',{skin:cream,skinSlice:10}),
          ...(reset?[button('workbench-reset','重置',(reset.props as ButtonProps).action!,{disabled:!ready,skin:cream,skinSlice:10})]:[]),
          button('workbench-confirm',embedded?'确认角色':'保存角色',embedded?'avatar-ui.confirm':'avatar.apply',
            {disabled:!ready,kind:'primary',skin:brick,skinSlice:10}),
        ]),
      ]),
    ]},
  ]});
}
