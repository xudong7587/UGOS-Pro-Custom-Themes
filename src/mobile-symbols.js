// 24-unit line icons. User-created items fall back to a monogram.
const symbols = new Map();
function use(labels,path){for(const key of labels.split('|'))symbols.set(key.toLowerCase(),path)}
const disc='M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z';
const user='M15.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM5 20v-1a7 5 0 0 1 14 0v1Z';
const group='M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20v-1a6.5 5 0 0 1 13 0v1M16 5a3.2 3.2 0 0 1 0 6m2 3a5 5 0 0 1 4 5';
const folder='M2.5 7V5a1 1 0 0 1 1-1H9l2 2h9a1.5 1.5 0 0 1 1.5 1.5V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V7Z';
const grid='M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z';
const pc='M3 4h18v13H3zM9 21h6m-3-4v4';
const globe=disc+'M3 12h18M12 3Q4 12 12 21Q20 12 12 3Z';
const adjust='M4 6h5m4 0h7M4 12h10m4 0h2M4 18h3m4 0h9M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0';
use('收藏|我的收藏|收藏夹|Favorites|Starred','M12 2.7l2.9 5.8 6.5 1-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5-4.7-4.6 6.5-1z');
use('个人文件夹|个人目录|本地账号|用户|用户管理|个人空间|Personal folder|Home folder|Users',user);
use('共享文件夹|共享目录|用户组|用户权限管理|共享相册|共享|Shared folder|Shared folders|Shared albums|Groups',group);
use('用户文件夹|用户目录|User folders|User folder',folder+'M14 13a2 2 0 1 1-4 0 2 2 0 1 1 4 0M8 19q4-7 8 0');
use('远程挂载|网络|网络设置|Network|Remote mount','M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3');
use('外部设备|外部存储管理|USB|外部存储|External devices','M8 3h8v6H8zM6 9h12v8a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4zM10 17h4M11 6v.5M13 6v.5');
use('镜像|镜像文件|专辑|本地镜像|Albums|Images|ISO',disc+'M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 11a6 6 0 0 1 5-5');
use('分享的目录|我的分享|分享|Shared links|Sharing','M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 11l6-5M9 13l6 5');
use('标签|类型|Tags|Genres','M3 4v8l9 9 9-9-9-9H4Z M10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0');
use('设置|管理|Settings|Manage','M9 5l1-2h4l1 2 2 1 2 .1 2 3.5-1.3 2v1.2l1.3 2-2 3.4-2-.2-2 1-1 2h-4l-1-2-2-1-2 .2-2-3.4 1.3-2v-1.2l-1.3-2L5 6.1 7 6z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0');
use('回收站|Trash|Recycle bin','M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7');
use('文件夹|文件服务|目录|Folders|Files|Folder',folder+'M3 9h18');
use('高级设置|策略配置|辅助工具|首选项|偏好设置|Advanced|Advanced settings',adjust);
use('菜单栏|任务栏','M3 4h18v16H3zM3 9h18m-4-2.5h1M6 6.5h4');
use('全部|全部应用|总览|概览|应用结果|All|All apps|Overview|应用',grid);
use('设备连接|虚拟机|Virtual machine|Devices',pc+'M7 13h3');
use('语言与格式|域/LDAP|域 / LDAP|域与LDAP|UGREEN 账号|语言|Language|WebDAV',globe);
use('关于本机|About',disc+'M12 11v6M12 7v.3');
use('终端机|终端|Terminal','M3 4h18v16H3zM7 9l3 3-3 3m6 0h4');
use('硬件与电源|电源|Power','M12 2v10M7 5a9 9 0 1 0 10 0');
use('语言和时间|语言与时间|日期与时间|时间和语言|时间与语言|时间|最近|最近打开|最近播放|归档记录|历史版本|History|Recent|Recently played|Time',disc+'M12 6v6l4 2');
use('安全性|安全|权限|Security','M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6');
use('索引服务|文件搜索|搜索|Search|索引设置','M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0ZM15 15l6 6');
use('排除路径|排除目录','M4 4l16 16'+disc);
use('更新与还原|同步|同步任务|rsync|Sync','M4 10a8 8 0 0 1 14-4l2 2V3m0 5h-5m5 6a8 8 0 0 1-14 4l-2-2v5m0-5h5');
use('已安装|已下载|Installed|Downloaded',disc+'M8 12l3 3 5-6');
use('下载中|Downloading|下载','M12 3v12M7 10l5 5 5-5M4 16v5h16v-5');
use('上传|上传中|Upload','M12 15V3M7 8l5-5 5 5M4 16v5h16v-5');
use('知识中心|帮助|Help',disc+'M9 9a3 3 0 1 1 5 2c-1.5 1-2 1-2 3m0 3v.1');
use('联系我们|Contact us','M4 15v-4a8 8 0 0 1 16 0v5q0 5-7 5M3 11h4v6H4a1 1 0 0 1-1-1zM21 11h-4v6h4z');
use('存储管理|存储|存储池&空间|存储空间|Storage|LUN','M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0');
use('硬盘管理|硬盘|Hard disks','M6 4h12l4 10v5H2v-5zM2 14h20M6 16.5h.2m3 0h.3');
use('Compose配置|Compose 配置|Compose|Compose configuration|Compose config','M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18');
use('运行状态|进程|性能|资源监控|Resource monitor|Status|Processes','M2 12h5l3-8 4 16 3-8h5');
use('服务/进程|服务|数据整理|Services','M3 4h18v6H3zM3 14h18v6H3zM6 7h2M6 17h2');
use('CPU|模型管理|模型','M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3');
use('GPU',pc+'M9 8l6 3-6 3Z');
use('内存|RAM','M2 6h20v12H2zM6 10v4m4-4v4m4-4v4m4-4v4M6 18v2m12-2v2');
use('日志|当前日志|笔记|文件任务|Logs|Log|Notes','M5 3h10l4 4v14H5zM9 12h6m-6 4h6M14 3v5h5');
use('归档策略|归档查看器|镜像仓库|Archive','M3 3h18v5H3zM5 8v12h14V8m-9 4h4');
use('自动通知|所有事件|通知|消息通知|Notifications','M5 15v-4q0-7 7-7t7 7v4l2 3H3zM10 21h4M12 2v2');
use('壁纸|壁纸与图标|图库|相册|Photos|Gallery','M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0');
use('我的相册|合集|漫画库管理|Collections','M6 3h15v14H6zM3 7v14h14M6 15l6-5 5 4 4-4');
use('项目|Projects','M3 3h7v7H3zM14 14h7v7h-7zM3 14h7v7H3zM17 3v7m-3-4h7');
use('容器|Containers|Group|用户和组','M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10');
use('Target',disc+'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12v.2');
use('备份与还原|备份|还原|Backup','M4 12a8 8 0 1 1 3 6M4 6v6h6M12 8v5l3 2');
use('添加连接|添加网盘|添加|Add','M7 18q-8-3-3-9l2-1a7 7 0 0 1 13 1q7 4 0 9M12 12v9m-4-4h8');
use('首页|主页|Home','M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9');
use('个人音乐库|音乐库|音乐|Music library|Music','M9 17V5l11-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0');
use('播放设置|播放器',disc+'M10 8l6 4-6 4Z');
use('歌手|艺人|Artists','M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8');
use('电影|Movies','M3 9h18v12H3zM3 9L2 5l18-3 1 4zM8 4l2 4m4-5 2 4');
use('电视剧|TV Shows','M3 7h18v13H3zM8 3l4 4 4-4M10 11l5 3-5 3Z');
use('媒体库管理|媒体库|Library','M4 3v18M9 3v18M14 4l6 16');
use('其它任务|其他任务|其他|更多|More|Other','M5 11a1 1 0 1 1 0 2 1 1 0 1 1 0-2M12 11a1 1 0 1 1 0 2 1 1 0 1 1 0-2M19 11a1 1 0 1 1 0 2 1 1 0 1 1 0-2');

export function glyph(doc,name,i=0){
  const key=name.trim().replace(/\s*[（(]\d+[）)]$/,'').toLowerCase();
  const path=symbols.get(key);
  const ns='http://www.w3.org/2000/svg';
  const el=doc.createElementNS(ns,'svg');
  el.setAttribute('class','si-glyph');el.setAttribute('viewBox','0 0 24 24');
  el.setAttribute('fill','none');el.setAttribute('stroke','currentColor');el.setAttribute('stroke-width','1.8');
  el.setAttribute('stroke-linejoin','round');el.setAttribute('stroke-linecap','round');el.setAttribute('aria-hidden','true');
  if(path){
    const p=doc.createElementNS(ns,'path');p.setAttribute('d',path);el.append(p);
  }else{
    const t=doc.createElementNS(ns,'text');
    t.setAttribute('x','12');t.setAttribute('y','17');t.setAttribute('text-anchor','middle');t.setAttribute('stroke','none');t.setAttribute('fill','currentColor');t.style.font='600 14px system-ui';
    if(/^(SMB|FTP|NFS)$/i.test(name)){
      t.style.font='700 10px system-ui';t.setAttribute('y','15');t.textContent=name.toUpperCase();
    }else t.textContent=/^[a-z]/i.test(name)?name.slice(0,2).toUpperCase():Array.from(name)[0]||String(i+1);
    el.append(t);
  }
  return el;
}
