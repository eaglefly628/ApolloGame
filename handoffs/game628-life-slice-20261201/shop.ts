export type FoodArt='croissant'|'toast'|'bun'|'apple'|'pear'|'juice'|'milk-tea'|'taro';
export interface Product{id:string;name:string;detail:string;price:number;stock:number;art:FoodArt}
export interface Store{id:string;target:string;name:string;note:string;skin:'brick'|'olive';products:readonly Product[]}
export const stores:readonly Store[]=[{id:'bakery',target:'shopkeeper-1',name:'梧桐面包房',note:'价签读取随身钱包和背包；价格为可调样例。',skin:'brick',products:[
{id:'croissant',name:'黄油可颂',detail:'酥脆的黄油可颂。',price:7,stock:1,art:'croissant'},
{id:'toast',name:'牛奶吐司',detail:'适合带回去慢慢吃。',price:12,stock:3,art:'toast'},
{id:'wholemeal',name:'全麦面包',detail:'老周早班前常买的全麦。',price:3,stock:6,art:'bun'}]}];
export type Purchase={ok:true}|{ok:false;reason:'invalid'|'stock'|'funds'|'capacity'};
export interface ShopEconomy{balance():number;stock(store:Store,product:Product):number;owned(store:Store,product:Product):number;bag():{used:number;capacity:number};availability(store:Store,id:string,n:number):Purchase;buy(store:Store,id:string,n:number):Promise<Purchase>}
