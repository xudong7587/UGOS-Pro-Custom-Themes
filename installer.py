"""Offline installer for the stock UGOS 81070 desktop. Run on the NAS."""
import argparse
import base64
import fcntl
import gzip
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile

WEB = Path('/ugreen/@appstore/com.ugreen.desktop/www')
BACKUP = Path('/ugreen/.ugos-icons-backup-81070')
SOURCE = Path(__file__).with_name('desktop.js')
SHA = '__SHA256__'
WEB_121 = '59d90953787b245a5ae06f0a1ba6da3245e91ab705e8227eac6c576988ee82c3'
APP_FILES = {'app_sync.py': '__APP_SYNC_SHA256__', 'app_icons.py': '__APP_ICONS_SHA256__'}
HTML, GZ = 'index.html', 'index.html.gz'
STOCK = {
    HTML: '78de28856bae91a42a9338333f2008950f9730b1033ae8003592220ebeef309d',
    GZ: '2417f95c478fec0e78999f0276187075eaf5e06bdd5ffa89f4ce3fd21cc221ba',
}
NAS = 'https://ugos-placeholder.invalid'
DEFAULT = '__UGOS_DEFAULT_THEME__'
PACKS = json.loads(r'''__PACKS_JSON__''')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def origin(value):
    # Restrict insertion in JS literals to an ASCII HTTPS origin. No paths,
    # credentials, escapes, queries, wildcards or noncanonical IPv4 forms.
    match = re.fullmatch(r'https://(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9.-]{1,253})(?::([1-9][0-9]{0,4}))?/?', value)
    require(match, '需要 HTTPS 来源，例如 https://nas.example.com:8443')
    host, port = match.groups()
    host = host.lower()
    if host.startswith('['):
        host = '[' + str(ipaddress.IPv6Address(host[1:-1])) + ']'
    elif re.fullmatch(r'[0-9]+|0x[0-9a-f]*', host.split('.')[-1]):
        host = str(ipaddress.IPv4Address(host))
    else:
        require(all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', x)
                    for x in host.split('.')) and not host.endswith('.invalid'), '无效主机名')
    require(not port or int(port) <= 65535, '端口超出范围')
    return 'https://' + host + (':' + port if port and port != '443' else '')


def site_label(config):
    return config['origin'] or '此 NAS 的全部 HTTP 和 HTTPS 入口（含反向代理）'


def render(stock, script, config):
    site = origin(config['origin']) if config['origin'] != '' else ""
    theme = config['theme']
    require(theme == '' or theme in PACKS, '未知默认主题')
    require(type(config['mobile']) is bool, '无效手机设置')
    js = script.replace(NAS.encode(), site.encode()).replace(DEFAULT.encode(), theme.encode())
    asset = WEB / 'static' / ('ugos-icons-' + sha(js)[:16] + '.js')
    sri = base64.b64encode(hashlib.sha384(js).digest()).decode()
    allowed = (f"location.origin === '{site}'" if site else
               "(location.protocol === 'http:' || location.protocol === 'https:')")
    guard = "window === window.top && " + allowed
    insert = f"""    <script id="ugos-icons-entry">
      if ({guard}) {{
        const s = document.createElement('script');
        s.src = '/desktop/static/{asset.name}';
        s.integrity = 'sha384-{sri}';
        document.head.appendChild(s);
      }}
    </script>
""".encode()
    html = stock[HTML]
    anchor = b'  </body>'
    check = b'browserCompatible.blockMobile('
    require(html.count(anchor) == html.count(check) == 1, '未找到预期入口')
    if config['mobile']:
        # Personalization and other child windows share this HTML entry.
        # Scope the enhancement script to the top frame only, never the mobile fix.
        if site:
            html = html.replace(check, f'if (!({allowed})) '.encode() + check)
        else:
            html, changed = re.subn(rb'browserCompatible\.blockMobile\([^;\n]*\);', b'', html)
            require(changed == 1, '未找到手机提示入口')
    return html.replace(anchor, insert + anchor), asset, js


def read(path):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.geteuid() and info.st_nlink == 1,
            '文件类型、属主或链接异常 ' + str(path))
    return path.read_bytes()


def write(path, before, after, mode):
    # Publish new files exclusively, and replace existing files in place
    # through an atomic rename preserving the original UID, GID and mode.
    if before is not None:
        require(read(path) == before, '文件已变化 ' + str(path))
        info = path.lstat()
        if after is None:
            path.unlink()
            return
    fd, name = tempfile.mkstemp(dir=path.parent, prefix='.ugos-icons-')
    try:
        with os.fdopen(fd, 'wb') as file:
            file.write(after)
            file.flush()
            if before is not None:
                os.fchown(fd, info.st_uid, info.st_gid)
                mode = stat.S_IMODE(info.st_mode)
            os.fchmod(fd, mode)
            os.fsync(fd)
        if before is None:
            os.link(name, path)
        else:
            require(read(path) == before, '文件已变化 ' + str(path))
            os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def commit(changes, finish=None):
    undo = []
    try:
        for path, before, after, mode in changes:
            if before == after:
                continue
            write(path, before, after, mode)
            undo.append((path, after, before, mode))
            if after is not None:
                require(read(path) == after, '写入校验失败 ' + str(path))
        if finish is not None:
            finish()
    except BaseException:
        for change in reversed(undo):
            write(*change)
        raise


def pair(folder):
    return {name: read(folder / name) for name in STOCK}


def verify_stock(files):
    require({k: sha(v) for k, v in files.items()} == STOCK, '仅支持未经修改的 UGOS 81070 原版入口')
    require(gzip.decompress(files[GZ]) == files[HTML], '原版压缩入口不匹配')


def packaged(path, digest):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode), '工具包文件类型异常 ' + str(path))
    data = path.read_bytes()
    require(sha(data) == digest, '工具包文件校验失败 ' + str(path))
    return data


def app_command(action, account=None, default=''):
    """Check both helper files before changing the web entry or starting a process."""
    options = [action]
    if action == 'enable':
        if account is None:
            account = os.environ.get('SUDO_USER')
        require(account and account != 'root' and not account.startswith('-') and
                account.isprintable() and account == account.strip() and '/' not in account,
                '请用 --account 指定一个绿联用户，或从该账号通过 sudo 安装')
        options.extend(['--account', account])
        if default:
            options.extend(['--default', default])
    helpers = {name: packaged(SOURCE.parent / name, digest)
               for name, digest in APP_FILES.items()}

    def run():
        # The user's extraction directory can change after verification.
        # Execute only the bytes already checked, from a private 0700 directory.
        with tempfile.TemporaryDirectory(prefix='.ugos-app-install-', dir=BACKUP.parent) as directory:
            folder = Path(directory)
            for name, data in helpers.items():
                write(folder / name, None, data, 0o600)
                require(read(folder / name) == data, 'App 模块写入校验失败')
            try:
                subprocess.run([sys.executable, '-I', str(folder / 'app_sync.py'), *options],
                               cwd=folder, check=True)
            except subprocess.CalledProcessError as exc:
                raise ValueError('App 图标操作失败，请检查上方提示') from exc
    return run


def disable_active_app():
    if os.path.lexists(BACKUP.parent / '.ugos-app-icons-81070' / 'active.json'):
        disable = app_command('disable')
        disable()


def theme_id(value):
    if value == 'system':
        return ''
    require(value in PACKS, '主题必须是 system 或 ' + '、'.join(sorted(PACKS)))
    return value


def encode(config):
    return json.dumps(config, sort_keys=True).encode()


def release(stock, script, site, mobile, theme, previous=None):
    config = dict(origin=site, mobile=mobile, theme=theme, previous=previous,
                  package=SHA, packs=sha(encode(PACKS)))
    html, asset, js = render(stock, script, config)
    packed = gzip.compress(html, compresslevel=9, mtime=0)
    config['gzip'] = sha(packed)
    return config, asset, js, {HTML: html, GZ: packed}


def checked_config(config, allow_121=False):
    require(isinstance(config, dict) and set(config) ==
            {'origin', 'mobile', 'theme', 'previous', 'package', 'packs', 'gzip'}, '安装记录异常')
    require((config['package'] == SHA or (allow_121 and config['package'] == WEB_121))
            and config['packs'] == sha(encode(PACKS)),
            '请使用安装时的同一版本包')
    require((config['origin'] == '' or origin(config['origin']) == config['origin']) and type(config['mobile']) is bool
            and (config['theme'] == '' or config['theme'] in PACKS)
            and (config['previous'] in (None, '') or config['previous'] in PACKS)
            and re.fullmatch('[0-9a-f]{64}', config['gzip']), '安装记录异常')
    return config


def operate(args, script):
    live = pair(WEB)
    state = BACKUP / 'active.json'
    targets = {WEB / 'static' / ('ugos-theme-' + digest + '.json'): digest
               for digest in PACKS.values()}
    if os.path.lexists(BACKUP):
        info = BACKUP.lstat()
        require(BACKUP.resolve() == BACKUP and stat.S_ISDIR(info.st_mode)
                and info.st_uid == os.geteuid() and stat.S_IMODE(info.st_mode) == 0o700,
                '备份目录异常')
    if args.action == 'install':
        verify_stock(live)
        require(not os.path.lexists(state), '存在先前安装记录，请先检查状态并卸载')
        config, asset, js, updated = release(
            live, script, origin(args.origin) if args.origin is not None else '',
            args.mobile, theme_id(args.theme))
        require(not any(os.path.lexists(p) for p in [asset, *targets]), '目标文件已存在，拒绝覆盖')
        packs = SOURCE.parent / 'packs'
        require(not packs.is_symlink() and packs.is_dir(), '主题包目录异常')
        files = [(p, None, packaged(packs / (digest + '.json'), digest), 0o644)
                 for p, digest in targets.items()]
        enable = app_command('enable', args.account, config['theme']) if args.app_icons else None
        BACKUP.mkdir(mode=0o700, exist_ok=True)
        for name, data in live.items():
            if not os.path.lexists(BACKUP / name):
                write(BACKUP / name, None, data, 0o600)
        verify_stock(pair(BACKUP))
        print('原版备份已校验', BACKUP)
        commit([(state, None, encode(config), 0o600)] + files +
               [(asset, None, js, 0o644)] +
               [(WEB / k, live[k], updated[k], None) for k in STOCK], finish=enable)
        print('安装成功', site_label(config), '默认主题', config['theme'] or 'system')
        return

    if not os.path.lexists(state):
        verify_stock(live)
        require(args.action not in ('theme', 'app-icons'), '尚未安装网页工具包')
        if args.action == 'uninstall':
            disable_active_app()
        print('未安装，当前为 UGOS 81070 原版入口')
        return

    stock = pair(BACKUP)
    verify_stock(stock)
    record = read(state)
    config = json.loads(record)
    require(isinstance(config, dict), '安装记录异常')
    # The journal describes both sides of a theme change. If power is lost
    # between renames, uninstall can still verify each surviving file.
    switching = config.pop('switching', None)
    checked_config(config, allow_121=args.action == 'app-icons' and switching is None)
    if config['package'] != SHA:
        # Only the optional enable command accepts an existing 1.2.1 install.
        # Reconstruct its entry from the installed script. render() calculates
        # the SRI and filename again, and the journal pins the compressed HTML.
        match = re.search(rb"s\.src = '/desktop/static/(ugos-icons-[0-9a-f]{16}\.js)';", live[HTML])
        require(match, '未找到 1.2.1 网页脚本')
        script = read(WEB / 'static' / match[1].decode('ascii'))
    versions = [config]
    if switching is not None:
        checked_config(switching)
        require(switching['origin'] == config['origin'] and switching['mobile'] == config['mobile']
                and switching['previous'] == config['theme'], '主题切换记录异常')
        versions.append(switching)

    allowed = {STOCK[GZ]: stock[HTML]}
    assets = {}
    for version in versions:
        html, path, js = render(stock, script, version)
        allowed[version['gzip']] = html
        assets[path] = js
    require(live[HTML] in allowed.values() and sha(live[GZ]) in allowed and
            gzip.decompress(live[GZ]) == allowed[sha(live[GZ])], '入口已被修改或固件已升级，拒绝覆盖')
    complete = switching is None and live[HTML] == html and sha(live[GZ]) == config['gzip']
    removals = []
    targets.update({p: sha(content) for p, content in assets.items()})
    for path, digest in targets.items():
        if not os.path.lexists(path):
            complete = False
            continue
        data = read(path)
        require(sha(data) == digest, '已安装文件发生变化，拒绝覆盖 ' + str(path))
        if args.action == 'uninstall':
            removals.append((path, data, None, 0o644))
    if args.action == 'uninstall':
        disable_active_app()
        commit([(WEB / k, live[k], stock[k], None) for k in STOCK] + removals +
               [(state, record, None, 0o600)])
        print('已卸载，原版备份保留在', BACKUP)
        return

    require(complete, '安装不完整，可运行 uninstall 恢复原版')
    if args.action == 'app-icons':
        enable = app_command('enable', args.account, config['theme'])
        enable()
        return
    if args.action == 'status':
        print('已安装', site_label(config), '手机', '开启' if config['mobile'] else '关闭',
              '默认主题', config['theme'] or 'system')
        if config['previous'] is not None:
            print('上一主题', config['previous'] or 'system')
        print('原版备份已校验', BACKUP)
        return

    theme = config['previous'] if args.rollback else theme_id(args.theme)
    require(theme is not None, '没有可回退的主题')
    if theme == config['theme']:
        print('默认主题未变化', theme or 'system')
        return
    new_config, new_asset, new_js, updated = release(
        stock, script, config['origin'], config['mobile'], theme, config['theme'])
    require(not os.path.lexists(new_asset), '目标脚本已存在，拒绝覆盖')
    old_asset, old_js = next(iter(assets.items()))
    journal = encode(dict(config, switching=new_config))
    commit([(state, record, journal, 0o600), (new_asset, None, new_js, 0o644)] +
           [(WEB / k, live[k], updated[k], None) for k in STOCK] +
           [(old_asset, old_js, None, 0o644), (state, journal, encode(new_config), 0o600)])
    print('默认主题已改为 ' + (theme or 'system') + '，刷新网页后生效，已手选的主题保持不变')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest='action', required=True)
    install = commands.add_parser('install', allow_abbrev=False)
    install.add_argument('--origin', help='限定为单一 HTTPS 来源，省略时支持此 NAS 的全部网页入口及反向代理')
    install.add_argument('--mobile', action='store_true')
    install.add_argument('--theme', default='system')
    install.add_argument('--app-icons', action='store_true', help='同时启用 App 图标同步')
    install.add_argument('--account', help='同步所用的绿联账号，默认使用调用 sudo 的用户')
    app = commands.add_parser('app-icons', allow_abbrev=False)
    actions = app.add_subparsers(dest='app_action', required=True)
    actions.add_parser('enable', allow_abbrev=False).add_argument('--account', help='同步所用的绿联账号')
    actions.add_parser('disable')
    actions.add_parser('status')
    theme = commands.add_parser('theme', allow_abbrev=False)
    choice = theme.add_mutually_exclusive_group(required=True)
    choice.add_argument('theme', nargs='?')
    choice.add_argument('--rollback', action='store_true')
    commands.add_parser('status')
    commands.add_parser('uninstall')
    args = parser.parse_args(argv)
    if args.action == 'install' and args.account is not None:
        require(args.app_icons, '指定 --account 时请同时启用 --app-icons')
    if args.action == 'app-icons' and args.app_action != 'enable':
        # Firmware updates can replace the web root. Keep recovery available.
        require(BACKUP.parent.resolve(strict=True) == BACKUP.parent, '系统目录异常')
        command = app_command(args.app_action)
        command()
        return
    require(isinstance(PACKS, dict) and 1 <= len(PACKS) <= 64 and
            all(re.fullmatch('nas-[a-z0-9-]{1,60}', k) and re.fullmatch('[a-f0-9]{64}', v)
                for k, v in PACKS.items()) and len(set(PACKS.values())) == len(PACKS), '主题清单异常')
    script = packaged(SOURCE, SHA)
    require(NAS.encode() in script and DEFAULT.encode() in script, 'desktop.js 缺少配置占位符')
    for folder in (WEB, WEB / 'static', BACKUP.parent):
        require(folder.resolve(strict=True) == folder and folder.is_dir(), '目录异常 ' + str(folder))
    fd = os.open(WEB, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        operate(args, script)
    finally:
        os.close(fd)


if __name__ == '__main__':
    try:
        require(os.geteuid() == 0, '请以 root 权限运行')
        main()
    except (OSError, ValueError, KeyError, TypeError, EOFError) as exc:
        raise SystemExit('操作中止 ' + str(exc))
