import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
if(existsSync('.env'))process.loadEnvFile('.env');
const mode=process.argv[2];
const child=spawn(process.execPath,['node_modules/next/dist/bin/next',mode,'apps/web',...process.argv.slice(3)],{stdio:'inherit',env:process.env});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',(code,signal)=>process.exit(code??(signal?1:0)));
