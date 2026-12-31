"""Local, one-way UGOS desktop preference -> system application icons."""
from __future__ import annotations

import argparse
import base64
import fcntl
import grp
import hashlib
import json
import os
from pathlib import Path
import pwd
import re
import runpy
import signal
import stat
import subprocess
import sys
import tempfile
import time

PACKS = json.loads(r'''__APP_PACKS_JSON__''')
BASE = Path('/ugreen/.ugos-app-icons-81070')
ICONS = Path('/ugreen/static/icons')
WEB = Path('/ugreen/@appstore/com.ugreen.desktop/www')
UNIT = Path('/etc/systemd/system/ugos-app-icons.service')
CORE = 'f0d05d6ecec4cc8d3fa7acf69e9e449a282e31386f68a1bfc699f9e243725230'
PREFERENCE = '.sunny-dock-v1.json'
SOURCE = Path(__file__).resolve().parent
PYTHON = '/usr/bin/python3'
SERVICE = b"""[Unit]
Description=UGOS application icon synchronizer (81070)
After=local-fs.target
RequiresMountsFor=/ugreen/static/icons /ugreen/.ugos-app-icons-81070

[Service]
Type=simple
ExecStart=/usr/bin/python3 -I -B /ugreen/.ugos-app-icons-81070/app_sync.py run
Restart=on-failure
RestartSec=10
TimeoutStopSec=90
UMask=0077
PrivateNetwork=yes
PrivateTmp=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_UNIX
ReadWritePaths=/ugreen/static/icons /ugreen/.ugos-app-icons-81070

[Install]
WantedBy=multi-user.target
"""


def check(value, message):
    if not value:
        raise ValueError(message)


def trusted(path):
    s = path.lstat()
    check(stat.S_ISDIR(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o022
          and path.resolve(strict=True) == path, '目录路径或权限异常 ' + str(path))


def put(path, data, mode=0o600):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        tmp = Path(file.name)
        try:
            file.write(data)
            file.flush()
            os.fchmod(file.fileno(), mode)
            os.fsync(file.fileno())
            os.replace(tmp, path)
            directory = os.open(path.parent, os.O_DIRECTORY | os.O_RDONLY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        finally:
            tmp.unlink(missing_ok=True)


def save(name, obj):
    put(BASE / name, json.dumps(obj, sort_keys=True).encode())


def read(name):
    path = BASE / name
    s = path.lstat()
    check(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and s.st_nlink == 1
          and not s.st_mode & 0o077, '服务记录权限异常')
    return json.loads(path.read_bytes())


def administrator(name):
    check(name not in ('', '.', '..') and '/' not in name and name.isprintable()
          and name == name.strip(), '账号名无效')
    try:
        user = pwd.getpwnam(name)
        group = grp.getgrnam('admin')
    except KeyError:
        raise ValueError('找不到绿联管理员账号') from None
    check(user.pw_name == name and user.pw_uid > 0 and
          group.gr_gid in os.getgrouplist(name, user.pw_gid), '请绑定非 root 绿联管理员')
    return user.pw_uid


def home_of(name, uid):
    matches = []
    for volume in Path('/').glob('volume[0-9]*'):
        if not re.fullmatch(r'volume[0-9]+', volume.name):
            continue
        folder = volume / '@home' / name
        if os.path.lexists(folder):
            trusted(volume)
            trusted(folder.parent)
            s = folder.lstat()
            check(stat.S_ISDIR(s.st_mode) and s.st_uid == uid and not s.st_mode & 2, '个人空间不可信')
            matches.append(str(folder))
    check(len(matches) == 1, '请先开启该账号的个人空间，并确认只存在一个主目录')
    return matches[0]


def preference(config, previous=None):
    """Never follow a user-controlled path. Skip rereading an unchanged record."""
    home = Path(config['home'])
    trusted(home.parent.parent)
    trusted(home.parent)
    check(home.name == config['account'], '账号目录不匹配')
    dfd = os.open(home, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        h = os.fstat(dfd)
        check(h.st_uid == config['uid'] and not h.st_mode & 2, '个人目录变更')
        try:
            info = os.stat(PREFERENCE, dir_fd=dfd, follow_symlinks=False)
            check(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == config['uid'],
                  '个人同步文件类型或所有者异常')
            f = os.open(PREFERENCE, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=dfd)
        except FileNotFoundError:
            return None, None
        with os.fdopen(f, 'rb') as file:
            s = os.fstat(f)
            limit = 1100000
            check(os.path.samestat(info, s) and stat.S_ISREG(s.st_mode) and s.st_uid == config['uid'] and not s.st_mode & 2
                  and s.st_nlink == 1 and 0 < s.st_size <= limit, '个人同步文件类型、所有者或大小异常')
            key = (s.st_dev, s.st_ino, s.st_ctime_ns, s.st_mtime_ns, s.st_size)
            if key == previous:
                return key, None
            data = file.read(limit + 1)
            check(len(data) == s.st_size and os.fstat(f).st_ctime_ns == s.st_ctime_ns, '个人设置正在写入')
    finally:
        os.close(dfd)
    try:
        record = json.loads(data.decode('utf-8'))
    except (ValueError, RecursionError):
        raise ValueError('个人同步文件不可读') from None
    check(isinstance(record, dict) and record.get('format') == 'sunny-dock/1'
          and type(record.get('enabled')) is bool and isinstance(record.get('pins'), list)
          and len(record['pins']) <= 512 and isinstance(record.get('theme', ''), str), '个人同步记录不完整')
    choice = record.get('theme', '')
    if not choice:
        choice = config['default']
    if choice == 'system' or not choice:
        return key, ''
    choice = config['aliases'].get(choice, choice)
    if choice not in PACKS:
        return key, None
    return key, choice


def verify_web():
    path = WEB / 'static' / 'ugos-core-Cuu-qOJV.js'
    html = (WEB / 'index.html').read_bytes()
    check(b'data-versionnumber="81070"' in html
          and re.search(rb"/desktop/static/(?:ugos|sunny)-icons-[0-9a-f]+\.js", html)
          and hashlib.sha256(path.read_bytes()).hexdigest() == CORE, '固件或网页入口已变化，暂停同步')


def images(theme):
    digest = PACKS[theme]
    path = WEB / 'static' / ('ugos-theme-' + digest + '.json')
    s = path.lstat()
    check(stat.S_ISREG(s.st_mode) and s.st_size <= 32 * 1024 * 1024, '内置主题文件异常')
    data = path.read_bytes()
    check(hashlib.sha256(data).hexdigest() == digest, '内置主题文件校验失败')
    icons = json.loads(data)['icons']
    check(isinstance(icons, dict) and 0 < len(icons) <= 512, '内置图标数量无效')
    return {k: base64.b64decode(v, validate=True) for k, v in icons.items()}


def apply(theme):
    trusted(ICONS.parent)
    trusted(ICONS)
    for folder in ('min', 'normal', 'max'):
        if os.path.lexists(ICONS / folder):
            trusted(ICONS / folder)
    change = runpy.run_path(str(SOURCE / 'app_icons.py'))['apply_icons']
    return change(ICONS, BASE, theme, images(theme) if theme else None)


def report(status, theme, changed=0):
    save('last.json', dict(status=status, theme=theme, changed=changed, time=int(time.time())))
    print('App 图标', status, theme or 'system', '本次写入', changed, flush=True)


def worker():
    check(BASE == SOURCE, '服务只能从安装目录启动')
    config = read('active.json')
    previous = None
    current = None
    # A terminated batch must be unwound even if the account volume
    # has not mounted yet. The journal accepts only known before/after bytes.
    if (BASE / 'app-icons/active.json').exists():
        transaction = read('app-icons/active.json')
        if 'undo' in transaction:
            verify_web()
            apply(transaction['theme'])
    error = None
    stopping = False

    def stop(*_):
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, stop)
    while not stopping:
        try:
            key, choice = preference(config, previous)
            if key != previous:
                if key:
                    check(administrator(config['account']) == config['uid'], '绑定账号权限变更')
                    if choice is None:
                        report('仅网页支持此主题', current)
                        current = None
                    elif choice != current or error:
                        verify_web()
                        count = apply(choice)
                        current = choice
                        report('已同步', current, count)
                previous = key
                error = None
        except (ValueError, OSError, KeyError, ImportError) as exc:
            if error != str(exc):
                print('同步暂停', exc, file=sys.stderr, flush=True)
                report('同步暂停，请检查服务日志', current)
                error = str(exc)
        if not stopping:
            time.sleep(10 if error else 3)


def system(*args, required=True):
    result = subprocess.run(['/usr/bin/systemctl', *args], check=required, timeout=110,
                            stderr=subprocess.DEVNULL if args[0] == 'cat' else None)
    return result.returncode == 0


def disable():
    if not os.path.lexists(BASE / 'active.json'):
        print('App 图标同步未启用')
        return
    read('active.json')
    if os.path.lexists(UNIT):
        check(not UNIT.is_symlink() and UNIT.read_bytes() == SERVICE, '服务定义已变化，拒绝覆盖')
        system('disable', '--now', UNIT.name)
        check(not system('is-active', '--quiet', UNIT.name, required=False), '服务尚未停止')
    elif system('is-active', '--quiet', UNIT.name, required=False):
        raise ValueError('找不到正在运行的服务定义，停止操作')
    count = apply('')
    if os.path.lexists(UNIT):
        UNIT.unlink()
        system('daemon-reload')
    report('已停用并还原', '', count)
    (BASE / 'active.json').unlink()


def enable(args):
    check(not os.path.lexists(BASE / 'active.json'), '服务已配置，如需重新绑定请先停用')
    check(not os.path.lexists(UNIT) and not system('cat', UNIT.name, '--quiet', required=False),
          '存在同名服务，未覆盖')
    check(os.path.isdir('/run/systemd/system'), '需要 systemd 系统服务')
    subprocess.run([PYTHON, '-I', '-B', '-c',
                    'import sys; assert sys.version_info >= (3,10); from PIL import Image'], check=True)
    uid = administrator(args.account)
    check(args.default == '' or args.default in PACKS, '无效的默认主题')
    aliases = {}
    for arg in args.alias:
        key, _, value = arg.partition('=')
        check(re.fullmatch('local-[0-9]{1,12}', key) and value in PACKS and key not in aliases,
              '映射必须指向内置主题')
        aliases[key] = value
    config = dict(account=args.account, uid=uid, home=home_of(args.account, uid),
                  default=args.default, aliases=aliases)
    verify_web()
    key, choice = preference(config)
    if key is None:
        choice = config['default']
    for name in ('app_sync.py', 'app_icons.py'):
        data = (SOURCE / name).read_bytes()
        put(BASE / name, data)
        check((BASE / name).read_bytes() == data, '服务文件写入失败')
    save('active.json', config)
    try:
        if choice is not None:
            report('已同步', choice, apply(choice))
        else:
            report('仅网页支持此主题', '')
        put(UNIT, SERVICE, 0o644)
        system('daemon-reload')
        system('enable', '--now', UNIT.name)
        time.sleep(2)
        system('is-active', '--quiet', UNIT.name)
    except BaseException:
        disable()
        raise
    print('已启用后台同步，绑定管理员', args.account, '，App 图标对全机生效。')


def main():
    parser = argparse.ArgumentParser()
    actions = parser.add_subparsers(dest='action', required=True)
    activate = actions.add_parser('enable')
    activate.add_argument('--account', required=True)
    activate.add_argument('--default', default='')
    activate.add_argument('--alias', action='append', default=[])
    for name in ('disable', 'status', 'run'):
        actions.add_parser(name)
    args = parser.parse_args()
    check(os.geteuid() == 0, '请使用 sudo')
    os.umask(0o077)
    trusted(BASE.parent)
    trusted(UNIT.parent)
    BASE.mkdir(mode=0o700, exist_ok=True)
    trusted(BASE)
    check(not BASE.stat().st_mode & 0o077, '服务目录必须禁止其他用户访问')
    if args.action == 'run':
        worker()
        return
    lock = os.open(BASE, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if args.action == 'enable':
            enable(args)
        elif args.action == 'disable':
            disable()
        elif os.path.lexists(BASE / 'active.json'):
            running = system('is-active', '--quiet', UNIT.name, required=False)
            print('运行中' if running else '已停止', '绑定管理员', read('active.json')['account'])
            print('最近一次处理', read('last.json') if (BASE / 'last.json').exists() else '尚无记录')
        else:
            print('App 图标同步未启用')
    finally:
        os.close(lock)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, ImportError, subprocess.SubprocessError) as exc:
        sys.exit('App 图标同步操作失败 ' + str(exc))
