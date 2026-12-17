export async function installAudioAudit(page) {
  await page.addInitScript(()=>{
    const audit=window.busAudioAudit={messages:[],audio:[],pcm:[],errors:[]};
    const epoch=()=>performance.timeOrigin+performance.now();
    const warmBuffers=new WeakSet(), gains=new WeakMap(), worklets=new WeakMap();
    const processor=`
      class BusOnset extends AudioWorkletProcessor {
        emitted=false;
        process(inputs){
          if (!this.emitted) {
            for (const channel of inputs[0]??[]) {
              const first=channel.findIndex(sample=>Math.abs(sample)>.0001);
              if(first>=0){
                this.emitted=true;
                this.port.postMessage({frame:currentFrame+first,rate:sampleRate});
                break;
              }
            }
          }
          return true;
        }
      }
      registerProcessor('g628-bus-onset',BusOnset);
    `;
    const decode=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=async function(...args){
      const buffer=await decode.apply(this,args);
      try{
        if(!worklets.has(this))worklets.set(this,this.audioWorklet.addModule('data:text/javascript,'+encodeURIComponent(processor)));
        await worklets.get(this);
        warmBuffers.add(buffer);
        audit.decoded=true;
      }catch(error){audit.errors.push(String(error));}
      return buffer;
    };
    const connect=AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect=function(...args){
      if(warmBuffers.has(this.buffer)&&args[0] instanceof GainNode)gains.set(this,args[0]);
      return connect.apply(this,args);
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const gain=gains.get(this);
      if(!gain)return start.apply(this,args);
      const ctx=this.context;
      const msg=audit.messages.findLast(row=>row.crossing==='alight');
      const stamp=ctx.getOutputTimestamp();
      const tap=new AudioWorkletNode(ctx,'g628-bus-onset',{numberOfInputs:1,numberOfOutputs:0});
      gain.connect(tap);
      const row={sequence:msg?.sequence,committedAt:msg?.committedAt,receivedAt:msg?.receivedAt,
        scheduledAt:epoch(),visibility:document.visibilityState,focused:document.hasFocus(),clock:stamp,baseLatency:ctx.baseLatency,outputLatency:ctx.outputLatency};
      audit.pcm.push(row);
      tap.port.onmessage=event=>{
        const {frame,rate}=event.data;
        row.sampleContextTime=frame/rate;
        row.observedAt=epoch();
        row.clockAtObservation=ctx.getOutputTimestamp();
        for(const anchor of [row.clockAtObservation,stamp]){
          if(anchor.performanceTime<=0||anchor.contextTime<=0)continue;
          const projected=performance.timeOrigin+anchor.performanceTime+
            (row.sampleContextTime-anchor.contextTime)*1000;
          if(projected>=row.scheduledAt){
            row.estimatedOutputAt=projected;
            break;
          }
        }
        row.outputClockStatus=row.estimatedOutputAt===undefined?'unusable':'projected';
        gain.disconnect(tap);
        tap.port.close();
      };
      return start.apply(this,args);
    };
    const asset=el=>el.src.split('/').at(-1);
    const tracked=el=>['bus-cabin.flac','bus.arrive.m4a','bus.stop-jingle.m4a'].includes(asset(el));
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      const ready=this.readyState;
      const result=play.apply(this,args);
      if(!tracked(this))return result;
      const row={action:'play',asset:asset(this),ready,volume:this.volume,loop:this.loop,at:performance.now(),nativeStarted:false};
      audit.audio.push(row);
      result.then(()=>{row.nativeStarted=true;row.startedAt=performance.now();},error=>{row.error=String(error);});
      return result;
    };
    const pause=HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause=function(...args){
      if(tracked(this))audit.audio.push({action:'pause',asset:asset(this),at:performance.now(),playedSeconds:this.currentTime});
      return pause.apply(this,args);
    };
    window.addEventListener('message',event=>{
      if(event.origin===location.origin&&event.data?.kind==='game628-bus-audio'){
        audit.messages.push({...event.data,receivedAt:epoch(),visibility:document.visibilityState,focused:document.hasFocus()});
      }
    });
  });

}
