import type {ButtonProps, LayoutNode, PanelProps} from '../../src/ui/components/types.js';
import paper from './ui-art/workshop-paper.svg?url';
import frame from './ui-art/workshop-frame.svg?url';
import brick from './ui-art/button-brick.svg?url';
import olive from './ui-art/button-olive.svg?url';
import cream from './ui-art/button-cream.svg?url';
import backdrop from './ui-art/workshop-backdrop.svg?url';
import leaf from './ui-art/leaf.svg?url';

export const faceSkins={paper,frame,brick,olive,cream,leaf,backdrop,buttonSlice:9,frameSlice:19};

export function dressFaceStudio(layout:LayoutNode):void {
  const header=layout.children?.find(node=>node.id==='header');
  const title=header?.children?.find(node=>node.id==='title');
  const footer=layout.children?.find(node=>node.id==='footer');
  if(header&&title){
    header.props={...(header.props as PanelProps),glass:false,skin:paper,skinSlice:14};
    title.props={...title.props,text:'捏脸小铺',font:'serif',bold:true};
    header.children=[
      {id:'face-leaf',type:'Image',props:{src:leaf,alt:''},layout:{width:25,height:25}},
      title,
    ];
  }
  if(footer){
    footer.props={...(footer.props as PanelProps),glass:false,skin:paper,skinSlice:14};
    for(const row of footer.children??[]){
      for(const button of row.children??[]){
        if(button.type!=='Button')continue;
        button.props={...(button.props as ButtonProps),skin:cream,skinSlice:faceSkins.buttonSlice};
        button.layout={...button.layout,press3d:true,fx:button.layout?.fx?.filter(effect=>effect.kind!=='sheen-hover')};
      }
    }
  }
}
