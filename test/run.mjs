import {spawnSync} from 'node:child_process';

function run(command,...args){
  const r=spawnSync(command,args,{stdio:'inherit'});
  if(r.error)throw r.error;
  if(r.status!==0)process.exit(r.status||1);
}
run(process.execPath,'build.mjs');
run(process.execPath,'--check','dist/desktop.js');
run('python3','-B','test/installer.py','dist');
for(const engine of ['chromium','webkit']){
  for(const test of ['account','github','theme-sync','mobile','navigation','compose','glass','updater','portable'])
    run(process.execPath,'test/'+test+'.cjs','dist',engine);
}
