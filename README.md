# 绿联 UGOS Pro 自定义主题

在绿联 NAS 网页桌面调整图标、布局和底部 Dock。用手机浏览器也能打开完整桌面。绑定的管理员在网页里换主题，同一台 NAS 的绿联云 App 也能用上这套图标。

[下载独立 SSH 工具包](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.3.4/ugos-icons-ssh-1.3.4.zip) · [只下载 PNG 图标包](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.3.4/ugreen-nas-themes-256.zip) · [SHA-256](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.3.4/SHA256SUMS) · [完整用法和回退](docs/usage.md)

> 仅适配 **UGOS Pro 1.23.0.81070**。首次安装要求原厂网页入口。已安装的用户请先看[更新说明](#已安装时怎样更新)。只下载 PNG 无需 SSH。

<!-- mobile-guide:start -->
## 手机版全面优化

### 01 解除手机网页访问限制

原厂网页会提示手机用户改用电脑浏览器或绿联云客户端。安装时启用 `--mobile` 后，用手机浏览器打开原来的 NAS 网址，照常登录就能进入桌面，无需切换到电脑版。

### 02 手机桌面独立布局

手机和电脑分别保存图标大小和间距。在手机上放大图标，应用会按屏幕宽度自动换行，上下滑动就能找到下一排。用同一个绿联账号登录，主题和 Dock 顺序会同步。

常用应用固定在底部 Dock。右上角的工具收进「…」，收起时能直接看到 CPU、内存和上下行速度。

<p align="center">
  <a href="https://dunn.fun/ugos-themes/#mobile-layout"><img width="230" src="docs/mobile/native-desktop-ea054b08.webp" alt="完整的手机网页桌面、状态栏、应用图标与底部 Dock"></a>
  <br>
  <a href="https://dunn.fun/ugos-themes/#mobile-layout">试调手机图标大小和间距</a>
</p>

### 03 原生程序全方位手机端优化

一级菜单缩成左侧一列常驻图标，二级菜单移到顶部。右侧内容可以上下滚动。下图使用示例数据，点图可在官网查看完整手机画面。

<p align="center">
  <a href="https://dunn.fun/ugos-themes/?app=files#phone-nav"><img width="23%" src="docs/mobile/native-files-1aca5e9a.webp" alt="文件管理左侧常驻目录图标，右边列出文件名和大小"></a>
  <a href="https://dunn.fun/ugos-themes/?app=control#phone-nav"><img width="23%" src="docs/mobile/native-control-4ef1a99b.webp" alt="控制面板文件服务页面的顶部协议选项和 FTP 设置"></a>
  <a href="https://dunn.fun/ugos-themes/?app=music#phone-nav"><img width="23%" src="docs/mobile/native-music-b86e9e51.webp" alt="音乐库左侧分类、纵向曲目列表和底部播放控件"></a>
  <a href="https://dunn.fun/ugos-themes/?app=download#phone-nav"><img width="23%" src="docs/mobile/native-download-76e18b4a.webp" alt="下载中心操作栏、任务进度和详情入口"></a>
</p>

- **文件管理**　个人文件夹、共享文件夹和收藏常驻左栏。点一下切换目录，长按图标查看名称，文件列表可以独立上下滚动。
- **控制面板**　在左栏选择文件服务，顶部就能切换 SMB、FTP、NFS 等选项。当前设置和「应用」按钮都留在屏幕内。
- **音乐**　从左栏切换专辑、歌手和收藏，右侧逐行浏览歌曲。播放控件留在底部，翻歌单时也能切歌。
- **下载中心**　操作按钮在窄屏上分行排列。文件名和下载进度放在一起，点「详情」查看单个任务。

#### Docker Compose 在线编辑优化

过去在手机上打开 Docker 项目详情，项目名经常显示不全，运行状态也会竖排。现在，项目名和运行状态清晰可见。打开 Compose 配置，点进 YAML 修改端口。键盘弹出时，标题区收紧，底部保留「重新部署」。

<p align="center">
  <a href="https://dunn.fun/ugos-themes/#compose"><img width="31%" src="docs/mobile/native-before-a121e086.webp" alt="1.3.3 版本中的 Docker Compose 窄屏编辑窗口"></a>
  <a href="https://dunn.fun/ugos-themes/#compose"><img width="31%" src="docs/mobile/native-compose-e1e98819.webp" alt="Docker 项目详情中的 Compose 配置与底部重新部署按钮"></a>
  <br>
  <a href="https://dunn.fun/ugos-themes/#compose">对比优化前（左）和优化后（右）的编辑界面</a>
</p>
<!-- mobile-guide:end -->

## 换一次主题，网页和 App 一起用

1. 用绑定的管理员账号登录网页，打开「头像 → 个性化设置 → 壁纸与图标 → 图标主题」。
2. 选择内置主题，网页桌面和 Dock 立即预览。点「取消」可撤回预览。
3. 点「确定」。等主题选择成功写入该账号个人文件夹的 `.sunny-dock-v1.json`，后台服务会更新 `/ugreen/static/icons` 下匹配的图标和缩略图。若 App 仍显示旧缓存，请完全退出后重新打开。

**同一台 NAS 上的 App 用户共用一套图标。** 由绑定账号决定 App 主题，其他账号仍可单独选择网页主题。选「跟随系统」并保存可还原 App 原图。私有主题和新下载的非内置图标包仅在网页生效。Dock、图标间距等布局设置也只影响网页。

## 已安装时怎样更新

**只更新手机网页和 Compose 编辑布局**　使用 1.2.0、1.2.1、1.3.0 或 1.3.3 且已开通手机网页访问时，在手机上打开原 NAS 网址，进入「个性化设置 → 壁纸与图标」，点「更新主程序」。通过校验后保存手头工作，点「刷新启用」。仅当前浏览器和网址生效，其他设备需分别更新。图标主题里的「从 GitHub 更新」只更新图标。

**给所有浏览器升级或首次开通手机访问**　保留原安装目录和备份。先在安装网页时使用的工具包目录执行 `sudo python3 -I installer.py uninstall`，恢复原厂入口后再按下方首次安装步骤操作。若曾在 1.2.1 上单独加装 App 同步，须先在当时加装服务的目录运行 `sudo python3 -I installer.py app-icons disable`。卸载会还原同步过的系统图标。

## 一行安装

用有 sudo 权限的管理员账号 SSH 登录 NAS。下面的命令会校验下载、备份原版、启用手机网页访问和 App 图标同步，并将「柔光轻拟物」设为默认主题。

- 需要可写的个人目录、curl、sha256sum 和 Python 3.9 或以上版本。App 同步另需 systemd，以及能导入 Pillow 的系统 `/usr/bin/python3`（3.10 或以上）。
- 默认绑定运行 sudo 的用户。若需指定管理主题的绿联账号，在命令末尾追加 `--account 用户名`，将「用户名」换成实际账号。
- **仅安装网页功能**时删掉末尾的 `--app-icons`。这样不会安装后台服务或替换系统图标。

```sh
mkdir -m 700 "$HOME/ugos-icons-1.3.4" && cd "$HOME/ugos-icons-1.3.4" && curl -fL --retry 2 -o kit.zip https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.3.4/ugos-icons-ssh-1.3.4.zip && echo '4a4e6b1931c0cf87d59b825ec1095fcfc2949fb692460b8c7cd1ea358e44416f  kit.zip' | sha256sum -c - && python3 -I -m zipfile -e kit.zip . && sudo python3 -I installer.py install --mobile --theme nas-soft --app-icons
```

刷新原来的绿联首页即可。默认支持内网 HTTP 9999、HTTPS 9443 和转发同一套网页与静态资源的反向代理，无需手填 IP。建议使用 HTTPS。若 NAS 无法直连 GitHub，可按[离线安装说明](docs/usage.md)操作。无需 Git 或 Docker。App 同步由本机 `ugos-app-icons.service` 运行，不开放网络端口。

## 加装 App 图标同步

**已安装 1.2.1 网页版**时，保留旧安装目录。复制上方完整命令，仅把 `installer.py` 后面的 `install --mobile --theme nas-soft --app-icons` 换成 `app-icons enable`。这样会将 1.3.4 解压到新目录并启用服务，原有网页保持不变。也可追加 `--account 用户名`。如已解压 1.3.4 工具包，在新目录中直接执行下面这条命令即可。

```sh
sudo python3 -I installer.py app-icons enable
```

**已安装 1.1.2 至 1.2.0 且需要 App 同步** 时，请先用对应工具包卸载，再按新装步骤操作。「更新主程序」只更新当前浏览器中的网页程序。安装或升级 NAS 后台服务需要使用 SSH 工具包。

## 选择主题

每张主题卡片预览四枚图标。内置 7 套主题，每套 62 枚，共 434 枚 256 × 256 PNG。「绿联原始图标」的主体长边已统一为 240 像素，拟物图标保留各自的轮廓和长宽比。

![七套 UGOS 应用图标预览](docs/themes.png)

- **更新主题**　点「从 GitHub 更新」，只下载新增或改变的图标包。校验失败时保留旧包。更新源在本仓库的 [feed](feed/themes.json) 目录，仅含图标数据。
- **底部 Dock**　可拖入、移出和调序，手机先长按。已固定应用不再重复显示在桌面上。放不下的应用会合并到最右侧，点开后可上下滚动。
- **手机布局**　桌面竖向滚动，图标可以从玻璃 Dock 下方经过，最后一排能滚到 Dock 上方。左右按钮等高，个性化窗口在工具栏下方。左上角导航保留，右上角的「…」展开半透明工具栏，横滑查看更多。收起后露出系统原有的小仪表和网速。拖动设置滑块时可直接预览桌面。
- **同账号同步**　主题选择、Dock 开关和应用顺序通过绿联账号的个人文件夹同步，需要对 `.sunny-dock-v1.json` 有读写权限。手机和电脑分别保存图标大小与间距。浏览器和网址不同，本地缓存也分开。
- **隐私**　网页账号同步使用已登录的 NAS 会话。App 后台服务在本机读取绑定账号的主题选择。获取公开更新时不向 GitHub 发送 NAS 账号、凭据或个人配置。

## 调节 Dock 布局

打开「个性化设置 → 壁纸与图标 → 底部 Dock」。图标大小可调为 44–160 px，图标之间的间距和图标到玻璃边缘的内边距各为 0–32 px。内边距默认 13 px。拖动时可直接预览，点「确定」保存，点「取消」撤销。手机和电脑分别保存，桌面网格不受影响。

![Dock 布局预览和三个独立滑块](docs/dock.png)

## 更新主程序

在「个性化设置 → 壁纸与图标」点「更新主程序」。有新版时，工具会从 GitHub 下载网页程序，验证 Ed25519 签名和 SHA-256，点「刷新启用」后使用新版。下载或校验失败会保留当前版。更新前请保存手头工作。可在同一位置撤销下载或恢复内置版。

更新保存在当前浏览器，域名、协议或端口不同时需要分别更新。日常打开网页无需联网检查，清除网站数据会回到 NAS 内置版。此按钮不修改 NAS 系统文件或 SSH 安装器。要为所有访问者更换内置版，请先使用原工具包卸载，再安装新版本。只想增加图标主题时，使用「图标主题 → 从 GitHub 更新」。

## 调节 Dock 玻璃效果

打开「个性化设置 → 壁纸与图标 → 底部 Dock → 玻璃效果」。默认「清透」，不透明度和磨砂度均为 0%。也可选「轻盈」或「柔雾」，再微调不透明度、磨砂度、高光、阴影、边缘折射和底栏圆角。

设置页和桌面 Dock 同步预览。手机有可见 Dock 时，拖动只保留当前滑块。没有固定应用时可以先看示例。点「确定」保存，点「取消」或关闭窗口撤销。手机和电脑在当前浏览器各自保存玻璃参数，不会改动同账号的图标顺序。系统限制透明效果时保留实色背景，折射效果因浏览器而异。

![Dock 玻璃效果调节页，使用示例图标预览](docs/glass.png)

## 旧版 Dock 首次迁移

先在原来有 Dock 的电脑浏览器里用原网址刷新一次。打开「个性化设置 → 壁纸与图标 → 底部 Dock」，看到「已同步」后，在手机使用同一账号回到桌面或点「立即同步」。1.1.4 修复了窄窗口不上传、先换主题使 Dock 变空的问题，也会记住主动清空的操作。

## 卸载与回退

**只关闭 App 同步**时，在安装服务时使用的工具包目录中执行 `sudo python3 -I installer.py app-icons disable`。此操作还原图标并保留网页功能。使用 `sudo python3 -I installer.py app-icons status` 可查看状态。

**从 1.2.1 加装的用户**请先在加装服务的目录执行上面的 `app-icons disable`，再到原 1.2.1 目录执行 `sudo python3 -I installer.py uninstall`。

**全新安装 1.3.4 的用户**可执行下方命令完整卸载。若已启用服务，工具会先还原 App 图标，再恢复网页。保留个人配置和备份，App 图标备份位于 `/ugreen/.ugos-app-icons-81070/`。升级固件前建议先卸载。

```sh
cd "$HOME/ugos-icons-1.3.4" && sudo python3 -I installer.py uninstall
```

## 开发与贡献

项目使用 Node.js 20 以上、Python 3.9 以上和 Playwright。运行测试时使用本机浏览器缓存，测试页面和账号服务均为模拟数据。没有配置自动部署。

```sh
npm ci
npx playwright install chromium webkit
npm test
node tools/mobile-guide.mjs --check
# 以下两项需要 Python 3.10+ 和 Pillow
python3 -I -B test/app_icons.py dist
python3 -I -B test/app_sync.py dist
npm run pack:release
```

`npm run build` 构建至 `dist/`。打包结果在 `release/`，包含独立 SSH 工具包、PNG 合集和校验文件。提交新图标请参考[新增主题](docs/add-theme.md)。已验证范围包括模拟安装、异常恢复、移动端浏览器、切换主题和离线缓存。未覆盖其他固件或所有真实机型。

官网与 README 共用 `docs/mobile/guide.json` 和同目录中的整屏 WebP。调整说明或示例图后运行 `node tools/mobile-guide.mjs` 更新 README。示例图仅用于说明界面，原生界面及图标归原权利人所有。

维护者发布主程序时，先递增 package.json 和锁文件的版本并完成上述测试。用 `node tools/sign-update.mjs "$RELEASE_KEY"` 签署已构建的 `dist/program.mjs`，将 `updates/stable.json` 和以摘要命名的模块一起提交，保留历史文件。签名密钥只保存在仓库之外的安全位置。更新装载器、内置公钥和安装脚本随 SSH 包发布。

## 许可

本项目为社区工具。代码按 [MIT](LICENSE) 许可开源。图标、商标和标志归各自权利人所有，不在代码的 MIT 许可范围内。
