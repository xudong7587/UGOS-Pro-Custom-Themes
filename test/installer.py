"""Offline installer regression tests for a locally built package.

Run from the repository root with Python 3.9+ and Node.js on PATH:
    python3 -B test/installer.py dist

The installer runs against a temporary web root and synthetic entry files.
Never run the privileged installer CLI, and never read the live system.
"""
import base64
from contextlib import redirect_stderr, redirect_stdout
import fcntl
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import stat
import sys
import tempfile

if len(sys.argv) != 2:
    raise SystemExit(__doc__)
if not __debug__:
    raise SystemExit("Run without -O so installer assertions are enabled.")
package = Path(sys.argv[1]).resolve(strict=True)
html, gz = 'index.html', 'index.html.gz'
# Only the two insertion markers used by the installer matter here. The
# document and its compressed counterpart contain no vendor resources.
document = b"""<!doctype html>
<html>
  <head><title>Installer test</title></head>
  <body>
    <main>Offline fixture</main>
    <script>
      const browserCompatible = {blockMobile() {}};
      browserCompatible.blockMobile('test');
    </script>
  </body>
</html>
"""
stock = {html: document, gz: gzip.compress(document, mtime=0)}
sha = lambda data: hashlib.sha256(data).hexdigest()
entry = ['install', '--origin', 'https://NAS.example.com:8443/']
site = 'https://nas.example.com:8443'


def snapshot(folder):
    files = {}
    for item in sorted(folder.rglob('*')):
        if item.is_symlink():
            files[str(item)] = os.readlink(item)
        elif item.is_file():
            info = item.lstat()
            files[str(item)] = (sha(item.read_bytes()), stat.S_IMODE(info.st_mode), info.st_uid, info.st_gid)
    return files


with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp).resolve()
    web, backup, pkg = base/'www', base/'backup', base/'package'
    static = web/'static'
    static.mkdir(parents=True)
    pkg.mkdir()
    for name in ('desktop.js', 'installer.py'):
        shutil.copyfile(package/name, pkg/name)
    shutil.copytree(package/'packs', pkg/'packs')
    for name, data in stock.items():
        (web/name).write_bytes(data)
        (web/name).chmod(0o755 if name == html else 0o640)
    (static/'keep.js').write_text('unrelated')
    pristine = snapshot(web)
    # Import without invoking the sudo CLI entry point. No persistent root
    # overrides are provided by the release itself.
    code = pkg/'installer.py'
    ns = {'__file__':str(code), '__name__':'fixture'}
    exec(compile(code.read_bytes(), str(code), 'exec'), ns)
    # Substitute only the fixture paths and reference digests in memory.
    # The packaged installer, JS digest and pack digests stay unmodified.
    ns.update(WEB=web, BACKUP=backup, STOCK={name: sha(data) for name, data in stock.items()})
    assert ns['SOURCE'] == pkg/'desktop.js'
    packs = ns['PACKS']
    assert len(packs) >= 7 and 'nas-soft' in packs
    def run(*args):
        # Keep temporary machine paths out of the test report.
        with redirect_stdout(io.StringIO()):
            return ns['main'](list(args))

    state = backup/'active.json'
    source = (pkg/'desktop.js').read_bytes()
    mode = lambda p: stat.S_IMODE(p.stat().st_mode)

    def reject(*args):
        before = snapshot(base)
        try:
            with redirect_stderr(io.StringIO()):
                run(*args)
        except (ValueError, OSError, SystemExit):
            pass
        else:
            raise AssertionError(('unexpected success', args))
        assert snapshot(base) == before, args

    def installed(theme='', mobile=False, origin=site):
        run('status')
        js = source.replace(b'https://ugos-placeholder.invalid', origin.encode())
        js = js.replace(b'__UGOS_DEFAULT_THEME__', theme.encode())
        asset = static/('ugos-icons-' + sha(js)[:16] + '.js')
        assert list(static.glob('ugos-icons-*.js')) == [asset]
        assert mode(asset) == 0o644 and asset.read_bytes() == js
        assert {p.name for p in static.glob('ugos-theme-*')} == {
            'ugos-theme-'+digest+'.json' for digest in packs.values()}
        for digest in packs.values():
            p = static/('ugos-theme-'+digest+'.json')
            assert mode(p) == 0o644 and sha(p.read_bytes()) == digest
        assert mode(backup) == 0o700 and mode(state) == 0o600
        for name in stock:
            assert (backup/name).read_bytes() == stock[name] and mode(backup/name) == 0o600
            assert mode(web/name) == pristine[str(web/name)][1]
        data = (web/html).read_bytes()
        sri = b'sha384-' + base64.b64encode(hashlib.sha384(js).digest())
        assert gzip.decompress((web/gz).read_bytes()) == data
        assert data.count(b'id="ugos-icons-entry"') == 1
        assert data.count(asset.name.encode()) == 1 and data.count(sri) == 1
        guard = re.search(rb'<script id="ugos-icons-entry">\s*if \(([^\n]+)\) \{', data)[1]
        assert data.count(guard) == 1
        # Evaluate just the generated origin condition, with the same URL
        # parser as a browser. No external requests are made.
        cases = [site, 'https://nas.example.com:9443', 'http://192.0.2.5:9999',
                 'https://192.0.2.5:9443', 'http://[2001:db8::1]:9999',
                 'https://[2001:db8::a]:9443', 'http://192.0.2.5:9443',
                 'https://192.0.2.5:9999','https://192.0.2.5', 'http://device.example.net:9999',
                 'https://1.2.3.4.example.org:9443', 'https://[::1]:8443',
                 'https://nas-proxy.example.com', 'http://proxy.example.com:8080',
                 'file:///desktop/', 'ftp://example.com/', 'about:blank', 'data:text/plain,desktop']
        code = 'const window={};const match=location=>(' + guard.decode() + ');' + '''
        const urls=JSON.parse(process.argv[1]).map(s=>new URL(s));
        const framed=urls.map(match);
        window.top=window;
        console.log(JSON.stringify([framed,urls.map(match)]));
        '''
        framed, top = json.loads(subprocess.check_output(['node','-e',code,json.dumps(cases)]))
        assert not any(framed)
        assert top == [url == origin if origin else url.startswith(('http://','https://')) for url in cases]
        if mobile and origin:
            assert b"if (!(location.origin === '"+origin.encode()+b"')) browserCompatible.blockMobile(" in data
        assert data.count(b'browserCompatible.blockMobile(') == (0 if mobile and not origin else 1)
        assert json.loads(state.read_bytes())['theme'] == theme
        return asset

    def interrupted(target, command, nth=1):
        # Fail a single rename. All prior changes must be undone, including
        # any removed old payload or active installation record.
        write = ns['write']
        hits = []
        def fail(path, *args):
            if path == target:
                hits.append(True)
                if len(hits) == nth:
                    raise OSError('simulated interrupted update')
            return write(path, *args)
        ns['write'] = fail
        try:
            reject(*command)
            assert len(hits) >= nth
        finally:
            ns['write'] = write

    run('status')
    reject('theme', 'nas-soft')
    reject('theme', '--rollback')
    for bad in ('http://nas', 'https://nas/a', 'https://u@host', 'https://evil#?a',
                'https://host:65536', "https://a'bad", 'https://127.1', 'https://000.0.0.1'):
        reject('install', '--origin', bad)
    assert ns['origin']('https://NAS.example.com:443/') == 'https://nas.example.com'
    assert ns['origin']('https://[2001:0db8::1]:8443') == 'https://[2001:db8::1]:8443'
    reject(*entry, '--theme', 'nas-unavailable')
    reject(*entry, '--theme', 'local-1')
    reject(*entry, '--unexpected-flag')
    first = next(iter(packs.values()))
    for p in (web/html, web/gz, pkg/'desktop.js', pkg/'packs'/(first+'.json')):
        good = p.read_bytes()
        p.write_bytes(good+b'!')
        reject(*entry)
        p.write_bytes(good)
    existing = static/('ugos-theme-'+first+'.json')
    existing.write_bytes(b'not ours')
    reject(*entry)
    existing.unlink()
    existing.symlink_to(static/'keep.js')
    reject(*entry)
    existing.unlink()
    assert not backup.exists()
    fd = os.open(web, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        reject(*entry)
    finally:
        os.close(fd)
    run('install')
    installed(origin='')
    run('theme','nas-soft')
    installed('nas-soft',origin='')
    run('uninstall')
    assert snapshot(web) == pristine
    run('install','--mobile','--theme','nas-soft')
    installed('nas-soft',True,origin='')
    run('uninstall')
    assert snapshot(web) == pristine
    run(*entry)
    asset = installed()
    reject(*entry)
    key = next(iter(packs))
    ns['PACKS'] = dict(packs, **{key: '0'*64})
    reject('status')
    reject('uninstall')
    ns['PACKS'] = packs
    reject('theme', 'missing')
    reject('theme', '--rollback')
    reject('theme', 'nas-soft', '--rollback')
    run('theme', 'nas-soft')
    installed('nas-soft')
    before = snapshot(base)
    run('theme', 'nas-soft')
    assert before == snapshot(base)
    run('theme', 'system')
    installed()
    run('theme', '--rollback')
    asset = installed('nas-soft')
    for p in (web/html, web/gz, asset, existing, backup/html, backup/gz, state):
        good = p.read_bytes()
        p.write_bytes(good+b'!')
        for command in (['status'], ['theme', 'system'], ['uninstall']):
            reject(*command)
        p.write_bytes(good)
    interrupted(web/gz, ['theme','system'])
    interrupted(state, ['theme','system'], 2)
    interrupted(state, ['uninstall'])
    interrupted(existing, ['uninstall'])
    run('uninstall')
    assert snapshot(web) == pristine and not state.exists()
    run('uninstall')
    interrupted(web/gz, entry)
    interrupted(existing, entry)
    run(*entry, '--mobile', '--theme', 'nas-soft')
    installed('nas-soft', True)
    # Model a hard stop after only the uncompressed entry was switched.
    old = json.loads(state.read_bytes())
    next_theme = next(t for t in packs if t != 'nas-soft')
    new, asset, js, updates = ns['release'](stock,source,site,True,next_theme,'nas-soft')
    state.write_bytes(ns['encode'](dict(old, switching=new)))
    asset.write_bytes(js)
    (web/html).write_bytes(updates[html])
    reject('status')
    reject('theme', 'system')
    run('uninstall')
    assert snapshot(web) == pristine and not state.exists()
    run(*entry, '--mobile')
    asset = installed('', True)
    (web/gz).write_bytes(stock[gz])
    asset.unlink()
    existing.unlink()
    reject('status')
    run('uninstall')
    assert snapshot(web) == pristine and not state.exists()
    assert all((backup/n).read_bytes() == stock[n] for n in stock)
    print('PASS synthetic entry, bundled packs, install, themes, rollback, integrity, lock, interruption recovery, exact uninstall')
