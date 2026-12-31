import {readFile, mkdir, writeFile, copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const {version,themes}=JSON.parse(await readFile('feed/themes.json','utf8'));
assert.equal(version,1);
assert(themes.length>=1 && themes.length<=64);
const packs={};
await mkdir('dist/packs',{recursive:true});
for(const t of themes) {
  assert(/^nas-[a-z0-9-]{1,60}$/.test(t.id) && !(t.id in packs));
  assert(/^[0-9a-f]{64}$/.test(t.sha256) && !Object.values(packs).includes(t.sha256));
  const filename=t.sha256+'.json';
  const bytes=await readFile('feed/packs/'+filename);
  assert.equal(hash(bytes),t.sha256);
  assert.equal(bytes.length,t.bytes);
  assert.equal(Object.keys(JSON.parse(bytes).icons).length,t.count);
  await writeFile('dist/packs/'+filename,bytes);
  packs[t.id]=t.sha256;
}
const {version:appVersion}=JSON.parse(await readFile('package.json'));
const options={
  charset:'utf8', format:'iife',
  platform:'browser', external:['/desktop/static/*'], bundle:true,
  write:false, treeShaking:true, minifyWhitespace:true, target:'es2022',
  alias:{'free-layout':resolve('src/layout')}, loader:{'.css':'text'},
  define:{__UGOS_VERSION__:JSON.stringify(appVersion),__UGOS_PACKS__:JSON.stringify(themes)}
};
const result=await build({...options,entryPoints:['src/entry.js']});
const program=await build({...options,entryPoints:['src/main.js'],format:'esm'});
await writeFile('dist/program.mjs',program.outputFiles[0].contents);
await copyFile('node_modules/@noble/curves/LICENSE','dist/LICENSE-noble-curves.txt');
const source=result.outputFiles[0].text;
assert(source.includes('https://ugos-placeholder.invalid') && source.includes('__UGOS_DEFAULT_THEME__'));
const syncTemplate=await readFile('app_sync.py','utf8');
assert.equal(syncTemplate.split('__APP_PACKS_JSON__').length,2,'expected one App pack manifest');
const sync=syncTemplate.replace('__APP_PACKS_JSON__',JSON.stringify(packs));
const icons=await readFile('app_icons.py');
const installer=(await readFile('installer.py','utf8'))
  .replace('__APP_SYNC_SHA256__',hash(sync)).replace('__APP_ICONS_SHA256__',hash(icons))
  .replace('__SHA256__',hash(source)).replace('__PACKS_JSON__',JSON.stringify(packs));
await writeFile('dist/app_sync.py',sync);
await writeFile('dist/app_icons.py',icons);
await writeFile('dist/desktop.js',source);
await writeFile('dist/installer.py',installer);
await copyFile('node_modules/@noble/hashes/LICENSE','dist/LICENSE-noble-hashes.txt');
console.log('Built',themes.length,'themes, desktop.js',hash(source));
