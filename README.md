# 绿联 UGOS Pro 自定义主题

给绿联 NAS 网页桌面换图标、调整布局、添加底部 Dock。电脑和手机都可使用。安装一次后，日常换肤在网页的「个性化设置」中完成。

[下载独立 SSH 工具包](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.2.0/ugos-icons-ssh-1.2.0.zip) · [只下载 PNG 图标包](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.2.0/ugreen-nas-themes-256.zip) · [SHA-256](https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.2.0/SHA256SUMS) · [完整用法和回退](docs/usage.md)

> 目前适配 **UGOS Pro 1.23.0.81070 原厂网页入口**。如已装过 1.1.2 至 1.1.5 独立版，先用当时的工具包卸载。安装器遇到其他固件或修改过的入口会停止，避免覆盖未知文件。仅下载 PNG 无需安装或 SSH。

## 一行安装

用有 sudo 权限的管理员账号 SSH 登录自己的 NAS，在终端粘贴下面这一行。需要 curl、sha256sum、Python 3.9 以上和可写的个人目录。工具会校验下载内容，备份原厂入口，启用手机访问并将柔光轻拟物设为默认主题。改动对这台 NAS 的网页用户生效。

```sh
mkdir -m 700 "$HOME/ugos-icons-1.2.0" && cd "$HOME/ugos-icons-1.2.0" && curl -fL --retry 2 -o kit.zip https://github.com/xudong7587/UGOS-Pro-Custom-Themes/releases/download/v1.2.0/ugos-icons-ssh-1.2.0.zip && echo '6bb109d1dc924a37106cbc8c70538e95b5157b91324add3b21ff9c9e3725513f  kit.zip' | sha256sum -c - && python3 -I -m zipfile -e kit.zip . && sudo python3 -I installer.py install --mobile --theme nas-soft
```

刷新原来的绿联首页即可。默认支持内网 HTTP 9999、HTTPS 9443 和转发同一套网页与静态资源的反向代理，无需手填 IP。建议使用 HTTPS。若 NAS 无法直连 GitHub，可按[离线安装说明](docs/usage.md)操作。无需安装 Git、Docker 或额外的主题服务。

## 选择主题

点「头像 → 个性化设置 → 壁纸与图标 → 图标主题」。每张主题卡片预览四枚图标。点选后桌面和 Dock 同时预览，点「确定」保存。内置 7 套主题，每套 62 枚，共 434 枚 256 × 256 PNG。

![七套 UGOS 应用图标预览](docs/themes.png)

- **更新主题**　点「从 GitHub 更新」，只下载新增或改变的图标包。校验失败时保留旧包。更新源在本仓库的 [feed](feed/themes.json) 目录，仅含图标数据。
- **底部 Dock**　可拖入、移出和调序，手机先长按。已固定应用不再重复显示在桌面上。放不下的应用会合并到最右侧，点开后可上下滚动。
- **手机布局**　桌面竖向滚动，图标可以从玻璃 Dock 下方经过，最后一排能滚到 Dock 上方。左右按钮等高，个性化窗口在工具栏下方。左上角导航保留，右上角的「…」展开半透明工具栏，横滑查看更多。收起后露出系统原有的小仪表和网速。拖动设置滑块时可直接预览桌面。
- **同账号同步**　主题选择、Dock 开关和应用顺序通过绿联账号的个人文件夹同步，需要对 `.sunny-dock-v1.json` 有读写权限。手机和电脑分别保存图标大小与间距。浏览器和网址不同，本地缓存也分开。
- **隐私**　安装器只操作本机网页入口、备份和新增资源。账号同步使用已登录的 NAS 会话。获取公开更新时不向 GitHub 发送 NAS 账号、凭据或个人配置。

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

保留安装目录。按上方命令安装的用户可在 SSH 中执行下面这一行，恢复安装前备份的网页。卸载保留个人配置和原版备份。升级固件前建议先卸载。

```sh
cd "$HOME/ugos-icons-1.2.0" && sudo python3 -I installer.py uninstall
```

## 开发与贡献

项目使用 Node.js 20 以上、Python 3.9 以上和 Playwright。运行测试时使用本机浏览器缓存，测试页面和账号服务均为模拟数据。没有配置自动部署。

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run pack:release
```

`npm run build` 构建至 `dist/`。打包结果在 `release/`，包含独立 SSH 工具包、PNG 合集和校验文件。提交新图标请参考[新增主题](docs/add-theme.md)。已验证范围包括模拟安装、异常恢复、移动端浏览器、切换主题和离线缓存。未覆盖其他固件或所有真实机型。

维护者发布主程序时，先递增 package.json 和锁文件的版本并完成上述测试。用 `node tools/sign-update.mjs "$RELEASE_KEY"` 签署已构建的 `dist/program.mjs`，将 `updates/stable.json` 和以摘要命名的模块一起提交，保留历史文件。签名密钥只保存在仓库之外的安全位置。更新装载器、内置公钥和安装脚本随 SSH 包发布。

## 许可

本项目为社区工具。代码按 [MIT](LICENSE) 许可开源。图标、商标和标志归各自权利人所有，不在代码的 MIT 许可范围内。
