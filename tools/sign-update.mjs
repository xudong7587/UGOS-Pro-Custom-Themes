// Run after npm test. Keep the release key outside this repository.
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {createHash,createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';
import {resolve,sep} from 'node:path';

const keyPath=process.argv[2];
assert(keyPath && !resolve(keyPath).startsWith(resolve('.')+sep),'Use a signing key outside the repository');
const {version}=JSON.parse(readFileSync('package.json'));
assert(/^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/.test(version));
const source=readFileSync('dist/program.mjs');
assert(source.length>0 && source.length<=1024*1024);
const sha256=createHash('sha256').update(source).digest('hex');
const manifest='updates/stable.json';
if(existsSync(manifest)){
  const old=JSON.parse(readFileSync(manifest));
  const delta=version.split('.').map((v,i)=>Number(v)-Number(old.version.split('.')[i])).find(Boolean);
  assert(delta>0 || (old.version===version && old.sha256===sha256),'Increment the release version first');
}
const message=Buffer.from('ugos-web/1/81070/'+version+'/'+sha256);
const key=createPrivateKey(readFileSync(keyPath));
const pub=createPublicKey(key);
assert.equal(pub.asymmetricKeyType,'ed25519');
assert(readFileSync('src/updater.js','utf8').includes("'"+pub.export({format:'jwk'}).x+"'"),'Unexpected signing key');
const signature=sign(null,message,key).toString('base64');
assert(verify(null,message,pub,Buffer.from(signature,'base64')));
mkdirSync('updates/programs',{recursive:true});
const path='updates/programs/'+sha256+'.mjs';
if(existsSync(path))assert.deepEqual(readFileSync(path),source);
else writeFileSync(path,source,{flag:'wx'});
writeFileSync(manifest+'.tmp',JSON.stringify({version,sha256,signature},null,2)+'\n');
renameSync(manifest+'.tmp',manifest);
console.log('Signed',version,sha256);
