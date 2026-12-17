import type {LayoutNode} from '../../src/ui/components/index.js';
import type {Product, Purchase, ShopEconomy, Store} from './shop.js';
import croissant from './art/croissant.svg?url';
import toast from './art/toast.svg?url';
import paper from './ui-art/workshop-paper.svg?url';
import brick from './ui-art/button-brick.svg?url';
import olive from './ui-art/button-olive.svg?url';

const icons: Partial<Record<Product['art'],string>> = {croissant,toast,bun:toast};
const reason: Record<Extract<Purchase,{ok:false}>['reason'],string> = {
  invalid:'商品不可购买', stock:'暂时缺货', funds:'余额不足', capacity:'背包已满',
};

export function statusText(result:Purchase) {
  return result.ok?'':reason[result.reason];
}

export function ticket(store:Store,product:Product,economy:ShopEconomy,receipt:boolean,unit='枚零钱'):LayoutNode {
  const bag=economy.bag();
  const available=economy.availability(store,product.id,1);
  const status=receipt?`已购入 1 件${product.name}`:statusText(available);
  const counter=available.ok&&!receipt?'确认购买':'返回店内';
  return {id:'single-ticket',type:'Panel',props:{bg:'raised',skin:paper,skinSlice:14},
    layout:{direction:'column',padding:18,gap:11},children:[
      {id:'ticket-store',type:'Label',props:{text:store.name,size:'sm'}},
      {id:'ticket-item',type:'Panel',props:{bare:true},layout:{direction:'row',gap:12,align:'center'},children:[
        {id:'ticket-icon',type:'Image',props:{src:icons[product.art]!,alt:''},layout:{width:58,height:58}},
        {id:'ticket-label',type:'Panel',props:{bare:true},layout:{gap:4},children:[
          {id:'ticket-name',type:'Label',props:{text:product.name,size:'lg',bold:true}},
          {id:'ticket-price',type:'Label',props:{text:`${product.price} ${unit} · 库存 ${economy.stock(store,product)}`,size:'sm'}},
        ]},
      ]},
      {id:'ticket-note',type:'Label',props:{text:product.detail,size:'sm'}},
      {id:'ticket-wallet',type:'Label',props:{text:`零钱 ${economy.balance()}　背包 ${bag.used}/${bag.capacity}`,size:'sm'}},
      ...(status?[{id:'ticket-status',type:'Label' as const,props:{text:status,bold:true}}]:[]),
      {id:'ticket-actions',type:'Panel',props:{bare:true},layout:{direction:'row',gap:10},children:[
        {id:'ticket-back',type:'Button',props:{label:available.ok&&!receipt?'取消 · Esc':counter,action:'cancel'},layout:{minHeight:44,flex:1}},
        ...(available.ok&&!receipt?[{id:'ticket-buy',type:'Button' as const,
          props:{label:counter,action:'shop.buy',kind:'primary' as const,skin:store.skin==='brick'?brick:olive,skinSlice:10},
          layout:{minHeight:44,flex:1}}]:[]),
      ]},
    ]};
}
