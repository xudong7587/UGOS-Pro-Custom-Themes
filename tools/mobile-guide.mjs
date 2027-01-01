// Use the same guide.json and screenshots as the product page. No app runtime in the README.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root));
const data=JSON.parse(read('docs/mobile/guide.json'));
const url='https://dunn.fun/ugos-themes/';
const {title,heading,apps,before}=data;
const views=new Map(apps.map(app=>[app.id,app]));
const desktop=views.get('desktop'), compose=views.get('compose');
const programs=['files','control','music','download'].map(id=>views.get(id));
assert.equal(views.size,apps.length);
assert.ok([desktop,compose,...programs].every(Boolean));
for(const {file} of [...apps,before]){
  assert.match(file,/^native-[a-z-]+-[a-f0-9]{8}\.webp$/);
  const digest=createHash('sha256').update(read('docs/mobile/'+file)).digest('hex');
  assert.ok(file.endsWith('-'+digest.slice(0,8)+'.webp'));
}
const image=({file,alt},target,width)=>
  `  <a href="${url}${target}"><img width="${width}" src="docs/mobile/${file}" alt="${alt}"></a>`;
const start='<!-- mobile-guide:start -->',end='<!-- mobile-guide:end -->';
const guide=`${start}
## ${title}

### 01 解除手机网页访问限制

原厂网页会提示手机用户改用电脑浏览器或绿联云客户端。安装时启用 \`--mobile\` 后，用手机浏览器打开原来的 NAS 网址，照常登录就能进入桌面，无需切换到电脑版。

### 02 手机桌面独立布局

手机和电脑分别保存图标大小和间距。在手机上放大图标，应用会按屏幕宽度自动换行，上下滑动就能找到下一排。用同一个绿联账号登录，主题和 Dock 顺序会同步。

${desktop.text}

<p align="center">
${image(desktop,'#mobile-layout',230)}
  <br>
  <a href="${url}#mobile-layout">试调手机图标大小和间距</a>
</p>

### 03 ${heading}

一级菜单缩成左侧一列常驻图标，二级菜单移到顶部。右侧内容可以上下滚动。下图使用示例数据，点图可在官网查看完整手机画面。

<p align="center">
${programs.map(app=>image(app,'?app='+app.id+'#phone-nav','23%')).join('\n')}
</p>

${programs.map(app=>`- **${app.name}**　${app.text}`).join('\n')}

#### Docker Compose 在线编辑优化

过去在手机上打开 Docker 项目详情，项目名经常显示不全，运行状态也会竖排。现在，${compose.text}

<p align="center">
${image(before,'#compose','31%')}
${image(compose,'#compose','31%')}
  <br>
  <a href="${url}#compose">对比优化前（左）和优化后（右）的编辑界面</a>
</p>
${end}`;
const current=read('README.md').toString();
const a=current.indexOf(start), b=current.indexOf(end);
assert.ok(a>=0 && b>a);
const out=current.slice(0,a)+guide+current.slice(b+end.length);
if(process.argv.includes('--check')) assert.ok(current===out,'Run node tools/mobile-guide.mjs to sync README.md');
else writeFileSync(new URL('README.md',root),out);
console.log('Verified full mobile views and README guide');
