"""Create the two release ZIPs from an audited build, without network access."""
import base64
import hashlib
import json
from pathlib import Path
import re
import zipfile

root = Path(__file__).resolve().parents[1]
build = root / 'dist'
dest = root / 'release'
dest.mkdir(exist_ok=True)
version = json.loads((root / 'package.json').read_text())['version']
assert re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checksums(files):
    return ''.join(sha(data) + '  ' + name + '\n' for name, data in sorted(files.items())).encode()


def archive(filename, entries):
    target = dest / filename
    with zipfile.ZipFile(target, 'w') as z:
        for name, data in sorted(entries.items()):
            if name.startswith('/') or '\\' in name or '..' in name.split('/'):
                raise ValueError('invalid path')
            item = zipfile.ZipInfo(name, (2026, 12, 31, 0, 0, 0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, data, zipfile.ZIP_DEFLATED, compresslevel=6)
    with zipfile.ZipFile(target) as z:
        if z.testzip() or any(z.read(key) != data for key, data in entries.items()):
            raise ValueError('ZIP validation failed')
    return target.read_bytes()


kit = {name: (build / name).read_bytes() for name in [
    'desktop.js', 'installer.py', 'app_sync.py', 'app_icons.py',
    'LICENSE-noble-hashes.txt', 'LICENSE-noble-curves.txt']}
kit['README.md'] = (root / 'docs/usage.md').read_bytes()
kit['LICENSE'] = (root / 'LICENSE').read_bytes()
for script in ('desktop.js', 'app_sync.py', 'app_icons.py'):
    if sha(kit[script]).encode() not in kit['installer.py']:
        raise ValueError('script checksum mismatch: ' + script)
png = {}
manifest = []
for row in json.loads((root / 'feed/themes.json').read_text())['themes']:
    key, name, digest = row['id'], row['name'], row['sha256']
    if (not re.fullmatch('[0-9a-f]{64}', digest) or not name.strip()
            or any(v in name for v in ['..', '/', '\\', ':', '\x00'])):
        raise ValueError('invalid theme reference')
    path = 'packs/' + digest + '.json'
    data = (build / path).read_bytes()
    if sha(data) != digest or any(digest.encode() not in kit[f] for f in ('installer.py', 'app_sync.py')):
        raise ValueError('invalid pack ' + path)
    kit[path] = data
    icons = {}
    for app, value in json.loads(data)['icons'].items():
        if not re.fullmatch('[a-z0-9_.-]{1,180}', app):
            raise ValueError('invalid application key')
        file = name + '/' + app + '.png'
        if file in png:
            raise ValueError('duplicate icon')
        png[file] = base64.b64decode(value, validate=True)
        icons[app] = dict(file=file, sha256=sha(png[file]))
    if len(icons) != row['count']:
        raise ValueError('icon count mismatch')
    manifest.append(dict(id=key, name=name, icons=icons))
index = dict(version=1, platform='UGOS', size=256, format='png', themes=manifest)
png['themes.json'] = (json.dumps(index, ensure_ascii=False, indent=2) + '\n').encode()
png['README.md'] = (root / 'docs/icons.md').read_bytes()
kit['SHA256SUMS'] = checksums(kit)
kit_name = 'ugos-icons-ssh-' + version + '.zip'
png_name = 'ugreen-nas-themes-256.zip'
files = {kit_name: archive(kit_name, kit), png_name: archive(png_name, png)}
sums = checksums(files)
(dest / 'SHA256SUMS').write_bytes(sums)
print(sums.decode(), end='')
