import motion from './street-motion.json';

type Target = {node: number; path: string};
type Sampler = {input:number;output:number;interpolation?:string};
type Model = {
  nodes:{name?:string}[];
  buffers:{uri:string;byteLength:number}[];
  bufferViews:{buffer:number}[];
  accessors:{bufferView:number}[];
  animations:{name:string;channels:{sampler:number;target:Target}[];samplers:Sampler[]}[];
};

export function addStreetClips(bytes:ArrayBuffer):ArrayBuffer {
  const model:Model=JSON.parse(new TextDecoder().decode(bytes));
  const indices=new Map(model.nodes.map((node,index)=>[node.name,index]));
  const buffer=model.buffers.length;
  const views=model.bufferViews.length;
  const accessors=model.accessors.length;
  model.buffers.push(motion.buffer);
  model.bufferViews.push(...motion.bufferViews.map(view=>({...view,buffer})));
  model.accessors.push(...motion.accessors.map(accessor=>({...accessor,bufferView:views+accessor.bufferView})));
  for(const clip of motion.animations){
    const channels=clip.channels.map(channel=>{
      const node=indices.get(channel.target.node);
      if(node===undefined)throw Error(`Missing avatar motion joint: ${channel.target.node}`);
      return {...channel,target:{path:channel.target.path,node}};
    });
    const samplers=clip.samplers.map(sampler=>({...sampler,input:sampler.input+accessors,output:sampler.output+accessors}));
    model.animations.push({name:clip.name,channels,samplers});
  }
  return new TextEncoder().encode(JSON.stringify(model)).buffer;
}
