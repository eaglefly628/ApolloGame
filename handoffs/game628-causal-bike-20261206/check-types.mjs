import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=fileURLToPath(new URL('./',import.meta.url));
const engine=process.env.TOWN_ENGINE_ROOT??readFileSync(resolve(root,'.local-engine-root'),'utf8').trim();
const input=ts.readConfigFile(resolve(engine,'tsconfig.json'),ts.sys.readFile);
if(input.error)throw Error(ts.flattenDiagnosticMessageText(input.error.messageText,'\n'));
const options=input.config.compilerOptions;
options.paths=Object.fromEntries(Object.entries(options.paths).map(([key,paths])=>[key,paths.map(p=>resolve(engine,p))]));
options.types=['vite/client','node'];
options.lib=['es2023','dom','dom.iterable'];
const config=resolve(root,'.local-tsconfig.json');
writeFileSync(config,JSON.stringify({compilerOptions:options,include:['*.ts']}));
const tsc=fileURLToPath(new URL('../../node_modules/typescript/bin/tsc',import.meta.url));
const result=spawnSync(process.execPath,[tsc,'--noEmit','-p',config],{stdio:'inherit'});
process.exitCode=result.status??1;
