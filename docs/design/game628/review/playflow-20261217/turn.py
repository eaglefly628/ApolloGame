"""Run the PM turn sequence using the verified animation team's local R5 probe."""
import hashlib, os, subprocess, sys, tempfile
from pathlib import Path

base=Path(sys.argv[1]).read_bytes()
if hashlib.sha256(base).hexdigest() != '8cc30896a90a2c7b300d611d7a0768713b08e8f627cbeebe5bf57b20f6ffd2dc':
    raise ValueError("Expected the original R5 replay.mjs")
source=base.decode()
start=source.index(" await stage('single'")
end=source.index(" },null);",start)
sequence=""" await stage('align',()=>tap('KeyD',1150,1000));
 for(const [label,down,up,n] of [['fast',43,59,12],['pivot',180,30,10],['held',420,0,8],['lastLeft',90,35,7]]){
   await stage(label,async()=>{
     for(let i=0;i<n;i++)await tap(i%2?'KeyD':'KeyA',down,up);
     await wait(1350);
   });
 }
"""
with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
    script=Path(tmp)/'turn.mjs'
    probe=source[:start]+sequence+source[end:]
    script.write_text(probe.replace("new URL('evidence/'+tag","new URL('../evidence/'+tag"))
    subprocess.run(['node',script,sys.argv[2],sys.argv[3],'measure'],check=True,
                   env={**os.environ,'G628_FRONT':'1','G628_BOTH':'0','LOCAL':''})
