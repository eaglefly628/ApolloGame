"""Defer unused avatar variants to selection in the first-arrival flow."""
from pathlib import Path
def apply(site):
    file, = (site/'appearance-preview/avatar-ui-assets').glob('editor-q*.js')
    source=file.read_text()
    def once(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError('Unexpected avatar loader: '+old)
        source=source.replace(old,new)
    once('await Promise.all(e.assets.map(M=>s.load(M.key)));', '''
    const loadingVariants=new Set(),retryAfter=new Map();
    function requestVisibleVariant(key){
        if (!key || s.get(key) || loadingVariants.has(key) || (retryAfter.get(key)||0)>performance.now()) return;
        loadingVariants.add(key);
        s.load(key).catch(error=>{
            retryAfter.set(key,performance.now()+3000);
            console.warn('[first-look:variant]',key,error);
        }).finally(()=>loadingVariants.delete(key));
    }
    const initialAssets=e.assets.filter(asset=>!firstLook || !/^avatar-[0-9]{4}$/.test(asset.key) ||
        e.manifest.entities[asset.key]?.Visibility?.visible);
    await Promise.all(initialAssets.map(asset=>s.load(asset.key)));
    ''')
    once('w=void 0,c.update(M,f),y.invalidate(),y.sync(M),u=w,f=I!==void 0&&u===I',
         'if(firstLook)requestVisibleVariant(I);w=void 0,c.update(M,f),y.invalidate(),y.sync(M),u=w,f=I!==void 0&&u===I&&!!s.get(I)')
    file.write_text(source)
