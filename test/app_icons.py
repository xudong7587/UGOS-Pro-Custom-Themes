"""Offline application-icon tests. Run with python3 -B test/app_icons.py."""
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
from unittest.mock import patch


if not __debug__:
    raise SystemExit('Run without -O so assertions are enabled.')
module = Path(__file__).resolve().parents[1] / 'app_icons.py'
if len(sys.argv) == 2:
    module = Path(sys.argv[1]).resolve() / 'app_icons.py'
spec = importlib.util.spec_from_file_location('icon_fixture', module)
icons = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icons)
assert 'PIL' not in sys.modules, 'Pillow is optional until applying app icons'
from PIL import Image


def image(side, color):
    buf = io.BytesIO()
    im = Image.new('RGBA', (side, side))
    im.paste(color, (side // 8, side // 8, side * 7 // 8, side * 7 // 8))
    im.save(buf, 'PNG')
    return buf.getvalue()


def snapshot(root):
    def read(path):
        s = path.lstat()
        return path.read_bytes(), [s.st_uid, s.st_gid, stat.S_IMODE(s.st_mode)]
    return {p: read(p) for p in root.rglob('*.png') if p.is_file() and not p.is_symlink()}


def reject(fn, *args):
    try:
        fn(*args)
    except (ValueError, OSError):
        return
    raise AssertionError('unsafe change accepted')


red = image(256, 'red')
blue = image(256, 'blue')
green = image(256, 'green')
first = {'com.ugreen.photo': red, 'photo': blue, 'com.ugreen.music': green, 'unknown': red}
second = {key: (blue if data == red else red) for key, data in first.items()}


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp).resolve()
    state, live = root / 'state', root / 'icons'
    state.mkdir(mode=0o700)
    live.mkdir()
    for folder in ('min', 'normal', 'max'):
        (live / folder).mkdir()
    store = state / 'app-icons'
    journal = store / 'active.json'

    def apply(theme, images):
        return icons.apply_icons(live, state, theme, images)

    files = {'photo.png': 256, 'com.ugreen.photo.png': 128, 'music.png': 308,
             'min/photo.png': 16, 'normal/photo.png': 32, 'max/photo.png': 64}
    for i, (name, side) in enumerate(files.items()):
        p = live / name
        p.write_bytes(image(side, 'black'))
        p.chmod(0o644 if i % 2 else 0o640)
    (live / 'unrelated.png').write_bytes(b'untouched')
    original = snapshot(live)

    for bad in ('../music', '/photo', 'a..b', 'photo.png', 'X', 'a b', 'music\n', 'a' * 220):
        reject(apply, 'nas-soft', {bad: red})
    reject(apply, '../nas-soft', first)
    reject(apply, 'nas-soft', {'com.ugreen.photo': image(128, 'red')})
    reject(apply, 'nas-soft', {'photo': b'not a PNG'})
    assert snapshot(live) == original
    assert apply('nas-soft', first) == len(files)
    a = snapshot(live)
    assert a.keys() == original.keys()
    for name, side in files.items():
        p = live / name
        assert a[p][1] == original[p][1]
        with Image.open(p) as im:
            assert im.size == (side, side)
            expected = (255, 0, 0) if 'com.ugreen' in name else (0, 128, 0) if 'music' in name else (0, 0, 255)
            assert im.convert('RGBA').getpixel((side // 2, side // 2))[:3] == expected
    assert (live / 'photo.png').read_bytes() == blue
    assert apply('nas-soft', first) == 0 and snapshot(live) == a
    assert apply('nas-macos', second) == len(files)
    b = snapshot(live)
    assert apply('nas-partial', {'photo': red}) == 2
    assert (live / 'music.png').read_bytes() == original[live / 'music.png'][0]
    assert apply('nas-macos', second) == 2 and snapshot(live) == b
    snapshots = set(store.glob('originals-*.json'))
    assert snapshots
    # Neither uninstall nor recovery needs Pillow.
    with patch.dict(sys.modules, {'PIL': None}):
        assert apply('', None) == len(files)
    assert snapshot(live) == original and snapshots <= set(store.glob('originals-*.json'))
    assert apply('', None) == 0

    # A later installation should remember a new original without deleting any backup.
    target = live / 'photo.png'
    target.write_bytes(image(256, 'orange'))
    baseline = snapshot(live)
    assert apply('nas-soft', first) == len(files)
    assert apply('', second) == len(files)
    assert snapshot(live) == baseline and snapshots < set(store.glob('originals-*.json'))

    # Symlinks, hardlinks, unexpected dimensions, directories and FIFOs are not targets.
    keep = root / 'outside'
    target.rename(keep)
    for create in (lambda: target.symlink_to(keep), lambda: os.link(keep, target), lambda: os.mkfifo(target),
                   lambda: target.write_bytes(image(129, 'black'))):
        create()
        reject(apply, 'nas-soft', first)
        assert keep.read_bytes() == baseline[target][0]
        target.unlink()
    target.mkdir()
    reject(apply, 'nas-soft', first)
    target.rmdir()
    keep.rename(target)
    (live / 'min').rename(keep)
    (live / 'min').symlink_to(keep, target_is_directory=True)
    reject(apply, 'nas-soft', first)
    (live / 'min').unlink()
    keep.rename(live / 'min')
    assert snapshot(live) == baseline

    # Failure after one durable rename is rolled back before returning.
    write = icons._replace

    def fail_second(path, data, before, attrs=None):
        if path == live / 'max/photo.png':
            raise OSError('simulated write failure')
        write(path, data, before, attrs)

    with patch.object(icons, '_replace', fail_second):
        reject(apply, 'nas-soft', first)
    assert snapshot(live) == baseline and 'undo' not in json.loads(journal.read_bytes())

    # A simultaneous edit to the second target also rolls back the first.
    edited = live / 'max/photo.png'

    def competing_edit(path, data, before, attrs=None):
        if path == edited:
            path.write_bytes(blue)
        write(path, data, before, attrs)

    with patch.object(icons, '_replace', competing_edit):
        reject(apply, 'nas-soft', first)
    assert edited.read_bytes() == blue and 'undo' in json.loads(journal.read_bytes())
    edited.write_bytes(baseline[edited][0])
    assert snapshot(live) == baseline
    assert apply('', None) == 0 and 'undo' not in json.loads(journal.read_bytes())

    # Simulate abrupt process termination halfway through a switch and restore.
    def crash(theme, images, original_files):
        def fail_after_rename(path, data, before, attrs=None):
            write(path, data, before, attrs)
            if attrs is not None:
                raise OSError('simulated process exit')

        with patch.object(icons, '_replace', fail_after_rename), patch.object(
                icons, '_recover', side_effect=[(json.loads(journal.read_bytes()), journal.read_bytes(), set()),
                                                OSError('no cleanup on exit')]):
            reject(apply, theme, images)
        assert 'undo' in json.loads(journal.read_bytes())
        assert sum(snapshot(live)[p] != pair for p, pair in original_files.items()) == 1

    assert apply('nas-soft', first) == len(files)
    crash('nas-macos', second, a)
    assert apply('nas-soft', first) == 1 and snapshot(live) == a
    crash('', None, a)
    assert apply('', None) == len(files) and snapshot(live) == baseline
    assert apply('nas-soft', first) == len(files)

    # New firmware bytes, permissions or a corrupted backup must block changes.
    target.write_bytes(green)
    modified = snapshot(live)
    reject(apply, '', None)
    reject(apply, 'nas-macos', second)
    assert snapshot(live) == modified
    target.write_bytes(a[target][0])
    target.chmod(0o600)
    reject(apply, 'nas-macos', second)
    target.chmod(a[target][1][2])
    backup = store / (icons._sha(baseline[target][0]) + '.png')
    backup.write_bytes(b'corrupt')
    reject(apply, '', None)
    assert snapshot(live) == a
    backup.write_bytes(baseline[target][0])
    assert apply('', None) == len(files) and snapshot(live) == baseline

print('PASS app icons: six sizes, exact keys and aliases, ownership, permissions, '
      'repeat and partial themes, backups, rollback, interrupted switch and restore, link and firmware guards')
