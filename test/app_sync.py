"""Offline worker and installation tests using the release modules and packs."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import signal
import sys
import tempfile
from unittest.mock import patch

if not __debug__:
    raise SystemExit('Run without -O')
dist = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist').resolve()
spec = importlib.util.spec_from_file_location('sync', dist / 'app_sync.py')
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)


def reject(fn, *args):
    try:
        fn(*args)
    except (OSError, ValueError):
        return
    raise AssertionError('Unexpected success')


with tempfile.TemporaryDirectory() as folder:
    root = Path(folder).resolve()
    home = root / 'volume1' / '@home' / 'admin-test'
    home.mkdir(parents=True)
    other = home.with_name('other')
    other.mkdir()
    pref = home / sync.PREFERENCE
    sync.BASE = root / 'service'
    sync.BASE.mkdir(mode=0o700)
    sync.WEB = root / 'web'
    sync.ICONS = root / 'icons'
    sync.ICONS.mkdir()
    sync.UNIT = root / 'unit'
    static = sync.WEB / 'static'
    static.mkdir(parents=True)
    core = static / 'ugos-core-Cuu-qOJV.js'
    core.write_bytes(b'fixture')
    sync.CORE = hashlib.sha256(core.read_bytes()).hexdigest()
    html = sync.WEB / 'index.html'
    html.write_bytes(b'data-versionnumber="81070" /desktop/static/ugos-icons-0000000000000000.js')
    sync.verify_web()
    core.write_bytes(b'upgrade')
    reject(sync.verify_web)
    core.write_bytes(b'fixture')
    for theme, digest in sync.PACKS.items():
        target = static / ('ugos-theme-' + digest + '.json')
        target.write_bytes((dist / 'packs' / (digest + '.json')).read_bytes())
        assert len(sync.images(theme)) == 62
    target.write_bytes(target.read_bytes() + b' ')
    reject(sync.images, theme)
    target.write_bytes((dist / 'packs' / (digest + '.json')).read_bytes())

    config = dict(account=home.name, uid=os.getuid(), home=str(home),
                  default='nas-soft', aliases={'local-1': 'nas-macos'})

    def choose(theme, pins=None, where=pref):
        where.write_text(json.dumps(dict(format='sunny-dock/1', theme=theme,
                                         enabled=True, pins=pins or [])))

    choose('nas-macos', where=other / pref.name)
    assert sync.preference(config) == (None, None)
    pref.symlink_to(other / pref.name)
    reject(sync.preference, config)
    pref.unlink()
    os.mkfifo(pref)
    reject(sync.preference, config)
    pref.unlink()
    pref.write_bytes(b'{' * 9000)
    reject(sync.preference, config)
    pref.write_text(json.dumps(dict(format='sunny-dock/1', enabled=False, pins=[])))
    assert sync.preference(config)[1] == 'nas-soft'
    choose('nas-soft')
    reject(sync.preference, dict(config, uid=os.getuid() + 1))
    pref.chmod(0o666)
    reject(sync.preference, config)
    pref.chmod(0o600)
    for name, expected in [('system', ''), ('', 'nas-soft'), ('local-1', 'nas-macos'),
                           ('local-2', None), ('../x', None), ('nas-unknown', None)]:
        choose(name)
        key, choice = sync.preference(config)
        assert key and choice == expected
        assert sync.preference(config, key) == (key, None)

    state = sync.BASE / 'active.json'
    sample = sync.ICONS / 'com.ugreen.filemgr.png'
    original = sync.images('nas-original')[sample.stem]
    sample.write_bytes(original)
    choose('nas-soft')
    flags = argparse.Namespace(account=home.name, default='nas-soft', alias=[])
    current = sync.SOURCE
    calls = []

    def system(action, *args, **kwargs):
        calls.append(action)
        return action not in ('cat', 'is-active') or kwargs.get('required', True)

    def fail(action, *args, **kwargs):
        if action == 'enable':
            raise OSError('simulated start failure')
        return system(action, *args, **kwargs)

    sync.administrator = lambda name: os.getuid()
    sync.home_of = lambda name, uid: str(home)
    sync.PYTHON = sys.executable
    isdir = os.path.isdir
    with patch('os.path.isdir', lambda p: p == '/run/systemd/system' or isdir(p)), \
            patch.object(sync.time, 'sleep'):
        sync.system = fail
        reject(sync.enable, flags)
        assert not state.exists() and not sync.UNIT.exists() and sample.read_bytes() == original
        sync.system = system
        sync.enable(flags)
        reject(sync.enable, flags)
        assert state.exists() and sync.UNIT.read_bytes() == sync.SERVICE
        assert sample.read_bytes() == sync.images('nas-soft')[sample.stem]

    sync.SOURCE = sync.BASE
    changes = []
    real_apply = sync.apply

    def apply(choice):
        changes.append(choice)
        return real_apply(choice)

    sync.apply = apply
    ticks = iter([lambda: choose('nas-soft', ['dock-only']), lambda: choose('nas-unknown'),
                  lambda: choose('nas-macos'), lambda: pref.unlink(), lambda: choose('system')])

    def advance(_):
        try:
            next(ticks)()
        except StopIteration:
            os.kill(os.getpid(), signal.SIGTERM)

    with patch.object(sync.time, 'sleep', advance):
        sync.worker()
    assert changes == ['nas-soft', 'nas-macos', '']
    assert sample.read_bytes() == original
    sync.apply('nas-soft')
    sync.disable()
    assert sample.read_bytes() == original and not state.exists() and not sync.UNIT.exists()
    assert calls.count('disable') == 2
print('PASS stored preferences, owner/link checks, pack verification, service rollback, '
      'Dock-only edit, missing file, unsupported theme, switching and complete restore')
