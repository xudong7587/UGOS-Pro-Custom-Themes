"""Transactional UGOS application icon changes. Caller holds the state flock."""
from __future__ import annotations

import hashlib
import io
import json
import os
from pathlib import Path
import re
import secrets
import stat

_SUBDIRS = ('', 'min', 'normal', 'max')
_NAME = re.compile(r'[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9][a-z0-9_-]*)*')
_HASH = re.compile('[0-9a-f]{64}')
_SIZES = {16, 32, 64, 128, 256, 308}
_LIMIT = 4 * 1024 * 1024


def _require(ok, message='应用图标备份或记录异常'):
    if not ok:
        raise ValueError(message)


def _sha(data):
    return hashlib.sha256(data).hexdigest()


def _app(key):
    return (isinstance(key, str) and len(key) <= 180 and _NAME.fullmatch(key)
            and not key.endswith('.png'))


def _directory(path, private=False):
    info = path.lstat()
    _require(stat.S_ISDIR(info.st_mode) and path.resolve(strict=True) == path,
             '图标路径包含链接或不是目录 ' + str(path))
    if private:
        _require(info.st_uid == os.geteuid() and not info.st_mode & 0o022, '备份目录权限异常')
    return info


def _read(path):
    _directory(path.parent)
    info = path.lstat()
    _require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= _LIMIT,
             '图标不是普通文件、存在链接或过大 ' + str(path))
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        st = os.fstat(fd)
        _require(os.path.samestat(info, st) and st.st_nlink == 1 and stat.S_ISREG(st.st_mode))
        data = stream.read(_LIMIT + 1)
        _require(len(data) == st.st_size and len(data) <= _LIMIT)
    return data, [st.st_uid, st.st_gid, stat.S_IMODE(st.st_mode)]


def _replace(path, data, before, attrs=None):
    """Replace only the checked bytes, same directory, with durable ordering."""
    parent = _directory(path.parent)
    dfd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    tmp = '.ugos-icon-' + secrets.token_hex(16)
    created = False
    try:
        _require(os.path.samestat(os.fstat(dfd), parent))
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=dfd)
        created = True
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
            out.flush()
            if attrs is not None:
                os.fchown(fd, attrs[0], attrs[1])
                os.fchmod(fd, attrs[2])
            else:
                os.fchmod(fd, 0o600)
            os.fsync(fd)
        if before is not None:
            existing, metadata = _read(path)
            _require(_sha(existing) == before and (attrs is None or metadata == attrs),
                     '文件已被其他程序修改 ' + str(path))
        else:
            _require(not os.path.lexists(path), '备份路径已存在')
        _require(os.path.samestat(_directory(path.parent), parent))
        os.replace(tmp, path.name, src_dir_fd=dfd, dst_dir_fd=dfd)
        created = False
        os.fsync(dfd)
    finally:
        try:
            if created:
                os.unlink(tmp, dir_fd=dfd)
        finally:
            os.close(dfd)


def _blob(folder, digest, data=None):
    _require(isinstance(digest, str) and _HASH.fullmatch(digest))
    path = folder / (digest + '.png')
    if data is not None and not os.path.lexists(path):
        _require(_sha(data) == digest)
        _replace(path, data, None)
    backup, attrs = _read(path)
    _require(_sha(backup) == digest and attrs[0] == os.geteuid() and attrs[2] == 0o600,
             '应用图标备份校验失败 ' + digest)
    return backup


def _target(icons, name):
    parts = name.split('/')
    _require(len(parts) == 1 or (len(parts) == 2 and parts[0] in _SUBDIRS[1:]))
    _require(parts[-1].endswith('.png') and _app(parts[-1][:-4]))
    return icons.joinpath(*parts)


def _encode(record):
    return json.dumps(record, sort_keys=True, separators=(',', ':')).encode()


def _verify(path, first, current, attrs):
    data, meta = _read(path)
    digest = _sha(data)
    _require(meta == attrs and digest in (first, current),
             '图标已被固件或其他程序修改，未覆盖 ' + str(path))
    return digest


def _recover(icons, journal, raw):
    """An unfinished transaction may contain any mix of old and new versions."""
    record = json.loads(raw)
    _require(record.get('format') == 1 and record.get('icons') == str(icons)
             and isinstance(record.get('files'), dict) and isinstance(record.get('theme'), str))
    undo = record.pop('undo', None)
    if undo is None:
        return record, raw, set()
    _require(isinstance(undo, dict))
    changed = set()
    errors = []
    for name, (before, after, attrs) in reversed(list(undo.items())):
        try:
            path = _target(icons, name)
            if _verify(path, before, after, attrs) == after:
                _replace(path, _blob(journal.parent, before), after, attrs)
                _verify(path, before, before, attrs)
                changed.add(name)
        except (OSError, ValueError) as exc:
            # Do not strand unrelated files in the new theme if another
            # process has changed one target. Keep the journal for retry.
            errors.append(exc)
    if errors:
        raise errors[0]
    clean = _encode(record)
    _replace(journal, clean, _sha(raw))
    return record, clean, changed


def _render(image, original):
    from PIL import Image

    def decode(data, sizes):
        with Image.open(io.BytesIO(data), formats=['PNG']) as png:
            _require(png.width == png.height and png.width in sizes and not getattr(png, 'is_animated', False),
                     '不支持的应用图标尺寸或格式')
            png.load()
            return png.convert('RGBA')

    size = decode(original, _SIZES).size
    source = decode(image, {256})
    if size == source.size:
        return image
    output = io.BytesIO()
    source.resize(size, getattr(Image, 'Resampling', Image).LANCZOS).save(output, format='PNG')
    return output.getvalue()


def _targets(icons, images):
    result = {}
    for folder in _SUBDIRS:
        parent = icons / folder
        if not os.path.lexists(parent):
            continue
        _directory(parent)
        for filename in os.listdir(parent):
            key = filename[:-4]
            if not filename.endswith('.png') or not _app(key):
                continue
            source = key if key in images else 'com.ugreen.' + key
            if source in images:
                name = (Path(folder) / filename).as_posix()
                result[name] = images[source]
    return result


def apply_icons(icons: Path, state: Path, theme: str, images: dict[str, bytes] | None) -> int:
    """Apply a trusted preinstalled theme, or restore the session's originals.

    Each row stores [initial digest, installed digest, [uid, gid, mode]]. During
    a transaction, undo stores the previous and proposed digests instead.
    An explicit restore ends this session. Old content-addressed files and
    maps remain available, but a later install starts a new baseline.
    """
    icons, state = Path(icons).absolute(), Path(state).absolute()
    _directory(icons)
    _directory(state, private=True)
    if not theme or images is None:
        theme, images = '', {}
    else:
        _require(_app(theme) and isinstance(images, dict) and images, '无效的图标主题')
        _require(all(_app(k) and isinstance(v, bytes) and 0 < len(v) <= _LIMIT
                     for k, v in images.items()), '应用标识或图标数据无效')

    store = state / 'app-icons'
    if not os.path.lexists(store):
        store.mkdir(mode=0o700)
    _directory(store, private=True)
    journal = store / 'active.json'
    if not os.path.lexists(journal):
        _require(not any(p for p in store.iterdir() if not p.name.startswith('.ugos-icon-')),
                 '缺少应用图标状态记录')
        _replace(journal, _encode(dict(format=1, icons=str(icons), theme='', files={})), None)
    raw, mode = _read(journal)
    _require(mode[0] == os.geteuid() and mode[2] == 0o600)
    record, raw, changed = _recover(icons, journal, raw)
    previous = record['files']
    requested = _targets(icons, images) if images else {}
    next_files, undo, replacements, backups = {}, {}, {}, {}
    for name in sorted(set(previous) | set(requested)):
        path = _target(icons, name)
        current, attrs = _read(path)
        before = _sha(current)
        if name in previous:
            first, installed, prior = previous[name]
            _require(before == installed and attrs == prior,
                     '图标已被固件或其他程序修改，未覆盖 ' + str(path))
            original = _blob(store, first)
        else:
            first, original = before, current
        output = _render(requested[name], original) if name in requested else original
        after = _sha(output)
        next_files[name] = [first, after, attrs]
        if name not in previous or before != after:
            backups[before] = current
        if before != after:
            undo[name] = [before, after, attrs]
            replacements[name] = output

    done = dict(record, theme=theme, files=next_files if theme else {})
    if done == record and not undo:
        return len(changed)
    # Backups and journal must be durable before modifying any device icon.
    for digest, current in backups.items():
        _blob(store, digest, current)
    if next_files:
        baseline = _encode({name: [row[0], row[2]] for name, row in next_files.items()})
        snapshot = store / ('originals-' + _sha(baseline) + '.json')
        if not os.path.lexists(snapshot):
            _replace(snapshot, baseline, None)
        _require(_read(snapshot)[0] == baseline)
    pending = _encode(dict(record, undo=undo))
    _replace(journal, pending, _sha(raw))
    try:
        for name, output in replacements.items():
            before, after, attrs = undo[name]
            path = _target(icons, name)
            _replace(path, output, before, attrs)
            _verify(path, after, after, attrs)
            changed.add(name)
        _replace(journal, _encode(done), _sha(pending))
    except BaseException:
        live = _read(journal)[0]
        if live == pending:
            _recover(icons, journal, pending)
        raise
    return len(changed)
