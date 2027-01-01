// Use the same guide.json and screenshots as the product page. No app runtime in the README.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root));
const data=JSON.parse(read('docs/mobile/guide.json'));
const url='https://dunn.fun/ugos-themes/';
const {title,intro,heading,lead,apps,before}=data;
assert.deepEqual(apps.map(a=>a.id),['compose','files','control','music','download','desktop']);
for(const {file} of [...apps,before]){
  assert.match(file,/^native-[a-z-]+-[a-f0-9]{8}\.webp$/);
  const digest=createHash('sha256').update(read('docs/mobile/'+file)).digest('hex');
  assert.ok(file.endsWith('-'+digest.slice(0,8)+'.webp'));
}
const link=id=>url+'?app='+id+'#phone-nav';
const gallery=items=>['<p align="center">',...items.map(({file,alt,id})=>
  `  <a href="${link(id)}"><img width="31%" src="docs/mobile/${file}" alt="${alt}"></a>`),'</p>'].join('\n');
const group=items=>gallery(items)+'\n\n'+items.map(a=>`- **${a.name}**　${a.text}`).join('\n');
const start='<!-- mobile-guide:start -->',end='<!-- mobile-guide:end -->';
const guide=`${start}
## ${title}

${intro}手机和电脑分别保存图标大小和间距，同一账号沿用主题和 Dock 顺序。

[在官网调节手机图标](${url}#mobile) · [对比 Compose 优化前后](${url}#phone-nav) · [查看安装方法](${url}#start)

### ${heading}

${lead} 以下为 UGOS 81070 网页的完整手机视口，使用示例数据。点图进入官网演示。

${group(apps.slice(0,3))}

${group(apps.slice(3))}
${end}`;
const current=read('README.md').toString();
const a=current.indexOf(start), b=current.indexOf(end);
assert.ok(a>=0 && b>a);
const out=current.slice(0,a)+guide+current.slice(b+end.length);
if(process.argv.includes('--check')) assert.ok(current===out,'Run node tools/mobile-guide.mjs to sync README.md');
else writeFileSync(new URL('README.md',root),out);
console.log('Verified full mobile views and README guide');
